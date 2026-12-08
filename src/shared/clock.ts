/** No real race is faster than this per swipe: the shortest slide animation is 142 ms. Faster times are scripted. */
export const RACE_MIN_MS_PER_SWIPE = 120;

/** A race time as m:ss.t (tenths, rounded down). */
export function fmtClock(ms: number): string {
  const tenths = Math.floor(Math.max(0, ms) / 100);
  const m = Math.floor(tenths / 600);
  const s = Math.floor((tenths % 600) / 10);
  return `${m}:${String(s).padStart(2, '0')}.${tenths % 10}`;
}
