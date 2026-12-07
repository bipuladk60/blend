import { reachability, type Reachability } from '../../../shared/rules/solver';
import type { State } from '../../../shared/rules/types';

export type ReachRequest = { id: number; state: State; maxNodes: number };
export type ReachReply = { id: number; verdict: Reachability };

/** The worker's whole job, kept pure so it can be tested without a Worker. */
export function answer(req: ReachRequest): ReachReply {
  return { id: req.id, verdict: reachability(req.state, req.maxNodes) };
}
