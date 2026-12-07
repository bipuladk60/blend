import type { Puzzle } from './puzzle';
import type { Action } from './rules/replay';

export type LeaderRow = { username: string; moves: number };
export type DayStats = { solvedCount: number; top: LeaderRow[] };
export type UserDay = { firstMoves: number | null; bestMoves: number | null; rank: number | null };

export type StateResponse = {
  day: number;
  isToday: boolean;
  puzzle: Puzzle;
  username: string | null;
  firstTime: boolean;
  user: UserDay;
  streak: number;
  stats: DayStats;
  msUntilNext: number;
};

export type SolveRequest = { day: number; actions: Action[] };
export type SolveResponse = {
  moves: number;
  par: number;
  perfect: boolean;
  firstClear: boolean;
  user: UserDay;
  streak: number;
  stats: DayStats;
};

export type CommentRequest = { day: number };
export type CommentResponse = { ok: true; commentId: string };
export type ErrorResponse = { status: 'error'; message: string };
