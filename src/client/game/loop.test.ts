import { describe, expect, it } from 'vitest';
import { needsRender } from './loop';

describe('needsRender', () => {
  const idle = { wasMoving: false, moving: false, dirty: 0, continuous: false };

  it('skips a frame when nothing moved and nothing is dirty', () => {
    expect(needsRender(idle)).toBe(false);
  });

  it('renders while something is moving', () => {
    expect(needsRender({ ...idle, moving: true })).toBe(true);
  });

  it('renders the frame on which the last tween ended, so the end state is drawn', () => {
    expect(needsRender({ ...idle, wasMoving: true })).toBe(true);
  });

  it('renders when dirty or continuous', () => {
    expect(needsRender({ ...idle, dirty: 1 })).toBe(true);
    expect(needsRender({ ...idle, continuous: true })).toBe(true);
  });
});
