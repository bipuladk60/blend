import type { Puzzle } from './puzzle';

// The first-run lessons live apart from the daily vault so the client bundle never pulls in vault.json
// (every future day with its solution). Do not import ./vault here.

/** First-run lesson 1: slide paint into its own ring. */
export const LESSON_SLIDE: Puzzle = {
  id: 'lesson-slide',
  w: 4,
  h: 3,
  rows: ['....', 'R..r', '....'],
  par: 1,
  solution: ['right'],
};

/** First-run lesson 2: red + yellow mix into orange. */
export const WARMUP: Puzzle = {
  id: 'warmup',
  w: 4,
  h: 3,
  rows: ['R..Y', '....', 'o...'],
  par: 2,
  solution: ['left', 'down'],
};

/** First-run lesson 3: paint slides until it hits something; a stone is the brake that parks blue on its row. */
export const LESSON_STONES: Puzzle = {
  id: 'lesson-stones',
  w: 5,
  h: 4,
  rows: ['..R#B', '.b...', 'r#..#', '.....'],
  par: 3,
  solution: ['down', 'left', 'up'],
};

/** First-run lesson 4: a mixed color plus anything is mud. Swiping sideways first piles red, yellow and blue into mud (a dead end). */
export const LESSON_MUD: Puzzle = {
  id: 'lesson-mud',
  w: 5,
  h: 5,
  rows: ['.....', '....o', 'Y.RB.', '#....', '...b.'],
  par: 4,
  solution: ['down', 'up', 'right', 'down'],
};

/** First-run lesson 5: a small daily. Three rings, two dead-end openings, no finger. */
export const LESSON_MINI: Puzzle = {
  id: 'lesson-mini',
  w: 5,
  h: 5,
  rows: ['g....', '..YB.', '#..Y.', '..RrR', '#..o.'],
  par: 6,
  solution: ['left', 'up', 'right', 'down', 'left', 'right'],
};

/** The first-run tutorial in order. The first two are guided and required; the rest can be skipped. */
export const LESSONS: readonly Puzzle[] = [LESSON_SLIDE, WARMUP, LESSON_STONES, LESSON_MUD, LESSON_MINI];
