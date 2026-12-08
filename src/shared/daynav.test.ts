import { expect, test } from 'vitest';
import type { WeekDay } from './api';
import { dayNav } from './daynav';

const week = (from: number, to: number): WeekDay[] => Array.from({ length: to - from + 1 }, (_, i) => ({ day: from + i, first: null, par: 10, fills: [] }));

test('day 1 has no previous day, and today has no next day', () => {
  expect(dayNav(1, week(1, 2))).toEqual({ prev: null, next: 2 });
  expect(dayNav(2, week(1, 2))).toEqual({ prev: 1, next: null });
});

test('days older than the week row still step both ways', () => {
  expect(dayNav(3, week(4, 10))).toEqual({ prev: 2, next: 4 });
  expect(dayNav(1, week(4, 10))).toEqual({ prev: null, next: 2 });
});

test('a lone first day has nowhere to go', () => {
  expect(dayNav(1, week(1, 1))).toEqual({ prev: null, next: null });
  expect(dayNav(1, [])).toEqual({ prev: null, next: null });
});
