import { gsap } from 'gsap';
import type { SolveResponse } from '../../shared/api';
import type { Color } from '../../shared/rules/types';
import { PAINT } from './palette';
import { reducedMotion } from './motion';

export type ResultInput = {
  day: number;
  weekday: string;
  result: SolveResponse;
  fills: Color[];
  loggedIn: boolean;
  /** The player already posted their result comment for this day. */
  commented: boolean;
  practice: boolean;
  /** Opened from a saved result: show final numbers, no count-up. */
  reopened: boolean;
  msUntilNext: number;
};

export type ResultHandlers = { onComment(): Promise<boolean>; onRetry(): void };

const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true" class="flame"><path d="M12 2.5c.6 3.2 4.8 5.6 4.8 10.2A4.8 4.8 0 0 1 12 17.5a4.8 4.8 0 0 1-4.8-4.8c0-2 1-3.4 2.2-4.6.3 1.7 1.2 2.7 2.4 3 .2-3.2-.4-6 .2-8.6Z"/></svg>';

const fmtCountdown = (ms: number) => {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${Math.floor((ms % 60_000) / 1000)}s`;
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function showResult(root: HTMLElement, r: ResultInput, h: ResultHandlers): () => void {
  const { result } = r;
  const over = result.moves - result.par;
  const hints = result.user.hints;
  const hintNote = hints > 0 ? `, with ${hints} ${hints === 1 ? 'hint' : 'hints'}` : '';
  const headline = r.practice ? (over <= 0 ? 'Par!' : 'Practice clear') : result.perfect ? 'Perfect' : 'Solved';
  const sub = r.practice
    ? `Your first clear stays on the board`
    : result.perfect
      ? 'You matched the best possible solution'
      : over <= 0
        ? `At par${hintNote}. Hint-free clears rank higher.`
        : `${over} over par${hintNote}. The best solution takes ${result.par}.`;
  const rank = result.user.rank;
  const top = result.stats.top
    .map((row, i) => `<li><span class="rk">${i + 1}</span><span class="nm">u/${esc(row.username)}</span><span class="mv">${row.hinted ? '<i class="hinted" title="Used hints">💡</i>' : ''}${row.moves}</span></li>`)
    .join('');

  root.innerHTML = `
    <div class="sheet" role="dialog" aria-labelledby="res-h">
      <div class="res-head">
        <div class="chips">${r.fills.map((c) => `<span class="chip" style="--c:${PAINT[c]}"></span>`).join('')}</div>
        <h2 id="res-h">${headline}</h2>
        <p class="res-sub">${sub}</p>
      </div>
      <div class="res-stats">
        <div class="stat"><b data-count="${result.moves}">0</b><span>moves</span></div>
        <div class="stat"><b>${result.par}</b><span>par</span></div>
        <div class="stat streak"><b>${FLAME}<span data-count="${result.streak}">0</span></b><span>day streak</span></div>
      </div>
      <div class="res-board">
        <p class="res-rank">${rank ? `You’re <b>#${rank}</b> of ${result.stats.solvedCount.toLocaleString()} solvers today` : `${result.stats.solvedCount.toLocaleString()} solvers today`}</p>
        ${top ? `<ol class="top">${top}</ol>` : ''}
      </div>
      <div class="res-actions">
        ${
          r.loggedIn
            ? r.commented
              ? `<button class="btn ghost" disabled>✓ Already in the comments</button>`
              : `<button class="btn primary" data-comment>Comment my result</button>`
            : `<p class="res-note">Log in to Reddit to save your streak and share your result.</p>`
        }
        ${over > 0 ? `<button class="btn ghost" data-retry>Try again for par</button>` : r.practice ? '' : `<button class="btn ghost" data-retry>Play again</button>`}
      </div>
      <p class="res-next">Next Blend in <b data-next>${fmtCountdown(r.msUntilNext)}</b></p>
    </div>`;
  root.hidden = false;

  const started = performance.now();
  const nextEl = root.querySelector<HTMLElement>('[data-next]');
  const timer = window.setInterval(() => {
    if (nextEl) nextEl.textContent = fmtCountdown(Math.max(0, r.msUntilNext - (performance.now() - started)));
  }, 1000);

  const comment = root.querySelector<HTMLButtonElement>('[data-comment]');
  comment?.addEventListener('click', () => {
    comment.disabled = true;
    comment.textContent = 'Posting…';
    h.onComment()
      .then((already) => {
        comment.textContent = already ? 'Already in the comments' : 'Posted to the comments';
        comment.classList.add('done');
      })
      .catch(() => {
        comment.disabled = false;
        comment.textContent = 'Try posting again';
      });
  });
  root.querySelector<HTMLButtonElement>('[data-retry]')?.addEventListener('click', h.onRetry);
  root.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => e.stopPropagation()));

  const calm = reducedMotion();
  const sheet = root.querySelector('.sheet');
  const tl = gsap.timeline();
  if (calm) tl.fromTo(sheet, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0);
  else {
    tl.fromTo(sheet, { y: 80, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.6, ease: 'expo.out' }, 0.3);
    tl.from(root.querySelectorAll('.chip'), { scale: 0, duration: 0.5, stagger: 0.07, ease: 'back.out(3)' }, 0.5);
    tl.from(root.querySelectorAll('.res-head h2, .res-sub, .stat, .res-board, .res-actions > *, .res-next'), { y: 14, opacity: 0, duration: 0.5, stagger: 0.05, ease: 'power3.out' }, 0.35);
  }
  root.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count ?? 0);
    if (calm || r.reopened) {
      el.textContent = String(end);
      return;
    }
    const o = { v: calm || r.reopened ? end : 0 };
    tl.to(o, { v: end, duration: 0.8, ease: 'power2.out', onUpdate: () => (el.textContent = String(Math.round(o.v))) }, 0.6);
  });

  return () => {
    window.clearInterval(timer);
    tl.kill();
    root.hidden = true;
    root.innerHTML = '';
  };
}
