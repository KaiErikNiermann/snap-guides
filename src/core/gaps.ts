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
 *
 * References that intersect or nest count as one block, their bounding box,
 * as in Graphite's earlier distribution snapper (`merge_intersecting`), after
 * dropping those that overlap the moving box: a card inside a frame makes no
 * gaps of its own beside the frame, while a box dragged within the frame still
 * spaces itself against the cards around it. A gap guide runs on over every
 * further neighbour that repeats the same gap, as tldraw's findAdjacentGaps
 * draws a whole run of equal gaps as one indicator.
 */
import type { Axis, Box, GapGuide, Vec } from "./types.js";

/** A box's extent on one axis. */
interface Extent {
  readonly low: number;
  readonly high: number;
}

/**
 * References that intersect or nest, as one box: their bounding box and the
 * ids of those that have one, sorted.
 */
export interface Block extends Box {
  readonly ids: readonly string[];
}

/** A block beside the moving box: its extents along and across the axis. */
interface Neighbour {
  readonly along: Extent;
  readonly across: Extent;
  readonly ids: readonly string[];
}

interface Sides {
  /** Nearest first, then the nearest beyond it. */
  readonly low: readonly Neighbour[];
  readonly high: readonly Neighbour[];
  /** Every block that overlaps the moving box across the axis. */
  readonly beside: readonly Neighbour[];
}

/** Which edge of the moving box a gap target places. */
export type GapEdge = "low" | "high";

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

/** The root of `i` in a union-find forest, halving the path on the way. */
const root = (parent: number[], i: number): number => {
  let at = i;
  while (parent[at] !== at) {
    const up = parent[at] ?? at;
    parent[at] = parent[up] ?? up;
    at = up;
  }
  return at;
};

const intersects = (a: Box, b: Box, tolerance: number): boolean =>
  overlaps(extent(a, "x"), extent(b, "x"), tolerance) && overlaps(extent(a, "y"), extent(b, "y"), tolerance);

/**
 * One pass of merging: every set of `blocks` that intersect, directly or
 * through others, as one block. A sweep along x compares each block only with
 * those whose x extent it can still overlap.
 */
const mergeOnce = (blocks: readonly Block[], tolerance: number): Block[] => {
  const order = blocks.map((_, i) => i).toSorted((a, b) => (blocks[a]?.x ?? 0) - (blocks[b]?.x ?? 0));
  const parent = blocks.map((_, i) => i);
  let active: number[] = [];
  for (const i of order) {
    const b = blocks[i];
    if (!b) continue;
    active = active.filter((j) => {
      const a = blocks[j];
      return a !== undefined && a.x + a.width - b.x > tolerance;
    });
    for (const j of active) {
      const a = blocks[j];
      if (a && intersects(a, b, tolerance)) parent[root(parent, j)] = root(parent, i);
    }
    active.push(i);
  }
  const groups = new Map<number, { low: Vec; high: Vec; ids: string[] }>();
  for (const [i, b] of blocks.entries()) {
    const r = root(parent, i);
    const g = groups.get(r);
    if (g) {
      g.low = { x: Math.min(g.low.x, b.x), y: Math.min(g.low.y, b.y) };
      g.high = { x: Math.max(g.high.x, b.x + b.width), y: Math.max(g.high.y, b.y + b.height) };
      g.ids.push(...b.ids);
    } else groups.set(r, { low: { x: b.x, y: b.y }, high: { x: b.x + b.width, y: b.y + b.height }, ids: [...b.ids] });
  }
  return [...groups.values()].map(({ low, high, ids }) => ({
    x: low.x,
    y: low.y,
    width: high.x - low.x,
    height: high.y - low.y,
    ids: ids.toSorted((a, b) => a.localeCompare(b)),
  }));
};

/**
 * `boxes` (normalised) with every set that intersects or nests merged into one
 * block, again until no two blocks intersect: the bounding box of two boxes
 * can cover a third that touches neither. Boxes that only touch stay apart:
 * their gap is zero, which edge snapping already handles.
 */
const mergeOverlapping = (boxes: readonly Box[], tolerance: number): Block[] => {
  let blocks: Block[] = boxes.map((b) => ({ x: b.x, y: b.y, width: b.width, height: b.height, ids: b.id === undefined ? [] : [b.id] }));
  for (;;) {
    const merged = mergeOnce(blocks, tolerance);
    if (merged.length === blocks.length) return merged;
    blocks = merged;
  }
};

/**
 * The blocks gaps are measured between for `moving` at its current place: the
 * references (normalised) that do not overlap it, merged where they intersect
 * or nest.
 */
export const blocksAround = (moving: Box, references: readonly Box[], tolerance: number): Block[] =>
  mergeOverlapping(
    references.filter((r) => !intersects(r, moving, tolerance)),
    tolerance,
  );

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
    a.ids.join(",").localeCompare(b.ids.join(","));

/** The nearest of `side` by `key`, independent of the order it came in. */
const nearestOf = (side: readonly Neighbour[], key: (n: Neighbour) => number): Neighbour | undefined => {
  const order = nearestBy(key);
  let winner: Neighbour | undefined;
  for (const n of side) if (!winner || order(n, winner) < 0) winner = n;
  return winner;
};

/** The nearest of `beside` wholly below `n` along the axis. */
const nextLow = (beside: readonly Neighbour[], n: Neighbour, tolerance: number): Neighbour | undefined =>
  nearestOf(
    beside.filter((m) => m !== n && m.along.high <= n.along.low + tolerance),
    (m) => m.along.high,
  );

/** The nearest of `beside` wholly above `n` along the axis. */
const nextHigh = (beside: readonly Neighbour[], n: Neighbour, tolerance: number): Neighbour | undefined =>
  nearestOf(
    beside.filter((m) => m !== n && m.along.low >= n.along.high - tolerance),
    (m) => -m.along.low,
  );

/** The first neighbour from `next(from)` on, and the one after it. */
const nearestTwo = (from: Neighbour, next: (n: Neighbour) => Neighbour | undefined): Neighbour[] => {
  const first = next(from);
  const second = first && next(first);
  return [first, second].filter((n) => n !== undefined);
};

/** The moving box's neighbours on each side along `axis` (blocks normalised). */
const neighbours = (self: Neighbour, blocks: readonly Block[], axis: Axis, tolerance: number): Sides => {
  const beside = blocks
    .map((r) => ({ along: extent(r, axis), across: extent(r, other(axis)), ids: r.ids }))
    .filter((n) => overlaps(n.across, self.across, tolerance));
  return {
    low: nearestTwo(self, (n) => nextLow(beside, n, tolerance)),
    high: nearestTwo(self, (n) => nextHigh(beside, n, tolerance)),
    beside,
  };
};

const selfOf = (moving: Box, axis: Axis): Neighbour => ({ along: extent(moving, axis), across: extent(moving, other(axis)), ids: [] });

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
 *
 * With `stretch`, only that edge of the box moves (a resize), as in Graphite's
 * spacing rules: a gap continues only from the moving side, and centring
 * places the moving edge so its gap matches the one on the fixed side. A
 * place that would turn the box inside out is not offered.
 */
const spacings = (along: Extent, sides: Sides, tolerance: number, stretch?: GapEdge): Spacing[] => {
  const result: Spacing[] = [];
  const width = along.high - along.low;
  const [lowFirst, lowSecond] = sides.low;
  const [highFirst, highSecond] = sides.high;
  const moves = (edge: GapEdge): boolean => stretch === undefined || stretch === edge;
  // A stretched edge stays on its own side of the fixed one.
  const fits = (edge: GapEdge, at: number): boolean => stretch === undefined || (edge === "low" ? at <= along.high + tolerance : at >= along.low - tolerance);
  if (lowFirst && lowSecond && moves("low")) {
    const length = lowFirst.along.low - lowSecond.along.high;
    const at = lowFirst.along.high + length;
    if (length > tolerance && fits("low", at)) result.push({ kind: "continue", edge: "low", at, length, near: along.low - lowFirst.along.high, pairs: [[lowSecond, lowFirst], [lowFirst, "moving"]] });
  }
  if (highFirst && highSecond && moves("high")) {
    const length = highSecond.along.low - highFirst.along.high;
    const at = highFirst.along.low - length;
    if (length > tolerance && fits("high", at)) result.push({ kind: "continue", edge: "high", at, length, near: highFirst.along.low - along.high, pairs: [["moving", highFirst], [highFirst, highSecond]] });
  }
  if (lowFirst && highFirst) {
    const centre = centring(along, width, lowFirst, highFirst, stretch);
    if (centre.length > tolerance && fits(centre.edge, centre.at)) result.push({ kind: "center", ...centre, pairs: [[lowFirst, "moving"], ["moving", highFirst]] });
  }
  return result;
};

/** Where centring between `before` and `after` puts the moving edge, and the gap it makes on each side. */
const centring = (along: Extent, width: number, before: Neighbour, after: Neighbour, stretch?: GapEdge): Pick<Spacing, "edge" | "at" | "length" | "near"> => {
  switch (stretch) {
    case undefined: {
      const length = (after.along.low - before.along.high - width) / 2;
      return { edge: "low", at: before.along.high + length, length, near: Math.min(along.low - before.along.high, after.along.low - along.high) };
    }
    case "high": {
      const length = along.low - before.along.high;
      return { edge: "high", at: after.along.low - length, length, near: after.along.low - along.high };
    }
    case "low": {
      const length = after.along.low - along.high;
      return { edge: "low", at: before.along.high + length, length, near: along.low - before.along.high };
    }
  }
};

/**
 * Where the gap rules would place the moving box's edges on `axis`; with
 * `stretch`, where they would place that one edge of a box being resized.
 */
export const gapTargets = (moving: Box, blocks: readonly Block[], axis: Axis, tolerance: number, stretch?: GapEdge): GapTarget[] =>
  spacings(extent(moving, axis), neighbours(selfOf(moving, axis), blocks, axis, tolerance), tolerance, stretch).map((s) => ({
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

type Pair = readonly [Neighbour, Neighbour];

/**
 * `pairs`, a run of gaps of `length`, extended on both ends over every further
 * neighbour whose gap to the run's end is the same length within `tolerance`.
 */
const chain = (pairs: readonly Pair[], beside: readonly Neighbour[], length: number, tolerance: number): Pair[] => {
  const run = [...pairs];
  const same = (gap: number): boolean => Math.abs(gap - length) <= tolerance;
  let first = run[0]?.[0];
  let before = first && nextLow(beside, first, tolerance);
  while (first && before && same(first.along.low - before.along.high)) {
    run.unshift([before, first]);
    first = before;
    before = nextLow(beside, before, tolerance);
  }
  let last = run.at(-1)?.[1];
  let after = last && nextHigh(beside, last, tolerance);
  while (last && after && same(after.along.low - last.along.high)) {
    run.push([last, after]);
    last = after;
    after = nextHigh(beside, after, tolerance);
  }
  return run;
};

/**
 * One guide per run: rules that fire on the same run of equal gaps (continuing
 * it from either end, or centring in it) draw the same segments. A run that
 * the box is centred in is drawn as `"center"`.
 */
const onePerRun = (guides: readonly GapGuide[]): GapGuide[] => {
  const runs = new Map<string, GapGuide>();
  for (const g of guides) {
    const key = [g.axis, ...g.segments.flatMap(([a, b]) => [a.x, a.y, b.x, b.y].map(String))].join(":");
    const seen = runs.get(key);
    if (!seen || (g.kind === "center" && seen.kind !== "center")) runs.set(key, g);
  }
  return [...runs.values()];
};

/**
 * The equal gaps the (already snapped) moving box takes part in: every rule
 * whose target its edge is on, within `tolerance`, with the run of equal gaps
 * it belongs to.
 */
export const gapGuides = (moving: Box, blocks: readonly Block[], tolerance: number): GapGuide[] =>
  onePerRun((["x", "y"] as const).flatMap((axis) => {
    const self = selfOf(moving, axis);
    const sides = neighbours(self, blocks, axis, tolerance);
    return spacings(self.along, sides, tolerance)
      .filter((s) => Math.abs((s.edge === "low" ? self.along.low : self.along.high) - s.at) <= tolerance)
      .map((s) => {
        const pairs = chain(
          s.pairs.map(([a, b]) => [resolveMoving(a, self), resolveMoving(b, self)] as const),
          sides.beside,
          s.length,
          tolerance,
        );
        return {
          axis,
          kind: s.kind,
          length: s.length,
          segments: pairs.map(([a, b]) => span(axis, a, b)),
          ids: [...new Set(pairs.flatMap(([a, b]) => [...a.ids, ...b.ids]))],
        };
      });
  }));
