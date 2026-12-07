import { PAR_BANDS, type Weekday } from './day';
import { serializeState, type Puzzle } from './puzzle';
import { applyMove } from './rules/move';
import { solve } from './rules/solver';
import { DIRS, type Blob, type Cell, type Color, type Dir, type State } from './rules/types';
import { createRng, type Rng } from './rng';

type Recipe = { size: number; sockets: [number, number]; secondaryChance: number; decoys: [number, number]; stones: [number, number] };

const RECIPES: Record<Weekday, Recipe> = {
  0: { size: 6, sockets: [3, 3], secondaryChance: 0.75, decoys: [1, 1], stones: [5, 7] },
  1: { size: 6, sockets: [3, 4], secondaryChance: 0.8, decoys: [1, 2], stones: [5, 7] },
  2: { size: 6, sockets: [4, 4], secondaryChance: 0.8, decoys: [1, 2], stones: [6, 8] },
  3: { size: 7, sockets: [4, 4], secondaryChance: 0.8, decoys: [2, 2], stones: [7, 9] },
  4: { size: 7, sockets: [4, 5], secondaryChance: 0.85, decoys: [2, 2], stones: [7, 9] },
  5: { size: 7, sockets: [4, 5], secondaryChance: 0.85, decoys: [2, 3], stones: [8, 10] },
  6: { size: 7, sockets: [5, 5], secondaryChance: 0.9, decoys: [2, 3], stones: [8, 10] },
};

const PRIMARIES: readonly Color[] = ['R', 'Y', 'B'];
const SECONDARIES: Record<'O' | 'G' | 'P', [Color, Color]> = { O: ['R', 'Y'], G: ['Y', 'B'], P: ['R', 'B'] };

function shuffle<T>(rng: Rng, xs: T[]): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const a = xs[i];
    const b = xs[j];
    if (a === undefined || b === undefined) continue;
    xs[i] = b;
    xs[j] = a;
  }
  return xs;
}

function randomBoard(rng: Rng, r: Recipe): State {
  const n = r.size;
  const socketColors: Color[] = [];
  const blobColors: Color[] = [];
  const sockets = rng.int(r.sockets[0], r.sockets[1]);
  for (let i = 0; i < sockets; i++) {
    if (rng.next() < r.secondaryChance) {
      const sec = rng.pick(['O', 'G', 'P'] as const);
      socketColors.push(sec);
      blobColors.push(...SECONDARIES[sec]);
    } else {
      const p = rng.pick(PRIMARIES);
      socketColors.push(p);
      blobColors.push(p);
    }
  }
  const decoys = rng.int(r.decoys[0], r.decoys[1]);
  for (let i = 0; i < decoys; i++) blobColors.push(rng.pick(PRIMARIES));
  const stones = rng.int(r.stones[0], r.stones[1]);

  const slots = shuffle(rng, Array.from({ length: n * n }, (_, i) => i));
  const cells: Cell[] = Array.from({ length: n * n }, () => ({ kind: 'floor' }));
  const blobs: Blob[] = [];
  let k = 0;
  const take = () => {
    const i = slots[k++];
    if (i === undefined) throw new Error('board too small');
    return i;
  };
  for (const color of socketColors) cells[take()] = { kind: 'socket', color, filled: false };
  for (let i = 0; i < stones; i++) cells[take()] = { kind: 'stone' };
  blobColors.forEach((color, j) => {
    const i = take();
    blobs.push({ id: j + 1, color, x: i % n, y: Math.floor(i / n) });
  });
  return { w: n, h: n, cells, blobs };
}

function mergesIn(s: State, sol: readonly Dir[]): number {
  let st = s;
  let n = 0;
  for (const d of sol) {
    const r = applyMove(st, d);
    n += r.events.filter((e) => e.t === 'merge').length;
    st = r.state;
  }
  return n;
}

/** Opening swipes after which the puzzle can no longer be solved within par + 3: the traps a player walks into. */
export function openingTraps(s: State, par: number): number {
  let traps = 0;
  for (const d of DIRS) {
    const r = applyMove(s, d);
    if (r.changed && !solve(r.state, par + 3, 250_000)) traps++;
  }
  return traps;
}

function mudWithin(s: State, depth: number): boolean {
  if (s.blobs.some((b) => b.color === 'M')) return true;
  if (depth === 0) return false;
  return DIRS.some((d) => {
    const r = applyMove(s, d);
    return r.changed && mudWithin(r.state, depth - 1);
  });
}

export type GenStats = { tries: number };

/** Deterministic: the same (seed, weekday) always yields the same puzzle or null. */
export function generate(seed: number, weekday: Weekday, maxTries = 3000, stats?: GenStats): Puzzle | null {
  const rng = createRng(seed);
  const recipe = RECIPES[weekday];
  const [lo, hi] = PAR_BANDS[weekday];
  for (let t = 0; t < maxTries; t++) {
    if (stats) stats.tries++;
    const s = randomBoard(rng, recipe);
    const sol = solve(s, hi, 900_000);
    if (!sol || sol.length < lo) continue;
    if (new Set(sol).size < 3) continue;
    if (mergesIn(s, sol) < 2) continue;
    if (!mudWithin(s, 2)) continue;
    if (openingTraps(s, sol.length) < 2) continue;
    return { id: `s${seed}t${t}`, w: s.w, h: s.h, rows: serializeState(s), par: sol.length, solution: sol };
  }
  return null;
}
