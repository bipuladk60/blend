import { expect, test } from 'vitest';
import { DEMO } from './demo';
import { applyMove } from './rules/move';
import { board } from './rules/test-board';

test('the feed card demo is a real Blend solve: red + yellow make orange, orange fills its ring', () => {
  const first = applyMove(board([...DEMO.rows]), DEMO.moves[0]!);
  expect(first.events).toContainEqual(expect.objectContaining({ t: 'merge', color: 'O', at: [3, 1] }));
  expect(first.solved).toBe(false);
  const second = applyMove(first.state, DEMO.moves[1]!);
  // Filling a ring uses the paint up.
  expect(second.state.blobs).toEqual([]);
  expect(second.state.cells[2 * 4 + 3]).toEqual(expect.objectContaining({ kind: 'socket', filled: true }));
  expect(second.solved).toBe(true);
});
