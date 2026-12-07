import type { Blob, Cell, Color, Dir, State } from './rules/types';

/** `.` floor, `#` stone, `r y b o g p` empty socket, `*` filled socket, uppercase = blob on floor. */
export type Puzzle = { id: string; w: number; h: number; rows: string[]; par: number; solution: Dir[] };

function toColor(ch: string): Color {
  const up = ch.toUpperCase();
  if (up === 'R' || up === 'Y' || up === 'B' || up === 'O' || up === 'G' || up === 'P' || up === 'M') return up;
  throw new Error(`not a color: ${ch}`);
}

export function parseRows(rows: readonly string[]): State {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const cells: Cell[] = [];
  const blobs: Blob[] = [];
  let id = 1;
  rows.forEach((row, y) => {
    if (row.length !== w) throw new Error(`row ${y} has width ${row.length}, expected ${w}`);
    [...row].forEach((ch, x) => {
      if (ch === '#') cells.push({ kind: 'stone' });
      else if (ch === '*') cells.push({ kind: 'socket', color: 'R', filled: true });
      else if ('rybogp'.includes(ch)) cells.push({ kind: 'socket', color: toColor(ch), filled: false });
      else if (ch === '.') cells.push({ kind: 'floor' });
      else if ('RYBOGPM'.includes(ch)) {
        cells.push({ kind: 'floor' });
        blobs.push({ id: id++, color: toColor(ch), x, y });
      } else throw new Error(`unknown glyph ${JSON.stringify(ch)}`);
    });
  });
  return { w, h, cells, blobs };
}

export function parsePuzzle(p: Puzzle): State {
  const s = parseRows(p.rows);
  if (s.w !== p.w || s.h !== p.h) throw new Error(`puzzle ${p.id}: size mismatch`);
  return s;
}

/** Inverse of parseRows for states whose blobs stand on floor cells. */
export function serializeState(s: State): string[] {
  const rows: string[][] = [];
  for (let y = 0; y < s.h; y++) {
    const row: string[] = [];
    for (let x = 0; x < s.w; x++) {
      const c = s.cells[y * s.w + x];
      if (!c) throw new Error('cell out of range');
      row.push(c.kind === 'stone' ? '#' : c.kind === 'floor' ? '.' : c.filled ? '*' : c.color.toLowerCase());
    }
    rows.push(row);
  }
  for (const b of s.blobs) {
    const row = rows[b.y];
    if (row) row[b.x] = b.color;
  }
  return rows.map((r) => r.join(''));
}
