import { parseRows } from '../puzzle';
import type { State } from './types';

/** Test helper: `.` floor, `#` stone, `r y b o g p` empty socket, `*` filled socket, uppercase = blob on floor. */
export function board(rows: string[]): State {
  return parseRows(rows);
}
