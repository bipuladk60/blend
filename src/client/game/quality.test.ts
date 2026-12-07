import { expect, test } from 'vitest';
import { pickTier, shouldDowngrade } from './quality';

test('tier from capabilities and warm-up benchmark', () => {
  expect(pickTier({ maxTextureSize: 16384, isMobile: false, benchFrameMs: 8 })).toBe('high');
  expect(pickTier({ maxTextureSize: 8192, isMobile: true, benchFrameMs: 12 })).toBe('high');
  expect(pickTier({ maxTextureSize: 8192, isMobile: true, benchFrameMs: 19 })).toBe('mid');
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
