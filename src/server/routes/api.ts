import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type { CommentResponse, ErrorResponse } from '../../shared/api';
import { claimComment, getState, markJoined, markTutorialDone, releaseComment, resultComment, startRace, submitSolve, type Player } from '../core/game';
import { postResult, redditComments } from '../core/thread';

export const api = new Hono();

async function currentPlayer(): Promise<Player | null> {
  const { userId } = context;
  if (!userId) return null;
  const username = (await reddit.getCurrentUsername()) ?? 'someone';
  return { userId, username };
}

function postDay(): number | null {
  const d = context.postData?.day;
  return typeof d === 'number' && Number.isInteger(d) ? d : null;
}

api.get('/state', async (c) => {
  try {
    const asked = Number(c.req.query('day'));
    const state = await getState(await currentPlayer(), postDay(), Date.now(), Number.isInteger(asked) ? asked : null);
    return c.json({ ...state, subreddit: context.subredditName ?? null });
  } catch (error) {
    console.error('state failed', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Could not load today’s puzzle' }, 500);
  }
});

api.post('/solve', async (c) => {
  const body: unknown = await c.req.json().catch(() => null);
  const r = await submitSolve(await currentPlayer(), body, Date.now());
  return 'status' in r ? c.json(r, 400) : c.json(r);
});

api.post('/tutorial-done', async (c) => {
  const { userId } = context;
  if (userId) await markTutorialDone(userId);
  return c.json({ ok: true });
});

function bodyDay(body: unknown): number | null {
  return typeof body === 'object' && body !== null && 'day' in body && typeof body.day === 'number' ? body.day : null;
}

api.post('/race/start', async (c) => {
  const { userId } = context;
  const day = bodyDay(await c.req.json().catch(() => null));
  if (!userId || day == null) return c.json({ ok: false });
  return c.json({ ok: await startRace(userId, day, Date.now()) });
});

/** Subscribe the player to this subreddit: only from the explicit Join button. */
api.post('/join', async (c) => {
  const { userId } = context;
  if (!userId) return c.json<ErrorResponse>({ status: 'error', message: 'Log in to join' }, 400);
  try {
    await reddit.subscribeToCurrentSubreddit();
    await markJoined(userId);
    return c.json({ ok: true });
  } catch (error) {
    console.error('join failed', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Could not join right now' }, 500);
  }
});

api.post('/comment', async (c) => {
  const { userId, postId } = context;
  const body: unknown = await c.req.json().catch(() => null);
  const day = typeof body === 'object' && body !== null && 'day' in body && typeof body.day === 'number' ? body.day : null;
  if (!userId || !postId || day == null) return c.json<ErrorResponse>({ status: 'error', message: 'Log in to comment' }, 400);
  const text = await resultComment(userId, day);
  if (!text) return c.json<ErrorResponse>({ status: 'error', message: 'Solve it first' }, 400);
  if (!(await claimComment(userId, day))) return c.json<CommentResponse>({ ok: true, commentId: null, already: true });
  try {
    const username = (await reddit.getCurrentUsername()) ?? 'someone';
    const commentId = await postResult(postId, day, username, text, redditComments);
    return c.json<CommentResponse>({ ok: true, commentId, already: false });
  } catch (error) {
    await releaseComment(userId, day);
    console.error('comment failed', error);
    return c.json<ErrorResponse>({ status: 'error', message: 'Could not post the comment' }, 500);
  }
});
