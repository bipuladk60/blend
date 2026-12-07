export type Tier = 'high' | 'mid' | 'low';

export type TierCaps = { maxTextureSize: number; isMobile: boolean; benchFrameMs: number };

export function pickTier(c: TierCaps): Tier {
  if (c.benchFrameMs > 24) return 'low';
  // 18 ms, not 16: a 60 Hz display measures 16.6-16.7 ms even when the GPU has headroom.
  if (c.benchFrameMs > 18 || c.maxTextureSize < 8192) return 'mid';
  return 'high';
}

/** Frames the boot benchmark needs after its warm-up frames; fewer within the time limit means the device is too slow. */
export const BENCH_MIN_FRAMES = 30;

/** Pick the boot tier from benchmark frame times (warm-up frames already dropped). */
export function tierFromBench(frameMs: readonly number[], caps: Omit<TierCaps, 'benchFrameMs'>): Tier {
  if (frameMs.length < BENCH_MIN_FRAMES) return 'low';
  const sorted = [...frameMs].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? Infinity;
  return pickTier({ ...caps, benchFrameMs: median });
}

const ORDER: Tier[] = ['high', 'mid', 'low'];
export const DOWNGRADE_WINDOW = 120;

export function shouldDowngrade(frameMs: readonly number[], tier: Tier): Tier | null {
  if (frameMs.length < DOWNGRADE_WINDOW) return null;
  const recent = frameMs.slice(-DOWNGRADE_WINDOW);
  const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
  if (avg <= 20) return null;
  return ORDER[ORDER.indexOf(tier) + 1] ?? null;
}

export type TierSettings = { pixelRatio: number; liquidScale: number; bloom: boolean; antialias: boolean; particles: number; shadows: boolean };

export function tierSettings(t: Tier, dpr: number): TierSettings {
  switch (t) {
    case 'high':
      return { pixelRatio: Math.min(dpr, 1.6), liquidScale: 0.75, bloom: true, antialias: true, particles: 256, shadows: true };
    case 'mid':
      return { pixelRatio: Math.min(dpr, 1.15), liquidScale: 0.5, bloom: true, antialias: true, particles: 128, shadows: true };
    case 'low':
      return { pixelRatio: 1, liquidScale: 0, bloom: false, antialias: false, particles: 48, shadows: false };
  }
}
