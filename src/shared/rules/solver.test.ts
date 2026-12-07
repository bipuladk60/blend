import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { applyMove, isSolved } from './move';
import { parsePuzzle } from '../puzzle';
import { puzzleForDay } from '../vault';
import { analyse, reachability, solve } from './solver';
import { board } from './test-board';
import { DIRS, type Dir, type State } from './types';

const run = (s: State, dirs: Dir[]) => dirs.reduce((acc, d) => applyMove(acc, d).state, s);

/** Is there any solution of exactly `depth` moves or fewer? (brute force, tiny boards only) */
function solvableWithin(s: State, depth: number): boolean {
  if (isSolved(s)) return true;
  if (depth === 0) return false;
  return DIRS.some((d) => {
    const r = applyMove(s, d);
    return r.changed && solvableWithin(r.state, depth - 1);
  });
}

describe('solve', () => {
  test('one move', () => {
    expect(solve(board(['R.r']), 10)).toEqual(['right']);
  });

  test('already-solved boards need no moves', () => {
    expect(solve(board(['*.']), 10)).toEqual([]);
  });

  test('finds a two-move solution', () => {
    // R must go down then right to reach r.
    const sol = solve(board(['R#.', '..r']), 10);
    expect(sol).toEqual(['down', 'right']);
  });

  test('returns null when unsolvable', () => {
    expect(solve(board(['r#R']), 10)).toBeNull();
  });

  test('solutions are valid and shortest (property)', () => {
    const glyph = fc.constantFrom('.', '.', '.', '#', 'R', 'Y', 'B', 'r', 'y', 'b', 'o', 'g', 'p');
    const boards = fc
      .tuple(fc.integer({ min: 2, max: 4 }), fc.integer({ min: 2, max: 4 }))
      .chain(([w, h]) => fc.array(fc.array(glyph, { minLength: w, maxLength: w }).map((r) => r.join('')), { minLength: h, maxLength: h }));
    fc.assert(
      fc.property(boards, (rows) => {
        const s = board(rows);
        const sol = solve(s, 6, 50_000);
        if (sol === null) return;
        expect(isSolved(run(s, sol))).toBe(true);
        if (sol.length > 0) expect(solvableWithin(s, sol.length - 1)).toBe(false);
      }),
      { numRuns: 300 },
    );
  });
});

describe('reachability', () => {
  test('a board with a path to every ring is winnable', () => {
    expect(reachability(board(['R..r']), 10_000)).toBe('winnable');
  });

  test('a board whose only paint is mud can never be won', () => {
    expect(reachability(board(['M..r', '....']), 10_000)).toBe('stuck');
  });

  test('a ring whose colour can no longer be made is stuck', () => {
    // Only a blue drop is left for a red ring.
    expect(reachability(board(['B...', '...r']), 10_000)).toBe('stuck');
  });

  test('running out of search budget is "unknown", never "stuck"', () => {
    expect(reachability(board(['R.Y.B.', '......', '.B.Y.R', 'o.g.p.']), 1)).toBe('unknown');
  });
});

describe('analyse', () => {
  test('next is the first swipe of a shortest solution from the current board', () => {
    const start = parsePuzzle(puzzleForDay(2));
    const a = analyse(start, 2_000_000);
    expect(a.verdict).toBe('winnable');
    if (!a.next) throw new Error('no next move');
    const after = applyMove(start, a.next).state;
    expect(solve(after, puzzleForDay(2).par - 1, 2_000_000)?.length).toBe(puzzleForDay(2).par - 1);
  });

  test('a stuck board has no next swipe', () => {
    expect(analyse(board(['M..r', '....']), 10_000)).toEqual({ verdict: 'stuck', next: null });
  });

  test('a solved board needs no swipe', () => {
    expect(analyse(board(['*..']), 10).next).toBeNull();
  });
});
