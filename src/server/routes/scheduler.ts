import { Hono } from 'hono';
import { createDailyPost } from '../core/post';

export const scheduler = new Hono();

// Hourly (devvit.json); the first run after UTC midnight creates the post, later runs are no-ops.
scheduler.post('/daily-post', async (c) => {
  try {
    return c.json({ status: 'ok', ...(await createDailyPost(Date.now())) });
  } catch (error) {
    console.error('daily post failed', error);
    return c.json({ status: 'error' }, 500);
  }
});
