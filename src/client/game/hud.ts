import { fmtClock } from '../../shared/clock';

const ICON = {
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4.5 11.5 9 16" /><path d="M5 11.5h9.5a5 5 0 0 1 0 10H12" /></svg>',
  restart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" /><path d="M4.5 4.5v4h4" /></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18 6.5a7.5 7.5 0 0 1 0 11" /></svg>',
  bulb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" /></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" /></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" /></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>',
  muted: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></svg>',
};

export type Hud = {
  setMoves(moves: number): void;
  setPar(par: number): void;
  setTitle(day: number, label: string): void;
  /** Previous/next day arrows beside the title, and a check when this day is solved; null hides them (lessons, races). */
  setNav(nav: { prev: number | null; next: number | null; solved: boolean } | null): void;
  setMuted(m: boolean): void;
  setMode(mode: 'play' | 'practice' | 'race' | 'warmup'): void;
  /** Big 3-2-1-Go over the board; resolves true at Go, or false if a newer count-in or mode change cancelled it. Reduced motion: Ready, then Go. */
  countIn(reduced: boolean): Promise<boolean>;
  /** Run the race clock from now; `stopClock` freezes it and returns the shown ms. */
  startClock(): void;
  stopClock(): number;
  hint(text: string | null, ms?: number): void;
  pulseUndo(): void;
  /** The dead-end card in the middle of the screen. It never blocks Undo or Restart. */
  deadEnd(on: boolean, boardTop?: () => number): void;
  pulse(which: 'undo' | 'restart' | 'hint'): void;
  /** The Hint button appears once a player has been stuck for a while. */
  showHintButton(on: boolean): void;
  /** A Skip-tutorial button calling `onSkip`; null hides it. */
  showSkip(onSkip: (() => void) | null): void;
  hide(): void;
  /** One chip per ring; filled chips are solid. */
  setGoal(rings: { color: string; filled: boolean }[]): void;
  /** Ghost finger demonstrating a swipe; null hides it. */
  ghost(dir: 'up' | 'down' | 'left' | 'right' | null): void;
  ghosting(): boolean;
};

export function createHud(root: HTMLElement, h: { onUndo(): void; onRestart(): void; onMute(): void; onHint(): void; onDay(day: number): void }): Hud {
  root.innerHTML = `
    <header class="hud-top">
      <div class="hud-title"><span class="wordmark"><svg class="mark" viewBox="0 0 30 20" aria-hidden="true"><defs><clipPath id="mk-a"><circle cx="10" cy="10" r="8.5"/></clipPath></defs><circle cx="10" cy="10" r="8.5" fill="#ff3b4e"/><circle cx="20" cy="10" r="8.5" fill="#2f6bff"/><circle cx="20" cy="10" r="8.5" fill="#9a5bff" clip-path="url(#mk-a)"/></svg>Blend</span><span class="hud-nav"><button class="nav-btn" data-prev hidden>${ICON.prev}</button><span class="hud-day" data-day aria-live="polite"></span><span class="day-done" data-solved hidden aria-label="Solved" role="img">${ICON.check}</span><button class="nav-btn" data-next hidden>${ICON.next}</button></span></div>
      <div class="hud-tools">
        <button class="skip-btn" data-skip hidden aria-label="Skip the tutorial">Skip ›</button>
        <button class="icon-btn" data-mute aria-label="Mute">${ICON.sound}</button>
      </div>
    </header>
    <div class="hud-score" aria-live="polite">
      <span class="moves" data-moves>0</span>
      <span class="par">par <b data-par>0</b></span>
      <span class="clock" data-clock>0:00.0</span>
    </div>
    <div class="countin" data-countin aria-live="assertive"></div>
    <div class="goal" data-goal aria-label="Rings filled"></div>
    <p class="hint" data-hint role="status"></p>
    <p class="sr-only" data-deadend-sr role="alert"></p>
    <div class="deadend" data-deadend aria-hidden="true">
      <b>Dead end</b>
      <span class="full">No way to fill every ring from here.<br />Undo or Restart.</span>
      <span class="mini">· Undo or Restart</span>
    </div>
    <div class="ghost" data-ghost aria-hidden="true"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.5 15.5 12 9 18.5" /></svg></span></div>
    <footer class="hud-bottom">
      <button class="pill-btn" data-undo>${ICON.undo}<span>Undo</span></button>
      <button class="pill-btn" data-restart>${ICON.restart}<span>Restart</span></button>
      <button class="pill-btn hint-btn" data-hintbtn hidden>${ICON.bulb}<span>Hint</span></button>
    </footer>`;
  const q = <T extends Element>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`missing ${sel}`);
    return el;
  };
  const moves = q<HTMLElement>('[data-moves]');
  const par = q<HTMLElement>('[data-par]');
  const day = q<HTMLElement>('[data-day]');
  const prevBtn = q<HTMLButtonElement>('[data-prev]');
  const nextBtn = q<HTMLButtonElement>('[data-next]');
  const solvedEl = q<HTMLElement>('[data-solved]');
  let navTo: { prev: number | null; next: number | null } = { prev: null, next: null };
  prevBtn.addEventListener('click', () => navTo.prev != null && h.onDay(navTo.prev));
  nextBtn.addEventListener('click', () => navTo.next != null && h.onDay(navTo.next));
  const mute = q<HTMLButtonElement>('[data-mute]');
  const hintEl = q<HTMLElement>('[data-hint]');
  const goal = q<HTMLElement>('[data-goal]');
  const ghostEl = q<HTMLElement>('[data-ghost]');
  const deadEl = q<HTMLElement>('[data-deadend]');
  // The visual card is aria-hidden; screen readers hear this live region, which is empty until a real dead end.
  const deadSr = q<HTMLElement>('[data-deadend-sr]');
  const clockEl = q<HTMLElement>('[data-clock]');
  const countEl = q<HTMLElement>('[data-countin]');
  let clockStart = 0;
  let countToken = 0;
  let countTimer = 0;
  let countDone: ((go: boolean) => void) | null = null;
  const cancelCount = () => {
    countToken++;
    window.clearTimeout(countTimer);
    countDone?.(false);
    countDone = null;
    countEl.classList.remove('beat');
    countEl.textContent = '';
  };
  let clockRaf = 0;
  const tickClock = () => {
    clockEl.textContent = fmtClock(performance.now() - clockStart);
    clockRaf = requestAnimationFrame(tickClock);
  };
  const undo = q<HTMLButtonElement>('[data-undo]');
  undo.addEventListener('click', h.onUndo);
  const restart = q<HTMLButtonElement>('[data-restart]');
  restart.addEventListener('click', h.onRestart);
  const hintBtn = q<HTMLButtonElement>('[data-hintbtn]');
  hintBtn.addEventListener('click', h.onHint);
  const btns = { undo, restart, hint: hintBtn };
  const skip = q<HTMLButtonElement>('[data-skip]');
  let onSkip: (() => void) | null = null;
  skip.addEventListener('click', () => onSkip?.());
  mute.addEventListener('click', h.onMute);
  // Keep taps on the HUD from becoming swipes.
  root.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => e.stopPropagation()));

  let hintTimer = 0;
  let deadTimer = 0;
  let deadBoardTop: () => number = () => Infinity;
  const PILL_H = 40;
  /** Under the ring chips when the board leaves room there; otherwise just above Undo/Restart (wide screens). */
  const placeDock = () => {
    const under = goal.getBoundingClientRect().bottom + 12;
    const top = under + PILL_H + 8 <= deadBoardTop() ? under : undo.getBoundingClientRect().top - PILL_H - 14;
    deadEl.style.setProperty('--dock-top', `${Math.round(top)}px`);
  };
  // After the stage has refit the camera for the new size.
  window.addEventListener('resize', () => {
    if (deadEl.classList.contains('docked')) requestAnimationFrame(() => requestAnimationFrame(placeDock));
  });
  return {
    setMoves(n) {
      moves.textContent = String(n);
      moves.classList.remove('tick');
      void moves.offsetWidth;
      moves.classList.add('tick');
    },
    setPar: (n) => (par.textContent = String(n)),
    setTitle(n, label) {
      // Narrow phones show "#12 · Wed"; the rest of the weekday hides in CSS.
      if (n > 0) day.innerHTML = `#${n} · ${label.slice(0, 3)}<span class="wd-rest">${label.slice(3)}</span>`;
      else day.textContent = label;
    },
    setNav(nav) {
      navTo = { prev: nav?.prev ?? null, next: nav?.next ?? null };
      for (const [btn, to, word] of [
        [prevBtn, navTo.prev, 'Previous'],
        [nextBtn, navTo.next, 'Next'],
      ] as const) {
        btn.hidden = nav == null;
        btn.disabled = to == null;
        btn.setAttribute('aria-label', to == null ? `No ${word.toLowerCase()} Blend` : `${word} Blend, #${to}`);
        btn.title = to == null ? '' : `Blend #${to}`;
      }
      solvedEl.hidden = !nav?.solved;
    },
    setMuted(m) {
      mute.innerHTML = m ? ICON.muted : ICON.sound;
      mute.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
    },
    setMode(mode) {
      root.dataset.mode = mode;
      cancelCount();
      // A new mode (or a restarted race) always starts from a stopped, zeroed clock.
      cancelAnimationFrame(clockRaf);
      clockEl.textContent = fmtClock(0);
    },
    countIn(reduced) {
      cancelCount();
      const token = countToken;
      const steps = reduced ? ['Ready', 'Go'] : ['3', '2', '1', 'Go'];
      return new Promise<boolean>((done) => {
        countDone = done;
        let i = 0;
        const show = () => {
          if (token !== countToken) return;
          countEl.textContent = steps[i] ?? '';
          countEl.classList.remove('beat');
          void countEl.offsetWidth;
          countEl.classList.add('beat');
          if (i === steps.length - 1) {
            countDone = null;
            done(true);
            countTimer = window.setTimeout(() => countEl.classList.remove('beat'), 650);
            return;
          }
          i++;
          countTimer = window.setTimeout(show, 650);
        };
        show();
      });
    },
    startClock() {
      cancelAnimationFrame(clockRaf);
      clockStart = performance.now();
      tickClock();
    },
    stopClock() {
      cancelAnimationFrame(clockRaf);
      const ms = performance.now() - clockStart;
      clockEl.textContent = fmtClock(ms);
      return ms;
    },
    hint(text, ms = 2200) {
      window.clearTimeout(hintTimer);
      hintEl.textContent = text ?? '';
      hintEl.classList.toggle('show', !!text);
      if (text && ms > 0) hintTimer = window.setTimeout(() => hintEl.classList.remove('show'), ms);
    },
    deadEnd(on, boardTop) {
      window.clearTimeout(deadTimer);
      if (!on) {
        deadEl.classList.remove('show', 'docked');
        deadSr.textContent = '';
        return;
      }
      if (boardTop) deadBoardTop = boardTop;
      if (deadEl.classList.contains('show')) return;
      deadSr.textContent = 'Dead end. No way to fill every ring from here. Undo or Restart.';
      // Centered first so it is noticed, then it tucks away so the whole board is visible while the player
      // chooses between Undo and Restart.
      deadEl.classList.add('show');
      deadTimer = window.setTimeout(() => {
        placeDock();
        deadEl.classList.add('docked');
      }, 1500);
    },
    pulseUndo() {
      this.pulse('undo');
    },
    pulse(which) {
      const b = btns[which];
      b.classList.remove('pulse');
      void b.offsetWidth;
      b.classList.add('pulse');
    },
    showSkip(fn) {
      onSkip = fn;
      skip.hidden = !fn;
    },
    showHintButton(on) {
      hintBtn.hidden = !on;
    },
    setGoal(rings) {
      const done = rings.filter((r) => r.filled).length;
      goal.setAttribute('aria-label', `${done} of ${rings.length} rings filled`);
      goal.innerHTML = rings.map((r) => `<i class="${r.filled ? 'on' : ''}" style="--c:${r.color}"></i>`).join('');
    },
    ghost(dir) {
      ghostEl.className = dir ? `ghost show ${dir}` : 'ghost';
    },
    ghosting: () => ghostEl.classList.contains('show'),
    hide() {
      root.classList.add('hidden');
      root.inert = true;
    },
  };
}
