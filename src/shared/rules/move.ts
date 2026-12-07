import { mix } from './mix';
import type { Blob, Cell, Dir, MoveResult, State, TraceEvent } from './types';

const STEP: Record<Dir, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export function isSolved(s: State): boolean {
  let sockets = 0;
  for (const c of s.cells) {
    if (c.kind !== 'socket') continue;
    sockets++;
    if (!c.filled) return false;
  }
  return sockets > 0;
}

/** Distance from a blob to the edge it is moving toward; nearest blobs resolve first. */
function edgeDistance(b: Blob, d: Dir, s: State): number {
  switch (d) {
    case 'right':
      return s.w - 1 - b.x;
    case 'left':
      return b.x;
    case 'down':
      return s.h - 1 - b.y;
    case 'up':
      return b.y;
  }
}

export function applyMove(s: State, d: Dir): MoveResult {
  const [dx, dy] = STEP[d];
  const cells: Cell[] = s.cells.map((c) => ({ ...c }));
  const events: TraceEvent[] = [];
  const settled = new Map<number, Blob>(); // cell index -> settled blob
  const idx = (x: number, y: number) => y * s.w + x;

  const fillIfOwnSocket = (b: Blob): boolean => {
    const cell = cells[idx(b.x, b.y)];
    if (cell?.kind === 'socket' && !cell.filled && cell.color === b.color) {
      cell.filled = true;
      events.push({ t: 'drop', id: b.id, color: b.color, at: [b.x, b.y] });
      return true;
    }
    return false;
  };

  const order = [...s.blobs].sort((a, b) => edgeDistance(a, d, s) - edgeDistance(b, d, s));

  for (const original of order) {
    const b: Blob = { ...original };
    let x = b.x;
    let y = b.y;
    let mergedInto: Blob | null = null;

    for (;;) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) break;
      const next = cells[idx(nx, ny)];
      if (!next || next.kind === 'stone' || (next.kind === 'socket' && next.filled)) break;
      const other = settled.get(idx(nx, ny));
      if (other) {
        mergedInto = other;
        break;
      }
      x = nx;
      y = ny;
      // Passing over (or arriving on) its own empty socket catches the blob.
      const here = cells[idx(x, y)];
      if (here?.kind === 'socket' && !here.filled && here.color === b.color) break;
    }

    if (x !== b.x || y !== b.y) events.push({ t: 'slide', id: b.id, from: [b.x, b.y], to: [x, y] });
    b.x = x;
    b.y = y;

    if (mergedInto) {
      const target = mergedInto;
      target.color = mix(target.color, b.color);
      events.push({ t: 'merge', into: target.id, from: b.id, color: target.color, at: [target.x, target.y] });
      if (fillIfOwnSocket(target)) settled.delete(idx(target.x, target.y));
      continue;
    }

    if (fillIfOwnSocket(b)) continue;
    settled.set(idx(b.x, b.y), b);
  }

  if (events.length === 0) return { state: s, changed: false, events, solved: isSolved(s) };

  const blobs = [...settled.values()].sort((a, b) => a.id - b.id);
  const state: State = { w: s.w, h: s.h, cells, blobs };
  return { state, changed: true, events, solved: isSolved(state) };
}
