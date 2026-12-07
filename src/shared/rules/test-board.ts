import type { Blob, Cell, Color, State } from './types';

const BLOB = new Set(['R', 'Y', 'B', 'O', 'G', 'P', 'M']);
const SOCKET = new Set(['r', 'y', 'b', 'o', 'g', 'p']);

function toColor(ch: string): Color {
  const up = ch.toUpperCase();
  if (up === 'R' || up === 'Y' || up === 'B' || up === 'O' || up === 'G' || up === 'P' || up === 'M') return up;
  throw new Error(`not a color: ${ch}`);
}

/** Test helper: `.` floor, `#` stone, `r y b o g p` empty socket, `*` filled socket, uppercase = blob on floor. */
export function board(rows: string[]): State {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const cells: Cell[] = [];
  const blobs: Blob[] = [];
  let id = 1;
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (ch === '#') cells.push({ kind: 'stone' });
      else if (ch === '*') cells.push({ kind: 'socket', color: 'R', filled: true });
      else if (SOCKET.has(ch)) cells.push({ kind: 'socket', color: toColor(ch), filled: false });
      else {
        cells.push({ kind: 'floor' });
        if (BLOB.has(ch)) blobs.push({ id: id++, color: toColor(ch), x, y });
      }
    });
  });
  return { w, h, cells, blobs };
}
