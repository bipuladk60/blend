import { expect, test } from 'vitest';
import { parsePuzzle } from '../../../shared/puzzle';
import { applyMove } from '../../../shared/rules/move';
import { reachability } from '../../../shared/rules/solver';
import { DIRS } from '../../../shared/rules/types';
import { puzzleForDay } from '../../../shared/vault';
import { answer } from './protocol';

test('the worker gives the same verdict as the solver and echoes the request id', () => {
  for (const day of [2, 6]) {
    const s = parsePuzzle(puzzleForDay(day));
    for (const d of DIRS) {
      const next = applyMove(s, d).state;
      expect(answer({ id: 7, state: next, maxNodes: 150_000 })).toEqual({ id: 7, verdict: reachability(next, 150_000) });
    }
  }
});
