/*
 * Equal-spacing ("gap") snapping: a moving box continues the spacing of the
 * two boxes nearest to it on one side, or sits centred between its nearest
 * neighbour on each side.
 *
 * Only neighbours count, as in Graphite (libraries/snapping/src/spacing.rs,
 * Apache-2.0): boxes that overlap the moving box across the axis and lie
 * wholly to one side of it along it, the nearest and the one beyond that.
 * Excalidraw and tldraw pair every two references instead, which lets a gap
 * "continue" past a box standing between the pair.
 */
import type { Axis, Box, GapGuide, Vec } from "./types.js";

/** A box's extent on one axis. */
interface Extent {
  readonly low: number;
  readonly high: number;
}

/** A reference beside the moving box: its extents along and across the axis. */
interface Neighbour {
  readonly along: Extent;
  readonly across: Extent;
  readonly id: string | undefined;
}

interface Sides {
  /** Nearest first, then the nearest beyond it. */
  readonly low: readonly Neighbour[];
  readonly high: readonly Neighbour[];
}

/** Which edge of the moving box a gap target places. */
type GapEdge = "low" | "high";

/**
 * Where one edge of the moving box should go on `axis` for one gap rule.
 * `distance` is how far the moving box is from the nearest box the rule
 * spaces it against, for the nearest-cluster filter.
 */
export interface GapTarget {
  readonly axis: Axis;
  readonly edge: GapEdge;
  readonly at: number;
  readonly distance: number;
}

const other = (axis: Axis): Axis => (axis === "x" ? "y" : "x");

const extent = (box: Box, axis: Axis): Extent =>
  axis === "x" ? { low: box.x, high: box.x + box.width } : { low: box.y, high: box.y + box.height };

const overlaps = (a: Extent, b: Extent, tolerance: number): boolean =>
  Math.min(a.high, b.high) - Math.max(a.low, b.low) > tolerance;

/**
 * A total order on neighbours by coordinates alone (then id), so the choice
 * never depends on the order the references came in. `key` maps a neighbour
 * to its nearness: larger is nearer.
 */
const nearestBy =
  (key: (n: Neighbour) => number) =>
  (a: Neighbour, b: Neighbour): number =>
    key(b) - key(a) ||
    b.along.low + b.along.high - (a.along.low + a.along.high) ||
    a.across.low - b.across.low ||
    a.across.high - b.across.high ||
    (a.id ?? "").localeCompare(b.id ?? "");

/** The nearest neighbour and, if there is one, the nearest wholly beyond it. */
const nearestTwo = (side: readonly Neighbour[], key: (n: Neighbour) => number, beyond: (n: Neighbour, first: Neighbour) => boolean): Neighbour[] => {
  const order = nearestBy(key);
  const first = side.toSorted(order)[0];
  if (!first) return [];
  const second = side.filter((n) => beyond(n, first)).toSorted(order)[0];
  return second ? [first, second] : [first];
};

/** The moving box's nearest neighbours on each side along `axis` (boxes normalised). */
const neighbours = (moving: Box, references: readonly Box[], axis: Axis, tolerance: number): Sides => {
  const along = extent(moving, axis);
  const across = extent(moving, other(axis));
  const beside = references
    .map((r) => ({ along: extent(r, axis), across: extent(r, other(axis)), id: r.id }))
    .filter((n) => overlaps(n.across, across, tolerance));
  return {
    low: nearestTwo(
      beside.filter((n) => n.along.high <= along.low + tolerance),
      (n) => n.along.high,
      (n, first) => n.along.high <= first.along.low + tolerance,
    ),
    high: nearestTwo(
      beside.filter((n) => n.along.low >= along.high - tolerance),
      (n) => -n.along.low,
      (n, first) => n.along.low >= first.along.high - tolerance,
    ),
  };
};

/** One rule's result: where the moving box's low edge goes, the gap it makes, and the spans to draw. */
interface Spacing {
  readonly kind: GapGuide["kind"];
  readonly edge: GapEdge;
  readonly at: number;
  readonly length: number;
  readonly near: number;
  readonly pairs: readonly (readonly [Neighbour | "moving", Neighbour | "moving"])[];
}

/**
 * The spacings the rules offer for a moving box with extent `along` on `axis`:
 * continuing the gap of the two nearest boxes on either side, and centring
 * between the nearest on each side. Gaps no wider than `tolerance` are left to
 * edge snapping, which already lines touching boxes up.
 */
const spacings = (along: Extent, sides: Sides, tolerance: number): Spacing[] => {
  const result: Spacing[] = [];
  const width = along.high - along.low;
  const [lowFirst, lowSecond] = sides.low;
  const [highFirst, highSecond] = sides.high;
  if (lowFirst && lowSecond) {
    const length = lowFirst.along.low - lowSecond.along.high;
    if (length > tolerance)
      result.push({ kind: "continue", edge: "low", at: lowFirst.along.high + length, length, near: along.low - lowFirst.along.high, pairs: [[lowSecond, lowFirst], [lowFirst, "moving"]] });
  }
  if (highFirst && highSecond) {
    const length = highSecond.along.low - highFirst.along.high;
    if (length > tolerance)
      result.push({ kind: "continue", edge: "high", at: highFirst.along.low - length, length, near: highFirst.along.low - along.high, pairs: [["moving", highFirst], [highFirst, highSecond]] });
  }
  if (lowFirst && highFirst) {
    const length = (highFirst.along.low - lowFirst.along.high - width) / 2;
    if (length > tolerance)
      result.push({
        kind: "center",
        edge: "low",
        at: lowFirst.along.high + length,
        length,
        near: Math.min(along.low - lowFirst.along.high, highFirst.along.low - along.high),
        pairs: [[lowFirst, "moving"], ["moving", highFirst]],
      });
  }
  return result;
};

/** Where the gap rules would place the moving box's edges on `axis`. */
export const gapTargets = (moving: Box, references: readonly Box[], axis: Axis, tolerance: number): GapTarget[] =>
  spacings(extent(moving, axis), neighbours(moving, references, axis, tolerance), tolerance).map((s) => ({
    axis,
    edge: s.edge,
    at: s.at,
    distance: Math.abs(s.near),
  }));

/**
 * A segment across the gap between two extents along `axis`, drawn at the
 * middle of where they overlap across it: from `a`'s high end to `b`'s low end.
 */
const span = (axis: Axis, a: Neighbour, b: Neighbour): readonly [Vec, Vec] => {
  const c = (Math.max(a.across.low, b.across.low) + Math.min(a.across.high, b.across.high)) / 2;
  return axis === "x"
    ? [
        { x: a.along.high, y: c },
        { x: b.along.low, y: c },
      ]
    : [
        { x: c, y: a.along.high },
        { x: c, y: b.along.low },
      ];
};

const resolveMoving = (n: Neighbour | "moving", self: Neighbour): Neighbour => (n === "moving" ? self : n);

/**
 * The equal gaps the (already snapped) moving box takes part in: every rule
 * whose target its edge is on, within `tolerance`.
 */
export const gapGuides = (moving: Box, references: readonly Box[], tolerance: number): GapGuide[] =>
  (["x", "y"] as const).flatMap((axis) => {
    const along = extent(moving, axis);
    const self: Neighbour = { along, across: extent(moving, other(axis)), id: undefined };
    return spacings(along, neighbours(moving, references, axis, tolerance), tolerance)
      .filter((s) => Math.abs((s.edge === "low" ? along.low : along.high) - s.at) <= tolerance)
      .map((s) => ({
        axis,
        kind: s.kind,
        length: s.length,
        segments: s.pairs.map(([a, b]) => span(axis, resolveMoving(a, self), resolveMoving(b, self))),
        ids: [...new Set(s.pairs.flat().map((n) => (n === "moving" ? undefined : n.id)))].filter((id) => id !== undefined),
      }));
  });
