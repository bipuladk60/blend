import type { Color, TraceEvent } from '../../shared/rules/types';

/** One blob's part in a move: where it slides, then whether it merges into another blob or drops into a socket. */
export type Part = {
  id: number;
  from: [number, number] | null;
  to: [number, number] | null;
  merge: { into: number; color: Color; at: [number, number]; thenDrop: boolean } | null;
  drop: { at: [number, number]; color: Color } | null;
  /** ms from move start until the blob reaches the end of its slide. */
  arrive: number;
  /** ms when the merge or drop starts. */
  start: number;
};

export const slideMs = (cells: number) => Math.min(380, 90 + 52 * cells);
export const MERGE_MS = 170;

/** Turn an ordered trace into timed parts. Pure so it can be tested. */
export function choreograph(events: readonly TraceEvent[]): Part[] {
  const parts = new Map<number, Part>();
  const part = (id: number): Part => {
    let p = parts.get(id);
    if (!p) {
      p = { id, from: null, to: null, merge: null, drop: null, arrive: 0, start: 0 };
      parts.set(id, p);
    }
    return p;
  };
  let lastMergeInto: number | null = null;
  for (const e of events) {
    if (e.t === 'slide') {
      const p = part(e.id);
      p.from = e.from;
      p.to = e.to;
      p.arrive = slideMs(Math.abs(e.to[0] - e.from[0]) + Math.abs(e.to[1] - e.from[1]));
      lastMergeInto = null;
    } else if (e.t === 'merge') {
      const p = part(e.from);
      p.merge = { into: e.into, color: e.color, at: e.at, thenDrop: false };
      lastMergeInto = e.into;
    } else {
      if (lastMergeInto === e.id) {
        // A merge produced the socket's color: the target drops after the merge.
        for (const p of parts.values()) if (p.merge?.into === e.id && p.merge.color === e.color) p.merge.thenDrop = true;
      } else part(e.id).drop = { at: e.at, color: e.color };
      lastMergeInto = null;
    }
  }
  // Merges wait for both blobs to arrive; successive merges into one target queue up.
  const readyAt = new Map<number, number>();
  for (const p of parts.values()) readyAt.set(p.id, p.arrive);
  for (const p of parts.values()) {
    if (p.merge) {
      const target = readyAt.get(p.merge.into) ?? 0;
      p.start = Math.max(p.arrive, target);
      readyAt.set(p.merge.into, p.start + MERGE_MS);
    } else p.start = p.arrive;
  }
  return [...parts.values()];
}

export function totalMs(parts: readonly Part[]): number {
  return parts.reduce((m, p) => Math.max(m, p.start + (p.merge ? MERGE_MS + (p.merge.thenDrop ? 420 : 0) : p.drop ? 420 : 260)), 0);
}
