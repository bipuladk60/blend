import { describe, expect, test } from 'vitest';
import { dayNumber, msUntilNextDay, weekdayOf } from './day';

describe('day', () => {
  test('Blend #1 is 2026-12-07 UTC', () => {
    expect(dayNumber(Date.UTC(2026, 11, 7, 0, 0))).toBe(1);
    expect(dayNumber(Date.UTC(2026, 11, 7, 23, 59))).toBe(1);
    expect(dayNumber(Date.UTC(2026, 11, 8))).toBe(2);
  });
  test('Dec 7 2026 is a Monday (0)', () => {
    expect(weekdayOf(1)).toBe(0);
    expect(weekdayOf(7)).toBe(6);
    expect(weekdayOf(8)).toBe(0);
  });
  test('ms until next UTC midnight', () => {
    expect(msUntilNextDay(Date.UTC(2026, 11, 7, 23, 0))).toBe(3_600_000);
  });
});
