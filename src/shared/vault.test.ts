import { describe, expect, test } from 'vitest';
import { PAR_BANDS, weekdayOf } from './day';
import { parsePuzzle } from './puzzle';
import { solve } from './rules/solver';
import { puzzleForDay, VAULT, WARMUP } from './vault';

describe('vault', () => {
  test('has at least 45 days', () => {
    expect(VAULT.length).toBeGreaterThanOrEqual(45);
  });

  test.each(VAULT.map((p, i) => [i + 1, p] as const))('day %i is solvable in exactly par, within its band', (day, p) => {
    const s = parsePuzzle(p);
    const sol = solve(s, p.par, 2_000_000);
    expect(sol?.length).toBe(p.par);
    const [lo, hi] = PAR_BANDS[weekdayOf(day)];
    expect(p.par).toBeGreaterThanOrEqual(lo);
    expect(p.par).toBeLessThanOrEqual(hi);
    for (const b of s.blobs) {
      const c = s.cells[b.y * s.w + b.x];
      expect(c?.kind).toBe('floor');
    }
  });

  test('warm-up is par 2', () => {
    expect(WARMUP.par).toBe(2);
    expect(solve(parsePuzzle(WARMUP), 2)?.length).toBe(2);
  });

  test('days past the vault wrap around', () => {
    expect(puzzleForDay(VAULT.length + 1)).toEqual(VAULT[0]);
  });
});
