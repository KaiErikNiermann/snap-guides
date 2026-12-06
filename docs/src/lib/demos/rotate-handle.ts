/**
 * The rotate knob of the flow demos, without a framework: a pointer gesture
 * that turns a node about its centre. The editors have no rotation of their
 * own, so the demos keep each node's angle in its data, draw it with CSS
 * `rotate`, and pass every unsnapped angle through the adapter's
 * `useNodeRotateSnap().snap` before storing it.
 */
import {wrapped} from '../figures/figure.ts';

/** The pointer's bearing from `centre`, in radians, clockwise on screen. */
const bearing = (centre: {x: number; y: number}, e: PointerEvent): number =>
  Math.atan2(e.clientY - centre.y, e.clientX - centre.x);

export interface RotateDrag {
  /** The element that turns; its centre is the pivot. */
  readonly element: Element;
  /** The angle the node had when the gesture began, in radians. */
  readonly angle: number;
  /** Called on every move with the unsnapped angle and the pointer event. */
  readonly onTurn: (angle: number, event: PointerEvent) => void;
  /** Called once when the pointer is released or the gesture is cancelled. */
  readonly onEnd: () => void;
}

/**
 * Start turning from the knob's `pointerdown`. The angle follows the pointer
 * round the element's centre, relative to where the gesture began, so
 * grabbing the knob does not make the node jump.
 */
export const startRotate = (down: PointerEvent, drag: RotateDrag): void => {
  down.preventDefault();
  down.stopPropagation();
  // A rotation about the centre leaves the centre where it was, so the
  // bounding rectangle's centre is the pivot whatever the angle.
  const rect = drag.element.getBoundingClientRect();
  const centre = {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2};
  // The turn is summed from small steps, so it keeps counting past half a
  // turn instead of jumping where the bearing wraps round.
  let last = bearing(centre, down);
  let turned = 0;
  const move = (e: PointerEvent): void => {
    if (e.pointerId !== down.pointerId) return;
    const now = bearing(centre, e);
    turned += wrapped(now - last);
    last = now;
    drag.onTurn(drag.angle + turned, e);
  };
  const end = (e: PointerEvent): void => {
    if (e.pointerId !== down.pointerId) return;
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', end);
    removeEventListener('pointercancel', end);
    drag.onEnd();
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
};
