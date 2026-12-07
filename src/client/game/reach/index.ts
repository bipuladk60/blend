import type { Reachability } from '../../../shared/rules/solver';
import type { State } from '../../../shared/rules/types';
import type { ReachReply, ReachRequest } from './protocol';

const MAX_NODES = 150_000;

/**
 * Dead-end checks off the main thread. A new request cancels any search still running (the worker is
 * replaced), and replies for an older board are dropped, so the verdict always matches the latest board.
 * Without Worker support every answer is 'unknown', which never warns.
 */
export function createReach(): { check(state: State): Promise<Reachability> } {
  let worker: Worker | null = null;
  let busy = false;
  let nextId = 0;
  let pending: { id: number; resolve(v: Reachability): void } | null = null;

  const spawn = (): Worker | null => {
    try {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<ReachReply>) => {
        busy = false;
        if (pending && e.data.id === pending.id) {
          pending.resolve(e.data.verdict);
          pending = null;
        }
      };
      w.onerror = (e) => {
        console.warn('[blend] dead-end worker failed; warnings disabled', e.message);
        busy = false;
        pending?.resolve('unknown');
        pending = null;
      };
      return w;
    } catch {
      return null;
    }
  };

  return {
    check(state) {
      pending?.resolve('unknown');
      pending = null;
      if (busy && worker) {
        worker.terminate();
        worker = null;
      }
      worker ??= spawn();
      if (!worker) return Promise.resolve('unknown');
      const id = ++nextId;
      busy = true;
      const req: ReachRequest = { id, state, maxNodes: MAX_NODES };
      worker.postMessage(req);
      return new Promise((resolve) => (pending = { id, resolve }));
    },
  };
}
