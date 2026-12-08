import { describe, expect, test } from 'vitest';
import { PAR_BANDS, weekdayOf } from './day';
import { parsePuzzle } from './puzzle';
import { applyMove, isSolved } from './rules/move';
import { solve } from './rules/solver';
import { LESSON_MUD, LESSONS, WARMUP } from './lessons';
import { puzzleForDay, VAULT } from './vault';
import { analyse } from './rules/solver';
import { DIRS } from './rules/types';

describe('vault', () => {
  test('has at least 45 days', () => {
    expect(VAULT.length).toBeGreaterThanOrEqual(45);
  });

  test.each(VAULT.map((p, i) => [i + 1, p] as const))('day %i: the stored solution solves it, within its band, and it is hard', (day, p) => {
    const s = parsePuzzle(p);
    let st = s;
    let merges = 0;
    for (const d of p.solution) {
      const r = applyMove(st, d);
      merges += r.events.filter((e) => e.t === 'merge').length;
      st = r.state;
    }
    expect(isSolved(st)).toBe(true);
    expect(p.solution.length).toBe(p.par);
    const [lo, hi] = PAR_BANDS[weekdayOf(day)];
    expect(p.par).toBeGreaterThanOrEqual(lo);
    expect(p.par).toBeLessThanOrEqual(hi);
    expect(s.cells.filter((c) => c.kind === 'socket').length).toBeGreaterThanOrEqual(3);
    expect(merges).toBeGreaterThanOrEqual(2);
    expect(Math.min(s.w, s.h)).toBeGreaterThanOrEqual(6);
    for (const b of s.blobs) {
      const c = s.cells[b.y * s.w + b.x];
      expect(c?.kind).toBe('floor');
    }
  });

  test('par is optimal for the first week (no shorter solution exists)', () => {
    for (let day = 1; day <= 7; day++) {
      const p = puzzleForDay(day);
      expect(solve(parsePuzzle(p), p.par - 1, 3_000_000)).toBeNull();
    }
  }, 120_000);

  test('warm-up is par 2', () => {
    expect(WARMUP.par).toBe(2);
    expect(solve(parsePuzzle(WARMUP), 2)?.length).toBe(2);
  });

  test('days past the vault wrap around', () => {
    expect(puzzleForDay(VAULT.length + 1)).toEqual(VAULT[0]);
  });

  test.each(LESSONS.map((p) => [p.id, p] as const))('lesson %s: stored solution is a shortest one', (_id, p) => {
    const s = parsePuzzle(p);
    let st = s;
    for (const d of p.solution) st = applyMove(st, d).state;
    expect(isSolved(st)).toBe(true);
    expect(p.solution.length).toBe(p.par);
    if (p.par > 1) expect(solve(s, p.par - 1, 1_000_000)).toBeNull();
  });

  test('the tutorial ramps up: par never drops, and the last two lessons have dead-end openings', () => {
    const pars = LESSONS.map((p) => p.par);
    expect([...pars].sort((a, b) => a - b)).toEqual(pars);
    for (const p of LESSONS.slice(-2)) {
      const s = parsePuzzle(p);
      const dead = DIRS.filter((d) => {
        const r = applyMove(s, d);
        return r.changed && analyse(r.state, 500_000).verdict === 'stuck';
      });
      expect(dead.length).toBeGreaterThanOrEqual(2);
    }
  });

  test('the mud lesson: a wrong opening makes mud, and every mud opening is a dead end', () => {
    const s = parsePuzzle(LESSON_MUD);
    const mudOpenings = DIRS.map((d) => applyMove(s, d)).filter((r) => r.state.blobs.some((b) => b.color === 'M'));
    expect(mudOpenings.length).toBeGreaterThanOrEqual(1);
    for (const r of mudOpenings) expect(analyse(r.state, 500_000).verdict).toBe('stuck');
  });
});
