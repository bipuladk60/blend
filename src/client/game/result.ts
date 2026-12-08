import { gsap } from 'gsap';
import type { SolveResponse, WeekDay } from '../../shared/api';
import { fmtClock } from '../../shared/clock';
import { dayNav } from '../../shared/daynav';
import type { Color } from '../../shared/rules/types';
import { PAINT } from './palette';
import { reducedMotion } from './motion';

export type ResultInput = {
  day: number;
  weekday: string;
  result: SolveResponse;
  fills: Color[];
  loggedIn: boolean;
  username: string | null;
  /** The player already posted their result comment for this day. */
  commented: boolean;
  /** Comments go under the post's own day; a past day played from the week row cannot comment here. */
  canComment: boolean;
  practice: boolean;
  /** This result ends a timed race. */
  race: boolean;
  /** The server never got the race start, so the race could not be timed. */
  timerFailed?: boolean;
  /** Opened from a saved result: show final numbers, no count-up. */
  reopened: boolean;
  msUntilNext: number;
  subreddit: string | null;
  joined: boolean;
  week: WeekDay[];
};

export type ResultHandlers = {
  onComment(): Promise<boolean>;
  onRetry(): void;
  onJoin(): Promise<void>;
  onDay(day: number): void;
};

/** Small inline icons that sit in a line of text (emoji render differently on every platform). */
const STOPWATCH = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5" /><path d="M12 13.5V9.5M10 2.5h4M12 2.5V6" /></svg>';
const BULB = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3Z" /></svg>';
const CHECK = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>';
const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true" class="flame"><path d="M12 2.5c.6 3.2 4.8 5.6 4.8 10.2A4.8 4.8 0 0 1 12 17.5a4.8 4.8 0 0 1-4.8-4.8c0-2 1-3.4 2.2-4.6.3 1.7 1.2 2.7 2.4 3 .2-3.2-.4-6 .2-8.6Z"/></svg>';
const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const TOP = 3;

const fmtCountdown = (ms: number) => {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${Math.floor((ms % 60_000) / 1000)}s`;
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A solved day's chip is painted with the colors the player filled, in order. */
function chipPaint(fills: Color[]): string {
  if (fills.length === 0) return '#c9c2ba';
  if (fills.length === 1) return PAINT[fills[0]!];
  const step = 100 / fills.length;
  return `conic-gradient(${fills.map((c, i) => `${PAINT[c]} ${i * step}% ${(i + 1) * step}%`).join(', ')})`;
}

const STEP_ICON = {
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" /></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" /></svg>',
};

/** ‹ › steps one day back or forward, so days older than the week row stay reachable. */
function stepBtn(to: number | null, dir: 'prev' | 'next'): string {
  const word = dir === 'prev' ? 'Previous' : 'Next';
  if (to == null) return `<button class="wk-step" disabled aria-label="No ${word.toLowerCase()} Blend">${STEP_ICON[dir]}</button>`;
  return `<button class="wk-step" data-day="${to}" aria-label="${word} Blend, #${to}" title="Blend #${to}">${STEP_ICON[dir]}</button>`;
}

function weekRow(r: ResultInput): string {
  const { prev, next } = dayNav(r.day, r.week);
  if (r.week.length < 2 && prev == null && next == null) return '';
  const chips = r.week
    .map((w) => {
      const solved = w.first != null;
      const label = `Blend #${w.day}${solved ? `, solved in ${w.first}` : ', not solved yet'}`;
      const cls = ['wk-chip', solved ? 'solved' : '', solved && w.first === w.par ? 'par' : '', w.day === r.day ? 'here' : ''].join(' ');
      return `<button class="${cls}" data-day="${w.day}" aria-label="${label}"${w.day === r.day ? ' aria-current="true"' : ''} style="--paint:${chipPaint(w.fills)}" title="#${w.day} · ${WEEKDAY_INITIALS[(w.day - 1) % 7]}"><span>${w.day}</span></button>`;
    })
    .join('');
  return `<div class="week"><span class="wk-l">This week</span><div class="wk">${stepBtn(prev, 'prev')}${chips}${stepBtn(next, 'next')}</div></div>`;
}

export function showResult(root: HTMLElement, r: ResultInput, h: ResultHandlers): () => void {
  const { result } = r;
  const over = result.moves - result.par;
  const hints = result.user.hints;
  const best = result.user.bestMs;
  const hintNote = hints > 0 ? `, with ${hints} ${hints === 1 ? 'hint' : 'hints'}` : '';
  const fastRank = r.username ? result.stats.fastest.findIndex((row) => row.username === r.username) + 1 : 0;

  let headline: string;
  let sub: string;
  if (r.race && result.raceMs != null) {
    headline = fmtClock(result.raceMs);
    sub = best != null && result.raceMs <= best ? `New best${fastRank ? ` · #${fastRank} fastest today` : ''}` : `Your best is ${fmtClock(best ?? result.raceMs)}`;
  } else if (r.race) {
    headline = 'Not timed';
    sub = r.timerFailed ? 'Couldn’t start the timer. Try another race.' : 'Only hint-free clears at par are timed.';
  } else if (r.practice) {
    headline = over <= 0 ? 'Par!' : 'Practice clear';
    sub = over <= 0 && hints === 0 ? 'Now race it against the clock' : 'Your first clear stays on the board';
  } else {
    headline = result.perfect ? 'Perfect' : 'Solved';
    sub = result.perfect
      ? 'You matched the best possible solution'
      : over <= 0
        ? `At par${hintNote}. Hint-free clears rank higher.`
        : `${over} over par${hintNote}. The best solution takes ${result.par}.`;
  }

  const rank = result.user.rank;
  const movesRows = result.stats.top
    .slice(0, TOP)
    .map((row, i) => `<li><span class="rk">${i + 1}</span><span class="nm">u/${esc(row.username)}</span><span class="mv">${row.hinted ? `<i class="hinted" role="img" aria-label="Used hints" title="Used hints">${BULB}</i>` : ''}${row.moves}</span></li>`)
    .join('');
  const fastRows = result.stats.fastest
    .slice(0, TOP)
    .map((row, i) => `<li><span class="rk">${i + 1}</span><span class="nm">u/${esc(row.username)}</span><span class="mv">${fmtClock(row.ms)}</span></li>`)
    .join('');
  const lists = {
    moves: {
      line: rank ? `You’re <b>#${rank}</b> of ${result.stats.solvedCount.toLocaleString()} solvers` : `${result.stats.solvedCount.toLocaleString()} solvers`,
      rows: movesRows,
      empty: 'No solvers yet',
    },
    fast: {
      line: best != null ? `Your best <b>${fmtClock(best)}</b>${fastRank ? ` · #${fastRank}` : ''}` : 'Fastest par clears',
      rows: fastRows,
      empty: 'No times yet. Race it first.',
    },
  };
  let tab: 'moves' | 'fast' = r.race ? 'fast' : 'moves';
  const listHtml = (t: 'moves' | 'fast') => `<p class="res-rank">${lists[t].line}</p>${lists[t].rows ? `<ol class="top">${lists[t].rows}</ol>` : `<p class="res-empty">${lists[t].empty}</p>`}`;

  const canRace = r.loggedIn && result.user.canRace;
  // Logged-out players never race; at par they simply play again.
  const retry = canRace ? `Race it ${STOPWATCH}` : over > 0 ? 'Try again for par' : !r.loggedIn ? 'Play again' : 'Try again for par';
  // Long subreddit names would be cut off in a half-width button.
  const joinLabel = r.subreddit && r.subreddit.length <= 12 ? `Join r/${esc(r.subreddit)}` : 'Join the sub';
  const join = r.loggedIn && r.subreddit && !r.joined ? `<button class="btn ghost sm" data-join aria-label="Join r/${esc(r.subreddit)} for tomorrow’s Blend">${joinLabel}</button>` : '';
  const commentHtml = !r.loggedIn
    ? `<p class="res-note">Log in to Reddit to save your streak and share your result.</p>`
    : !r.canComment
      ? `<p class="res-note">Comment from Blend #${r.day}’s post</p>`
      : r.commented
        ? `<button class="btn ghost" disabled>${CHECK}Already in the comments</button>`
        : `<button class="btn primary" data-comment>Comment my result</button>`;

  root.innerHTML = `
    <div class="sheet" role="dialog" aria-labelledby="res-h">
      <div class="res-head">
        <div class="chips">${r.fills.map((c) => `<span class="chip" style="--c:${PAINT[c]}"></span>`).join('')}</div>
        <h2 id="res-h"${r.race && result.raceMs != null ? ' class="time"' : ''}>${headline}</h2>
        <p class="res-sub">${sub}</p>
      </div>
      <div class="res-stats">
        <div class="stat"><b data-count="${result.moves}">0</b><span>moves</span></div>
        <div class="stat"><b>${result.par}</b><span>par</span></div>
        <div class="stat streak"><b>${FLAME}<span data-count="${result.streak}">0</span></b><span>day streak</span></div>
      </div>
      <div class="res-board">
        <div class="res-tabs" role="tablist">
          <button role="tab" data-tab="moves" aria-selected="${tab === 'moves'}">Fewest moves</button>
          <button role="tab" data-tab="fast" aria-selected="${tab === 'fast'}">Fastest ${STOPWATCH}</button>
        </div>
        <div class="res-list" role="tabpanel">${listHtml(tab)}</div>
      </div>
      <div class="res-actions">
        ${commentHtml}
        <div class="res-row${join ? '' : ' one'}">
          <button class="btn ghost sm" data-retry>${retry}</button>
          ${join}
        </div>
      </div>
      ${weekRow(r)}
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
  const joinBtn = root.querySelector<HTMLButtonElement>('[data-join]');
  joinBtn?.addEventListener('click', () => {
    const label = joinBtn.textContent;
    joinBtn.disabled = true;
    joinBtn.textContent = 'Joining…';
    h.onJoin()
      .then(() => {
        joinBtn.innerHTML = `${CHECK}Joined`;
        joinBtn.classList.add('done');
      })
      .catch(() => {
        joinBtn.disabled = false;
        joinBtn.textContent = label;
      });
  });
  root.querySelector<HTMLButtonElement>('[data-retry]')?.addEventListener('click', h.onRetry);
  root.querySelectorAll<HTMLButtonElement>('[data-day]').forEach((b) =>
    b.addEventListener('click', () => {
      const d = Number(b.dataset.day);
      if (d !== r.day) h.onDay(d);
    }),
  );
  const listEl = root.querySelector<HTMLElement>('.res-list');
  root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      const t = b.dataset.tab === 'fast' ? 'fast' : 'moves';
      if (t === tab || !listEl) return;
      tab = t;
      root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      listEl.innerHTML = listHtml(t);
      if (!reducedMotion()) gsap.fromTo(listEl, { opacity: 0 }, { opacity: 1, duration: 0.25 });
    }),
  );
  root.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => e.stopPropagation()));

  const calm = reducedMotion();
  const sheet = root.querySelector('.sheet');
  const tl = gsap.timeline();
  if (calm) tl.fromTo(sheet, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0);
  else {
    tl.fromTo(sheet, { y: 80, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.6, ease: 'expo.out' }, 0.3);
    tl.from(root.querySelectorAll('.chip'), { scale: 0, duration: 0.5, stagger: 0.07, ease: 'back.out(3)' }, 0.5);
    tl.from(root.querySelectorAll('.res-head h2, .res-sub, .stat, .res-board, .res-actions, .week, .res-next'), { y: 14, opacity: 0, duration: 0.5, stagger: 0.05, ease: 'power3.out' }, 0.35);
  }
  root.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
    const end = Number(el.dataset.count ?? 0);
    if (calm || r.reopened) {
      el.textContent = String(end);
      return;
    }
    const o = { v: 0 };
    tl.to(o, { v: end, duration: 0.8, ease: 'power2.out', onUpdate: () => (el.textContent = String(Math.round(o.v))) }, 0.6);
  });

  return () => {
    window.clearInterval(timer);
    tl.kill();
    root.hidden = true;
    root.innerHTML = '';
  };
}
