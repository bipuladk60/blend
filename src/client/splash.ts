import { requestExpandedMode } from '@devvit/web/client';
import type { StateResponse } from '../shared/api';
import { dayNumber, WEEKDAY_NAMES, weekdayOf } from '../shared/day';
import { DEMO } from '../shared/demo';

const PAINT: Record<string, string> = { R: '#ff3b4e', Y: '#ffc629', B: '#2f6bff', O: '#ff8a1f', G: '#1fc77a', P: '#9a5bff', M: '#7d6654' };
/** One distinct label per weekday, ramping with PAR_BANDS (Monday par 10-11 up to Sunday par 16-18). */
const DIFFICULTY = ['Tricky', 'Hard', 'Harder', 'Tough', 'Tougher', 'Brutal', 'Fiendish'];

const $ = (id: string): HTMLElement => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el;
};

function countdown(ms: number): string {
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * The looping demo (see DEMO): the floor is a grid of cells, and the moving paint sits in an overlay grid with the same
 * tracks, so a blob moves by whole cells. One CSS timeline drives the slide, the mix, the drop and the fill.
 */
function renderDemo() {
  const demo = $('demo');
  const w = DEMO.rows[0]!.length;
  const at = (x: number, y: number) => `grid-area:${y + 1}/${x + 1}`;
  const floor = DEMO.rows
    .join('')
    .split('')
    .map((ch) => ('rybogp'.includes(ch) ? `<i class="c socket" style="--c:${PAINT[ch.toUpperCase()]}"></i>` : '<i class="c"></i>'))
    .join('');
  const find = (ch: string): [number, number] => {
    const y = DEMO.rows.findIndex((r) => r.includes(ch));
    return [DEMO.rows[y]!.indexOf(ch), y];
  };
  const [rx, ry] = find('R');
  const [yx, yy] = find('Y');
  const [ox, oy] = find('o');
  const drops = Array.from({ length: 6 }, (_, i) => `<b class="drop" style="--a:${i * 60 + 15}deg"></b>`).join('');
  demo.style.setProperty('--w', String(w));
  demo.style.setProperty('--dx', String(yx - rx));
  demo.style.setProperty('--dy', String(oy - yy));
  demo.innerHTML = `<div class="floor">${floor}</div>
    <div class="paint">
      <span class="mv r" style="${at(rx, ry)}"><b class="blob" style="--c:${PAINT.R}"></b></span>
      <span class="mv y" style="${at(yx, yy)}"><b class="blob" style="--c:${PAINT.Y}"></b></span>
      <span class="mv o" style="${at(yx, yy)}"><b class="blob" style="--c:${PAINT.O}"></b>${drops}</span>
      <span class="mv fill" style="${at(ox, oy)}"><b class="blob" style="--c:${PAINT.O}"></b></span>
    </div>
    <span class="cue right"><svg viewBox="0 0 24 24"><path d="M5 12h13M13 6.5 18.5 12 13 17.5" /></svg></span>
    <span class="cue down"><svg viewBox="0 0 24 24"><path d="M12 5v13M6.5 13 12 18.5 17.5 13" /></svg></span>`;
}
renderDemo();

// Pause the loop when the card is off screen or the tab is hidden, so a feed of Blend posts stays cheap.
{
  const card = $('card');
  let onScreen = true;
  const sync = () => card.classList.toggle('idle', !onScreen || document.hidden);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      onScreen = entries.some((e) => e.isIntersecting);
      sync();
    }).observe(card);
  }
  document.addEventListener('visibilitychange', sync);
}

function render(st: StateResponse) {
  const wd = weekdayOf(st.day);
  $('meta').textContent = `#${st.day} · ${WEEKDAY_NAMES[wd]} · ${DIFFICULTY[wd]}`;
  const chips: string[] = [`<span class="chip">Par ${st.puzzle.par}</span>`];
  if (st.stats.solvedCount > 0) chips.push(`<span class="chip">${st.stats.solvedCount.toLocaleString()} solved</span>`);
  if (st.streak > 0) chips.push(`<span class="chip streak">${st.streak}-day streak</span>`);
  $('row').innerHTML = chips.join('');
  const play = $('play');
  // Posts play their own day, so an older post says which Blend it is and points at today's.
  const today = dayNumber(Date.now());
  const where = st.subreddit ? `the newest post in r/${st.subreddit}` : 'the newest Blend post';
  const todayNote = today > st.day ? ` Today’s is #${today}, ${where}.` : '';
  if (st.user.firstMoves != null) {
    const perfect = st.user.firstMoves === st.puzzle.par;
    $('pitch').textContent = st.isToday
      ? `You solved it in ${st.user.firstMoves}${perfect ? ', a perfect score' : ''}. Next Blend in ${countdown(st.msUntilNext)}.`
      : `You solved #${st.day} in ${st.user.firstMoves}.${todayNote}`;
    play.textContent = 'Play again';
  } else if (!st.isToday) {
    // The meta line already names the day, so the pitch only points at today's puzzle.
    $('pitch').textContent = todayNote ? todayNote.trim() : `Blend #${st.day} from ${WEEKDAY_NAMES[wd]}.`;
  }
}

// The whole card opens the game: people tap the board preview. The Play button stays for focus and keyboard;
// its click bubbles up here, so there is one handler and it is always a user gesture.
$('card').addEventListener('click', (e) => requestExpandedMode(e, 'game'));

fetch('/api/state')
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
  .then((st: StateResponse) => render(st))
  .catch(() => {
    /* keep the static pitch; Play still works */
  });
