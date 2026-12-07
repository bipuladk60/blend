import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost } from '../core/post';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const { postId } = await createDailyPost(Date.now(), true);
    return c.json<UiResponse>({ navigateTo: `https://reddit.com/r/${context.subredditName}/comments/${postId}` });
  } catch (error) {
    console.error('menu post failed', error);
    return c.json<UiResponse>({ showToast: 'Could not create the post' }, 400);
  }
});
