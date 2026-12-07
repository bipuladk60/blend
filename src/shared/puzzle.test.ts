import { describe, expect, test } from 'vitest';
import { parsePuzzle, serializeState } from './puzzle';
import { board } from './rules/test-board';

describe('puzzle format', () => {
  test('round-trips rows', () => {
    const rows = ['R.#r', '.Yo.', 'B..g', '*..p'];
    const s = parsePuzzle({ id: 't', w: 4, h: 4, rows, par: 1, solution: ['right'] });
    expect(serializeState(s)).toEqual(rows);
  });

  test('matches the test helper', () => {
    const rows = ['R.#r', '.Yo.'];
    expect(parsePuzzle({ id: 't', w: 4, h: 2, rows, par: 1, solution: [] })).toEqual(board(rows));
  });

  test('rejects rows of the wrong width', () => {
    expect(() => parsePuzzle({ id: 't', w: 3, h: 1, rows: ['R.'], par: 1, solution: [] })).toThrow();
  });
});
