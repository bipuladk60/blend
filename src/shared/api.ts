import type { Puzzle } from './puzzle';
import type { Action } from './rules/replay';
import type { Color } from './rules/types';

/** `hinted`: the first clear used at least one hint (ranked after every hint-free clear). */
export type LeaderRow = { username: string; moves: number; hinted: boolean };
export type SpeedRow = { username: string; ms: number };
/** `fastest`: best server-timed par clears from races (replays), fastest first. */
export type DayStats = { solvedCount: number; top: LeaderRow[]; fastest: SpeedRow[] };
/** `canRace`: the player has a hint-free par clear of this day, so replays are timed races.
 * `fills`: socket colors in the order the first clear filled them (empty until solved). */
export type UserDay = { firstMoves: number | null; bestMoves: number | null; rank: number | null; fills: Color[]; commented: boolean; hints: number; bestMs: number | null; canRace: boolean };
/** One day in the past-days row; `first` is the player's first-clear moves. */
export type WeekDay = { day: number; first: number | null; par: number; fills: Color[] };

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
  /** The player joined the subreddit through the app. */
  joined: boolean;
  subreddit: string | null;
  week: WeekDay[];
};

/** `race`: this solve ends a timed replay started with POST /api/race/start. */
export type SolveRequest = { day: number; actions: Action[]; race?: boolean };
export type SolveResponse = {
  moves: number;
  par: number;
  perfect: boolean;
  firstClear: boolean;
  user: UserDay;
  streak: number;
  stats: DayStats;
  /** The time this clear recorded on the race board, or null if it was not a timed par clear. */
  raceMs: number | null;
};

export type CommentRequest = { day: number };
/** `already` is true when this user had already commented their result for the day (nothing new was posted). */
export type CommentResponse = { ok: true; commentId: string | null; already: boolean };
export type ErrorResponse = { status: 'error'; message: string };
