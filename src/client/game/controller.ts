import { applyMove } from '../../shared/rules/move';
import type { Action } from '../../shared/rules/replay';
import type { Dir, State, TraceEvent } from '../../shared/rules/types';

/** The renderer only animates what the rules decided. */
export type BlobRenderer = {
  reset(s: State, animated?: boolean): void;
  play(events: TraceEvent[], next: State): Promise<void>;
  fastForward(): void;
  blocked?(d: Dir): void;
};

export type ControllerHooks = {
  onSolved(actions: Action[], moves: number): void;
  onChange(moves: number): void;
  onEvents?(events: TraceEvent[], next: State): void;
};

export type Controller = {
  swipe(d: Dir): void;
  undo(): void;
  /** Record that the player asked for a hint (counted on the result; the board does not change). */
  noteHint(): void;
  restart(): void;
  readonly moves: number;
  readonly actions: Action[];
  readonly state: State;
  readonly solved: boolean;
  /** True when there is a previous board to rewind to (false at the start and right after a restart). */
  readonly canUndo: boolean;
};

export function createController(start: State, r: BlobRenderer, hooks: ControllerHooks): Controller {
  let state = start;
  let history: State[] = [];
  const actions: Action[] = [];
  let moves = 0;
  let busy = false;
  let solved = false;
  let queued: Action | null = null;

  const runNext = () => {
    const next = queued;
    queued = null;
    if (next) perform(next);
  };

  const perform = (a: Action) => {
    if (solved) return;
    if (busy) {
      queued = a;
      r.fastForward();
      return;
    }
    if (a === 'hint') {
      actions.push('hint');
      return;
    }
    if (a === 'undo') {
      const prev = history.pop();
      if (!prev) return;
      actions.push('undo');
      state = prev;
      r.reset(state, true);
      hooks.onChange(moves);
      return;
    }
    if (a === 'restart') {
      if (history.length === 0) return;
      actions.push('restart');
      history = [];
      state = start;
      r.reset(state, true);
      hooks.onChange(moves);
      return;
    }
    const res = applyMove(state, a);
    if (!res.changed) {
      r.blocked?.(a);
      return;
    }
    history.push(state);
    state = res.state;
    actions.push(a);
    moves++;
    solved = res.solved;
    hooks.onChange(moves);
    hooks.onEvents?.(res.events, res.state);
    busy = true;
    void r.play(res.events, res.state).then(() => {
      busy = false;
      if (solved) {
        queued = null;
        hooks.onSolved([...actions], moves);
      } else runNext();
    });
  };

  return {
    swipe: (d) => perform(d),
    undo: () => perform('undo'),
    noteHint: () => {
      if (!solved) actions.push('hint');
    },
    restart: () => perform('restart'),
    get moves() {
      return moves;
    },
    get actions() {
      return actions;
    },
    get state() {
      return state;
    },
    get canUndo() {
      return history.length > 0;
    },
    get solved() {
      return solved;
    },
  };
}
