import { expect, test } from 'vitest';
import { swipeDir } from './input';

test('swipe direction from drag deltas', () => {
  expect(swipeDir(40, 3, 24)).toBe('right');
  expect(swipeDir(-40, 10, 24)).toBe('left');
  expect(swipeDir(3, -40, 24)).toBe('up');
  expect(swipeDir(-5, 30, 24)).toBe('down');
  expect(swipeDir(10, 10, 24)).toBeNull();
  expect(swipeDir(30, 28, 24)).toBeNull(); // too diagonal to call
});
