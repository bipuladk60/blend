import { requestExpandedMode } from '@devvit/web/client';
import type { StateResponse } from '../shared/api';
import { WEEKDAY_NAMES, weekdayOf } from '../shared/day';

const PAINT: Record<string, string> = { R: '#ff3b4e', Y: '#ffc629', B: '#2f6bff', O: '#ff8a1f', G: '#1fc77a', P: '#9a5bff', M: '#7d6654' };
const DIFFICULTY = ['Hard', 'Hard', 'Harder', 'Harder', 'Tough', 'Brutal', 'Fiendish'];
const RECIPE: Record<string, string[]> = { R: ['R'], Y: ['Y'], B: ['B'], O: ['R', 'Y'], G: ['Y', 'B'], P: ['R', 'B'] };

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
      if ('rybogp'.includes(ch)) {
        const parts = RECIPE[ch.toUpperCase()] ?? [];
        return `<i class="c socket" style="--c:${PAINT[ch.toUpperCase()]}">${parts.map((p) => `<em style="--p:${PAINT[p]}"></em>`).join('')}</i>`;
      }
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
  if (st.user.firstMoves != null) {
    const perfect = st.user.firstMoves === st.puzzle.par;
    $('pitch').textContent = st.isToday
      ? `You solved it in ${st.user.firstMoves}${perfect ? ', a perfect score' : ''}. Next Blend in ${countdown(st.msUntilNext)}.`
      : `You solved this one in ${st.user.firstMoves}.`;
    play.textContent = 'Play again';
  } else if (!st.isToday) {
    $('pitch').textContent = 'An earlier Blend. Still worth a go.';
  }
  renderTray(st);
}

$('play').addEventListener('click', (e) => requestExpandedMode(e, 'game'));

fetch('/api/state')
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
  .then((st: StateResponse) => render(st))
  .catch(() => {
    /* keep the static pitch; Play still works */
  });
