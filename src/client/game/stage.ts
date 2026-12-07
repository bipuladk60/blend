import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { tierSettings, type Tier } from './quality';

export type Region = { left: number; top: number; right: number; bottom: number };

export type Stage = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  key: THREE.DirectionalLight;
  tier: Tier;
  /** Camera rest position and look target; effects add offsets to these each frame. */
  camBase: THREE.Vector3;
  lookAt: THREE.Vector3;
  /** Board cell (x, y) to world position on the floor plane. */
  cellToWorld(x: number, y: number, out?: THREE.Vector3): THREE.Vector3;
  fit(w: number, h: number): void;
  resize(): void;
  /** Fit the board into this part of the viewport (CSS px), e.g. the space the result sheet leaves; null = whole viewport. */
  setRegion(r: Region | null): void;
  setTier(t: Tier): void;
  dispose(): void;
};

/** Camera elevation: steeper on tall screens (width-bound, so height is free), lower and more cinematic on wide ones. */
const tiltFor = (aspect: number) => THREE.MathUtils.degToRad(aspect < 0.8 ? 54 : 42);

export function createStage(canvas: HTMLCanvasElement, tier: Tier): Stage {
  const s = tierSettings(tier, window.devicePixelRatio || 1);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: s.antialias, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = s.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setPixelRatio(s.pixelRatio);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
  scene.environmentIntensity = 0.75;
  new HDRLoader()
    .loadAsync('/env/studio.hdr')
    .then((hdr) => {
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = hdr;
    })
    .catch(() => {
      /* keep the procedural studio */
    });

  const key = new THREE.DirectionalLight(0xfff4e8, 2.2);
  key.position.set(-2.5, 8, 3.5);
  key.castShadow = s.shadows;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0xfff6ee, 0xe9e1f0, 0.35));

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  let board = { w: 5, h: 5 };
  let region: Region | null = null;

  const camBase = new THREE.Vector3();
  const lookAt = new THREE.Vector3(0, -0.15, 0.25);
  const stage: Stage = {
    renderer,
    scene,
    camera,
    key,
    tier,
    camBase,
    lookAt,
    cellToWorld(x, y, out = new THREE.Vector3()) {
      return out.set(x - (board.w - 1) / 2, 0, y - (board.h - 1) / 2);
    },
    fit(w, h) {
      board = { w, h };
      const sc = key.shadow.camera;
      const half = Math.max(w, h) / 2 + 1.5;
      sc.left = -half;
      sc.right = half;
      sc.top = half;
      sc.bottom = -half;
      sc.updateProjectionMatrix();
      stage.resize();
    },
    resize() {
      const width = canvas.clientWidth || window.innerWidth;
      const height = canvas.clientHeight || window.innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Fit the tray (board + frame) into the region with a margin, whichever axis binds.
      const r = region ?? { left: 0, top: 0, right: width, bottom: height };
      const fx = Math.max(0.2, (r.right - r.left) / width);
      const fy = Math.max(0.2, (r.bottom - r.top) / height);
      const spanX = board.w + 0.9;
      const spanZ = board.h + 0.9;
      const vfov = THREE.MathUtils.degToRad(camera.fov);
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
      const TILT = tiltFor((r.right - r.left) / Math.max(1, r.bottom - r.top));
      const projZ = spanZ * Math.sin(TILT) + 0.8 * Math.cos(TILT);
      // A region narrower than the screen (beside a docked sheet) needs a looser margin: the tray's near edge
      // flares wider in perspective. A full-width region (between HUD rows, or above a sheet) already excludes the chrome.
      const docked = fx < 0.99;
      const mx = docked ? 0.8 : 0.92;
      const my = docked ? 0.78 : region ? 0.94 : 0.8;
      const distX = (spanX / 2) / Math.tan(hfov / 2) / (mx * fx);
      const distZ = (projZ / 2) / Math.tan(vfov / 2) / (my * fy);
      const dist = Math.max(distX, distZ);
      camBase.set(0, Math.sin(TILT) * dist, Math.cos(TILT) * dist);
      camera.position.copy(camBase);
      camera.lookAt(lookAt);
      // Slide the image so the board's center lands on the region's center.
      const ox = width / 2 - (r.left + r.right) / 2;
      const oy = height / 2 - (r.top + r.bottom) / 2;
      if (ox !== 0 || oy !== 0) camera.setViewOffset(width, height, ox, oy, width, height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    },
    setRegion(next) {
      region = next;
      stage.resize();
    },
    setTier(t) {
      const ns = tierSettings(t, window.devicePixelRatio || 1);
      stage.tier = t;
      renderer.setPixelRatio(ns.pixelRatio);
      renderer.shadowMap.enabled = ns.shadows;
      key.castShadow = ns.shadows;
      stage.resize();
    },
    dispose() {
      pmrem.dispose();
      renderer.dispose();
    },
  };
  return stage;
}
