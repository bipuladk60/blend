import * as THREE from 'three';
import type { Color } from '../../shared/rules/types';
import { PAINT } from './palette';

/** Primary shapes: a ring shows the shapes of the paint it needs, so it reads as a recipe and without color vision. */
export const GLYPH: Record<'R' | 'Y' | 'B', string> = { R: 'triangle', Y: 'circle', B: 'square' };
export const RECIPE: Record<Color, ('R' | 'Y' | 'B')[]> = { R: ['R'], Y: ['Y'], B: ['B'], O: ['R', 'Y'], G: ['Y', 'B'], P: ['R', 'B'], M: [] };

const cache = new Map<Color, THREE.CanvasTexture>();

function draw(ctx: CanvasRenderingContext2D, shape: string, n: number, cx = n / 2, scale = 1) {
  const c = n / 2;
  const r = n * 0.3 * scale;
  ctx.save();
  ctx.translate(cx - c, 0);
  ctx.beginPath();
  if (shape === 'triangle') {
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
      ctx.lineTo(c + Math.cos(a) * r * 1.15, c + 0.08 * n + Math.sin(a) * r * 1.15);
    }
  } else if (shape === 'circle') ctx.arc(c, c, r * 0.85, 0, Math.PI * 2);
  else if (shape === 'square') ctx.roundRect(c - r * 0.8, c - r * 0.8, r * 1.6, r * 1.6, n * 0.04);
  else if (shape === 'diamond') {
    ctx.moveTo(c, c - r * 1.05);
    ctx.lineTo(c + r * 1.05, c);
    ctx.lineTo(c, c + r * 1.05);
    ctx.lineTo(c - r * 1.05, c);
  } else if (shape === 'plus') {
    const t = r * 0.42;
    ctx.roundRect(c - r, c - t / 2 - t * 0.1, r * 2, t * 1.2, t * 0.3);
    ctx.roundRect(c - t / 2 - t * 0.1, c - r, t * 1.2, r * 2, t * 0.3);
  } else {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? r * 1.1 : r * 0.48;
      ctx.lineTo(c + Math.cos(a) * rr, c + Math.sin(a) * rr);
    }
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function glyphTexture(color: Color): THREE.CanvasTexture {
  const hit = cache.get(color);
  if (hit) return hit;
  const n = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const parts = RECIPE[color];
    parts.forEach((p, i) => {
      ctx.fillStyle = PAINT[p];
      const cx = parts.length === 1 ? n / 2 : n * (i === 0 ? 0.28 : 0.72);
      draw(ctx, GLYPH[p], n, cx, parts.length === 1 ? 1.1 : 0.78);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(color, tex);
  return tex;
}
