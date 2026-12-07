import type { Dir } from '../../shared/rules/types';

/** Dominant axis must beat the other by 1.4x so diagonal drags don't misfire. */
export function swipeDir(dx: number, dy: number, minPx: number): Dir | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < minPx) return null;
  if (ax > ay * 1.4) return dx > 0 ? 'right' : 'left';
  if (ay > ax * 1.4) return dy > 0 ? 'down' : 'up';
  return null;
}

const KEYS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
};

export type InputHandlers = { onDir(d: Dir): void; onUndo(): void; onRestart(): void; onHint?(): void };

/** Pointer swipes anywhere on `el` (fires as soon as the threshold is crossed) plus keyboard. */
export function attachInput(el: HTMLElement, h: InputHandlers): () => void {
  let start: { x: number; y: number; id: number } | null = null;
  const minPx = () => Math.max(18, Math.min(window.innerWidth, window.innerHeight) * 0.05);
  const down = (e: PointerEvent) => {
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const move = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    const d = swipeDir(e.clientX - start.x, e.clientY - start.y, minPx());
    if (d) {
      start = null;
      h.onDir(d);
    }
  };
  const up = () => {
    start = null;
  };
  const key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const d = KEYS[e.key];
    if (d) {
      e.preventDefault();
      h.onDir(d);
    } else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') h.onUndo();
    else if (e.key === 'r' || e.key === 'R') h.onRestart();
    else if (e.key === 'h' || e.key === 'H') h.onHint?.();
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  window.addEventListener('keydown', key);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    window.removeEventListener('keydown', key);
  };
}
