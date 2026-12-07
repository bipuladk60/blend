export const EPOCH_UTC = Date.UTC(2026, 11, 7); // Blend #1 = Monday 2026-12-07
const DAY_MS = 86_400_000;

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Monday

export function dayNumber(nowMs: number): number {
  return Math.floor((nowMs - EPOCH_UTC) / DAY_MS) + 1;
}

export function weekdayOf(day: number): Weekday {
  const w = (((day - 1) % 7) + 7) % 7;
  if (w === 0 || w === 1 || w === 2 || w === 3 || w === 4 || w === 5 || w === 6) return w;
  return 0;
}

export function msUntilNextDay(nowMs: number): number {
  return DAY_MS - ((((nowMs - EPOCH_UTC) % DAY_MS) + DAY_MS) % DAY_MS);
}

export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;

export const PAR_BANDS: Record<Weekday, [number, number]> = {
  0: [4, 5],
  1: [5, 6],
  2: [6, 7],
  3: [7, 8],
  4: [8, 9],
  5: [9, 11],
  6: [10, 13],
};
