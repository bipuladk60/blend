import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { tierSettings, type Tier } from './quality';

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
  /** Shift the rendered image up by this fraction of the viewport height (0 = centered), e.g. to sit the board above the result sheet. */
  setLift(fraction: number): void;
  setTier(t: Tier): void;
  dispose(): void;
};

const TILT = THREE.MathUtils.degToRad(40);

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
  let lift = 0;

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
      // Fit the tray (board + frame) with a margin, whichever axis binds.
      const spanX = board.w + 0.9;
      const spanZ = board.h + 0.9;
      const vfov = THREE.MathUtils.degToRad(camera.fov);
      const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
      const projZ = spanZ * Math.sin(TILT) + 0.8 * Math.cos(TILT);
      const distX = (spanX / 2) / Math.tan(hfov / 2) / 0.96;
      const distZ = (projZ / 2) / Math.tan(vfov / 2) / 0.8;
      const dist = Math.max(distX, distZ);
      camBase.set(0, Math.sin(TILT) * dist, Math.cos(TILT) * dist);
      camera.position.copy(camBase);
      camera.lookAt(lookAt);
      if (lift > 0) camera.setViewOffset(width, height, 0, lift * height, width, height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    },
    setLift(fraction) {
      lift = fraction;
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
