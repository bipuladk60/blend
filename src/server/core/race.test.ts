import { expect } from 'vitest';
import { fmtClock } from '../../shared/clock';
import { puzzleForDay } from '../../shared/vault';
import { test } from '../test';
import { commentText, getState, markJoined, resultComment, startRace, submitSolve } from './game';

const at = (day: number, hour = 12, ms = 0) => Date.UTC(2026, 11, 6 + day, hour) + ms;
const alice = { userId: 't2_a', username: 'alice' };
const bob = { userId: 't2_b', username: 'bob' };
const p3 = puzzleForDay(3);
const hinted = ['hint', ...p3.solution];

async function solve(player: typeof alice, now: number, actions: readonly string[] = p3.solution, race?: boolean) {
  const r = await submitSolve(player, { day: 3, actions: [...actions], race }, now);
  if (!('moves' in r)) throw new Error(r.message);
  return r;
}

test('the clock: m:ss.t', () => {
  expect(fmtClock(42_300)).toBe('0:42.3');
  expect(fmtClock(62_049)).toBe('1:02.0');
  expect(fmtClock(5)).toBe('0:00.0');
});

test('a race needs a hint-free par clear first', async () => {
  expect(await startRace(alice.userId, 3, at(3))).toBe(false);
  const over = await solve(alice, at(3), [p3.solution[0]!, 'restart', ...p3.solution]);
  expect(over.user.canRace).toBe(false);
  expect(await startRace(alice.userId, 3, at(3, 13))).toBe(false);
  expect((await solve(alice, at(3, 13), hinted)).user.canRace).toBe(false);
  const par = await solve(alice, at(3, 14));
  expect(par.user.canRace).toBe(true);
  expect(await startRace(alice.userId, 3, at(3, 15))).toBe(true);
});

test('a race faster than any real player could swipe records nothing', async () => {
  await solve(alice, at(3));
  await startRace(alice.userId, 3, at(3, 13));
  expect((await solve(alice, at(3, 13, p3.par * 120 - 1), p3.solution, true)).raceMs).toBeNull();
  await startRace(alice.userId, 3, at(3, 13));
  expect((await solve(alice, at(3, 13, p3.par * 120), p3.solution, true)).raceMs).toBe(p3.par * 120);
});

test('a race at par records the server-timed clear on the speed board', async () => {
  await solve(alice, at(3));
  await startRace(alice.userId, 3, at(3, 13));
  const r = await solve(alice, at(3, 13, 42_300), p3.solution, true);
  expect(r.raceMs).toBe(42_300);
  expect(r.user.bestMs).toBe(42_300);
  expect(r.stats.fastest).toEqual([{ username: 'alice', ms: 42_300 }]);
  // The first-clear board is untouched.
  expect(r.stats.top).toEqual([{ username: 'alice', moves: p3.par, hinted: false }]);
});

test('a start is single use, and a solve without a start records nothing', async () => {
  await solve(alice, at(3));
  expect((await solve(alice, at(3, 13), p3.solution, true)).raceMs).toBeNull();
  await startRace(alice.userId, 3, at(3, 14));
  expect((await solve(alice, at(3, 14, 30_000), p3.solution, true)).raceMs).toBe(30_000);
  expect((await solve(alice, at(3, 14, 40_000), p3.solution, true)).raceMs).toBeNull();
});

test('hinted, over-par and over-an-hour races record nothing', async () => {
  await solve(alice, at(3));
  await startRace(alice.userId, 3, at(3, 13));
  expect((await solve(alice, at(3, 13, 9_000), hinted, true)).raceMs).toBeNull();
  await startRace(alice.userId, 3, at(3, 13));
  expect((await solve(alice, at(3, 13, 9_000), [p3.solution[0]!, 'restart', ...p3.solution], true)).raceMs).toBeNull();
  await startRace(alice.userId, 3, at(3, 13));
  expect((await solve(alice, at(3, 15), p3.solution, true)).raceMs).toBeNull();
});

test('a slower race keeps the better time; the board orders by time', async () => {
  await solve(alice, at(3));
  await solve(bob, at(3, 12, 1));
  await startRace(alice.userId, 3, at(3, 13));
  await solve(alice, at(3, 13, 30_000), p3.solution, true);
  await startRace(alice.userId, 3, at(3, 14));
  const slower = await solve(alice, at(3, 14, 50_000), p3.solution, true);
  expect(slower.raceMs).toBe(50_000);
  expect(slower.user.bestMs).toBe(30_000);
  await startRace(bob.userId, 3, at(3, 14));
  const b = await solve(bob, at(3, 14, 20_000), p3.solution, true);
  expect(b.stats.fastest).toEqual([
    { username: 'bob', ms: 20_000 },
    { username: 'alice', ms: 30_000 },
  ]);
});

test('the comment carries the best time once there is one', async () => {
  expect(commentText(3, 12, 12, ['R'], 0, 38_100)).toBe('Blend #3 · 12 moves (par 12) 🔴 · ⏱ 0:38.1');
  await solve(alice, at(3));
  await startRace(alice.userId, 3, at(3, 13));
  await solve(alice, at(3, 13, 38_100), p3.solution, true);
  expect(await resultComment(alice.userId, 3)).toMatch(/· ⏱ 0:38\.1$/);
});

test('a requested past day is honoured only within 1..today', async () => {
  expect((await getState(alice, null, at(5), 2)).day).toBe(2);
  expect((await getState(alice, 4, at(5), 9)).day).toBe(4);
  expect((await getState(alice, 4, at(5), 0)).day).toBe(4);
});

test('the week lists up to seven days ending today, with first clears', async () => {
  await solve(alice, at(3));
  const s = await getState(alice, null, at(3));
  expect(s.week).toEqual([
    { day: 1, first: null, par: puzzleForDay(1).par, fills: [] },
    { day: 2, first: null, par: puzzleForDay(2).par, fills: [] },
    { day: 3, first: p3.par, par: p3.par, fills: s.user.fills },
  ]);
  expect((await getState(alice, null, at(10))).week.map((w) => w.day)).toEqual([4, 5, 6, 7, 8, 9, 10]);
});

test('joined round trip', async () => {
  expect((await getState(alice, null, at(3))).joined).toBe(false);
  await markJoined(alice.userId);
  expect((await getState(alice, null, at(3))).joined).toBe(true);
});
