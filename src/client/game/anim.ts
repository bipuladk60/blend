/** A tiny tween runner driven by the render loop. `finishAll` jumps every running tween to its end. */
export type Ease = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  inQuad: (t: number) => t * t,
  outBack: (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
  /** Damped spring from 0 to 1 with overshoot; `bounce` 0..1. */
  spring:
    (bounce = 0.35) =>
    (t: number) =>
      1 - Math.exp(-6 * t) * Math.cos(t * Math.PI * (2 + bounce * 6)) * (1 - t * 0.2),
  /** Wobble that starts at 1 and settles to 0, for squash amounts. */
  wobble: (t: number) => Math.exp(-5 * t) * Math.cos(t * Math.PI * 5),
} satisfies Record<string, Ease | ((b?: number) => Ease)>;

type Tween = { elapsed: number; dur: number; delay: number; ease: Ease; update(v: number): void; done: (() => void) | undefined };

export type Animator = {
  tween(opts: { dur: number; delay?: number; ease?: Ease; update(v: number): void; done?: (() => void) | undefined }): void;
  wait(ms: number): Promise<void>;
  tick(dtMs: number): void;
  finishAll(): void;
  timeScale: number;
  readonly busy: boolean;
};

export function createAnimator(): Animator {
  let tweens: Tween[] = [];
  const a: Animator = {
    timeScale: 1,
    tween(o) {
      tweens.push({ elapsed: 0, dur: Math.max(1, o.dur), delay: o.delay ?? 0, ease: o.ease ?? ease.outCubic, update: o.update, done: o.done });
    },
    wait(ms) {
      return new Promise((res) => a.tween({ dur: ms, update: () => {}, done: res }));
    },
    tick(dtMs) {
      const dt = dtMs * a.timeScale;
      const running = tweens;
      tweens = [];
      const keep: Tween[] = [];
      for (const t of running) {
        t.elapsed += dt;
        const local = t.elapsed - t.delay;
        if (local < 0) {
          keep.push(t);
          continue;
        }
        const p = Math.min(1, local / t.dur);
        t.update(t.ease(p));
        if (p >= 1) t.done?.();
        else keep.push(t);
      }
      tweens = keep.concat(tweens);
    },
    finishAll() {
      for (let guard = 0; guard < 8 && tweens.length; guard++) {
        const running = tweens;
        tweens = [];
        for (const t of running) {
          t.update(t.ease(1));
          t.done?.();
        }
      }
    },
    get busy() {
      return tweens.length > 0;
    },
  };
  return a;
}
