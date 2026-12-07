import { describe, expect, test, vi } from 'vitest';
import { parseRows } from '../../shared/puzzle';
import type { State, TraceEvent } from '../../shared/rules/types';
import { createController, type BlobRenderer } from './controller';

function fakeRenderer() {
  const pending: (() => void)[] = [];
  const r: BlobRenderer & { resets: State[]; plays: TraceEvent[][]; finish(): Promise<void>; ffs: number } = {
    resets: [],
    plays: [],
    ffs: 0,
    reset(s) {
      this.resets.push(s);
    },
    play(events) {
      this.plays.push(events);
      return new Promise<void>((res) => pending.push(res));
    },
    fastForward() {
      this.ffs++;
      pending.splice(0).forEach((f) => f());
    },
    async finish() {
      for (let i = 0; i < 20; i++) {
        pending.splice(0).forEach((f) => f());
        await new Promise((res) => setTimeout(res, 0));
      }
    },
  };
  return r;
}

const twoMove = () => parseRows(['R#.', '..r']);

describe('controller', () => {
  test('a no-op swipe records nothing', async () => {
    const r = fakeRenderer();
    const c = createController(twoMove(), r, { onSolved: vi.fn(), onChange: vi.fn() });
    c.swipe('up');
    await r.finish();
    expect(c.actions).toEqual([]);
    expect(c.moves).toBe(0);
    expect(r.plays).toEqual([]);
  });

  test('swipe then undo: two actions, one move, board restored', async () => {
    const r = fakeRenderer();
    const c = createController(twoMove(), r, { onSolved: vi.fn(), onChange: vi.fn() });
    c.swipe('down');
    await r.finish();
    c.undo();
    await r.finish();
    expect(c.actions).toEqual(['down', 'undo']);
    expect(c.moves).toBe(1);
    expect(r.resets.at(-1)).toEqual(twoMove());
  });

  test('input during an animation fast-forwards it and is queued', async () => {
    const r = fakeRenderer();
    const onSolved = vi.fn();
    const c = createController(twoMove(), r, { onSolved, onChange: vi.fn() });
    c.swipe('down');
    c.swipe('right');
    expect(r.ffs).toBe(1);
    await r.finish();
    expect(c.actions).toEqual(['down', 'right']);
    expect(onSolved).toHaveBeenCalledTimes(1);
    expect(onSolved).toHaveBeenCalledWith(['down', 'right'], 2);
  });

  test('only one input is queued', async () => {
    const r = fakeRenderer();
    const c = createController(parseRows(['R....', '.....', '....r']), r, { onSolved: vi.fn(), onChange: vi.fn() });
    c.swipe('right');
    c.swipe('down');
    c.swipe('left');
    await r.finish();
    expect(c.actions).toEqual(['right', 'left']);
  });

  test('input after solving is ignored', async () => {
    const r = fakeRenderer();
    const c = createController(parseRows(['R.r.']), r, { onSolved: vi.fn(), onChange: vi.fn() });
    c.swipe('right');
    await r.finish();
    c.swipe('left');
    c.undo();
    await r.finish();
    expect(c.actions).toEqual(['right']);
    expect(c.solved).toBe(true);
  });

  test('restart keeps the count and resets the board', async () => {
    const r = fakeRenderer();
    const onChange = vi.fn();
    const c = createController(twoMove(), r, { onSolved: vi.fn(), onChange });
    c.swipe('down');
    await r.finish();
    c.restart();
    expect(c.actions).toEqual(['down', 'restart']);
    expect(c.moves).toBe(1);
    expect(r.resets.at(-1)).toEqual(twoMove());
    expect(onChange).toHaveBeenLastCalledWith(1);
  });
});
