import type { CommentResponse, SolveRequest, SolveResponse, StateResponse } from '../../shared/api';

function errorMessage(e: unknown, status: number): string {
  return typeof e === 'object' && e !== null && 'message' in e && typeof e.message === 'string' ? e.message : `HTTP ${status}`;
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { 'content-type': 'application/json', ...init?.headers } });
  if (!res.ok) {
    const e: unknown = await res.json().catch(() => null);
    throw new Error(errorMessage(e, res.status));
  }
  const body: T = await res.json();
  return body;
}

export const api = {
  state: (day?: number) => call<StateResponse>(day ? `/api/state?day=${day}` : '/api/state'),
  solve: (req: SolveRequest) => call<SolveResponse>('/api/solve', { method: 'POST', body: JSON.stringify(req) }),
  tutorialDone: () => call<{ ok: true }>('/api/tutorial-done', { method: 'POST' }),
  raceStart: (day: number) => call<{ ok: boolean }>('/api/race/start', { method: 'POST', body: JSON.stringify({ day }) }),
  join: () => call<{ ok: true }>('/api/join', { method: 'POST' }),
  comment: (day: number) => call<CommentResponse>('/api/comment', { method: 'POST', body: JSON.stringify({ day }) }),
};
