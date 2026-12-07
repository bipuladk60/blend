import { answer, type ReachRequest } from './protocol';

self.onmessage = (e: MessageEvent<ReachRequest>) => {
  self.postMessage(answer(e.data));
};
