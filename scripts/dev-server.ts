/**
 * Dev-only stand-in for Reddit: serves dist/client and answers /api/* from the shared rules
 * with an in-memory store. Query params on the page: ?day=N (post day), ?user=anon, ?fresh (first time).
 */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import type { SolveResponse, StateResponse } from '../src/shared/api';
import { dayNumber, msUntilNextDay } from '../src/shared/day';
import { parsePuzzle } from '../src/shared/puzzle';
import { fillOrder } from '../src/shared/rules/fills';
import type { Color } from '../src/shared/rules/types';
import { replay, type Action } from '../src/shared/rules/replay';
import { puzzleForDay } from '../src/shared/vault';

const PORT = Number(process.env.HARNESS_PORT ?? 3012);
/** Set HARNESS_HOST=0.0.0.0 to reach the harness from a phone on the same network. */
const HOST = process.env.HARNESS_HOST ?? '127.0.0.1';
const ROOT = join(import.meta.dirname, '..', 'dist', 'client');
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.hdr': 'application/octet-stream', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2', '.map': 'application/json' };
const solves = new Map<string, number>(); // `${user}:${day}` -> first moves
const fillsFor = new Map<string, Color[]>();
const hintsFor = new Map<string, number>();
const seen = new Set<string>();
const raceStart = new Map<string, number>();
const bestMs = new Map<string, number>();
const joined = new Set<string>();
const parClear = new Set<string>();
/** HARNESS_SOLO=1 drops the invented other players (for honest demo recordings); HARNESS_NAME sets the player's name. */
const SOLO = process.env.HARNESS_SOLO === '1';
const NAME = process.env.HARNESS_NAME ?? 'devuser';
const others = <T,>(rows: T[]) => (SOLO ? [] : rows);
const fastest = (day: number) => [...others([{ username: 'paintpro', ms: 31_400 }, { username: 'mixmaster', ms: 44_900 }]), ...[...bestMs].filter(([k]) => k.endsWith(`:${day}`)).map(([, ms]) => ({ username: NAME, ms }))].sort((a, b) => a.ms - b.ms).slice(0, 5);
const readBody = (req: import('node:http').IncomingMessage) => new Promise<Record<string, unknown>>((ok) => { let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => ok(JSON.parse(raw || '{}'))); });

function pageParams(referer: string | undefined) {
  const u = new URL(referer ?? 'http://x/');
  return { day: u.searchParams.get('day'), user: u.searchParams.get('user') ?? 't2_dev', fresh: u.searchParams.has('fresh'), commented: u.searchParams.has('commented') };
}

createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
  const json = (status: number, body: unknown) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const { day: dayParam, user, fresh, commented } = pageParams(req.headers.referer);
  const today = dayNumber(Date.now());
  const asked = Number(url.searchParams.get('day'));
  const day = asked >= 1 && asked <= today ? asked : dayParam ? Number(dayParam) : today;

  if (url.pathname === '/api/state') {
    const key = `${user}:${day}`;
    const first = fresh || (user !== 'anon' && !seen.has(user));
    const firstMoves = solves.get(key) ?? null;
    const body: StateResponse = {
      day,
      isToday: day === today,
      puzzle: puzzleForDay(day),
      username: user === 'anon' ? null : NAME,
      firstTime: first,
      user: { firstMoves, bestMoves: firstMoves, rank: firstMoves ? (SOLO ? 1 : 214) : null, fills: fillsFor.get(key) ?? [], commented, hints: hintsFor.get(key) ?? 0, bestMs: bestMs.get(key) ?? null, canRace: parClear.has(key) },
      streak: SOLO ? (firstMoves ? 1 : 0) : 4,
      stats: SOLO
        ? { solvedCount: firstMoves ? 1 : 0, top: firstMoves ? [{ username: NAME, moves: firstMoves, hinted: (hintsFor.get(key) ?? 0) > 0 }] : [], fastest: fastest(day) }
        : { solvedCount: 1287, top: [{ username: 'paintpro', moves: puzzleForDay(day).par, hinted: false }, { username: 'mixmaster', moves: puzzleForDay(day).par + 2, hinted: false }, { username: 'quickpeek', moves: puzzleForDay(day).par, hinted: true }], fastest: fastest(day) },
      msUntilNext: msUntilNextDay(Date.now()),
      joined: joined.has(user),
      subreddit: 'blend_daily_dev',
      week: Array.from({ length: Math.min(7, today) }, (_, i) => today - Math.min(7, today) + 1 + i).map((d) => ({ day: d, first: solves.get(`${user}:${d}`) ?? null, par: puzzleForDay(d).par, fills: fillsFor.get(`${user}:${d}`) ?? [] })),
    };
    return json(200, body);
  }
  if (url.pathname === '/api/solve' && req.method === 'POST') {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const b = JSON.parse(raw || '{}');
      const p = puzzleForDay(b.day);
      const r = replay(parsePuzzle(p), b.actions as Action[]);
      if (!r.ok || !r.solved) return json(400, { status: 'error', message: r.ok ? 'not solved' : r.reason });
      const key = `${user}:${b.day}`;
      const firstClear = !solves.has(key);
      if (firstClear) {
        solves.set(key, r.moves);
        fillsFor.set(key, fillOrder(parsePuzzle(p), b.actions as Action[]));
        hintsFor.set(key, r.hints);
      }
      const first = solves.get(key) ?? r.moves;
      const hints = hintsFor.get(key) ?? 0;
      if (r.moves === p.par && r.hints === 0) parClear.add(key);
      let raceMs: number | null = null;
      const started = raceStart.get(key);
      if (!firstClear && b.race && started != null) {
        raceStart.delete(key);
        if (r.moves === p.par && r.hints === 0) {
          raceMs = Date.now() - started;
          if (raceMs < (bestMs.get(key) ?? Infinity)) bestMs.set(key, raceMs);
        }
      }
      const body: SolveResponse = { moves: r.moves, par: p.par, perfect: first === p.par && hints === 0, firstClear, user: { firstMoves: first, bestMoves: Math.min(first, r.moves), rank: SOLO ? 1 : 214, fills: fillsFor.get(key) ?? [], commented: false, hints, bestMs: bestMs.get(key) ?? null, canRace: parClear.has(key) }, streak: SOLO ? 1 : 5, stats: { solvedCount: SOLO ? 1 : 1288, top: [...others([{ username: 'paintpro', moves: p.par, hinted: false }, { username: 'mixmaster', moves: p.par, hinted: false }]), { username: NAME, moves: first, hinted: hints > 0 }], fastest: fastest(b.day) }, raceMs };
      return json(200, body);
    });
    return;
  }
  if (url.pathname === '/api/tutorial-done') {
    seen.add(user);
    return json(200, { ok: true });
  }
  if (url.pathname === '/api/race/start' && req.method === 'POST') {
    void readBody(req).then((b) => {
      const key = `${user}:${String(b.day)}`;
      if (!parClear.has(key)) return json(200, { ok: false });
      raceStart.set(key, Date.now());
      return json(200, { ok: true });
    });
    return;
  }
  if (url.pathname === '/api/join') {
    joined.add(user);
    return json(200, { ok: true });
  }
  if (url.pathname === '/api/comment') return json(200, { ok: true, commentId: 't1_dev', already: false });

  const path = normalize(join(ROOT, url.pathname === '/' ? 'game.html' : url.pathname));
  if (!path.startsWith(ROOT) || !existsSync(path) || !statSync(path).isFile()) {
    res.writeHead(404);
    return res.end('not found');
  }
  res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
  createReadStream(path).pipe(res);
}).listen(PORT, HOST, () => console.log(`dev server on http://${HOST}:${PORT}`));
