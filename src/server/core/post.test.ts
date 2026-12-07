import { expect } from 'vitest';
import { test } from '../test';
import { createDailyPost, postTitle } from './post';

test('titles name the weekday', () => {
  expect(postTitle(1)).toBe('Blend #1 · Monday');
  expect(postTitle(7)).toBe('Blend #7 · Sunday');
});

test('only one post per day', async () => {
  const now = Date.UTC(2026, 11, 8, 0, 5);
  const first = await createDailyPost(now);
  const second = await createDailyPost(now + 3_600_000);
  expect(first.created).toBe(true);
  expect(second).toEqual({ created: false, postId: first.postId });
});
