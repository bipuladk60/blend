import { expect } from 'vitest';
import { parsePuzzle } from '../../shared/puzzle';
import { puzzleForDay } from '../../shared/vault';
import { test } from '../test';
import { claimComment, commentText, getState, markTutorialDone, releaseComment, submitSolve } from './game';

const at = (day: number, hour = 12) => Date.UTC(2026, 11, 6 + day, hour);
const win = (day: number) => puzzleForDay(day).solution;
const userA = { userId: 't2_a', username: 'alice' };
const userB = { userId: 't2_b', username: 'bob' };

test('fresh state: first time, nothing solved', async () => {
  const s = await getState(userA, null, at(3));
  expect(s.day).toBe(3);
  expect(s.isToday).toBe(true);
  expect(s.firstTime).toBe(true);
  expect(s.user).toEqual({ firstMoves: null, bestMoves: null, rank: null, fills: [], commented: false, hints: 0, bestMs: null, canRace: false });
  expect(s.streak).toBe(0);
  expect(s.stats).toEqual({ solvedCount: 0, top: [], fastest: [] });
  // A reload mid-tutorial keeps the tutorial; it ends only when the player finishes or skips it.
  expect((await getState(userA, null, at(3))).firstTime).toBe(true);
  await markTutorialDone(userA.userId);
  expect((await getState(userA, null, at(3))).firstTime).toBe(false);
});

test('post day wins over the clock', async () => {
  const s = await getState(userA, 2, at(5));
  expect(s.day).toBe(2);
  expect(s.isToday).toBe(false);
  expect(s.puzzle).toEqual(puzzleForDay(2));
});

test('a verified first clear is recorded and ranked', async () => {
  const r = await submitSolve(userA, { day: 3, actions: win(3) }, at(3));
  if (!('moves' in r)) throw new Error(r.message);
  expect(r.moves).toBe(puzzleForDay(3).par);
  expect(r.perfect).toBe(true);
  expect(r.firstClear).toBe(true);
  expect(r.user.rank).toBe(1);
  expect(r.streak).toBe(1);
  expect(r.stats).toEqual({ solvedCount: 1, top: [{ username: 'alice', moves: r.moves, hinted: false }], fastest: [] });
});

test('a replay with fewer moves updates best but not the leaderboard', async () => {
  const p = puzzleForDay(3);
  const sloppy = ['undo', ...p.solution.slice(0, 1), 'restart', ...p.solution] as const;
  const first = await submitSolve(userA, { day: 3, actions: [...sloppy] }, at(3));
  if (!('moves' in first)) throw new Error(first.message);
  expect(first.moves).toBe(p.par + 1);
  expect(first.perfect).toBe(false);
  const second = await submitSolve(userA, { day: 3, actions: p.solution }, at(3, 13));
  if (!('moves' in second)) throw new Error(second.message);
  expect(second.firstClear).toBe(false);
  expect(second.user).toMatchObject({ firstMoves: p.par + 1, bestMoves: p.par });
  expect(second.stats.top).toEqual([{ username: 'alice', moves: p.par + 1, hinted: false }]);
  expect(second.stats.solvedCount).toBe(1);
});

test('ranking: fewer moves first, then earlier solve', async () => {
  const p = puzzleForDay(3);
  await submitSolve(userA, { day: 3, actions: [p.solution[0] ?? 'up', 'restart', ...p.solution] }, at(3, 1));
  await submitSolve(userB, { day: 3, actions: p.solution }, at(3, 2));
  const c = await submitSolve({ userId: 't2_c', username: 'cara' }, { day: 3, actions: p.solution }, at(3, 3));
  if (!('moves' in c)) throw new Error(c.message);
  expect(c.stats.top.map((r) => r.username)).toEqual(['bob', 'cara', 'alice']);
  expect(c.user.rank).toBe(2);
});

test('hinted clears rank after every hint-free clear and are never perfect', async () => {
  const p = puzzleForDay(3);
  const h = await submitSolve(userA, { day: 3, actions: ['hint', ...p.solution] }, at(3, 1));
  if (!('moves' in h)) throw new Error(h.message);
  expect(h.perfect).toBe(false);
  expect(h.user.hints).toBe(1);
  const late = await submitSolve(userB, { day: 3, actions: [p.solution[0] ?? 'up', 'restart', ...p.solution] }, at(3, 5));
  if (!('moves' in late)) throw new Error(late.message);
  expect(late.stats.top).toEqual([
    { username: 'bob', moves: p.par + 1, hinted: false },
    { username: 'alice', moves: p.par, hinted: true },
  ]);
});

test('comment text marks hints', () => {
  expect(commentText(3, 12, 12, ['O'], 2)).toBe('Blend #3 · 12 moves (par 12) 🟠 · 💡2 hints');
  expect(commentText(3, 12, 12, ['O'], 1)).toBe('Blend #3 · 12 moves (par 12) 🟠 · 💡1 hint');
});

test.each([
  ['an unsolved log', (d: number) => win(d).slice(0, 1)],
  ['an unknown action', (d: number) => [...win(d), 'jump']],
  ['too many actions', () => Array.from({ length: 501 }, () => 'undo')],
  ['a non-array', () => 'right'],
])('rejects %s and records nothing', async (_name, make) => {
  const r = await submitSolve(userA, { day: 3, actions: make(3) }, at(3));
  expect(r).toMatchObject({ status: 'error' });
  expect((await getState(userA, 3, at(3))).stats.solvedCount).toBe(0);
});

test('rejects a day in the future', async () => {
  const r = await submitSolve(userA, { day: 9, actions: win(9) }, at(3));
  expect(r).toMatchObject({ status: 'error' });
});

test('a late solve counts for its day but does not extend the streak', async () => {
  const r = await submitSolve(userA, { day: 2, actions: win(2) }, at(3));
  if (!('moves' in r)) throw new Error(r.message);
  expect(r.stats.solvedCount).toBe(1);
  expect(r.streak).toBe(0);
});

test('streaks grow on consecutive days and reset after a gap', async () => {
  for (const d of [3, 4, 5]) await submitSolve(userA, { day: d, actions: win(d) }, at(d));
  expect((await getState(userA, null, at(5))).streak).toBe(3);
  expect((await getState(userA, null, at(6))).streak).toBe(3); // today not solved yet, still alive
  expect((await getState(userA, null, at(7))).streak).toBe(0); // missed day 6
  await submitSolve(userA, { day: 7, actions: win(7) }, at(7));
  expect((await getState(userA, null, at(7))).streak).toBe(1);
});

test('logged-out players get a result but nothing is stored', async () => {
  const r = await submitSolve(null, { day: 3, actions: win(3) }, at(3));
  if (!('moves' in r)) throw new Error(r.message);
  expect(r.user.rank).toBeNull();
  expect(r.stats.solvedCount).toBe(0);
});

test('comment text lists the fills in order', () => {
  const p = puzzleForDay(3);
  const text = commentText(3, p.par + 1, p.par, ['P', 'G', 'O']);
  expect(text).toBe(`Blend #3 · ${p.par + 1} moves (par ${p.par}) 🟣🟢🟠`);
  expect(parsePuzzle(p).w).toBeGreaterThan(0);
});

test('result comment: one claim per user per day; a released claim can be taken again', async () => {
  expect(await claimComment('t2_c', 4)).toBe(true);
  expect(await claimComment('t2_c', 4)).toBe(false);
  expect(await claimComment('t2_c', 5)).toBe(true);
  await releaseComment('t2_c', 4);
  expect(await claimComment('t2_c', 4)).toBe(true);
});

test('reopen state carries the fill order and the commented flag', async () => {
  const r = await submitSolve(userB, { day: 2, actions: win(2) }, at(2));
  if (!('moves' in r)) throw new Error(r.message);
  const before = await getState(userB, 2, at(2));
  expect(before.user.firstMoves).toBe(puzzleForDay(2).par);
  expect(before.user.fills.length).toBe(parsePuzzle(puzzleForDay(2)).cells.filter((c) => c.kind === 'socket').length);
  expect(before.user.commented).toBe(false);
  expect(await claimComment(userB.userId, 2)).toBe(true);
  expect((await getState(userB, 2, at(2))).user.commented).toBe(true);
});
