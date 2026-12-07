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

/**
 * Can every ring still be filled from here, with no limit on swipes?
 * 'stuck' only when the whole reachable state space was searched; hitting `maxNodes` gives 'unknown'.
 */
export function reachability(start: State, maxNodes: number): Reachability {
  if (isSolved(start)) return 'winnable';
  const queue: State[] = [start];
  const seen = new Set([stateKey(start)]);
  for (let head = 0; head < queue.length; head++) {
    const state = queue[head];
    if (!state) continue;
    for (const d of DIRS) {
      const r = applyMove(state, d);
      if (!r.changed) continue;
      if (r.solved) return 'winnable';
      const key = stateKey(r.state);
      if (seen.has(key)) continue;
      if (seen.size >= maxNodes) return 'unknown';
      seen.add(key);
      queue.push(r.state);
    }
  }
  return 'stuck';
}
