const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
export const reducedMotion = (): boolean => !!mq?.matches || new URLSearchParams(location.search).has('reduced');

export function haptic(pattern: number | number[]): void {
  if (reducedMotion()) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported in this webview */
  }
}
