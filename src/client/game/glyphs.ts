import * as THREE from 'three';
import type { Color } from '../../shared/rules/types';
import { PAINT } from './palette';

const cache = new Map<Color, THREE.CanvasTexture>();

/** The floor of an empty ring: a pale disc of the color that fills it, so the target reads at a glance. */
export function glyphTexture(color: Color): THREE.CanvasTexture {
  const hit = cache.get(color);
  if (hit) return hit;
  const n = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Empty reads as empty: a pale tint of the target (about 40% color over cream). A filled ring is the
    // saturated, glossy paint itself.
    ctx.beginPath();
    ctx.arc(n / 2, n / 2, n * 0.47, 0, Math.PI * 2);
    ctx.fillStyle = '#efe7dc';
    ctx.fill();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = PAINT[color];
    ctx.fill();
    ctx.globalAlpha = 1;
    // A soft inner shade so the disc sits inside the well instead of floating on it.
    const g = ctx.createRadialGradient(n / 2, n * 0.4, n * 0.1, n / 2, n / 2, n * 0.47);
    g.addColorStop(0, 'rgba(255,255,255,0.18)');
    g.addColorStop(0.75, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = g;
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(color, tex);
  return tex;
}
