export type Color = 'R' | 'Y' | 'B' | 'O' | 'G' | 'P' | 'M';
export type Dir = 'up' | 'down' | 'left' | 'right';
export type Cell =
  | { kind: 'floor' }
  | { kind: 'stone' }
  | { kind: 'socket'; color: Color; filled: boolean };
export type Blob = { id: number; color: Color; x: number; y: number };
/** Cells are row-major; y = 0 is the top row. */
export type State = { w: number; h: number; cells: Cell[]; blobs: Blob[] };
export type TraceEvent =
  | { t: 'slide'; id: number; from: [number, number]; to: [number, number] }
  | { t: 'merge'; into: number; from: number; color: Color; at: [number, number] }
  | { t: 'drop'; id: number; color: Color; at: [number, number] };
export type MoveResult = { state: State; changed: boolean; events: TraceEvent[]; solved: boolean };

export const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right'];
