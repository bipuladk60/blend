import type { Puzzle } from './puzzle';
import type { Action } from './rules/replay';
import type { Color } from './rules/types';

/** `hinted`: the first clear used at least one hint (ranked after every hint-free clear). */
export type LeaderRow = { username: string; moves: number; hinted: boolean };
export type DayStats = { solvedCount: number; top: LeaderRow[] };
/** `fills`: socket colors in the order the first clear filled them (empty until solved). */
export type UserDay = { firstMoves: number | null; bestMoves: number | null; rank: number | null; fills: Color[]; commented: boolean; hints: number };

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
/** `already` is true when this user had already commented their result for the day (nothing new was posted). */
export type CommentResponse = { ok: true; commentId: string | null; already: boolean };
export type ErrorResponse = { status: 'error'; message: string };
