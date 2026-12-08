export type FrameState = {
  /** Something was animating before this frame's tick. */
  wasMoving: boolean;
  /** Something is still animating after this frame's tick. */
  moving: boolean;
  dirty: number;
  continuous: boolean;
};

/**
 * Whether this frame must be drawn. A frame where the last tween ends still renders, otherwise the
 * end state (e.g. the mixed colour) would never be drawn until something else marks the scene dirty.
 */
export function needsRender(s: FrameState): boolean {
  return s.wasMoving || s.moving || s.dirty > 0 || s.continuous;
}
