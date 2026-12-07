import { expect, test } from 'vitest';
import { parseRows } from '../../shared/puzzle';
import { applyMove } from '../../shared/rules/move';
import { choreograph, MERGE_MS, slideMs } from './choreo';

test('a plain slide arrives after its slide time', () => {
  const [p] = choreograph(applyMove(parseRows(['R...']), 'right').events);
  expect(p).toMatchObject({ id: 1, from: [0, 0], to: [3, 0], merge: null, drop: null, arrive: slideMs(3) });
});

test('merge waits for the target to arrive', () => {
  // B travels 1 cell, R travels 2 cells then merges.
  const parts = choreograph(applyMove(parseRows(['R.B.']), 'right').events);
  const r = parts.find((p) => p.id === 1);
  expect(r?.merge).toMatchObject({ into: 2, color: 'P' });
  expect(r?.start).toBe(Math.max(slideMs(2), slideMs(1)));
});

test('three in a row: merges queue on the same target', () => {
  const parts = choreograph(applyMove(parseRows(['RYB..']), 'right').events);
  const [y, r] = [parts.find((p) => p.id === 2), parts.find((p) => p.id === 1)];
  expect(r && y && r.start).toBeGreaterThanOrEqual((y?.start ?? 0) + MERGE_MS);
});

test('merge that fills a socket marks thenDrop', () => {
  const s = parseRows(['Y.o#']);
  s.blobs.push({ id: 9, color: 'R', x: 2, y: 0 });
  const [p] = choreograph(applyMove(s, 'right').events);
  expect(p?.merge).toMatchObject({ into: 9, color: 'O', thenDrop: true });
});

test('drop after slide', () => {
  const [p] = choreograph(applyMove(parseRows(['R.r.']), 'right').events);
  expect(p?.drop).toEqual({ at: [2, 0], color: 'R' });
});
