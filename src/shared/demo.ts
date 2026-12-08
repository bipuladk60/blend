import type { Dir } from './rules/types';

/** The feed card's looping demo: red runs into yellow and mixes to orange, which drops into its ring. Proven legal in demo.test.ts. */
export const DEMO: { rows: readonly string[]; moves: readonly Dir[] } = {
  rows: ['....', 'R..Y', '...o'],
  moves: ['right', 'down'],
};
