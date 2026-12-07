import { Hono } from 'hono';
import type { TriggerResponse } from '@devvit/web/shared';
import { createDailyPost } from '../core/post';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const r = await createDailyPost(Date.now());
    return c.json<TriggerResponse>({ status: 'success', message: `daily post ${r.postId ?? 'pending'}` });
  } catch (error) {
    console.error('install post failed', error);
    return c.json<TriggerResponse>({ status: 'error', message: 'Could not create the post' }, 400);
  }
});
