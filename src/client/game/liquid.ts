import * as THREE from 'three';
import type { Stage } from './stage';

export const MAX_BLOBS = 16;

export type BlobSample = { center: THREE.Vector3; radii: THREE.Vector3; color: THREE.Color; gloss: number };

const vertexShader = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const fragmentShader = /* glsl */ `
  #define MAX_BLOBS ${MAX_BLOBS}
  uniform mat4 projectionMatrix;
  uniform int uCount;
  uniform vec3 uC[MAX_BLOBS];
  uniform vec3 uR[MAX_BLOBS];
  uniform vec4 uCol[MAX_BLOBS];
  uniform float uK;
  uniform int uSteps;
  uniform vec3 uKeyDir;
  varying vec3 vWorld;

  float sdEllipsoid(vec3 p, vec3 r) {
    float k0 = length(p / r);
    float k1 = length(p / (r * r));
    return k0 * (k0 - 1.0) / k1;
  }
  float smin(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.0) / k;
    return min(a, b) - h * h * k * 0.25;
  }
  float map(vec3 p) {
    float d = 1e5;
    for (int i = 0; i < MAX_BLOBS; i++) {
      if (i >= uCount) break;
      d = smin(d, sdEllipsoid(p - uC[i], uR[i]), uK);
    }
    return d;
  }
  vec3 calcNormal(vec3 p) {
    const vec2 e = vec2(1.0, -1.0) * 0.0015;
    return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
  }
  // Weighted paint color and gloss at a surface point: nearby blobs dominate, so merges blend smoothly.
  vec4 paintAt(vec3 p) {
    vec4 acc = vec4(0.0);
    float wsum = 0.0;
    for (int i = 0; i < MAX_BLOBS; i++) {
      if (i >= uCount) break;
      float d = sdEllipsoid(p - uC[i], uR[i]);
      float w = exp(-max(d, 0.0) * 22.0);
      acc += uCol[i] * w;
      wsum += w;
    }
    return acc / max(wsum, 1e-4);
  }
  // Analytic photo studio: soft gradient, a big overhead softbox, a side strip and a warm floor bounce.
  vec3 studio(vec3 r) {
    vec3 col = mix(vec3(0.93, 0.90, 0.88), vec3(1.0, 0.99, 0.98), smoothstep(-0.2, 0.6, r.y));
    float top = smoothstep(0.62, 0.8, r.y) * smoothstep(0.75, 0.35, abs(r.x + 0.25));
    float strip = smoothstep(0.08, 0.0, abs(r.x + 0.85)) * smoothstep(-0.1, 0.25, r.y) * smoothstep(0.9, 0.6, r.y);
    float rim = smoothstep(0.85, 0.97, -r.z) * smoothstep(-0.05, 0.3, r.y);
    col += vec3(3.2) * top + vec3(1.6) * strip + vec3(0.9, 0.85, 1.0) * rim;
    col = mix(col, vec3(0.85, 0.78, 0.72), smoothstep(0.0, -0.35, r.y));
    return col;
  }

  void main() {
    vec3 ro = cameraPosition;
    vec3 rd = normalize(vWorld - cameraPosition);

    // Bound the ray by the blobs' padded spheres; most of the board is empty and exits here.
    float tNear = 1e5;
    float tFar = -1e5;
    for (int i = 0; i < MAX_BLOBS; i++) {
      if (i >= uCount) break;
      float rad = max(uR[i].x, max(uR[i].y, uR[i].z)) + uK;
      vec3 oc = ro - uC[i];
      float b = dot(oc, rd);
      float c = dot(oc, oc) - rad * rad;
      float h = b * b - c;
      if (h < 0.0) continue;
      h = sqrt(h);
      tNear = min(tNear, -b - h);
      tFar = max(tFar, -b + h);
    }
    if (tFar < 0.0) discard;

    float t = max(tNear, 0.0);
    bool hit = false;
    for (int s = 0; s < 64; s++) {
      if (s >= uSteps || t > tFar) break;
      float d = map(ro + rd * t);
      if (d < 0.0015 * t) { hit = true; break; }
      t += d * 0.92;
    }
    if (!hit) discard;

    vec3 p = ro + rd * t;
    vec3 n = calcNormal(p);
    vec4 paint = paintAt(p);
    vec3 albedo = paint.rgb;
    float gloss = paint.a;

    vec3 L = normalize(uKeyDir);
    float ndl = dot(n, L);
    float wrap = clamp((ndl + 0.45) / 1.45, 0.0, 1.0);
    vec3 ambient = mix(vec3(0.62, 0.56, 0.56), vec3(1.0, 0.98, 0.96), n.y * 0.5 + 0.5);
    vec3 diffuse = albedo * (ambient * 0.55 + wrap * 0.75);

    // Faux subsurface: light leaking through thin rims, tinted by the paint.
    float rimV = 1.0 - max(dot(n, -rd), 0.0);
    diffuse += albedo * albedo * pow(rimV, 2.0) * 0.55;

    vec3 r = reflect(rd, n);
    float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
    vec3 env = studio(r);
    vec3 H = normalize(L - rd);
    float spec = pow(max(dot(n, H), 0.0), mix(18.0, 220.0, gloss)) * mix(0.15, 1.6, gloss);

    vec3 col = diffuse * (1.0 - fres * 0.6) + env * fres * mix(0.25, 1.0, gloss) + vec3(spec);
    // Contact darkening near the floor.
    col *= mix(0.72, 1.0, smoothstep(0.0, 0.16, p.y));

    vec4 clip = projectionMatrix * viewMatrix * vec4(p, 1.0);
    gl_FragDepth = (clip.z / clip.w) * 0.5 + 0.5;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export type Liquid = { update(samples: readonly BlobSample[]): void; fit(w: number, h: number): void; setSteps(n: number): void; dispose(): void };

export function createLiquid(stage: Stage, steps: number): Liquid {
  const uniforms = {
    uCount: { value: 0 },
    uC: { value: Array.from({ length: MAX_BLOBS }, () => new THREE.Vector3()) },
    uR: { value: Array.from({ length: MAX_BLOBS }, () => new THREE.Vector3(1, 1, 1)) },
    uCol: { value: Array.from({ length: MAX_BLOBS }, () => new THREE.Vector4()) },
    uK: { value: 0.16 },
    uSteps: { value: steps },
    uKeyDir: { value: stage.key.position.clone().normalize() },
  };
  const material = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms });
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const box = new THREE.Mesh(geometry, material);
  box.renderOrder = 2;
  box.frustumCulled = false;
  stage.scene.add(box);

  return {
    update(samples) {
      const n = Math.min(samples.length, MAX_BLOBS);
      uniforms.uCount.value = n;
      for (let i = 0; i < n; i++) {
        const s = samples[i];
        const c = uniforms.uC.value[i];
        const r = uniforms.uR.value[i];
        const col = uniforms.uCol.value[i];
        if (!s || !c || !r || !col) continue;
        c.copy(s.center);
        r.copy(s.radii).max(new THREE.Vector3(0.002, 0.002, 0.002));
        col.set(s.color.r, s.color.g, s.color.b, s.gloss);
      }
      box.visible = n > 0;
    },
    fit(w, h) {
      box.scale.set(w + 1, 1.6, h + 1);
      box.position.set(0, 0.6, 0);
    },
    setSteps(n) {
      uniforms.uSteps.value = n;
    },
    dispose() {
      stage.scene.remove(box);
      geometry.dispose();
      material.dispose();
    },
  };
}
