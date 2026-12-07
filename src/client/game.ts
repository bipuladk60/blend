import * as THREE from 'three';
import { WEEKDAY_NAMES, weekdayOf } from '../shared/day';
import { parsePuzzle, type Puzzle } from '../shared/puzzle';
import type { Action } from '../shared/rules/replay';
import type { StateResponse } from '../shared/api';
import { WARMUP } from '../shared/vault';
import { createAnimator } from './game/anim';
import { api } from './game/api';
import { buildBoard, type Board } from './game/board';
import { createMeshBlobs } from './game/blobs-mesh';
import { createLiquid, type Liquid } from './game/liquid';
import { createController, type Controller } from './game/controller';
import { createHud } from './game/hud';
import { attachInput } from './game/input';
import { DOWNGRADE_WINDOW, pickTier, shouldDowngrade, type Tier } from './game/quality';
import { createStage } from './game/stage';

const canvas = document.querySelector<HTMLCanvasElement>('#stage');
const hudRoot = document.querySelector<HTMLElement>('#hud');
const boot = document.querySelector<HTMLElement>('#boot');
if (!canvas || !hudRoot || !boot) throw new Error('missing DOM');

const params = new URLSearchParams(location.search);
const forcedTier = params.get('tier');
const isMobile = matchMedia('(pointer: coarse)').matches;

function initialTier(): Tier {
  if (forcedTier === 'high' || forcedTier === 'mid' || forcedTier === 'low') return forcedTier;
  const probe = document.createElement('canvas').getContext('webgl2');
  const maxTextureSize = probe ? Number(probe.getParameter(probe.MAX_TEXTURE_SIZE)) : 2048;
  if (!probe) return 'low';
  return pickTier({ maxTextureSize, isMobile, benchFrameMs: 12 });
}

const stage = createStage(canvas, initialTier());
const anim = createAnimator();
let board: Board | null = null;
const blobs = createMeshBlobs(stage, () => {
  if (!board) throw new Error('no board');
  return board;
}, anim);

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
    hud.setMuted(muted);
  },
});

function load(p: Puzzle, onSolved: (actions: Action[], moves: number) => void) {
  board?.dispose();
  const s = parsePuzzle(p);
  stage.fit(s.w, s.h);
  liquid?.fit(s.w, s.h);
  board = buildBoard(stage, s);
  blobs.reset(s);
  hud.setPar(p.par);
  hud.setMoves(0);
  controller = createController(s, blobs, {
    onSolved,
    onChange: (m) => hud.setMoves(m),
  });
}

attachInput(canvas, {
  onDir: (d) => controller?.swipe(d),
  onUndo: () => controller?.undo(),
  onRestart: () => controller?.restart(),
});

function playDaily(st: StateResponse) {
  hud.setMode('play');
  hud.setTitle(st.day, WEEKDAY_NAMES[weekdayOf(st.day)]);
  load(st.puzzle, (actions, moves) => {
    api
      .solve({ day: st.day, actions })
      .then((r) => hud.hint(r.perfect ? `Perfect! ${moves} moves` : `Solved in ${moves}`, 0))
      .catch((e: unknown) => hud.hint(e instanceof Error ? e.message : 'Could not save', 3000));
  });
}

function playWarmup(then: () => void) {
  hud.setMode('warmup');
  hud.setTitle(0, 'Warm-up');
  load(WARMUP, () => {
    hud.hint('Nice. Now today’s puzzle!', 1600);
    void anim.wait(1500).then(then);
  });
  hud.hint('Swipe to slide all the paint', 0);
}

// Frame loop + adaptive quality
const timer = new THREE.Timer();
timer.connect(document);
const frames: number[] = [];
stage.renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(100, timer.getDelta() * 1000);
  anim.tick(dt);
  blobs.update();
  liquid?.update(blobs.samples());
  stage.renderer.render(stage.scene, stage.camera);
  if (!forcedTier) {
    frames.push(dt);
    if (frames.length > DOWNGRADE_WINDOW) frames.shift();
    const next = shouldDowngrade(frames, stage.tier);
    if (next) {
      stage.setTier(next);
      applyTier(next);
      frames.length = 0;
    }
  }
});

window.addEventListener('resize', () => stage.resize());

api
  .state()
  .then((st) => {
    state = st;
    boot.classList.add('gone');
    if (st.firstTime || params.has('warmup')) playWarmup(() => playDaily(st));
    else playDaily(st);
  })
  .catch((e: unknown) => {
    boot.textContent = e instanceof Error ? e.message : 'Could not load';
  });

export { state };
