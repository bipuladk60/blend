import * as THREE from 'three';
import type { Color, State } from '../../shared/rules/types';
import type { Animator } from './anim';
import { ease } from './anim';
import { glyphTexture } from './glyphs';
import { PAINT } from './palette';
import type { Piece, Props } from './props';
import type { Stage } from './stage';

export type Board = {
  group: THREE.Group;
  fill(x: number, y: number, color: Color, anim: Animator, delay?: number): void;
  sync(s: State): void;
  socketPositions(): { x: number; y: number; color: Color; filled: boolean }[];
  pulse(i: number, anim: Animator): void;
  dispose(): void;
};

type Placement = { x: number; z: number; rotY: number };

export const WELL_Y = -0.1;

function instanced(piece: Piece, placements: Placement[], shadows: { cast: boolean; receive: boolean }): THREE.InstancedMesh[] {
  if (placements.length === 0) return [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  return piece.map(({ geometry, material, matrix }) => {
    const im = new THREE.InstancedMesh(geometry, material, placements.length);
    placements.forEach((p, i) => {
      q.setFromAxisAngle(up, p.rotY);
      im.setMatrixAt(i, m.compose(new THREE.Vector3(p.x, 0, p.z), q, one).multiply(matrix));
    });
    im.castShadow = shadows.cast;
    im.receiveShadow = shadows.receive;
    return im;
  });
}

const tinted = (material: THREE.Material, color: Color, emissive: boolean): THREE.MeshPhysicalMaterial => {
  const base = material instanceof THREE.MeshPhysicalMaterial ? material.clone() : new THREE.MeshPhysicalMaterial({ vertexColors: true });
  base.color.set(PAINT[color]);
  if (emissive) {
    base.emissive.set(PAINT[color]);
    base.emissiveIntensity = 0;
  }
  return base;
};

export function buildBoard(stage: Stage, s: State, props: Props): Board {
  const group = new THREE.Group();
  const owned: { dispose(): void }[] = [];
  const P = new THREE.Vector3();
  const at = (x: number, y: number, rotY = 0): Placement => {
    stage.cellToWorld(x, y, P);
    return { x: P.x, z: P.z, rotY };
  };

  const tiles: Placement[] = [];
  const stones: Placement[] = [];
  const edges: Placement[] = [];
  const corners: Placement[] = [];
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const c = s.cells[y * s.w + x];
      if (c?.kind !== 'socket') tiles.push(at(x, y));
      if (c?.kind === 'stone') stones.push(at(x, y));
      if (y === 0) edges.push(at(x, y, 0));
      if (x === 0) edges.push(at(x, y, Math.PI / 2));
      if (y === s.h - 1) edges.push(at(x, y, Math.PI));
      if (x === s.w - 1) edges.push(at(x, y, -Math.PI / 2));
    }
  }
  corners.push(at(s.w - 1, 0, 0), at(0, 0, Math.PI / 2), at(0, s.h - 1, Math.PI), at(s.w - 1, s.h - 1, -Math.PI / 2));

  const meshes = [
    ...instanced(props.tile, tiles, { cast: false, receive: true }),
    ...instanced(props.stone, stones, { cast: true, receive: true }),
    ...instanced(props.frame_edge, edges, { cast: true, receive: true }),
    ...instanced(props.frame_corner, corners, { cast: true, receive: true }),
  ];
  meshes.forEach((m) => {
    owned.push({ dispose: () => m.dispose() });
    group.add(m);
  });

  const glyphPlane = new THREE.PlaneGeometry(0.5, 0.5);
  owned.push(glyphPlane);
  type Socket = { x: number; y: number; color: Color; filled: boolean; cap: THREE.Group; rim: THREE.MeshPhysicalMaterial | null };
  const sockets: Socket[] = [];
  s.cells.forEach((c, i) => {
    if (c.kind !== 'socket') return;
    const x = i % s.w;
    const y = Math.floor(i / s.w);
    const p = at(x, y);
    let rim: THREE.MeshPhysicalMaterial | null = null;
    for (const prim of props.socket) {
      const isRim = prim.material.name === 'socketRim';
      const mat = isRim ? tinted(prim.material, c.color, true) : prim.material;
      if (isRim && mat instanceof THREE.MeshPhysicalMaterial) {
        rim = mat;
        owned.push(mat);
      }
      const mesh = new THREE.Mesh(prim.geometry, mat);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.makeTranslation(p.x, 0, p.z).multiply(prim.matrix);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    const glyphMat = new THREE.MeshBasicMaterial({ map: glyphTexture(c.color), color: new THREE.Color(PAINT[c.color]).multiplyScalar(0.55), transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false });
    owned.push(glyphMat);
    const glyph = new THREE.Mesh(glyphPlane, glyphMat);
    glyph.rotation.x = -Math.PI / 2;
    glyph.position.set(p.x, WELL_Y + 0.006, p.z);
    group.add(glyph);
    const cap = new THREE.Group();
    for (const prim of props.cap) {
      const mat = tinted(prim.material, c.color, false);
      owned.push(mat);
      const mesh = new THREE.Mesh(prim.geometry, mat);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.copy(prim.matrix);
      mesh.castShadow = true;
      cap.add(mesh);
    }
    cap.position.set(p.x, 0, p.z);
    cap.scale.set(1, c.filled ? 1 : 0.001, 1);
    cap.visible = c.filled;
    group.add(cap);
    sockets.push({ x, y, color: c.color, filled: c.filled, cap, rim });
  });

  stage.scene.add(group);

  return {
    group,
    fill(x, y, _color, anim, delay = 0) {
      const sk = sockets.find((k) => k.x === x && k.y === y);
      if (!sk) return;
      sk.filled = true;
      sk.cap.visible = true;
      anim.tween({ dur: 560, delay, ease: ease.spring(0.5), update: (v) => sk.cap.scale.set(1, Math.max(0.001, v), 1) });
      const rim = sk.rim;
      if (rim) anim.tween({ dur: 900, delay, ease: ease.linear, update: (v) => (rim.emissiveIntensity = Math.sin(v * Math.PI) * 1.2) });
    },
    sync(st) {
      for (const sk of sockets) {
        const c = st.cells[sk.y * st.w + sk.x];
        const filled = c?.kind === 'socket' && c.filled;
        sk.filled = filled;
        sk.cap.visible = filled;
        sk.cap.scale.set(1, filled ? 1 : 0.001, 1);
        if (sk.rim) sk.rim.emissiveIntensity = 0;
      }
    },
    socketPositions: () => sockets.map(({ x, y, color, filled }) => ({ x, y, color, filled })),
    pulse(i, anim) {
      const sk = sockets[i];
      if (!sk) return;
      const rim = sk.rim;
      if (rim) anim.tween({ dur: 700, ease: ease.linear, update: (v) => (rim.emissiveIntensity = Math.sin(v * Math.PI) * 2) });
      anim.tween({ dur: 600, ease: ease.linear, update: (v) => sk.cap.scale.set(1 + ease.wobble(v) * 0.1, 1 + ease.wobble(v) * 0.5, 1 + ease.wobble(v) * 0.1) });
    },
    dispose() {
      stage.scene.remove(group);
      owned.forEach((d) => d.dispose());
    },
  };
}
