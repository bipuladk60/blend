/** A small Web Audio synth: soft, tactile, quiet by default. Nothing plays before a user gesture. */
export type Sound = 'slide' | 'impact' | 'merge' | 'drop' | 'blocked' | 'finale' | 'tap';

export type Audio = {
  unlock(): void;
  play(name: Sound, opts?: { pitch?: number; strength?: number; index?: number }): void;
  setMuted(m: boolean): void;
  readonly muted: boolean;
};

// Major pentatonic steps for rising socket chimes.
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];
const semis = (n: number) => Math.pow(2, n / 12);

export function createAudio(): Audio {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let muted = false;

  const ensure = (): { c: AudioContext; out: GainNode } | null => {
    if (!ctx) {
      const Ctor = window.AudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 4;
      master.connect(comp).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (!master) return null;
    if (ctx.state === 'suspended') void ctx.resume();
    return { c: ctx, out: master };
  };

  const tone = (c: AudioContext, out: AudioNode, type: OscillatorType, f0: number, f1: number, t0: number, dur: number, vol: number) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(out);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  };

  const hiss = (c: AudioContext, out: AudioNode, t0: number, dur: number, vol: number, freq: number, q: number, sweepTo?: number) => {
    if (!noise) return;
    const src = c.createBufferSource();
    src.buffer = noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(freq, t0);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  };

  return {
    unlock() {
      ensure();
    },
    play(name, opts = {}) {
      if (muted) return;
      const a = ensure();
      if (!a) return;
      const { c, out } = a;
      const t = c.currentTime + 0.005;
      const p = opts.pitch ?? 1;
      const s = Math.max(0.2, Math.min(1, opts.strength ?? 0.6));
      switch (name) {
        case 'slide':
          hiss(c, out, t, 0.16, 0.05, 900 * p, 0.8, 2400 * p);
          break;
        case 'impact':
          tone(c, out, 'sine', 210 * p, 70 * p, t, 0.14, 0.22 * s);
          hiss(c, out, t, 0.06, 0.05 * s, 1800, 1.2);
          break;
        case 'merge':
          tone(c, out, 'sine', 320 * p, 520 * p, t, 0.09, 0.16);
          tone(c, out, 'sine', 520 * p, 260 * p, t + 0.07, 0.18, 0.14);
          hiss(c, out, t, 0.2, 0.07, 600, 3, 1600);
          break;
        case 'drop': {
          const n = PENTA[Math.min(PENTA.length - 1, opts.index ?? 0)] ?? 0;
          tone(c, out, 'sine', 180, 90, t, 0.22, 0.2);
          tone(c, out, 'triangle', 660 * semis(n), 660 * semis(n), t + 0.05, 0.5, 0.11);
          tone(c, out, 'sine', 1320 * semis(n), 1320 * semis(n), t + 0.05, 0.35, 0.04);
          break;
        }
        case 'blocked':
          tone(c, out, 'sine', 140, 110, t, 0.09, 0.08);
          break;
        case 'tap':
          tone(c, out, 'sine', 880, 700, t, 0.05, 0.05);
          break;
        case 'finale':
          [0, 4, 7, 12, 16].forEach((n, i) => {
            tone(c, out, 'triangle', 523 * semis(n), 523 * semis(n), t + i * 0.07, 1.1 - i * 0.08, 0.09);
            tone(c, out, 'sine', 1046 * semis(n), 1046 * semis(n), t + i * 0.07, 0.6, 0.03);
          });
          hiss(c, out, t + 0.3, 0.9, 0.03, 5000, 0.7, 9000);
          break;
      }
    },
    setMuted(m) {
      muted = m;
      if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.55, ctx.currentTime, 0.03);
    },
    get muted() {
      return muted;
    },
  };
}
