import { requestExpandedMode } from '@devvit/web/client';
import type { StateResponse } from '../shared/api';
import { dayNumber, WEEKDAY_NAMES, weekdayOf } from '../shared/day';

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

function renderTray(st: StateResponse) {
  const tray = $('tray');
  const { w, rows } = st.puzzle;
  tray.style.setProperty('--w', String(w));
  tray.innerHTML = rows
    .join('')
    .split('')
    .map((ch) => {
      if (ch === '#') return '<i class="c stone"></i>';
      if ('rybogp'.includes(ch)) return `<i class="c socket" style="--c:${PAINT[ch.toUpperCase()]}"></i>`;
      if ('RYBOGPM'.includes(ch)) return `<i class="c"><b class="blob" style="--c:${PAINT[ch]}"></b></i>`;
      return '<i class="c"></i>';
    })
    .join('');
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
  renderTray(st);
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
