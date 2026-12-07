import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Color, State } from '../../shared/rules/types';
import type { Animator } from './anim';
import { ease } from './anim';
import { PAINT, STAGE } from './palette';
import type { Stage } from './stage';

export type Board = {
  group: THREE.Group;
  /** Animate a socket filling with paint. */
  fill(x: number, y: number, color: Color, anim: Animator, delay?: number): void;
  /** Snap every socket to the given state (undo/restart). */
  sync(s: State): void;
  socketPositions(): { x: number; y: number; color: Color; filled: boolean }[];
  dispose(): void;
};

const porcelain = (color: string, roughness = 0.42) =>
  new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.35, clearcoatRoughness: 0.4 });

export function buildBoard(stage: Stage, s: State): Board {
  const group = new THREE.Group();
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (disposables.push(x), x);

  // Tray
  const trayGeo = keep(new RoundedBoxGeometry(s.w + 0.7, 0.5, s.h + 0.7, 6, 0.3));
  const tray = new THREE.Mesh(trayGeo, keep(porcelain(STAGE.tray, 0.5)));
  tray.position.y = -0.31;
  tray.receiveShadow = true;
  group.add(tray);

  // Floor tiles (instanced)
  const tileGeo = keep(new RoundedBoxGeometry(0.94, 0.12, 0.94, 4, 0.1));
  const floorCells = s.cells.map((c, i) => ({ c, i })).filter(({ c }) => c.kind !== 'stone');
  const tiles = new THREE.InstancedMesh(tileGeo, keep(porcelain(STAGE.tile, 0.55)), floorCells.length);
  tiles.receiveShadow = true;
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  floorCells.forEach(({ i }, k) => {
    stage.cellToWorld(i % s.w, Math.floor(i / s.w), p);
    m.makeTranslation(p.x, -0.07, p.z);
    tiles.setMatrixAt(k, m);
  });
  group.add(tiles);

  // Stones (instanced)
  const stoneCells = s.cells.map((c, i) => ({ c, i })).filter(({ c }) => c.kind === 'stone');
  if (stoneCells.length) {
    const stoneGeo = keep(new RoundedBoxGeometry(0.9, 0.62, 0.9, 5, 0.2));
    const stones = new THREE.InstancedMesh(stoneGeo, keep(porcelain(STAGE.stone, 0.62)), stoneCells.length);
    stones.castShadow = true;
    stones.receiveShadow = true;
    stoneCells.forEach(({ i }, k) => {
      stage.cellToWorld(i % s.w, Math.floor(i / s.w), p);
      m.makeTranslation(p.x, 0.18, p.z);
      stones.setMatrixAt(k, m);
    });
    group.add(stones);
  }

  // Sockets: tinted ring, dark well, and a cap that rises when filled.
  const ringGeo = keep(new THREE.TorusGeometry(0.32, 0.055, 16, 48));
  const wellGeo = keep(new THREE.CylinderGeometry(0.28, 0.24, 0.05, 40));
  const capGeo = keep(new THREE.SphereGeometry(0.3, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2));
  type Socket = { x: number; y: number; color: Color; filled: boolean; ring: THREE.Mesh; cap: THREE.Mesh; ringMat: THREE.MeshPhysicalMaterial };
  const sockets: Socket[] = [];
  s.cells.forEach((c, i) => {
    if (c.kind !== 'socket') return;
    const x = i % s.w;
    const y = Math.floor(i / s.w);
    stage.cellToWorld(x, y, p);
    const ringMat = keep(
      new THREE.MeshPhysicalMaterial({ color: PAINT[c.color], roughness: 0.25, clearcoat: 1, emissive: PAINT[c.color], emissiveIntensity: 0 }),
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(p.x, 0.0, p.z);
    const well = new THREE.Mesh(wellGeo, keep(new THREE.MeshStandardMaterial({ color: '#d9d0c4', roughness: 0.8 })));
    well.position.set(p.x, -0.005, p.z);
    well.receiveShadow = true;
    const cap = new THREE.Mesh(
      capGeo,
      keep(new THREE.MeshPhysicalMaterial({ color: PAINT[c.color], roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 })),
    );
    cap.position.set(p.x, -0.02, p.z);
    cap.scale.set(1, c.filled ? 0.55 : 0.001, 1);
    cap.visible = c.filled;
    cap.castShadow = true;
    group.add(ring, well, cap);
    sockets.push({ x, y, color: c.color, filled: c.filled, ring, cap, ringMat });
  });

  stage.scene.add(group);

  return {
    group,
    fill(x, y, _color, anim, delay = 0) {
      const sk = sockets.find((k) => k.x === x && k.y === y);
      if (!sk) return;
      sk.filled = true;
      sk.cap.visible = true;
      anim.tween({ dur: 520, delay, ease: ease.spring(0.5), update: (v) => sk.cap.scale.set(1, Math.max(0.001, 0.55 * v), 1) });
      anim.tween({ dur: 900, delay, ease: ease.linear, update: (v) => (sk.ringMat.emissiveIntensity = Math.sin(v * Math.PI) * 1.4) });
    },
    sync(st) {
      for (const sk of sockets) {
        const c = st.cells[sk.y * st.w + sk.x];
        const filled = c?.kind === 'socket' && c.filled;
        sk.filled = filled;
        sk.cap.visible = filled;
        sk.cap.scale.set(1, filled ? 0.55 : 0.001, 1);
        sk.ringMat.emissiveIntensity = 0;
      }
    },
    socketPositions: () => sockets.map(({ x, y, color, filled }) => ({ x, y, color, filled })),
    dispose() {
      stage.scene.remove(group);
      disposables.forEach((d) => d.dispose());
    },
  };
}
