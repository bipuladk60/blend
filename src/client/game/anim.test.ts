import { expect, test } from 'vitest';
import { createAnimator, ease } from './anim';

test('tweens progress with ticks and respect delay', () => {
  const a = createAnimator();
  const seen: number[] = [];
  a.tween({ dur: 100, delay: 50, ease: ease.linear, update: (v) => seen.push(v) });
  a.tick(50);
  expect(seen).toEqual([0]);
  a.tick(50);
  expect(seen.at(-1)).toBeCloseTo(0.5);
  a.tick(100);
  expect(seen.at(-1)).toBe(1);
  expect(a.busy).toBe(false);
});

test('finishAll completes chained tweens', () => {
  const a = createAnimator();
  let last = 0;
  a.tween({ dur: 100, update: () => {}, done: () => a.tween({ dur: 100, update: (v) => (last = v) }) });
  a.finishAll();
  expect(last).toBe(1);
  expect(a.busy).toBe(false);
});

test('springs settle at 1 and wobble settles at ~0', () => {
  expect(ease.spring()(1)).toBeCloseTo(1, 1);
  expect(Math.abs(ease.wobble(1))).toBeLessThan(0.01);
});
