import type { Color } from '../../shared/rules/types';

/** Paint colors (sRGB). Tuned for vividness and mutual distinctness, including for deuteranopia (pair with socket glyphs). */
export const PAINT: Record<Color, string> = {
  R: '#ff3b4e',
  Y: '#ffc629',
  B: '#2f6bff',
  O: '#ff8a1f',
  G: '#1fc77a',
  P: '#9a5bff',
  M: '#7d6654',
};

export const STAGE = {
  tray: '#f3efe9',
  tile: '#ebe5dd',
  stone: '#d7cbbd',
  socket: '#e6dfd6',
  bgTop: '#fbf7f2',
  bgBottom: '#efe8f3',
};

export const COLOR_NAME: Record<Color, string> = { R: 'red', Y: 'yellow', B: 'blue', O: 'orange', G: 'green', P: 'purple', M: 'mud' };
