import * as THREE from 'three';
import { WEEKDAY_NAMES, weekdayOf } from '../shared/day';
import { parsePuzzle, type Puzzle } from '../shared/puzzle';
import type { Action } from '../shared/rules/replay';
import type { StateResponse } from '../shared/api';
import { WARMUP } from '../shared/vault';
import { createAnimator } from './game/anim';
import { api } from './game/api';
import { buildBoard, type Board } from './game/board';
import { loadProps, type Props } from './game/props';
import { createMeshBlobs } from './game/blobs-mesh';
import { createLiquid, type Liquid } from './game/liquid';
import { createAudio } from './game/audio';
import { createFx } from './game/fx';
import { haptic } from './game/motion';
import { tierSettings } from './game/quality';
import { showResult } from './game/result';
import { fillOrder } from '../shared/rules/fills';
import { createController, type Controller } from './game/controller';
import { createHud } from './game/hud';
import { attachInput } from './game/input';
import { DOWNGRADE_WINDOW, pickTier, shouldDowngrade, type Tier } from './game/quality';
import { createStage } from './game/stage';

function must<T>(x: T | null, what: string): T {
  if (x === null) throw new Error(`missing ${what}`);
  return x;
}
const canvas = must(document.querySelector<HTMLCanvasElement>('#stage'), '#stage');
const hudRoot = must(document.querySelector<HTMLElement>('#hud'), '#hud');
const boot = must(document.querySelector<HTMLElement>('#boot'), '#boot');
const resultRoot = must(document.querySelector<HTMLElement>('#result'), '#result');
let closeResult: (() => void) | null = null;

const params = new URLSearchParams(location.search);
const forcedTier = params.get('tier');
const isMobile = matchMedia('(pointer: coarse)').matches;

const isForced = (t: string | null): t is Tier => t === 'high' || t === 'mid' || t === 'low';
const probe = document.createElement('canvas').getContext('webgl2');
const maxTextureSize = probe ? Number(probe.getParameter(probe.MAX_TEXTURE_SIZE)) : 2048;

/** Boot at high (or the forced tier); the warm-up benchmark below picks the real tier. */
function initialTier(): Tier {
  if (isForced(forcedTier)) return forcedTier;
  return probe ? 'high' : 'low';
}

const stage = createStage(canvas, initialTier());
const anim = createAnimator();
let board: Board | null = null;
let props: Props | null = null;
const audio = createAudio();
const fx = createFx(stage, anim, tierSettings(stage.tier, devicePixelRatio).particles);
let dropsThisPuzzle = 0;
const blobs = createMeshBlobs(
  stage,
  () => {
    if (!board) throw new Error('no board');
    return board;
  },
  anim,
  {
    slide: (n) => n > 0 && audio.play('slide', { pitch: 0.9 + Math.random() * 0.2 }),
    impact: (at, strength) => {
      fx.impact(at, strength);
      audio.play('impact', { strength, pitch: 0.9 + Math.random() * 0.2 });
      haptic(8);
    },
    merge: (at, color) => {
      fx.splash(at, color, 10, 0.9);
      audio.play('merge', { pitch: color === 'M' ? 0.6 : 1 });
      haptic(14);
      if (color === 'M') hintOnce('mud', 'Mud can’t fill anything. Undo!', () => hud.pulseUndo());
      else hintOnce('mix', 'Colors mix!');
    },
    drop: (at, color) => {
      fx.splash(at, color, 18, 1.1);
      fx.ring(at, color);
      audio.play('drop', { index: dropsThisPuzzle++ });
      haptic(20);
    },
  },
);
const blocked = blobs.blocked;
blobs.blocked = (d) => {
  blocked?.(d);
  audio.play('blocked');
};

const shownHints = new Set<string>();
function hintOnce(key: string, text: string, also?: () => void) {
  if (shownHints.has(key)) return;
  shownHints.add(key);
  hud.hint(text, 2200);
  also?.();
}

let liquid: Liquid | null = null;
function applyTier(t: Tier) {
  if (t === 'low') {
    liquid?.dispose();
    liquid = null;
    blobs.setVisible(true);
  } else {
    liquid ??= createLiquid(stage, 48);
    liquid.setSteps(t === 'high' ? 48 : 30);
    blobs.setVisible(false);
  }
}
applyTier(stage.tier);

let muted = false;
let controller: Controller | null = null;
let state: StateResponse | null = null;

const hud = createHud(hudRoot, {
  onUndo: () => controller?.undo(),
  onRestart: () => controller?.restart(),
  onMute: () => {
    muted = !muted;
    audio.setMuted(muted);
    hud.setMuted(muted);
  },
});

function load(p: Puzzle, onSolved: (actions: Action[], moves: number) => void) {
  board?.dispose();
  const s = parsePuzzle(p);
  stage.fit(s.w, s.h);
  liquid?.fit(s.w, s.h);
  if (!props) throw new Error('props not loaded');
  board = buildBoard(stage, s, props);
  blobs.reset(s);
  hud.setPar(p.par);
  hud.setMoves(0);
  dropsThisPuzzle = 0;
  controller = createController(s, blobs, {
    onSolved,
    onChange: (m) => {
      hud.setMoves(m);
      markDirty();
    },
    onEvents: () => {
      const freeze = Number(params.get('freeze'));
      if (freeze > 0) anim.tween({ dur: freeze, update: () => {}, done: () => (anim.timeScale = 0) });
    },
  });
  markDirty();
}

const unlock = () => audio.unlock();
window.addEventListener('pointerdown', unlock, { once: true });
window.addEventListener('keydown', unlock, { once: true });
document.addEventListener('visibilitychange', () => audio.setMuted(document.hidden || muted));

async function celebrate() {
  if (!board) return;
  const sockets = board.socketPositions();
  const colors = sockets.map((k) => k.color);
  const b = board;
  audio.play('finale');
  haptic([20, 40, 30]);
  await fx.finale(colors, sockets.map((k) => stage.cellToWorld(k.x, k.y)), (i) => b.pulse(i, anim));
}

attachInput(canvas, {
  onDir: (d) => controller?.swipe(d),
  onUndo: () => controller?.undo(),
  onRestart: () => controller?.restart(),
});

function playDaily(st: StateResponse) {
  hud.setTitle(st.day, WEEKDAY_NAMES[weekdayOf(st.day)]);
  const practice = st.user.firstMoves != null;
  hud.setMode(practice ? 'practice' : 'play');
  load(st.puzzle, (actions) => {
    const start = parsePuzzle(st.puzzle);
    const saved = api.solve({ day: st.day, actions });
    void Promise.all([saved, celebrate()])
      .then(([r]) => {
        hud.hide();
        closeResult = showResult(
          resultRoot,
          {
            day: st.day,
            weekday: WEEKDAY_NAMES[weekdayOf(st.day)],
            result: r,
            fills: fillOrder(start, actions),
            loggedIn: st.username != null,
            practice: practice || !r.firstClear,
            msUntilNext: st.msUntilNext,
          },
          {
            onComment: () => api.comment(st.day).then((c) => c.already),
            onRetry: () => {
              closeResult?.();
              closeResult = null;
              hudRoot.classList.remove('hidden');
              playDaily({ ...st, user: { ...st.user, firstMoves: r.user.firstMoves } });
            },
          },
        );
      })
      .catch((e: unknown) => hud.hint(e instanceof Error ? e.message : 'Could not save your result', 4000));
  });
}

function playWarmup(then: () => void) {
  hud.setMode('warmup');
  hud.setTitle(0, 'Warm-up');
  load(WARMUP, () => {
    hud.hint('Nice. Now today’s puzzle!', 1600);
    void celebrate().then(then);
  });
  hud.hint('Swipe to slide all the paint', 0);
}

// Frame loop: render only while something moves; adapt quality from real frame times.
const timer = new THREE.Timer();
timer.connect(document);
const frames: number[] = [];
const perf = { frames: [] as number[], work: [] as number[], rendered: 0 };
Object.assign(window, { __blendPerf: perf });
const continuous = params.has('bench');
let dirty = 3;
let renderedLast = false;
let benching = false;
const markDirty = () => (dirty = Math.max(dirty, 2));

function setTierAll(t: Tier) {
  stage.setTier(t);
  applyTier(t);
  fx.setBudget(tierSettings(t, devicePixelRatio).particles);
  markDirty();
}

function frame() {
  timer.update();
  const dt = Math.min(100, timer.getDelta() * 1000);
  anim.tick(dt);
  const moving = anim.busy || fx.active || benching;
  if (!(moving || dirty > 0 || continuous)) {
    renderedLast = false;
    return;
  }
  if (dirty > 0) dirty--;
  const t0 = performance.now();
  blobs.update();
  fx.update(dt);
  liquid?.update(blobs.samples());
  stage.renderer.render(stage.scene, stage.camera);
  perf.work.push(performance.now() - t0);
  if (perf.work.length > 600) perf.work.shift();
  perf.rendered++;
  if (renderedLast) {
    perf.frames.push(dt);
    if (perf.frames.length > 600) perf.frames.shift();
    if (!isForced(forcedTier) && !benching) {
      frames.push(dt);
      if (frames.length > DOWNGRADE_WINDOW) frames.shift();
      const next = shouldDowngrade(frames, stage.tier);
      if (next) {
        setTierAll(next);
        frames.length = 0;
      }
    }
  }
  renderedLast = true;
}
stage.renderer.setAnimationLoop(frame);

window.addEventListener('resize', () => {
  stage.resize();
  markDirty();
});

/** Render the real scene for ~1.2 s behind the boot screen and choose a tier from the measured frame time. */
async function benchmark(): Promise<void> {
  if (isForced(forcedTier) || !probe) return;
  benching = true;
  perf.frames.length = 0;
  await anim.wait(1200);
  const sample = perf.frames.slice(10);
  benching = false;
  if (sample.length < 10) return;
  const sorted = [...sample].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 16;
  const tier = pickTier({ maxTextureSize, isMobile, benchFrameMs: median });
  Object.assign(perf, { benchMedianMs: median, bootTier: tier });
  if (tier !== stage.tier) setTierAll(tier);
}

// WebGL context loss (tab switches on phones): keep the game state, come back at the low tier.
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  stage.renderer.setAnimationLoop(null);
});
canvas.addEventListener('webglcontextrestored', () => {
  setTierAll('low');
  const st = controller?.state;
  if (st && props) {
    board?.dispose();
    board = buildBoard(stage, st, props);
    blobs.reset(st);
  }
  stage.renderer.setAnimationLoop(frame);
  markDirty();
});

Promise.all([api.state(), loadProps()])
  .then(async ([st, loaded]) => {
    props = loaded;
    state = st;
    const warm = st.firstTime || params.has('warmup');
    if (warm) playWarmup(() => playDaily(st));
    else playDaily(st);
    await benchmark();
    boot.classList.add('gone');
  })
  .catch((e: unknown) => {
    boot.textContent = e instanceof Error ? e.message : 'Could not load';
  });

export { state };
