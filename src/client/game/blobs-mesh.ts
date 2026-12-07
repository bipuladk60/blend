import * as THREE from 'three';
import type { Color, Dir, State, TraceEvent } from '../../shared/rules/types';
import { ease, type Animator } from './anim';
import type { Board } from './board';
import { choreograph, MERGE_MS } from './choreo';
import type { BlobRenderer } from './controller';
import { PAINT } from './palette';
import type { BlobSample } from './liquid';
import type { Stage } from './stage';
import { reducedMotion } from './motion';

export const BLOB_R = 0.37;
const BASE_Y = 0.86;

export type BlobFx = {
  impact?(at: THREE.Vector3, strength: number): void;
  merge?(at: THREE.Vector3, color: Color): void;
  drop?(at: THREE.Vector3, color: Color): void;
  slide?(count: number): void;
};

type View = {
  id: number;
  /** Bumped by every color change; an older color tween stops when a newer change starts. */
  colorGen: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshPhysicalMaterial;
  pos: THREE.Vector3;
  /** stretch along the motion axis (x or z), 1 = round */
  sx: number;
  sz: number;
  sy: number;
  size: number;
  color: THREE.Color;
  gloss: number;
};

const DIR_VEC: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export type MeshBlobs = BlobRenderer & {
  update(): void;
  dispose(): void;
  samples(): BlobSample[];
  setVisible(v: boolean): void;
  /** Pop every blob in from nothing, staggered, starting after `delay` ms. */
  enter(delay: number): void;
};

export function createMeshBlobs(stage: Stage, board: () => Board, anim: Animator, fx: BlobFx = {}): MeshBlobs {
  const geo = new THREE.SphereGeometry(BLOB_R, 48, 32);
  const views = new Map<number, View>();
  const tmp = new THREE.Vector3();
  let visible = true;

  const makeView = (id: number, color: Color, x: number, y: number): View => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: PAINT[color],
      roughness: 0.32,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
      ior: 1.4,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mat.colorWrite = visible;
    mat.depthWrite = visible;
    stage.scene.add(mesh);
    const v: View = { id, colorGen: 0, mesh, mat, pos: stage.cellToWorld(x, y), sx: 1, sz: 1, sy: 1, size: 1, color: new THREE.Color(PAINT[color]), gloss: color === 'M' ? 0.25 : 1 };
    views.set(id, v);
    return v;
  };

  const removeView = (v: View) => {
    stage.scene.remove(v.mesh);
    v.mat.dispose();
    views.delete(v.id);
  };

  const setColor = (v: View, c: Color, t = 1, from?: THREE.Color) => {
    const target = new THREE.Color(PAINT[c]);
    v.color.copy(from ? from.clone().lerp(target, t) : target);
    v.mat.color.copy(v.color);
    v.mat.roughness = c === 'M' ? 0.6 : 0.32;
    v.gloss = c === 'M' ? 0.25 : 1;
    v.mat.clearcoat = c === 'M' ? 0.2 : 1;
  };

  const reset = (s: State, animated = false) => {
    anim.finishAll();
    board().sync(s);
    if (animated && !reducedMotion()) {
      // Ease back: survivors glide to their old cells, returning blobs pop in, extras shrink away.
      const alive = new Set(s.blobs.map((b) => b.id));
      for (const v of [...views.values()]) {
        if (alive.has(v.id)) continue;
        anim.tween({ dur: 140, ease: ease.inQuad, update: (t) => (v.size = 1 - t), done: () => removeView(v) });
      }
      for (const b of s.blobs) {
        const existing = views.get(b.id);
        const v = existing ?? makeView(b.id, b.color, b.x, b.y);
        const from = v.pos.clone().setY(0);
        const to = stage.cellToWorld(b.x, b.y);
        setColor(v, b.color);
        v.sx = v.sy = v.sz = 1;
        if (!existing) v.size = 0;
        anim.tween({
          dur: 170,
          ease: ease.outCubic,
          update: (t) => {
            v.pos.lerpVectors(from, to, t);
            if (!existing) v.size = t;
          },
        });
      }
      return;
    }
    const alive = new Set(s.blobs.map((b) => b.id));
    for (const v of [...views.values()]) if (!alive.has(v.id)) removeView(v);
    for (const b of s.blobs) {
      const v = views.get(b.id) ?? makeView(b.id, b.color, b.x, b.y);
      stage.cellToWorld(b.x, b.y, v.pos);
      v.sx = v.sy = v.sz = v.size = 1;
      v.colorGen++;
      setColor(v, b.color);
    }
  };

  const squash = (v: View, axis: 'x' | 'z', amount: number) => {
    anim.tween({
      dur: 520,
      ease: ease.linear,
      update: (t) => {
        const w = ease.wobble(t) * amount;
        if (axis === 'x') v.sx = 1 - w;
        else v.sz = 1 - w;
        v.sy = 1 + w * 0.55;
      },
    });
  };

  const play = (events: TraceEvent[], next: State): Promise<void> =>
    new Promise((resolve) => {
      const parts = choreograph(events);
      const calm = reducedMotion();
      fx.slide?.(parts.filter((p) => p.from).length);
      let pending = parts.length;
      const doneOne = () => {
        if (--pending <= 0) {
          reset(next);
          resolve();
        }
      };
      if (pending === 0) {
        reset(next);
        resolve();
        return;
      }

      for (const p of parts) {
        const v = views.get(p.id);
        if (!v) {
          doneOne();
          continue;
        }
        const from = p.from ? stage.cellToWorld(p.from[0], p.from[1]) : v.pos.clone();
        const to = p.to ? stage.cellToWorld(p.to[0], p.to[1]) : v.pos.clone();
        const axis: 'x' | 'z' = Math.abs(to.x - from.x) > 0.01 ? 'x' : 'z';
        const cells = from.distanceTo(to);

        if (p.from && p.to) {
          anim.tween({
            dur: p.arrive,
            ease: ease.inOutCubic,
            update: (t) => {
              v.pos.lerpVectors(from, to, t);
              const stretch = calm ? 1 : 1 + Math.sin(t * Math.PI) * Math.min(0.34, 0.12 + cells * 0.05);
              if (axis === 'x') {
                v.sx = stretch;
                v.sz = 1 / Math.sqrt(stretch);
              } else {
                v.sz = stretch;
                v.sx = 1 / Math.sqrt(stretch);
              }
              v.sy = 1 / Math.sqrt(stretch);
            },
          });
        }

        const after = p.start;
        if (p.merge) {
          const m = p.merge;
          anim.tween({
            dur: MERGE_MS,
            delay: after,
            ease: ease.inQuad,
            update: (t) => {
              const target = views.get(m.into);
              if (!target) return;
              tmp.lerpVectors(to, target.pos, t);
              v.pos.copy(tmp);
              v.size = 1 - t * 0.85;
            },
            done: () => {
              const target = views.get(m.into);
              removeView(v);
              if (!target) return doneOne();
              const fromColor = target.color.clone();
              fx.merge?.(target.pos.clone(), m.color);
              const gen = ++target.colorGen;
              anim.tween({
                dur: 260,
                ease: ease.outCubic,
                update: (t) => {
                  if (gen === target.colorGen) setColor(target, m.color, t, fromColor);
                },
              });
              anim.tween({ dur: 560, ease: ease.linear, update: (t) => (target.size = 1 + ease.wobble(t) * 0.28) });
              if (m.thenDrop) {
                anim.tween({
                  dur: 380,
                  delay: 220,
                  ease: ease.inOutCubic,
                  update: (t) => {
                    target.pos.y = -t * 0.3;
                    target.size = 1 - t * 0.6;
                  },
                  done: () => {
                    fx.drop?.(target.pos.clone(), m.color);
                    board().fill(m.at[0], m.at[1], m.color, anim);
                    removeView(target);
                    doneOne();
                  },
                });
              } else doneOne();
            },
          });
        } else if (p.drop) {
          const d = p.drop;
          anim.tween({
            dur: 380,
            delay: after,
            ease: ease.inOutCubic,
            update: (t) => {
              v.pos.y = -t * 0.3;
              v.size = 1 - t * 0.6;
            },
            done: () => {
              fx.drop?.(v.pos.clone(), d.color);
              board().fill(d.at[0], d.at[1], d.color, anim);
              removeView(v);
              doneOne();
            },
          });
        } else {
          anim.tween({
            dur: 1,
            delay: after,
            update: () => {},
            done: () => {
              fx.impact?.(v.pos.clone(), Math.min(1, cells / 5));
              if (!calm) squash(v, axis, 0.12 + Math.min(0.16, cells * 0.035));
              doneOne();
            },
          });
        }
      }
    });

  const blocked = (d: Dir) => {
    if (reducedMotion()) return;
    const [dx, dz] = DIR_VEC[d];
    for (const v of views.values()) {
      const base = v.pos.clone();
      anim.tween({
        dur: 300,
        ease: ease.linear,
        update: (t) => {
          const w = Math.sin(t * Math.PI) * Math.exp(-3 * t) * 0.07;
          v.pos.set(base.x + dx * w, base.y, base.z + dz * w);
        },
      });
    }
  };

  const update = () => {
    for (const v of views.values()) {
      const s = v.size;
      v.mesh.scale.set(v.sx * s, v.sy * BASE_Y * s, v.sz * s);
      v.mesh.position.set(v.pos.x, v.pos.y + BLOB_R * BASE_Y * v.sy * s, v.pos.z);
    }
  };

  const samples = (): BlobSample[] =>
    [...views.values()].map((v) => ({
      center: v.mesh.position.clone(),
      radii: v.mesh.scale.clone().multiplyScalar(BLOB_R),
      color: v.color,
      gloss: v.gloss,
    }));

  const setVisible = (on: boolean) => {
    visible = on;
    for (const v of views.values()) {
      v.mat.colorWrite = on;
      v.mat.depthWrite = on;
    }
  };

  const enter = (delay: number) => {
    if (reducedMotion()) return;
    [...views.values()].forEach((v, i) => {
      v.size = 0;
      anim.tween({ dur: 420, delay: delay + i * 55, ease: ease.outBack, update: (t) => (v.size = Math.max(0, t)) });
    });
  };

  return {
    reset,
    enter,
    play,
    samples,
    setVisible,
    fastForward: () => anim.finishAll(),
    blocked,
    update,
    dispose() {
      for (const v of [...views.values()]) removeView(v);
      geo.dispose();
    },
  };
}
