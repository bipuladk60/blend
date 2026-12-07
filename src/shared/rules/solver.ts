import { applyMove, isSolved } from './move';
import { DIRS, type Dir, type State } from './types';

/** Canonical key: blob ids are ignored, only colors, positions and filled sockets matter. */
export function stateKey(s: State): string {
  const blobs = s.blobs
    .map((b) => b.y * s.w + b.x)
    .map((i, k) => `${i}${s.blobs[k]?.color ?? ''}`)
    .sort()
    .join(',');
  let filled = '';
  for (const c of s.cells) if (c.kind === 'socket') filled += c.filled ? '1' : '0';
  return `${blobs}|${filled}`;
}

/** Breadth-first search for a shortest solution. Returns null if none within the limits. */
export function solve(start: State, maxDepth: number, maxNodes = 400_000): Dir[] | null {
  if (isSolved(start)) return [];
  type Node = { state: State; parent: number; dir: Dir | null; depth: number };
  const nodes: Node[] = [{ state: start, parent: -1, dir: null, depth: 0 }];
  const seen = new Set([stateKey(start)]);

  for (let head = 0; head < nodes.length; head++) {
    const node = nodes[head];
    if (!node || node.depth >= maxDepth) continue;
    for (const d of DIRS) {
      const r = applyMove(node.state, d);
      if (!r.changed) continue;
      const key = stateKey(r.state);
      if (seen.has(key)) continue;
      seen.add(key);
      nodes.push({ state: r.state, parent: head, dir: d, depth: node.depth + 1 });
      if (r.solved) {
        const path: Dir[] = [];
        for (let i = nodes.length - 1; i > 0; ) {
          const n = nodes[i];
          if (!n || n.dir === null) break;
          path.push(n.dir);
          i = n.parent;
        }
        return path.reverse();
      }
      if (nodes.length >= maxNodes) return null;
    }
  }
  return null;
}

export type Reachability = 'winnable' | 'stuck' | 'unknown';
export type Analysis = { verdict: Reachability; next: Dir | null };

/**
 * Can every ring still be filled from here, with no limit on swipes, and what is the first swipe of a
 * shortest way to do it? 'stuck' only when the whole reachable state space was searched; hitting
 * `maxNodes` gives 'unknown'. Breadth-first, so the first solved board found is a shortest one.
 */
export function analyse(start: State, maxNodes: number): Analysis {
  if (isSolved(start)) return { verdict: 'winnable', next: null };
  const queue: State[] = [start];
  // The first swipe that led to each queued board (null for the start).
  const first: (Dir | null)[] = [null];
  const seen = new Set([stateKey(start)]);
  for (let head = 0; head < queue.length; head++) {
    const state = queue[head];
    if (!state) continue;
    for (const d of DIRS) {
      const r = applyMove(state, d);
      if (!r.changed) continue;
      const via = first[head] ?? d;
      if (r.solved) return { verdict: 'winnable', next: via };
      const key = stateKey(r.state);
      if (seen.has(key)) continue;
      if (seen.size >= maxNodes) return { verdict: 'unknown', next: null };
      seen.add(key);
      queue.push(r.state);
      first.push(via);
    }
  }
  return { verdict: 'stuck', next: null };
}

export function reachability(start: State, maxNodes: number): Reachability {
  return analyse(start, maxNodes).verdict;
}
