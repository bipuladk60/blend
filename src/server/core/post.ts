import { reddit, redis } from '@devvit/web/server';
import { WEEKDAY_NAMES, dayNumber, weekdayOf } from '../../shared/day';
import { keys } from './keys';
import { redditComments, resultsThread } from './thread';

export function postTitle(day: number): string {
  return `Blend #${day} · ${WEEKDAY_NAMES[weekdayOf(day)]}`;
}

/** Idempotent: at most one post per day, even if the scheduler fires repeatedly. */
export async function createDailyPost(now: number, force = false): Promise<{ created: boolean; postId: string | null }> {
  const day = dayNumber(now);
  const field = String(day);
  if (!force) {
    const claimed = await redis.hSetNX(keys.postForDay(), field, 'pending');
    if (claimed !== 1) {
      const existing = await redis.hGet(keys.postForDay(), field);
      return { created: false, postId: existing && existing !== 'pending' ? existing : null };
    }
  }
  try {
    const post = await reddit.submitCustomPost({ title: postTitle(day), entry: 'default', postData: { day } });
    await redis.hSet(keys.postForDay(), { [field]: post.id });
    await resultsThread(post.id, day, redditComments);
    return { created: true, postId: post.id };
  } catch (error) {
    if (!force) await redis.hDel(keys.postForDay(), [field]);
    throw error;
  }
}
