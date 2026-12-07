import { describe, expect, test } from 'vitest';
import { applyMove } from './move';
import { board } from './test-board';
import type { State } from './types';

const colors = (s: State) => s.blobs.map((b) => `${b.color}@${b.x},${b.y}`).sort();

describe('applyMove', () => {
  test('slides to wall', () => {
    const r = applyMove(board(['R..']), 'right');
    expect(colors(r.state)).toEqual(['R@2,0']);
    expect(r.events).toEqual([{ t: 'slide', id: 1, from: [0, 0], to: [2, 0] }]);
    expect(r.changed).toBe(true);
  });

  test('stops before stone', () => {
    expect(colors(applyMove(board(['R.#.']), 'right').state)).toEqual(['R@1,0']);
  });

  test('merge: moving blob merges into the settled one, which keeps its id', () => {
    const r = applyMove(board(['R.B']), 'right');
    expect(r.state.blobs).toEqual([{ id: 2, color: 'P', x: 2, y: 0 }]);
    expect(r.events).toEqual([
      { t: 'slide', id: 1, from: [0, 0], to: [1, 0] },
      { t: 'merge', into: 2, from: 1, color: 'P', at: [2, 0] },
    ]);
  });

  test('three in a row collapse into one blob', () => {
    const r = applyMove(board(['RYB..']), 'right');
    expect(colors(r.state)).toEqual(['M@4,0']);
  });

  test('drops into its own socket and solves', () => {
    const r = applyMove(board(['R.r.']), 'right');
    expect(r.state.blobs).toEqual([]);
    expect(r.state.cells[2]).toEqual({ kind: 'socket', color: 'R', filled: true });
    expect(r.events.at(-1)).toEqual({ t: 'drop', id: 1, color: 'R', at: [2, 0] });
    expect(r.solved).toBe(true);
  });

  test('passes over a socket of another color', () => {
    const r = applyMove(board(['R.b.']), 'right');
    expect(colors(r.state)).toEqual(['R@3,0']);
    expect(r.state.cells[2]).toEqual({ kind: 'socket', color: 'B', filled: false });
    expect(r.solved).toBe(false);
  });

  test('a filled socket is solid', () => {
    expect(colors(applyMove(board(['R.*.']), 'right').state)).toEqual(['R@1,0']);
  });

  test('a blob that stops on its own socket drops in', () => {
    const r = applyMove(board(['Rr#']), 'right');
    expect(r.state.blobs).toEqual([]);
    expect(r.solved).toBe(true);
  });

  test('a merge that makes the socket color drops in the same move', () => {
    // R stands on an empty orange socket with a stone right of it; Y slides in from the left.
    const s = board(['Y.o#']);
    s.blobs.push({ id: 9, color: 'R', x: 2, y: 0 });
    const r = applyMove(s, 'right');
    expect(r.state.blobs).toEqual([]);
    expect(r.events.map((e) => e.t)).toEqual(['slide', 'merge', 'drop']);
    expect(r.solved).toBe(true);
  });

  test('a move that changes nothing reports no change and no events', () => {
    const s = board(['..R']);
    const r = applyMove(s, 'right');
    expect(r.changed).toBe(false);
    expect(r.events).toEqual([]);
    expect(r.state).toEqual(s);
  });

  test('vertical moves', () => {
    expect(colors(applyMove(board(['R', '.', '.']), 'down').state)).toEqual(['R@0,2']);
    expect(colors(applyMove(board(['.', '.', 'B']), 'up').state)).toEqual(['B@0,0']);
    expect(colors(applyMove(board(['.R']), 'left').state)).toEqual(['R@0,0']);
  });

  test('does not mutate its input', () => {
    const s = board(['R.B', '.r.']);
    const snapshot = structuredClone(s);
    applyMove(s, 'right');
    applyMove(s, 'down');
    expect(s).toEqual(snapshot);
  });

  test('a board with no sockets is never solved', () => {
    expect(applyMove(board(['R..']), 'right').solved).toBe(false);
  });
});
