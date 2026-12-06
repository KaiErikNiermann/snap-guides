/** A point or a translation, in the caller's world units. */
export interface Vec {
  readonly x: number;
  readonly y: number;
}

/**
 * A box: `x`/`y` is its top-left corner before rotation. `id` names it in the
 * guides it takes part in, so a caller can highlight the boxes a guide passes
 * through, and keeps a moving box from snapping to itself.
 *
 * It is the rectangle that should line up: for a DOM element, its border box
 * (borders included, outlines and shadows not). A negative width or height
 * spans from `x + width` to `x`. Coordinates are compared to 1e-6 screen
 * pixels, which holds while they stay within about 1e9 screen pixels of the
 * origin.
 */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /**
   * Rotation in radians about the box's centre, clockwise on screen (y points
   * down), as CSS `rotate()` applies it. A rotated box snaps by its four
   * rotated corners and its centre; gaps and the union of several moving
   * boxes use its axis-aligned bounding box. Absent or 0: not rotated.
   */
  readonly angle?: number;
  readonly id?: string;
}

/** `x` snaps horizontal positions (guides are vertical lines), `y` vertical ones. */
export type Axis = "x" | "y";

/** What a snap point is on its box: a corner (edge) or its centre. */
export type Role = "edge" | "center";

export interface SnapPoint extends Vec {
  readonly role: Role;
  readonly id?: string;
}

/**
 * One alignment to draw: a line across every point that shares a coordinate.
 * For `axis: "x"` it is the vertical line `x = at`, for `axis: "y"` the
 * horizontal line `y = at`; `points` are sorted along it, so the first and last
 * are its ends. `role` is `"center"` only when centres meet centres; any
 * alignment involving an edge is `"edge"`.
 */
export interface Guide {
  readonly axis: Axis;
  readonly at: number;
  readonly role: Role;
  readonly points: readonly Vec[];
  /** The reference boxes the guide passes through (those that have an `id`). */
  readonly ids: readonly string[];
}

/**
 * Equal spacing the moving box takes part in, measured along `axis`: for
 * `axis: "x"` the gaps are horizontal, between boxes side by side. Every
 * segment in `segments` spans one gap of `length` world units, from the box
 * before it to the box after it, drawn across the middle of where the two
 * overlap. `kind` is `"continue"` when the box repeats the gap between the two
 * boxes beside it, `"center"` when it sits midway between its two neighbours.
 */
export interface GapGuide {
  readonly axis: Axis;
  readonly kind: "continue" | "center";
  readonly length: number;
  readonly segments: readonly (readonly [Vec, Vec])[];
  /** The reference boxes the gaps run between (those that have an `id`). */
  readonly ids: readonly string[];
}

export interface SnapResult {
  /** Add this to the moving boxes' positions to snap them. Zero on an axis that did not snap. */
  readonly offset: Vec;
  /** The alignments the snapped boxes now have, to draw while they move. */
  readonly guides: readonly Guide[];
  /** The equal gaps the snapped boxes now make, to draw while they move (empty with `gaps: false`). */
  readonly gaps: readonly GapGuide[];
}

/**
 * The edges a resize handle drags: on each axis it names, the box's low edge
 * (left, top) or high edge (right, bottom), of the box with its sizes made
 * non-negative. A corner handle names both axes, a side handle one.
 */
export interface ResizeHandle {
  readonly x?: "low" | "high";
  readonly y?: "low" | "high";
}

export interface ResizeResult extends SnapResult {
  /** The box with its dragged edges snapped (sizes non-negative); `offset` is how far each dragged edge moved. */
  readonly box: Box;
}

/** Every distance here is in screen pixels; `snap` divides by the zoom it is given. */
export interface SnapOptions {
  /** How close a point must come to snap. Default 8 (as in Excalidraw). */
  readonly threshold?: number;
  /** Snap and draw centres as well as edges. Default true. */
  readonly centers?: boolean;
  /**
   * Which snap points may line up. `"any"` (default, as in Excalidraw) lets a
   * centre meet an edge, such as one box's middle on another's top. `"same"`
   * matches edges only with edges and centres only with centres, as the
   * tikz-editor's redesign does to keep every guide obvious.
   */
  readonly roles?: "any" | "same";
  /**
   * Among targets within reach, keep only the nearest cluster: candidates are
   * taken in order of distance and the list is cut where the distance jumps by
   * more than this. A far box that wins on offset by a hair then loses to the
   * near one. Default 200 (Excalidraw PR #11316). `Infinity` turns it off.
   */
  readonly clusterBreak?: number;
  /**
   * A held snap is let go only past `release` times the threshold, so it does
   * not flicker at the edge of its reach. Default 1.5. 1 removes the extra
   * reach; a held target is still kept while it is in reach, even when the
   * nearest-cluster rule would now pass it over, and while any reference
   * point of its role stays on its line.
   */
  readonly release?: number;
  /** A new target replaces a held one only when it is this much nearer. Default 2. */
  readonly switchAdvantage?: number;
  /**
   * Snap to equal spacing as well as to alignment: continue the gap between
   * the two boxes nearest on one side, or centre between the nearest box on
   * each side. Only boxes that overlap the moving box across the axis count.
   * Default true.
   */
  readonly gaps?: boolean;
}
