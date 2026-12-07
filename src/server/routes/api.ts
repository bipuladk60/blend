import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type { CommentResponse, ErrorResponse } from '../../shared/api';
import { claimComment, getState, markTutorialDone, releaseComment, resultComment, submitSolve, type Player } from '../core/game';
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
    return c.json(await getState(await currentPlayer(), postDay(), Date.now()));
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
