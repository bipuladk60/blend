import { applyMove } from './move';
import type { Action } from './replay';
import type { Color, State } from './types';

/** Colors in the order their sockets were filled, following undo/restart like replay does. */
export function fillOrder(start: State, actions: readonly Action[]): Color[] {
  const history: { state: State; fills: Color[] }[] = [];
  let state = start;
  let fills: Color[] = [];
  for (const a of actions) {
    if (a === 'undo') {
      const prev = history.pop();
      if (prev) ({ state, fills } = prev);
    } else if (a === 'restart') {
      history.length = 0;
      state = start;
      fills = [];
    } else if (a !== 'hint') {
      const r = applyMove(state, a);
      if (!r.changed) continue;
      history.push({ state, fills });
      state = r.state;
      fills = [...fills, ...r.events.flatMap((e) => (e.t === 'drop' ? [e.color] : []))];
    }
  }
  return fills;
}
