import { applyMove } from './move';
import type { Dir, State } from './types';

/** `hint`: the player asked for the next best swipe. It changes nothing on the board; it is counted. */
export type Action = Dir | 'undo' | 'restart' | 'hint';
export type ReplayResult = { ok: true; moves: number; solved: boolean; hints: number } | { ok: false; reason: string };

export const MAX_ACTIONS = 500;
const VALID = new Set<string>(['up', 'down', 'left', 'right', 'undo', 'restart', 'hint']);

function isDir(a: Action): a is Dir {
  return a !== 'undo' && a !== 'restart' && a !== 'hint';
}

/** Replays a client action log. Every changing swipe counts; undo and restart never refund. */
export function replay(start: State, actions: readonly Action[]): ReplayResult {
  if (actions.length > MAX_ACTIONS) return { ok: false, reason: 'too many actions' };
  const history: State[] = [];
  let state = start;
  let moves = 0;
  let solved = false;
  let hints = 0;

  for (const a of actions) {
    if (typeof a !== 'string' || !VALID.has(a)) return { ok: false, reason: 'unknown action' };
    if (solved) return { ok: false, reason: 'actions after solve' };
    if (a === 'hint') {
      hints++;
    } else if (a === 'undo') {
      state = history.pop() ?? state;
    } else if (a === 'restart') {
      history.length = 0;
      state = start;
    } else if (isDir(a)) {
      const r = applyMove(state, a);
      if (!r.changed) continue;
      history.push(state);
      state = r.state;
      moves++;
      solved = r.solved;
    }
  }
  return { ok: true, moves, solved, hints };
}
