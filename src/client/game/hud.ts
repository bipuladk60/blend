const ICON = {
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4.5 11.5 9 16" /><path d="M5 11.5h9.5a5 5 0 0 1 0 10H12" /></svg>',
  restart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" /><path d="M4.5 4.5v4h4" /></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18 6.5a7.5 7.5 0 0 1 0 11" /></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></svg>',
};

export type Hud = {
  setMoves(moves: number): void;
  setPar(par: number): void;
  setTitle(day: number, label: string): void;
  setMuted(m: boolean): void;
  setMode(mode: 'play' | 'practice' | 'warmup'): void;
  hint(text: string | null, ms?: number): void;
  pulseUndo(): void;
  hide(): void;
  /** One chip per ring; filled chips are solid. */
  setGoal(rings: { color: string; filled: boolean }[]): void;
  /** Ghost finger demonstrating a swipe; null hides it. */
  ghost(dir: 'up' | 'down' | 'left' | 'right' | null): void;
};

export function createHud(root: HTMLElement, h: { onUndo(): void; onRestart(): void; onMute(): void }): Hud {
  root.innerHTML = `
    <header class="hud-top">
      <div class="hud-title"><span class="wordmark"><svg class="mark" viewBox="0 0 30 20" aria-hidden="true"><defs><clipPath id="mk-a"><circle cx="10" cy="10" r="8.5"/></clipPath></defs><circle cx="10" cy="10" r="8.5" fill="#ff3b4e"/><circle cx="20" cy="10" r="8.5" fill="#2f6bff"/><circle cx="20" cy="10" r="8.5" fill="#9a5bff" clip-path="url(#mk-a)"/></svg>Blend</span><span class="hud-day" data-day></span></div>
      <button class="icon-btn" data-mute aria-label="Mute">${ICON.sound}</button>
    </header>
    <div class="hud-score" aria-live="polite">
      <span class="moves" data-moves>0</span>
      <span class="par">par <b data-par>0</b></span>
    </div>
    <div class="goal" data-goal aria-label="Rings filled"></div>
    <p class="hint" data-hint role="status"></p>
    <div class="ghost" data-ghost aria-hidden="true"><span></span></div>
    <footer class="hud-bottom">
      <button class="pill-btn" data-undo>${ICON.undo}<span>Undo</span></button>
      <button class="pill-btn" data-restart>${ICON.restart}<span>Restart</span></button>
    </footer>`;
  const q = <T extends Element>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`missing ${sel}`);
    return el;
  };
  const moves = q<HTMLElement>('[data-moves]');
  const par = q<HTMLElement>('[data-par]');
  const day = q<HTMLElement>('[data-day]');
  const mute = q<HTMLButtonElement>('[data-mute]');
  const hintEl = q<HTMLElement>('[data-hint]');
  const goal = q<HTMLElement>('[data-goal]');
  const ghostEl = q<HTMLElement>('[data-ghost]');
  const undo = q<HTMLButtonElement>('[data-undo]');
  undo.addEventListener('click', h.onUndo);
  q<HTMLButtonElement>('[data-restart]').addEventListener('click', h.onRestart);
  mute.addEventListener('click', h.onMute);
  // Keep taps on the HUD from becoming swipes.
  root.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => e.stopPropagation()));

  let hintTimer = 0;
  return {
    setMoves(n) {
      moves.textContent = String(n);
      moves.classList.remove('tick');
      void moves.offsetWidth;
      moves.classList.add('tick');
    },
    setPar: (n) => (par.textContent = String(n)),
    setTitle: (n, label) => (day.textContent = n > 0 ? `#${n} · ${label}` : label),
    setMuted(m) {
      mute.innerHTML = m ? ICON.muted : ICON.sound;
      mute.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
    },
    setMode(mode) {
      root.dataset.mode = mode;
    },
    hint(text, ms = 2200) {
      window.clearTimeout(hintTimer);
      hintEl.textContent = text ?? '';
      hintEl.classList.toggle('show', !!text);
      if (text && ms > 0) hintTimer = window.setTimeout(() => hintEl.classList.remove('show'), ms);
    },
    pulseUndo() {
      undo.classList.remove('pulse');
      void undo.offsetWidth;
      undo.classList.add('pulse');
    },
    setGoal(rings) {
      const done = rings.filter((r) => r.filled).length;
      goal.setAttribute('aria-label', `${done} of ${rings.length} rings filled`);
      goal.innerHTML = rings.map((r) => `<i class="${r.filled ? 'on' : ''}" style="--c:${r.color}"></i>`).join('');
    },
    ghost(dir) {
      ghostEl.className = dir ? `ghost show ${dir}` : 'ghost';
    },
    hide() {
      root.classList.add('hidden');
      root.inert = true;
    },
  };
}
