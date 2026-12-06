/*
 * The state of one drag or resize gesture in a node editor, shared by the
 * framework adapters. A gesture owns a snapper and the guides it last
 * produced; the adapter reads boxes out of its editor, passes them in, and
 * writes back what the gesture says to write. Guides go out through
 * `onGuides`, so each adapter can keep them in its own reactive state.
 */
import { createSnapper, snapAngle, type AngleOptions, type AngleResult, type AngleTarget, type Box, type GapGuide, type Guide, type SnapOptions, type Vec } from "../core/index.js";
import type { AngleOf, ResizeTarget } from "./boxes.js";

/** The pointer event of a gesture, as far as the default `suspend` reads it. */
export interface ModifierEvent {
  readonly altKey: boolean;
}

export interface GestureOptions<Event extends ModifierEvent = ModifierEvent> extends SnapOptions {
  /** While this holds for the gesture's pointer event, snapping is off. Default: Alt is held. */
  readonly suspend?: (event: Event) => boolean;
}

/** The options every adapter's drag and resize hooks take: the snapping options, `suspend`, and which nodes to snap to. */
export interface AdapterOptions<Node, Event extends ModifierEvent = ModifierEvent> extends GestureOptions<Event> {
  /** The nodes a dragged or resized node may snap to. Default: every node not being moved and not hidden. */
  readonly snapTo?: (node: Node) => boolean;
  /**
   * How each node is turned, in radians, clockwise about its centre, as the
   * app draws it (for example with CSS `rotate()` on the node's content). The
   * editors keep no rotation of their own, so without this every node is
   * upright. A turned node snaps by its corners as drawn, and is not snapped
   * while it is resized.
   */
  readonly angleOf?: AngleOf<Node>;
}

/** What to draw now. Both are empty between gestures. */
export interface GuideState {
  readonly guides: readonly Guide[];
  readonly gaps: readonly GapGuide[];
}

/** The guide state with no gesture going. */
export const NO_GUIDES: GuideState = { guides: [], gaps: [] };
const ZERO: Vec = { x: 0, y: 0 };
const moved = (offset: Vec): boolean => offset.x !== 0 || offset.y !== 0;

export interface DragGesture<Event extends ModifierEvent = ModifierEvent> {
  /**
   * Snap one drag frame of the `moving` boxes (absolute, as the editor just
   * placed them). Returns the offset to add to every dragged node's position,
   * or `null` when there is nothing to write. `references` is called only when
   * something is snapped.
   */
  move(event: Event, moving: readonly Box[], references: () => readonly Box[], zoom: number): Vec | null;
  /** End the drag: the offset to write once more (the editor writes its own unsnapped positions last), or `null`. */
  end(): Vec | null;
}

export const createDragGesture = <Event extends ModifierEvent = ModifierEvent>(
  options: GestureOptions<Event>,
  onGuides: (state: GuideState) => void,
): DragGesture<Event> => {
  const snapper = createSnapper(options);
  const suspend = options.suspend ?? ((event: Event) => event.altKey);
  let last = ZERO;

  const stop = (): void => {
    snapper.reset();
    onGuides(NO_GUIDES);
    last = ZERO;
  };

  return {
    move: (event, moving, references, zoom) => {
      if (suspend(event)) {
        stop();
        return null;
      }
      if (moving.length === 0) return null;
      const result = snapper.snap(moving, references(), zoom);
      onGuides({ guides: result.guides, gaps: result.gaps });
      last = result.offset;
      return moved(last) ? last : null;
    },
    end: () => {
      const offset = moved(last) ? last : null;
      stop();
      return offset;
    },
  };
};

export interface ResizeGesture<Event extends ModifierEvent = ModifierEvent> {
  /** The node and handle being resized, `null` between resizes or when the start named none. */
  readonly target: ResizeTarget | null;
  /** Begin a resize on `target` (`null` when the gesture is not on a known control: later moves do nothing). */
  start(target: ResizeTarget | null): void;
  /**
   * Snap one resize frame of `box` (absolute, as the editor just sized it).
   * Returns the snapped box to write over the editor's, or `null` when there
   * is nothing to write.
   */
  move(event: Event, box: Box, references: () => readonly Box[], zoom: number): Box | null;
  /** End the resize: the node and box to write once more, or `null`. */
  end(): { readonly id: string; readonly box: Box } | null;
}

export const createResizeGesture = <Event extends ModifierEvent = ModifierEvent>(
  options: GestureOptions<Event>,
  onGuides: (state: GuideState) => void,
): ResizeGesture<Event> => {
  const snapper = createSnapper(options);
  const suspend = options.suspend ?? ((event: Event) => event.altKey);
  let target: ResizeTarget | null = null;
  /** The last snapped box, `null` while snapping is off or nothing snapped. */
  let snapped: Box | null = null;

  const stop = (): void => {
    snapper.reset();
    onGuides(NO_GUIDES);
    snapped = null;
  };

  return {
    get target() {
      return target;
    },
    start: (next) => {
      stop();
      target = next;
    },
    move: (event, box, references, zoom) => {
      if (!target) return null;
      if (suspend(event)) {
        stop();
        return null;
      }
      const result = snapper.resize(box, target.handle, references(), zoom);
      onGuides({ guides: result.guides, gaps: result.gaps });
      snapped = moved(result.offset) ? result.box : null;
      return snapped;
    },
    end: () => {
      const last = target && snapped ? { id: target.id, box: snapped } : null;
      stop();
      target = null;
      return last;
    },
  };
};

/** The pointer event of a rotate gesture, as far as the default `suspend` and `lock` read it. */
export interface RotateEvent extends ModifierEvent {
  readonly shiftKey: boolean;
}

/** The options of a rotate gesture: `snapAngle`'s step and threshold, and when to suspend it or lock it to steps. */
export interface RotateOptions<Event extends RotateEvent = RotateEvent> extends Pick<AngleOptions, "step" | "threshold" | "release"> {
  /** While this holds for the gesture's pointer event, the angle is not snapped. Default: Alt is held. */
  readonly suspend?: (event: Event) => boolean;
  /** While this holds, the angle locks to the nearest step whatever the threshold. Default: Shift is held. */
  readonly lock?: (event: Event) => boolean;
}

/** The options every adapter's rotate hook takes: the rotate options, which nodes to snap to, and how nodes are turned. */
export interface AdapterRotateOptions<Node, Event extends RotateEvent = RotateEvent> extends RotateOptions<Event> {
  /** The nodes whose angle a rotated node may take. Default: every node but the rotated one and hidden ones. */
  readonly snapTo?: (node: Node) => boolean;
  /** How each node is turned, as for the drag and resize hooks. Without it, every other node is upright. */
  readonly angleOf?: AngleOf<Node>;
}

export interface RotateGesture<Event extends RotateEvent = RotateEvent> {
  /**
   * Snap one rotate frame: `angle` is the node's unsnapped angle in radians,
   * `references` the other nodes' boxes with their angles (called only when
   * the angle is snapped). Returns the angle to draw.
   */
  move(event: Event, angle: number, references: () => readonly Pick<Box, "angle" | "id">[]): number;
  /** End the rotation and clear what it snapped to. */
  end(): void;
}

/** What a rotate gesture last snapped to, `{kind: "none"}` between gestures. */
export const NO_TARGET: AngleTarget = { kind: "none" };

export const createRotateGesture = <Event extends RotateEvent = RotateEvent>(
  options: RotateOptions<Event>,
  onTarget: (target: AngleTarget) => void,
): RotateGesture<Event> => {
  const suspend = options.suspend ?? ((event: Event) => event.altKey);
  const lock = options.lock ?? ((event: Event) => event.shiftKey);
  // The step and threshold are checked now, where they are given, not at the first move.
  const angleOptions = {
    ...(options.step !== undefined && { step: options.step }),
    ...(options.threshold !== undefined && { threshold: options.threshold }),
    ...(options.release !== undefined && { release: options.release }),
  };
  snapAngle(0, angleOptions);
  // What the last move snapped to, kept past the threshold up to `release` times it.
  let held: AngleResult | undefined;
  return {
    move: (event, angle, references) => {
      if (suspend(event)) {
        held = undefined;
        onTarget(NO_TARGET);
        return angle;
      }
      const result = snapAngle(angle, { ...angleOptions, references: references(), lock: lock(event), ...(held && { held }) });
      held = result;
      onTarget(result.target);
      return result.angle;
    },
    end: () => {
      held = undefined;
      onTarget(NO_TARGET);
    },
  };
};
