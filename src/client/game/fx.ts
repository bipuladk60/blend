import * as THREE from 'three';
import type { Color } from '../../shared/rules/types';
import { ease, type Animator } from './anim';
import { PAINT } from './palette';
import type { Stage } from './stage';
import { reducedMotion } from './motion';

type Drop = { pos: THREE.Vector3; vel: THREE.Vector3; life: number; maxLife: number; size: number; color: THREE.Color; alive: boolean };

export type Fx = {
  impact(at: THREE.Vector3, strength: number): void;
  splash(at: THREE.Vector3, color: Color, count: number, power: number): void;
  ring(at: THREE.Vector3, color: Color): void;
  finale(colors: Color[], sockets: THREE.Vector3[], onPulse: (i: number) => void): Promise<void>;
  update(dtMs: number): void;
  /** Drop every live particle and stop any shake (a new board is loading). */
  clear(): void;
  /** True while particles fly or the camera shakes. */
  readonly active: boolean;
  setBudget(n: number): void;
  dispose(): void;
};

const GRAVITY = -14;

export function createFx(stage: Stage, anim: Animator, budget: number): Fx {
  const MAX = 256;
  const geo = new THREE.SphereGeometry(1, 12, 8);
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  stage.scene.add(mesh);
  const drops: Drop[] = Array.from({ length: MAX }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, maxLife: 1, size: 0.05, color: new THREE.Color(), alive: false }));
  let limit = budget;
  let trauma = 0;
  /** Finale push-in, as a fraction of the camera distance; never written into camBase. */
  let push = 0;
  let shakeT = 0;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();

  const ringGeo = new THREE.RingGeometry(0.3, 0.36, 48);
  ringGeo.rotateX(-Math.PI / 2);

  const spawn = (at: THREE.Vector3, color: THREE.Color, vel: THREE.Vector3, size: number, life: number) => {
    let alive = 0;
    for (const d of drops) if (d.alive) alive++;
    if (alive >= limit) return;
    const d = drops.find((x) => !x.alive);
    if (!d) return;
    d.alive = true;
    d.pos.copy(at);
    d.vel.copy(vel);
    d.size = size;
    d.life = 0;
    d.maxLife = life;
    d.color.copy(color);
  };

  const fx: Fx = {
    impact(_at, strength) {
      if (reducedMotion()) return;
      trauma = Math.min(1, trauma + 0.1 + strength * 0.18);
    },
    splash(at, color, count, power) {
      const c = new THREE.Color(PAINT[color]);
      const n = reducedMotion() ? Math.ceil(count / 3) : count;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (0.8 + Math.random() * 1.6) * power;
        const up = (2.2 + Math.random() * 2.6) * power;
        spawn(at.clone().setY(Math.max(0.1, at.y + 0.2)), c, new THREE.Vector3(Math.cos(a) * sp, up, Math.sin(a) * sp), 0.03 + Math.random() * 0.045, 0.7 + Math.random() * 0.5);
      }
    },
    ring(at, color) {
      const rm = new THREE.MeshBasicMaterial({ color: PAINT[color], transparent: true, opacity: 0.9, depthWrite: false });
      const r = new THREE.Mesh(ringGeo, rm);
      r.position.set(at.x, 0.03, at.z);
      stage.scene.add(r);
      anim.tween({
        dur: 620,
        ease: ease.outCubic,
        update: (t) => {
          const s = 1 + t * 1.6;
          r.scale.set(s, 1, s);
          rm.opacity = 0.9 * (1 - t);
        },
        done: () => {
          stage.scene.remove(r);
          rm.dispose();
        },
      });
    },
    async finale(colors, sockets, onPulse) {
      const calm = reducedMotion();
      if (!calm) {
        anim.timeScale = 0.35;
        anim.tween({ dur: 140, ease: ease.linear, update: () => {}, done: () => (anim.timeScale = 1) });
      }
      sockets.forEach((p, i) =>
        anim.tween({
          dur: 1,
          delay: 120 + i * 110,
          update: () => {},
          done: () => {
            onPulse(i);
            if (!calm) fx.ring(p, colors[i % colors.length] ?? 'R');
          },
        }),
      );
      const key = stage.key;
      const base = key.intensity;
      anim.tween({ dur: 1400, delay: 200, ease: ease.linear, update: (t) => (key.intensity = base * (1 + Math.sin(t * Math.PI) * 0.35)) });
      if (!calm) {
        anim.tween({ dur: 1600, delay: 150, ease: ease.inOutCubic, update: (t) => (push = Math.sin(t * Math.PI) * 0.05), done: () => (push = 0) });
        const center = new THREE.Vector3(0, 0.2, 0);
        for (let wave = 0; wave < 3; wave++) {
          anim.tween({
            dur: 1,
            delay: 300 + wave * 180,
            update: () => {},
            done: () => {
              for (const c of colors) fx.splash(center, c, Math.floor(limit / (colors.length * 3)), 1.25 + wave * 0.15);
            },
          });
        }
      }
      await anim.wait(calm ? 700 : 1500);
    },
    update(dtMs) {
      const dt = Math.min(0.05, dtMs / 1000) * anim.timeScale;
      let n = 0;
      for (const d of drops) {
        if (!d.alive) continue;
        d.life += dt;
        if (d.life >= d.maxLife) {
          d.alive = false;
          continue;
        }
        d.vel.y += GRAVITY * dt;
        d.pos.addScaledVector(d.vel, dt);
        if (d.pos.y < d.size) {
          d.pos.y = d.size;
          d.vel.y *= -0.32;
          d.vel.x *= 0.7;
          d.vel.z *= 0.7;
        }
        const k = 1 - Math.pow(d.life / d.maxLife, 3);
        const stretch = 1 + Math.min(1.2, Math.abs(d.vel.y) * 0.08);
        sc.set(d.size * k, d.size * k * stretch, d.size * k);
        m.compose(d.pos, q, sc);
        mesh.setMatrixAt(n, m);
        mesh.setColorAt(n, d.color);
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

      // Trauma-squared camera shake around the rest position.
      shakeT += dtMs / 1000;
      trauma = Math.max(0, trauma - dtMs / 1000 * 1.8);
      const s = trauma * trauma * 0.06;
      const k = 1 - push;
      stage.camera.position.set(
        stage.camBase.x * k + s * Math.sin(shakeT * 47.1),
        stage.camBase.y * k + s * Math.sin(shakeT * 39.7 + 1.3),
        stage.camBase.z * k + s * Math.sin(shakeT * 43.3 + 2.1),
      );
      stage.camera.lookAt(stage.lookAt);
    },
    clear() {
      for (const d of drops) d.alive = false;
      mesh.count = 0;
      trauma = 0;
      push = 0;
    },
    setBudget(n) {
      limit = Math.min(MAX, n);
    },
    get active() {
      return mesh.count > 0 || trauma > 0.001;
    },
    dispose() {
      stage.scene.remove(mesh);
      geo.dispose();
      mat.dispose();
      ringGeo.dispose();
    },
  };
  return fx;
}
