import { expect } from 'vitest';
import { test } from '../test';
import { postResult, resultsThread, type CommentPort, type Posted } from './thread';

type Call = { parent: string; text: string; asUser: boolean; id: string; stickied: boolean; editedTo: string | null };

/** A fake Reddit: records every comment; `as` decides who a USER comment is attributed to, `failUser` makes USER calls throw. */
function fakeReddit(opts: { as?: string; failUser?: boolean } = {}) {
  const calls: Call[] = [];
  const port: CommentPort = {
    submit(parent, text, asUser) {
      if (asUser && opts.failUser) return Promise.reject(new Error('refresh token not found'));
      const call: Call = { parent, text, asUser, id: `t1_${calls.length + 1}`, stickied: false, editedTo: null };
      calls.push(call);
      const posted: Posted = {
        id: call.id,
        authorName: asUser ? (opts.as ?? 'alice') : 'blend-daily',
        sticky: () => {
          call.stickied = true;
          return Promise.resolve();
        },
        edit: (t) => {
          call.editedTo = t;
          return Promise.resolve();
        },
      };
      return Promise.resolve(posted);
    },
  };
  return { port, calls };
}

test('score replies go under one pinned results comment per post', async () => {
  const { port, calls } = fakeReddit();
  await postResult('t3_post', 4, 'alice', 'Blend #4 · 12 moves', port);
  await postResult('t3_post', 4, 'bob', 'Blend #4 · 14 moves', port);
  const threads = calls.filter((c) => c.parent === 't3_post');
  expect(threads).toHaveLength(1);
  expect(threads[0]).toMatchObject({ asUser: false, stickied: true });
  expect(calls.filter((c) => c.parent === threads[0]!.id).map((c) => c.asUser)).toEqual([true, true]);
});

test('the results thread is created once even when two players race', async () => {
  const { port, calls } = fakeReddit();
  const [a, b] = await Promise.all([resultsThread('t3_p', 1, port), resultsThread('t3_p', 1, port)]);
  expect(a).toBe(b);
  expect(calls).toHaveLength(1);
});

test('a reply the platform posted as the app is labelled with the player', async () => {
  const { port, calls } = fakeReddit({ as: 'blend-daily' });
  await postResult('t3_post', 4, 'carol', 'Blend #4 · 12 moves', port);
  expect(calls[1]!.editedTo).toBe('u/carol · Blend #4 · 12 moves');
});

test('a reply posted as the player is left untouched', async () => {
  const { port, calls } = fakeReddit({ as: 'Alice' });
  await postResult('t3_post', 4, 'alice', 'Blend #4 · 12 moves', port);
  expect(calls[1]!.editedTo).toBeNull();
});

test('when posting as the player fails, the app posts the labelled reply', async () => {
  const { port, calls } = fakeReddit({ failUser: true });
  await postResult('t3_post', 4, 'dave', 'Blend #4 · 12 moves', port);
  expect(calls[1]).toMatchObject({ asUser: false, text: 'u/dave · Blend #4 · 12 moves' });
});
