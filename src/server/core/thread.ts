import { reddit, redis } from '@devvit/web/server';
import { keys } from './keys';

/** A comment the app or a user just posted. */
export type Posted = {
  id: string;
  authorName: string;
  sticky(): Promise<void>;
  edit(text: string): Promise<void>;
};

/** The Reddit calls this module needs, so tests can stand in for Reddit. */
export type CommentPort = {
  submit(parentId: string, text: string, asUser: boolean): Promise<Posted>;
};

/** The real Reddit, through @devvit/web. */
export const redditComments: CommentPort = {
  async submit(parentId, text, asUser) {
    const c = await reddit.submitComment({ id: parentId as `t1_${string}` | `t3_${string}`, text, runAs: asUser ? 'USER' : 'APP' });
    return { id: c.id, authorName: c.authorName, sticky: () => c.distinguish(true), edit: async (t) => void (await c.edit({ text: t })) };
  },
};

export function threadText(day: number): string {
  return `🎨 **Blend #${day} results.** Solved it? Tap **Comment my result** in the game and your score lands here as a reply.`;
}

const PENDING = 'pending';
const WAIT_MS = 300;
const WAIT_TRIES = 5;

/**
 * The one pinned app comment that score replies go under (Reddit's required
 * pattern for score comments). Created once per post; concurrent callers wait
 * for the first. Returns null if it cannot be made, so callers can fall back.
 */
export async function resultsThread(postId: string, day: number, port: CommentPort): Promise<string | null> {
  const hash = keys.threads();
  if ((await redis.hSetNX(hash, postId, PENDING)) === 1) {
    try {
      const c = await port.submit(postId, threadText(day), false);
      await redis.hSet(hash, { [postId]: c.id });
      await c.sticky().catch((error: unknown) => console.error('sticky failed', error));
      return c.id;
    } catch (error) {
      await redis.hDel(hash, [postId]);
      console.error('results thread failed', error);
      return null;
    }
  }
  for (let i = 0; i < WAIT_TRIES; i++) {
    const id = await redis.hGet(hash, postId);
    if (id && id !== PENDING) return id;
    if (!id) return null;
    await new Promise((r) => setTimeout(r, WAIT_MS));
  }
  return null;
}

/**
 * Post a player's result as a reply under the results thread, as the player.
 * Before Reddit approves the app, the platform posts as the app account for
 * everyone but the owner, and the owner's call can fail outright; in both cases
 * the reply is posted or re-labelled by the app with the player's name.
 */
export async function postResult(postId: string, day: number, username: string, text: string, port: CommentPort): Promise<string> {
  const parent = (await resultsThread(postId, day, port)) ?? postId;
  const labelled = `u/${username} · ${text}`;
  let posted: Posted;
  try {
    posted = await port.submit(parent, text, true);
  } catch (error) {
    console.error('comment as user failed, posting as app', error);
    return (await port.submit(parent, labelled, false)).id;
  }
  if (posted.authorName.toLowerCase() !== username.toLowerCase()) {
    await posted.edit(labelled).catch((error: unknown) => console.error('label failed', error));
  }
  return posted.id;
}
