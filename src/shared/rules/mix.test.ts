import { describe, expect, test } from 'vitest';
import { mix } from './mix';
import type { Color } from './types';

const ALL: Color[] = ['R', 'Y', 'B', 'O', 'G', 'P', 'M'];

describe('mix', () => {
  test.each([
    ['R', 'Y', 'O'],
    ['Y', 'B', 'G'],
    ['R', 'B', 'P'],
    ['R', 'R', 'R'],
    ['O', 'O', 'O'],
    ['O', 'R', 'M'],
    ['G', 'B', 'M'],
    ['M', 'R', 'M'],
    ['M', 'M', 'M'],
  ] as const)('%s + %s = %s', (a, b, out) => {
    expect(mix(a, b)).toBe(out);
  });

  test('is commutative for every pair', () => {
    for (const a of ALL) for (const b of ALL) expect(mix(a, b)).toBe(mix(b, a));
  });
});
