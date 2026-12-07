import type { Color } from './types';

const PAIRS: Record<string, Color> = { RY: 'O', BY: 'G', BR: 'P' };

/** Painter's mixing: primaries make secondaries; anything beyond that is mud. */
export function mix(a: Color, b: Color): Color {
  if (a === b) return a;
  if (a === 'M' || b === 'M') return 'M';
  const key = [a, b].sort().join('');
  return PAIRS[key] ?? 'M';
}
