import { redis } from '@devvit/web/server';
import type { DayStats, ErrorResponse, SolveResponse, StateResponse, UserDay } from '../../shared/api';
import { dayNumber, msUntilNextDay } from '../../shared/day';
import { parsePuzzle } from '../../shared/puzzle';
import { fillOrder } from '../../shared/rules/fills';
import { MAX_ACTIONS, replay, type Action } from '../../shared/rules/replay';
import type { Color } from '../../shared/rules/types';
import { puzzleForDay } from '../../shared/vault';
import { keys } from './keys';

export type Player = { userId: string; username: string };

const SCORE_SCALE = 1e10;
/** Leaderboard score: hint-free clears first, then fewer moves, then earlier. Moves never exceed MAX_ACTIONS (< 1000). */
const HINTED = 1000;
const score = (moves: number, hints: number, solvedAt: number) => ((hints > 0 ? HINTED : 0) + moves) * SCORE_SCALE + solvedAt;
const ACTIONS = new Set<string>(['up', 'down', 'left', 'right', 'undo', 'restart', 'hint']);
const EMOJI: Record<Color, string> = { R: '🔴', Y: '🟡', B: '🔵', O: '🟠', G: '🟢', P: '🟣', M: '🟤' };

const err = (message: string): ErrorResponse => ({ status: 'error', message });
const num = (v: string | undefined | null): number | null => (v == null || v === '' ? null : Number(v));

async function stats(day: number): Promise<DayStats> {
  const [count, rows] = await Promise.all([
    redis.get(keys.solvedCount(day)),
    redis.zRange(keys.leaderboard(day), 0, 4, { by: 'rank' }),
  ]);
  const names = rows.length ? await redis.hMGet(keys.names(), rows.map((r) => r.member)) : [];
  return {
    solvedCount: num(count) ?? 0,
    top: rows.map((r, i) => {
      const q = Math.floor(r.score / SCORE_SCALE);
      return { username: names[i] ?? 'someone', moves: q % HINTED, hinted: q >= HINTED };
    }),
  };
}

function parseFills(raw: string | undefined): Color[] {
  return [...(raw ?? '')].flatMap((c): Color[] => (c === 'R' || c === 'Y' || c === 'B' || c === 'O' || c === 'G' || c === 'P' || c === 'M' ? [c] : []));
}

async function userDay(uid: string, day: number): Promise<UserDay> {
  const [h, rank] = await Promise.all([redis.hGetAll(keys.userDay(uid, day)), redis.zRank(keys.leaderboard(day), uid)]);
  return {
    firstMoves: num(h.firstMoves),
    bestMoves: num(h.bestMoves),
    rank: rank == null ? null : rank + 1,
    fills: parseFills(h.fills),
    commented: h.commented === '1',
    hints: num(h.hints) ?? 0,
  };
}

async function currentStreak(uid: string, today: number): Promise<number> {
  const h = await redis.hGetAll(keys.user(uid));
  const last = num(h.lastDay);
  return last != null && last >= today - 1 ? (num(h.streak) ?? 0) : 0;
}

async function extendStreak(uid: string, day: number): Promise<void> {
  const h = await redis.hGetAll(keys.user(uid));
  const last = num(h.lastDay);
  if (last === day) return;
  const streak = last === day - 1 ? (num(h.streak) ?? 0) + 1 : 1;
  await redis.hSet(keys.user(uid), { lastDay: String(day), streak: String(streak) });
}

const EMPTY_USER: UserDay = { firstMoves: null, bestMoves: null, rank: null, fills: [], commented: false, hints: 0 };

export async function getState(player: Player | null, postDay: number | null, now: number): Promise<StateResponse> {
  const today = dayNumber(now);
  const day = postDay != null && postDay >= 1 && postDay <= today ? postDay : today;
  // The tutorial shows until the player finishes or skips it (markTutorialDone), so a reload mid-way resumes it.
  const firstTime = player ? (await redis.hGet(keys.user(player.userId), 'seen')) !== '1' : false;
  const [user, streak, dayStats] = await Promise.all([
    player ? userDay(player.userId, day) : EMPTY_USER,
    player ? currentStreak(player.userId, today) : 0,
    stats(day),
  ]);
  return {
    day,
    isToday: day === today,
    puzzle: puzzleForDay(day),
    username: player?.username ?? null,
    firstTime,
    user,
    streak,
    stats: dayStats,
    msUntilNext: msUntilNextDay(now),
  };
}

function parseActions(x: unknown): Action[] | null {
  if (!Array.isArray(x) || x.length > MAX_ACTIONS) return null;
  const out: Action[] = [];
  for (const a of x) {
    if (typeof a !== 'string' || !ACTIONS.has(a)) return null;
    if (a === 'up' || a === 'down' || a === 'left' || a === 'right' || a === 'undo' || a === 'restart' || a === 'hint') out.push(a);
  }
  return out;
}

export function commentText(day: number, moves: number, par: number, fills: readonly Color[], hints = 0): string {
  const line = `Blend #${day} · ${moves} moves (par ${par}) ${fills.map((c) => EMOJI[c]).join('')}`;
  return hints > 0 ? `${line} · 💡${hints} ${hints === 1 ? 'hint' : 'hints'}` : line;
}

export async function submitSolve(player: Player | null, body: unknown, now: number): Promise<SolveResponse | ErrorResponse> {
  if (typeof body !== 'object' || body === null) return err('bad request');
  const { day, actions: rawActions } = { day: undefined, actions: undefined, ...body };
  const today = dayNumber(now);
  if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > today) return err('bad day');
  const actions = parseActions(rawActions);
  if (!actions) return err('bad actions');

  const puzzle = puzzleForDay(day);
  const start = parsePuzzle(puzzle);
  const result = replay(start, actions);
  if (!result.ok) return err(result.reason);
  if (!result.solved) return err('not solved');
  const { moves, hints } = result;

  if (!player) {
    return { moves, par: puzzle.par, perfect: moves === puzzle.par && hints === 0, firstClear: true, user: { ...EMPTY_USER, hints }, streak: 0, stats: await stats(day) };
  }

  const uid = player.userId;
  const udKey = keys.userDay(uid, day);
  const firstClear = (await redis.hSetNX(udKey, 'firstMoves', String(moves))) === 1;
  const existingBest = num(await redis.hGet(udKey, 'bestMoves'));
  if (existingBest == null || moves < existingBest) await redis.hSet(udKey, { bestMoves: String(moves) });

  if (firstClear) {
    const solvedAt = Math.floor(now / 1000);
    await Promise.all([
      redis.hSet(udKey, { solvedAt: String(solvedAt), fills: fillOrder(start, actions).join(''), hints: String(hints) }),
      redis.zAdd(keys.leaderboard(day), { member: uid, score: score(moves, hints, solvedAt) }),
      redis.incrBy(keys.solvedCount(day), 1),
      redis.hSet(keys.names(), { [uid]: player.username }),
      day === today ? extendStreak(uid, day) : Promise.resolve(),
    ]);
  }

  const [user, streak, dayStats] = await Promise.all([userDay(uid, day), currentStreak(uid, today), stats(day)]);
  const first = user.firstMoves ?? moves;
  return { moves, par: puzzle.par, perfect: first === puzzle.par && user.hints === 0, firstClear, user, streak, stats: dayStats };
}

/** The share line for a player's first clear of a day, or null if they have not cleared it. */
export async function resultComment(uid: string, day: number): Promise<string | null> {
  const h = await redis.hGetAll(keys.userDay(uid, day));
  const first = num(h.firstMoves);
  if (first == null) return null;
  return commentText(day, first, puzzleForDay(day).par, parseFills(h.fills), num(h.hints) ?? 0);
}

export async function markTutorialDone(uid: string): Promise<void> {
  await redis.hSet(keys.user(uid), { seen: '1' });
}

/** Reserve the one result comment a user may post per day. False if it was already taken. */
export async function claimComment(uid: string, day: number): Promise<boolean> {
  return (await redis.hSetNX(keys.userDay(uid, day), 'commented', '1')) === 1;
}

export async function releaseComment(uid: string, day: number): Promise<void> {
  await redis.hDel(keys.userDay(uid, day), ['commented']);
}
