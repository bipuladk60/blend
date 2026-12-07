import { describe, expect, test } from 'vitest';
import { replay } from './replay';
import { board } from './test-board';

const twoMove = () => board(['R#.', '..r']);

describe('replay', () => {
  test('counts a solving move', () => {
    expect(replay(board(['R.r']), ['right'])).toEqual({ ok: true, moves: 1, solved: true, hints: 0 });
  });

  test('no-op moves are not counted', () => {
    expect(replay(board(['R.r']), ['left', 'right'])).toEqual({ ok: true, moves: 1, solved: true, hints: 0 });
  });

  test('undo restores the board but never refunds the move', () => {
    expect(replay(twoMove(), ['down', 'undo', 'down', 'right'])).toEqual({ ok: true, moves: 3, solved: true, hints: 0 });
  });

  test('restart resets the board and keeps the count', () => {
    expect(replay(twoMove(), ['down', 'restart', 'down', 'right'])).toEqual({ ok: true, moves: 3, solved: true, hints: 0 });
  });

  test('undo at the start is a harmless no-op', () => {
    expect(replay(board(['R.r']), ['undo', 'right'])).toEqual({ ok: true, moves: 1, solved: true, hints: 0 });
  });

  test('reports unsolved logs', () => {
    expect(replay(twoMove(), ['down'])).toEqual({ ok: true, moves: 1, solved: false, hints: 0 });
  });

  test('rejects unknown actions', () => {
    const r = replay(board(['R.r']), ['right', 'jump' as never]);
    expect(r.ok).toBe(false);
  });

  test('rejects logs longer than 500 actions', () => {
    const r = replay(board(['R.r']), Array.from({ length: 501 }, () => 'left' as const));
    expect(r.ok).toBe(false);
  });

  test('rejects actions after the board is solved', () => {
    const r = replay(board(['R.r', '...']), ['right', 'down']);
    expect(r.ok).toBe(false);
  });

  test('hints are counted and change nothing on the board', () => {
    expect(replay(twoMove(), ['hint', 'down', 'hint', 'right'])).toEqual({ ok: true, moves: 2, solved: true, hints: 2 });
  });
});
