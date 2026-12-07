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

/** Optimal swipes per weekday. Every day is hard; the week still ramps from a 10-swipe Monday to an 18-swipe Sunday. */
export const PAR_BANDS: Record<Weekday, [number, number]> = {
  0: [10, 11],
  1: [11, 12],
  2: [12, 13],
  3: [13, 14],
  4: [14, 15],
  5: [15, 17],
  6: [16, 18],
};
