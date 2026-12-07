import { expect, test } from 'vitest';
import { BENCH_MIN_FRAMES, pickTier, shouldDowngrade, tierFromBench } from './quality';

test('tier from capabilities and warm-up benchmark', () => {
  expect(pickTier({ maxTextureSize: 16384, isMobile: false, benchFrameMs: 8 })).toBe('high');
  expect(pickTier({ maxTextureSize: 8192, isMobile: true, benchFrameMs: 12 })).toBe('high');
  expect(pickTier({ maxTextureSize: 8192, isMobile: true, benchFrameMs: 16.7 })).toBe('high');
  expect(pickTier({ maxTextureSize: 8192, isMobile: true, benchFrameMs: 18 })).toBe('high');
  expect(pickTier({ maxTextureSize: 8192, isMobile: true, benchFrameMs: 19 })).toBe('mid');
  expect(pickTier({ maxTextureSize: 8192, isMobile: true, benchFrameMs: 24 })).toBe('mid');
  expect(pickTier({ maxTextureSize: 4096, isMobile: true, benchFrameMs: 12 })).toBe('mid');
  expect(pickTier({ maxTextureSize: 8192, isMobile: true, benchFrameMs: 30 })).toBe('low');
});

test('downgrade when the recent average frame is slow', () => {
  expect(shouldDowngrade(Array(120).fill(25), 'high')).toBe('mid');
  expect(shouldDowngrade(Array(120).fill(25), 'mid')).toBe('low');
  expect(shouldDowngrade(Array(120).fill(25), 'low')).toBeNull();
  expect(shouldDowngrade(Array(120).fill(15), 'high')).toBeNull();
  expect(shouldDowngrade(Array(60).fill(40), 'high')).toBeNull(); // not enough samples yet
});

test('benchmark: a 60 Hz phone stays high, a slideshow phone goes low', () => {
  const caps = { maxTextureSize: 8192, isMobile: true };
  expect(tierFromBench(Array(40).fill(16.7), caps)).toBe('high');
  expect(tierFromBench(Array(40).fill(70), caps)).toBe('low');
  expect(tierFromBench(Array(40).fill(21), caps)).toBe('mid');
});

test('benchmark: too few frames counts as low, not as "no decision"', () => {
  const caps = { maxTextureSize: 8192, isMobile: true };
  expect(tierFromBench(Array(BENCH_MIN_FRAMES - 1).fill(8), caps)).toBe('low');
  expect(tierFromBench([], caps)).toBe('low');
});
