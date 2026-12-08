import * as THREE from 'three';
import { WEEKDAY_NAMES, weekdayOf } from '../shared/day';
import { dayNav } from '../shared/daynav';
import { parsePuzzle, type Puzzle } from '../shared/puzzle';
import type { Action } from '../shared/rules/replay';
import type { SolveResponse, StateResponse } from '../shared/api';
import type { Color, Dir, State } from '../shared/rules/types';
import { applyMove } from '../shared/rules/move';
import { stateKey, type Analysis } from '../shared/rules/solver';
import { createReach } from './game/reach';
import { LESSON_MINI, LESSON_MUD, LESSON_SLIDE, LESSON_STONES, WARMUP } from '../shared/lessons';
import { PAINT } from './game/palette';
import { createAnimator, ease } from './game/anim';
import { api } from './game/api';
import { buildBoard, type Board } from './game/board';
import { loadProps, type Props } from './game/props';
import { createMeshBlobs } from './game/blobs-mesh';
import { createLiquid, type Liquid } from './game/liquid';
import { createAudio } from './game/audio';
import { createFx } from './game/fx';
import { haptic, reducedMotion } from './game/motion';
import { tierSettings } from './game/quality';
import { showResult } from './game/result';
import { fillOrder } from '../shared/rules/fills';
import { createController, type Controller } from './game/controller';
import { createHud } from './game/hud';
import { attachInput } from './game/input';
import { needsRender } from './game/loop';
import { BENCH_MIN_FRAMES, DOWNGRADE_WINDOW, shouldDowngrade, tierFromBench, type Tier } from './game/quality';
import { createStage, type Region } from './game/stage';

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
      // In a guided lesson the follow-up instruction replaces the generic toast, so the next step stays on screen.
      else if (guidedAfterMix) hud.hint(guidedAfterMix, 0);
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
/** Teaching hints show once per device. localStorage only remembers which tips were seen; no game state lives there. */
function seenHint(key: string): boolean {
  if (shownHints.has(key)) return true;
  try {
    return localStorage.getItem(`blend:tip:${key}`) === '1';
  } catch {
    return false;
  }
}
/** Set while a guided lesson with an `afterMix` line is on the board. */
let guidedAfterMix: string | null = null;

function hintOnce(key: string, text: string, also?: () => void, ms = 2200) {
  if (seenHint(key) || stuck) return;
  shownHints.add(key);
  try {
    localStorage.setItem(`blend:tip:${key}`, '1');
  } catch {
    /* private mode: once per session is fine */
  }
  hud.hint(text, ms);
  also?.();
}

function undo() {
  if (!controller?.canUndo) return;
  controller.undo();
  // The dead-end check answers next: it keeps or clears the warning, then shows the undo tip if the board is live.
  if (inDaily) undoTipPending = true;
  else if (stuck) {
    hud.deadEnd(false);
    stuck = false;
  }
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
/** The day of the post this view was opened from; comments only post for it. */
let postDay = 0;
/** Swipes are ignored while true (the race count-in). */
let locked = false;
/** In a race, Restart starts a fresh race; null outside races. */
let raceRestart: (() => void) | null = null;
let raceWatch: ((moves: number) => void) | null = null;
/** Bumped by every race; a stale count-in or start reply checks it and does nothing. */
let raceId = 0;

const hud = createHud(hudRoot, {
  onUndo: undo,
  onDay: (day) => goToDay(day),
  onHint: () => void useHint(),
  onRestart: () => {
    undoTipPending = false;
    hud.deadEnd(false);
    stuck = false;
    if (raceRestart) {
      raceRestart();
      return;
    }
    controller?.restart();
  },
  onMute: () => {
    muted = !muted;
    audio.setMuted(muted);
    hud.setMuted(muted);
  },
});

function updateGoal() {
  const st = controller?.state;
  if (!st) return;
  hud.setGoal(st.cells.flatMap((c) => (c.kind === 'socket' ? [{ color: PAINT[c.color], filled: c.filled }] : [])));
}

let bootDone: () => void = () => {};
const booted = new Promise<void>((r) => (bootDone = r));
let undoTipPending = false;
/** A lesson's rule toast is showing and should go away on the first swipe. */
let stickyTeach = false;
let stuck = false;
let inDaily = false;
let stuckTimer = 0;
const reach = createReach();
/** Screen y of the board's back rim (its highest on-screen point), for keeping overlays clear of it. */
function boardTopPx(): number {
  const st = controller?.state;
  if (!st) return Infinity;
  const rect = canvas.getBoundingClientRect();
  let top = Infinity;
  for (const x of [-1, st.w]) {
    const p = stage.cellToWorld(x, -1);
    p.y = 0.35;
    p.project(stage.camera);
    top = Math.min(top, rect.top + ((1 - p.y) / 2) * rect.height);
  }
  return top;
}

/** One search per board, shared by the dead-end check and the Hint button (a second request would cancel the first). */
let lastCheck: { state: State; p: Promise<Analysis> } | null = null;
function analysisFor(st: State): Promise<Analysis> {
  if (lastCheck?.state !== st) lastCheck = { state: st, p: reach.check(st) };
  return lastCheck.p;
}

/* Hints. The puzzles stay hard; a player who has been stuck a while is offered the next best swipe from
 * wherever they are. Hints are logged in the action list, shown on the result and the comment, and hinted
 * clears rank after hint-free ones. */
/** `?hintafter=ms` shortens the wait for testing. */
const HINT_AFTER_MS = Number(params.get('hintafter')) || 40_000;
const HINT_AFTER_EXTRA_MOVES = 4;
const ARROW: Record<Dir, string> = { up: '↑ up', down: '↓ down', left: '← left', right: '→ right' };
let hintOffered = false;
let lastProgressAt = 0;
let ringsFilled = 0;
let hintBusy = false;
/** One hint is charged per board: tapping again on the same board replays it for free. */
let hintedKey = '';
let hintPar = 0;
let hintDelay = HINT_AFTER_MS;
/** Next swipe of the stored solution for every board on its path: an instant answer when the search gives up. */
let pathNext = new Map<string, Dir>();

function resetHints(start: State, p: Puzzle, daily: boolean, after: number) {
  hintOffered = false;
  hintDelay = after;
  hud.showHintButton(false);
  hud.ghost(null);
  lastProgressAt = performance.now();
  ringsFilled = 0;
  hintPar = p.par;
  hintedKey = '';
  pathNext = new Map();
  if (!daily) return;
  let st = start;
  for (const d of p.solution) {
    pathNext.set(stateKey(st), d);
    st = applyMove(st, d).state;
  }
}

function noteProgress(st: State) {
  const filled = st.cells.filter((c) => c.kind === 'socket' && c.filled).length;
  if (filled > ringsFilled) lastProgressAt = performance.now();
  ringsFilled = filled;
}

function offerHint() {
  hintOffered = true;
  hud.showHintButton(true);
  hud.pulse('hint');
  hintOnce('hint-offer', 'Stuck? Tap Hint for the next best swipe', undefined, 3500);
}

window.setInterval(() => {
  if (!inDaily || hintOffered || !controller || controller.solved || document.hidden) return;
  if (performance.now() - lastProgressAt > hintDelay || controller.moves >= hintPar + HINT_AFTER_EXTRA_MOVES) offerHint();
}, 1000);
// Time away from the app is not time spent stuck.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) lastProgressAt = Math.max(lastProgressAt, performance.now() - hintDelay / 2);
});

async function useHint() {
  if (!hintOffered || !controller || controller.solved || hintBusy || anim.busy) return;
  const st = controller.state;
  hintBusy = true;
  const a = await analysisFor(st);
  hintBusy = false;
  if (controller?.state !== st) return;
  if (a.verdict === 'stuck') {
    hud.deadEnd(true, boardTopPx);
    hud.pulse('undo');
    return;
  }
  const next = a.next ?? pathNext.get(stateKey(st)) ?? null;
  if (!next) {
    hud.hint('Too tangled to read from here. Restart, then tap Hint', 3500);
    hud.pulse('restart');
    return;
  }
  const key = stateKey(st);
  if (key !== hintedKey) {
    hintedKey = key;
    controller.noteHint();
  }
  // Stays up until the next swipe.
  hud.hint(`Hint: swipe ${ARROW[next]}`, 0);
  hud.ghost(next);
}

/** Once the swipe's animation settles, say so if no sequence of swipes can fill every ring any more. */
function checkStuck() {
  window.clearTimeout(stuckTimer);
  const run = () => {
    if (anim.busy) {
      stuckTimer = window.setTimeout(run, 80);
      return;
    }
    const st = controller?.state;
    if (!st) return;
    void analysisFor(st).then(({ verdict }) => {
      if (controller?.state !== st) return; // the board moved on; a newer check will answer
      const tip = undoTipPending;
      undoTipPending = false;
      if (verdict === 'stuck' && stuck) return; // undid into another dead end: keep the warning, no second buzz
      if (verdict === 'stuck' && !stuck) {
        stuck = true;
        hud.deadEnd(true, boardTopPx);
        hud.pulseUndo();
        haptic([30, 60, 30]);
      } else if (verdict !== 'stuck' && stuck) {
        stuck = false;
        hud.deadEnd(false);
      }
      if (tip && verdict !== 'stuck') hintOnce('undo', 'Undo rewinds, but every swipe counts', undefined, 3200);
    });
  };
  stuckTimer = window.setTimeout(run, 80);
}

/** `onMove` = guided lesson (no dead-end check, no hints). Otherwise the board plays like the daily; `hintAfter` sets the hint wait. */
function load(p: Puzzle, onSolved: (actions: Action[], moves: number) => void, onMove?: (state: State) => void, hintAfter = HINT_AFTER_MS) {
  board?.dispose();
  fx.clear();
  region = null;
  stage.setRegion(playRegion());
  const s = parsePuzzle(p);
  stage.fit(s.w, s.h);
  liquid?.fit(s.w, s.h);
  if (!props) throw new Error('props not loaded');
  board = buildBoard(stage, s, props);
  blobs.reset(s);
  if (!reducedMotion()) {
    const g = board.group;
    g.position.y = -0.5;
    g.scale.setScalar(0.94);
    anim.tween({
      dur: 560,
      ease: ease.outCubic,
      update: (t) => {
        g.position.y = -0.5 * (1 - t);
        g.scale.setScalar(0.94 + 0.06 * t);
      },
    });
    blobs.enter(260);
  }
  hud.setPar(p.par);
  hud.setMoves(0);
  dropsThisPuzzle = 0;
  stuck = false;
  stickyTeach = false;
  hud.deadEnd(false);
  lastCheck = null;
  const watchStuck = !onMove;
  inDaily = watchStuck;
  resetHints(s, p, watchStuck, hintAfter);
  controller = createController(s, blobs, {
    onSolved,
    onChange: (m) => {
      hud.setMoves(m);
      raceWatch?.(m);
      updateGoal();
      if (controller) onMove?.(controller.state);
      if (watchStuck && controller) {
        if (stickyTeach) {
          stickyTeach = false;
          hud.hint(null);
        }
        if (hud.ghosting()) {
          hud.ghost(null);
          if (!stuck) hud.hint(null);
        }
        noteProgress(controller.state);
        checkStuck();
      }
      markDirty();
    },
    onEvents: () => {
      const freeze = Number(params.get('freeze'));
      if (freeze > 0) anim.tween({ dur: freeze, update: () => {}, done: () => (anim.timeScale = 0) });
    },
  });
  updateGoal();
  if (controller) onMove?.(controller.state);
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
  onDir: (d) => {
    if (!locked) controller?.swipe(d);
  },
  onUndo: undo,
  onHint: () => void useHint(),
  onRestart: () => {
    undoTipPending = false;
    hud.deadEnd(false);
    stuck = false;
    if (raceRestart) {
      raceRestart();
      return;
    }
    controller?.restart();
  },
});

/** Ease the board into `to` (a viewport region, or null for the whole screen). */
let region: Region | null = null;
function frameBoard(to: Region | null, instant = false) {
  const full = playRegion;
  const from = region ?? full();
  const target = to ?? full();
  region = to;
  if (instant || reducedMotion()) {
    stage.setRegion(to ?? playRegion());
    markDirty();
    return;
  }
  const mix = (t: number): Region => ({
    left: from.left + (target.left - from.left) * t,
    top: from.top + (target.top - from.top) * t,
    right: from.right + (target.right - from.right) * t,
    bottom: from.bottom + (target.bottom - from.bottom) * t,
  });
  anim.tween({ dur: 600, ease: ease.inOutCubic, update: (t) => stage.setRegion(mix(t)), done: () => stage.setRegion(to ?? playRegion()) });
}

/** The space between the HUD's score and its buttons, where the board lives during play. */
function playRegion(): Region {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const score = hudRoot.querySelector('.hud-score')?.getBoundingClientRect();
  const bottom = hudRoot.querySelector('.hud-bottom')?.getBoundingClientRect();
  const top = score && score.height > 0 ? score.bottom + 8 : 0;
  // Keep a hint's height free above the buttons so tips never sit on the tray's front rim.
  const low = bottom && bottom.height > 0 ? bottom.top - 8 - (DOCKED.matches ? 60 : 0) : h;
  return low - top > h * 0.4 ? { left: 0, top, right: w, bottom: low } : { left: 0, top: 0, right: w, bottom: h };
}

/** Mirrors the docked-sheet media query in game.css. */
const DOCKED = matchMedia('(min-width: 720px) and (min-aspect-ratio: 1/1)');

/** The space the result sheet leaves: beside it when docked (wide screens), above it otherwise. */
function regionBesideSheet(): Region | null {
  const sheet = resultRoot.querySelector<HTMLElement>('.sheet');
  if (!sheet) return null;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (DOCKED.matches) return { left: 0, top: 0, right: sheet.offsetLeft - 16, bottom: h };
  return { left: 0, top: 8, right: w, bottom: Math.max(h * 0.18, sheet.offsetTop - 12) };
}

function openResult(st: StateResponse, r: SolveResponse, fills: Color[], practice: boolean, reopened = false, race = false, timerFailed = false) {
  hud.hide();
  closeResult?.();
  // Keep the week row current after a first clear.
  const week = st.week.map((w) => (w.day === st.day && w.first == null && r.user.firstMoves != null ? { ...w, first: r.user.firstMoves, fills: r.user.fills } : w));
  const next: StateResponse = { ...st, user: r.user, week };
  state = next;
  closeResult = showResult(
    resultRoot,
    {
      day: st.day,
      weekday: WEEKDAY_NAMES[weekdayOf(st.day)],
      result: r,
      fills,
      loggedIn: st.username != null,
      username: st.username,
      commented: r.user.commented,
      canComment: st.day === postDay,
      practice,
      race,
      timerFailed,
      reopened,
      msUntilNext: st.msUntilNext,
      subreddit: st.subreddit,
      joined: st.joined,
      week,
    },
    {
      onComment: () => api.comment(st.day).then((c) => c.already),
      onRetry: () => {
        dayReq++; // a day still loading must not replace the race
        showHud();
        playDaily(next, true);
      },
      onJoin: () =>
        api.join().then(() => {
          st.joined = true;
          next.joined = true;
        }),
      onDay: (day) => goToDay(day, next.joined),
    },
  );
  frameBoard(regionBesideSheet(), reopened);
}

/** Bumped by every day switch, so only the newest of several quick taps loads. */
let dayReq = 0;

/** Load another day's board, from the week row or the ‹ › arrows. The server clamps days to 1..today. */
function goToDay(day: number, joined = state?.joined ?? false) {
  const id = ++dayReq;
  void api
    .state(day)
    .then((s) => {
      if (id !== dayReq) return;
      showHud();
      playDaily({ ...s, joined: joined || s.joined });
    })
    .catch(() => {
      if (id === dayReq) hud.hint('Could not load that day', 3000);
    });
}

function showHud() {
  closeResult?.();
  closeResult = null;
  hudRoot.classList.remove('hidden');
  hudRoot.inert = false;
}

function endRace() {
  raceId++;
  if (raceWatch) hud.hint(null);
  raceRestart = null;
  raceWatch = null;
  locked = false;
}

/** A timed replay: count-in, server-clocked start, a fresh race on Restart, untimed once over par. */
function playRace(st: StateResponse) {
  endRace();
  const id = ++raceId;
  let timerFailed = false;
  hud.hint(null);
  hud.setMode('race');
  hud.setNav(null);
  locked = true;
  let overPar = false;
  load(st.puzzle, (actions) => {
    hud.stopClock();
    endRace();
    const start = parsePuzzle(st.puzzle);
    const saved = api.solve({ day: st.day, actions, race: true });
    void Promise.all([saved, celebrate()])
      .then(([r]) => openResult(st, r, fillOrder(start, actions), true, false, true, timerFailed))
      .catch((e: unknown) => hud.hint(e instanceof Error ? e.message : 'Could not save your result', 4000));
  });
  raceRestart = () => playRace(st);
  raceWatch = (m) => {
    if (!overPar && m > st.puzzle.par) {
      overPar = true;
      hud.hint('Over par · not timed. Restart to race again', 0);
    }
  };
  void hud.countIn(reducedMotion()).then((go) => {
    if (!go || id !== raceId) return;
    void api
      .raceStart(st.day)
      .then((r) => (timerFailed ||= !r.ok))
      .catch(() => (timerFailed = true));
    locked = false;
    hud.startClock();
  });
}

/** A solved day reopens on the player's recorded result; `replay` starts a race (or practice) board instead. */
function playDaily(st: StateResponse, replay = false) {
  endRace();
  state = st;
  hud.setTitle(st.day, WEEKDAY_NAMES[weekdayOf(st.day)]);
  // Bounded by the server's week (ends on today), not the device clock.
  hud.setNav({ ...dayNav(st.day, st.week), solved: st.user.firstMoves != null });
  const first = st.user.firstMoves;
  if (replay && st.username != null && st.user.canRace) {
    playRace(st);
    return;
  }
  const practice = first != null;
  hud.setMode(practice ? 'practice' : 'play');
  load(st.puzzle, (actions) => {
    const start = parsePuzzle(st.puzzle);
    // A solve wins over any day still loading, and the arrows hide until its result card opens.
    const req = ++dayReq;
    hud.setNav(null);
    const saved = api.solve({ day: st.day, actions });
    void Promise.all([saved, celebrate()])
      .then(([r]) => {
        if (req === dayReq) openResult(st, r, practice ? fillOrder(start, actions) : r.user.fills, practice || !r.firstClear);
      })
      .catch((e: unknown) => {
        if (req !== dayReq) return;
        hud.setNav({ ...dayNav(st.day, st.week), solved: st.user.firstMoves != null });
        hud.hint(e instanceof Error ? e.message : 'Could not save your result', 4000);
      });
  });
  if (first == null || replay) {
    const rings = st.puzzle.rows.join('').replace(/[^rybogp]/g, '').length;
    void booted.then(() => hintOnce('par', `Fill all ${rings} rings. Par ${st.puzzle.par} = fewest swipes possible`, undefined, 4500));
  }
  if (first != null && !replay) {
    const recorded: SolveResponse = {
      moves: first,
      par: st.puzzle.par,
      perfect: first === st.puzzle.par && st.user.hints === 0,
      firstClear: false,
      user: st.user,
      streak: st.streak,
      stats: st.stats,
      raceMs: null,
    };
    // Show the board as the player left it: every socket filled, the paint used up.
    const start = parsePuzzle(st.puzzle);
    const solved = { ...start, blobs: [], cells: start.cells.map((c) => (c.kind === 'socket' ? { ...c, filled: true } : c)) };
    board?.sync(solved);
    blobs.reset(solved);
    openResult(st, recorded, st.user.fills, false, true);
  }
}

/** Resolve once the finale's droplets have landed, or after `maxMs`. */
async function settleParticles(maxMs: number): Promise<void> {
  const until = performance.now() + maxMs;
  while (fx.active && performance.now() < until) await new Promise((r) => requestAnimationFrame(r));
}

/** Sink the current tray and shrink its paint away before the next board rises in. */
function exitBoard(): Promise<void> {
  const g = board?.group;
  if (!g || reducedMotion()) return Promise.resolve();
  return new Promise((resolve) => {
    anim.tween({
      dur: 520,
      ease: ease.inOutCubic,
      update: (t) => {
        g.position.y = -0.9 * t;
        g.scale.setScalar(1 - 0.1 * t);
      },
      done: resolve,
    });
    blobs.reset({ ...(controller?.state ?? parsePuzzle(WARMUP)), blobs: [] }, true);
  });
}

/** `hintAfter`: an unguided lesson that plays like the daily, offering Hint after this many ms. */
/** `afterMix`: guided-lesson line that replaces `teach` once a mixed color is on the board. */
type Lesson = { puzzle: Puzzle; title: string; teach: string; done: string; hintAfter?: number; afterMix?: string };
const LESSONS: Lesson[] = [
  { puzzle: LESSON_SLIDE, title: 'Lesson 1/5', teach: 'Swipe to slide paint into its ring', done: 'Every ring needs its own color' },
  { puzzle: WARMUP, title: 'Lesson 2/5', teach: 'Collide red + yellow to make orange', afterMix: 'Now slide the orange into its ring', done: 'Mixed! Also: yellow + blue = green, red + blue = purple' },
  {
    puzzle: LESSON_STONES,
    title: 'Lesson 3/5',
    teach: 'All paint slides at once, until it hits a wall or a stone',
    done: 'Stones are your brakes',
    hintAfter: 12_000,
  },
  {
    puzzle: LESSON_MUD,
    title: 'Lesson 4/5',
    teach: 'Careful: a mixed color + any other color = mud. Mud fills nothing',
    done: 'Mix only what a ring needs',
    hintAfter: 15_000,
  },
  {
    puzzle: LESSON_MINI,
    title: 'Lesson 5/5',
    teach: 'A mini daily. Plan before you swipe',
    done: 'You’re ready. Here’s today’s puzzle!',
    hintAfter: 20_000,
  },
];
/** Lessons before this index are required; from here on the player can skip to the daily. */
const SKIPPABLE_FROM = 2;

/**
 * First run. The first two lessons are guided by a ghost finger; the rest play like the daily (dead-end
 * warnings, a Hint button that appears sooner) so the jump to a real puzzle is a ramp, not a cliff.
 */
function playWarmup(then: () => void, i = 0) {
  const lesson = LESSONS[i];
  const finish = () => {
    void api.tutorialDone().catch(() => {});
    hud.showSkip(null);
    hud.ghost(null);
    hud.hint(null);
    then();
  };
  if (!lesson) {
    finish();
    return;
  }
  hud.setMode('warmup');
  hud.setNav(null);
  hud.setTitle(0, lesson.title);
  let left = false;
  hud.showSkip(
    i >= SKIPPABLE_FROM
      ? () => {
          if (left) return;
          left = true;
          void exitBoard().then(finish);
        }
      : null,
  );
  guidedAfterMix = null;
  const solved = () => {
    if (left) return;
    left = true;
    guidedAfterMix = null;
    hud.ghost(null);
    hud.hint(lesson.done, 3200);
    void celebrate()
      .then(() => settleParticles(900))
      .then(() => exitBoard())
      .then(() => playWarmup(then, i + 1));
  };
  if (lesson.hintAfter) {
    load(lesson.puzzle, solved, undefined, lesson.hintAfter);
    hud.setMode('warmup');
    // The rule stays up until the first swipe.
    hud.hint(lesson.teach, 0);
    stickyTeach = true;
    return;
  }
  guidedAfterMix = lesson.afterMix ?? null;
  const start = parsePuzzle(lesson.puzzle);
  const path = [stateKey(start)];
  let st = start;
  for (const d of lesson.puzzle.solution) {
    st = applyMove(st, d).state;
    path.push(stateKey(st));
  }
  load(lesson.puzzle, solved, (state) => {
    const step = path.indexOf(stateKey(state));
    const next = step >= 0 ? lesson.puzzle.solution[step] : undefined;
    hud.ghost(next ?? null);
    if (step < 0) hud.hint('Not quite. Undo and follow the finger', 0);
    else if (next) {
      const mixed = lesson.afterMix && state.blobs.some((bl) => bl.color === 'O' || bl.color === 'G' || bl.color === 'P');
      hud.hint(mixed ? (lesson.afterMix ?? lesson.teach) : lesson.teach, 0);
    }
  });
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
  const wasMoving = anim.busy || fx.active;
  anim.tick(dt);
  const moving = anim.busy || fx.active || benching;
  if (!needsRender({ wasMoving, moving, dirty, continuous })) {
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
  region = region ? regionBesideSheet() : null;
  stage.setRegion(region ?? playRegion());
  markDirty();
});

/** Render the real scene behind the boot screen until 30 frames after warm-up (or 3 s), then choose a tier. */
async function benchmark(): Promise<void> {
  if (isForced(forcedTier) || !probe) return;
  const WARM = 10;
  benching = true;
  perf.frames.length = 0;
  const started = performance.now();
  while (perf.frames.length < WARM + BENCH_MIN_FRAMES && performance.now() - started < 3000) {
    await new Promise((r) => requestAnimationFrame(r));
  }
  benching = false;
  const sample = perf.frames.slice(WARM);
  const tier = tierFromBench(sample, { maxTextureSize, isMobile });
  const sorted = [...sample].sort((a, b) => a - b);
  Object.assign(perf, { benchMedianMs: sorted[Math.floor(sorted.length / 2)] ?? null, benchFrames: sample.length, bootTier: tier });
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
    postDay = st.day;
    const warm = st.firstTime || params.has('warmup');
    if (warm) playWarmup(() => playDaily(st));
    else playDaily(st);
    await benchmark();
    boot.classList.add('gone');
    window.setTimeout(bootDone, 350);
  })
  .catch((e: unknown) => {
    boot.textContent = e instanceof Error ? e.message : 'Could not load';
  });

export { state };
