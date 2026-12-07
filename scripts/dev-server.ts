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
  const day = dayParam ? Number(dayParam) : today;

  if (url.pathname === '/api/state') {
    const key = `${user}:${day}`;
    const first = fresh || (user !== 'anon' && !seen.has(user));
    const firstMoves = solves.get(key) ?? null;
    const body: StateResponse = {
      day,
      isToday: day === today,
      puzzle: puzzleForDay(day),
      username: user === 'anon' ? null : 'devuser',
      firstTime: first,
      user: { firstMoves, bestMoves: firstMoves, rank: firstMoves ? 214 : null, fills: fillsFor.get(key) ?? [], commented, hints: hintsFor.get(key) ?? 0 },
      streak: 4,
      stats: { solvedCount: 1287, top: [{ username: 'paintpro', moves: puzzleForDay(day).par, hinted: false }, { username: 'mixmaster', moves: puzzleForDay(day).par + 2, hinted: false }, { username: 'quickpeek', moves: puzzleForDay(day).par, hinted: true }] },
      msUntilNext: msUntilNextDay(Date.now()),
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
      const body: SolveResponse = { moves: r.moves, par: p.par, perfect: first === p.par && hints === 0, firstClear, user: { firstMoves: first, bestMoves: Math.min(first, r.moves), rank: 214, fills: fillsFor.get(key) ?? [], commented: false, hints }, streak: 5, stats: { solvedCount: 1288, top: [{ username: 'paintpro', moves: p.par, hinted: false }, { username: 'mixmaster', moves: p.par, hinted: false }, { username: 'devuser', moves: first, hinted: hints > 0 }] } };
      return json(200, body);
    });
    return;
  }
  if (url.pathname === '/api/tutorial-done') {
    seen.add(user);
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
