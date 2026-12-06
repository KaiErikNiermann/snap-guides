/*
 * Point snapping for moving boxes, with the guide lines that explain it.
 *
 * The algorithm is Excalidraw's (packages/excalidraw/snapping.ts, MIT,
 * Copyright (c) 2020 Excalidraw): each box contributes its four corners and its
 * centre; per axis, the moving points' nearest reference points within the
 * threshold decide the offset; a second pass over the snapped points at zero
 * distance gives the lines to draw. On top of it, from the tikz-editor's
 * redesign of that port (github.com/DominikPeters/tikz-editor,
 * design/snapping-redesign.md, MIT): optional like-with-like roles (`roles:
 * "same"`; the default is Excalidraw's any-to-any), the nearest-cluster
 * filter, hysteresis for a held snap, and dropping a centre guide that edge
 * guides on both sides already explain.
 */
import { blocksAround, gapGuides, gapTargets, type GapEdge, type GapTarget } from "./gaps.js";
import type { Axis, Box, Guide, ResizeHandle, ResizeResult, Role, SnapOptions, SnapPoint, SnapResult, Vec } from "./types.js";

/**
 * Coordinates closer than this many screen pixels are the same coordinate: the
 * tolerance in world units is `EPSILON / zoom`, so it means the same on screen
 * at any zoom and in any world unit.
 */
export const EPSILON = 1e-6;

const DEFAULTS = {
  threshold: 8,
  centers: true,
  roles: "any",
  clusterBreak: 200,
  release: 1.5,
  switchAdvantage: 2,
  gaps: true,
} as const satisfies Required<SnapOptions>;

const AXES = ["x", "y"] as const satisfies readonly Axis[];

/** Rounds of solving from the neighbours at the snapped position before gaps are given up (see `snap`). */
const GAP_ROUNDS = 4;

/** Rounds away float noise at 1e-6 world units (kept for callers; the core compares in screen pixels). */
export const roundCoordinate = (value: number): number => Math.round(value * 1e6) / 1e6;

const isFiniteBox = (b: Box): boolean => [b.x, b.y, b.width, b.height, b.angle ?? 0].every((v) => Number.isFinite(v));

/** Whether a box is drawn rotated: it has an angle other than 0. */
const isRotated = (b: Box): boolean => b.angle !== undefined && b.angle !== 0;

/** The same rectangle with non-negative sizes: a negative width spans `x + width` to `x`. */
const normalize = (b: Box): Box =>
  b.width >= 0 && b.height >= 0
    ? b
    : { ...b, x: Math.min(b.x, b.x + b.width), y: Math.min(b.y, b.y + b.height), width: Math.abs(b.width), height: Math.abs(b.height) };

/**
 * The four corners (edge role) and, with `centers`, the centre of a box: of a
 * rotated box, its corners as drawn, turned by `angle` about the centre.
 */
export const boxPoints = (box: Box, centers = true): SnapPoint[] => {
  const { x, y, width, height, id } = normalize(box);
  const named = id === undefined ? {} : { id };
  const cx = x + width / 2;
  const cy = y + height / 2;
  // A point at (dx, dy) from the centre turned clockwise on screen (y down):
  // $(c_x + d_x\cos\theta - d_y\sin\theta,\ c_y + d_x\sin\theta + d_y\cos\theta)$.
  const cos = Math.cos(box.angle ?? 0);
  const sin = Math.sin(box.angle ?? 0);
  const corner = (px: number, py: number): SnapPoint =>
    isRotated(box)
      ? { x: cx + (px - cx) * cos - (py - cy) * sin, y: cy + (px - cx) * sin + (py - cy) * cos, role: "edge", ...named }
      : { x: px, y: py, role: "edge", ...named };
  const corners: SnapPoint[] = [corner(x, y), corner(x + width, y), corner(x, y + height), corner(x + width, y + height)];
  return centers ? [...corners, { x: cx, y: cy, role: "center", ...named }] : corners;
};

/**
 * The axis-aligned box around a box as drawn, with non-negative sizes and no
 * angle: of a rotated box, the half extents are
 * $h_x = |\tfrac{w}{2}\cos\theta| + |\tfrac{h}{2}\sin\theta|$ and
 * $h_y = |\tfrac{w}{2}\sin\theta| + |\tfrac{h}{2}\cos\theta|$ about the same centre.
 */
export const boundingBox = (box: Box): Box => {
  const { x, y, width, height, id } = normalize(box);
  const b: Box = id === undefined ? { x, y, width, height } : { x, y, width, height, id };
  if (!isRotated(box)) return b;
  const angle = box.angle ?? 0;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const hx = Math.abs((b.width / 2) * Math.cos(angle)) + Math.abs((b.height / 2) * Math.sin(angle));
  const hy = Math.abs((b.width / 2) * Math.sin(angle)) + Math.abs((b.height / 2) * Math.cos(angle));
  return { ...b, x: cx - hx, y: cy - hy, width: 2 * hx, height: 2 * hy };
};

/**
 * The smallest axis-aligned box holding all of `boxes`, which move together
 * (negative sizes are normalised, rotated boxes taken by their bounding box).
 */
export const unionBox = (boxes: readonly Box[]): Box => {
  const [first, ...rest] = boxes.map((b) => boundingBox(b));
  if (!first) throw new RangeError("snap-guides: no moving boxes");
  let minX = first.x;
  let minY = first.y;
  let maxX = first.x + first.width;
  let maxY = first.y + first.height;
  for (const b of rest) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
};

interface Candidate {
  /** Index of the moving point in its box's `boxPoints`. */
  readonly index: number;
  readonly from: SnapPoint;
  readonly to: SnapPoint;
  readonly offset: number;
  readonly distance: number;
  /** An equal-spacing target rather than a reference point. */
  readonly gap?: true;
}

/** Pairs of points (like-role only with `sameRole`) whose offset on `axis` is within `reach`. */
const collect = (
  moving: readonly SnapPoint[],
  references: readonly SnapPoint[],
  axis: Axis,
  reach: number,
  sameRole: boolean,
): Candidate[] =>
  moving.flatMap((from, index) =>
    references
      .filter((to) => (!sameRole || to.role === from.role) && Math.abs(to[axis] - from[axis]) <= reach)
      .map((to) => ({
        index,
        from,
        to,
        offset: to[axis] - from[axis],
        distance: Math.hypot(to.x - from.x, to.y - from.y),
      })),
  );

/** Keeps the candidates up to the first jump in distance wider than `gap`. */
const nearestCluster = (candidates: readonly Candidate[], gap: number): Candidate[] => {
  const sorted = candidates.toSorted((a, b) => a.distance - b.distance);
  const cut = sorted.findIndex((c, i) => i > 0 && c.distance - (sorted[i - 1]?.distance ?? 0) > gap);
  return cut === -1 ? sorted : sorted.slice(0, cut);
};

/**
 * A total order on candidates, so the winner never depends on the order the
 * references came in: smallest offset, then nearest, then the reference point
 * and moving point by coordinates.
 */
const byPreference = (a: Candidate, b: Candidate): number =>
  Math.abs(a.offset) - Math.abs(b.offset) ||
  // On a tie, alignment wins over equal spacing, as in Excalidraw and Graphite.
  (a.gap ? 1 : 0) - (b.gap ? 1 : 0) ||
  a.distance - b.distance ||
  a.to.x - b.to.x ||
  a.to.y - b.to.y ||
  a.index - b.index;

/** The preferred candidate (a loop, not `Math.min(...)`, which overflows the stack on large boards). */
const best = (candidates: readonly Candidate[]): Candidate | undefined => {
  let winner: Candidate | undefined;
  for (const c of candidates) if (!winner || byPreference(c, winner) < 0) winner = c;
  return winner;
};

/** `boxPoints` indices of the two corners on a box's low and high edge along each axis. */
const EDGE_POINTS = {
  x: { low: [0, 2], high: [1, 3] },
  y: { low: [0, 1], high: [2, 3] },
} as const satisfies Record<Axis, Record<GapEdge, readonly [number, number]>>;

/** The two corners of `points` (a box's `boxPoints`) on its `edge` along `axis`. */
const edgePoints = (points: readonly SnapPoint[], axis: Axis, edge: GapEdge): SnapPoint[] => EDGE_POINTS[axis][edge].flatMap((i) => points[i] ?? []);

/** A gap target as a candidate: the point at `index` of `points` (on the target's edge) to the target coordinate. */
const gapCandidate = (points: readonly SnapPoint[], t: GapTarget, index: number): Candidate[] => {
  const from = points[index];
  if (!from) return [];
  const to: SnapPoint = { ...from, [t.axis]: t.at, role: "edge" };
  return [{ index, from, to, offset: t.at - from[t.axis], distance: t.distance, gap: true }];
};

const isBox = (value: Box | readonly Box[]): value is Box => "width" in value;

const translate = (box: Box, by: Vec): Box => ({ ...box, x: box.x + by.x, y: box.y + by.y });

const other = (axis: Axis): Axis => (axis === "x" ? "y" : "x");

/** A key equal for coordinates within `tolerance` of a grid point (for grouping). */
const keyOf = (value: number, tolerance: number): string => String(Math.round(value / tolerance));

/** Points deduplicated and sorted along the guide (by the other axis). */
const alongGuide = (axis: Axis, points: readonly Vec[], tolerance: number): Vec[] => {
  const seen = new Map<string, Vec>();
  for (const p of points) seen.set(`${keyOf(p.x, tolerance)},${keyOf(p.y, tolerance)}`, p);
  const across = other(axis);
  return [...seen.values()].toSorted((a, b) => a[across] - b[across]);
};

/** Guides through every exact alignment of the (already snapped) moving points on each axis. */
const buildGuides = (
  movingOn: (axis: Axis) => readonly SnapPoint[],
  references: readonly SnapPoint[],
  clusterBreak: number,
  sameRole: boolean,
  tolerance: number,
): Guide[] => {
  const guides: Guide[] = [];
  for (const axis of AXES) {
    // One guide per line: an edge and a centre that meet on the same
    // coordinate share it, drawn as an edge guide.
    const groups = new Map<string, { at: number; center: boolean; points: Vec[]; ids: Set<string> }>();
    // The nearest cluster decides which reference boxes take part; every
    // aligned point of those boxes then goes on the guide, so it spans them
    // whole rather than stopping at the nearest corners.
    const exact = collect(movingOn(axis), references, axis, tolerance, sameRole);
    const near = nearestCluster(exact, clusterBreak);
    const boxes = new Set(near.map((c) => c.to.id).filter((id) => id !== undefined));
    const aligned = exact.filter((c) => near.includes(c) || (c.to.id !== undefined && boxes.has(c.to.id)));
    for (const c of aligned) {
      const key = keyOf(c.to[axis], tolerance);
      // The line is the reference's own coordinate, exactly.
      const group = groups.get(key) ?? { at: c.to[axis], center: true, points: [], ids: new Set<string>() };
      groups.set(key, group);
      group.center &&= c.from.role === "center" && c.to.role === "center";
      // The moving point sits on the line up to float noise; put it exactly on.
      group.points.push(axis === "x" ? { x: group.at, y: c.from.y } : { x: c.from.x, y: group.at }, { x: c.to.x, y: c.to.y });
      if (c.to.id !== undefined) group.ids.add(c.to.id);
    }
    for (const g of groups.values()) {
      const role: Role = g.center ? "center" : "edge";
      guides.push({ axis, at: g.at, role, points: alongGuide(axis, g.points, tolerance), ids: [...g.ids] });
    }
  }
  return withoutBracketedCenters(guides);
};

/**
 * When edge guides on both sides of a centre guide on the same axis already
 * pass through the boxes it does (two boxes of equal size, aligned), the
 * centre guide says nothing new: drop it. A centre guide through a box the
 * edge guides miss stays, so every aligned box appears in some guide.
 */
const withoutBracketedCenters = (guides: readonly Guide[]): Guide[] =>
  guides.filter((g) => {
    if (g.role !== "center") return true;
    const explains = (e: Guide): boolean => e.axis === g.axis && e.role === "edge" && g.ids.every((id) => e.ids.includes(id));
    return !(guides.some((e) => explains(e) && e.at < g.at) && guides.some((e) => explains(e) && e.at > g.at));
  });

/** What a held snap remembers: which moving point, onto which coordinate. */
interface Held {
  readonly index: number;
  readonly at: number;
  readonly role: Role;
  readonly gap: boolean;
}

export interface Snapper {
  /**
   * Snap `moving` (one box, or several that move as one) to `references`.
   * `zoom` is screen pixels per world unit, so the options' pixel distances
   * stay the same on screen at any zoom. Call it on every move of one gesture,
   * with the unsnapped position; the snapper remembers what it held.
   *
   * Throws a RangeError for an empty or non-finite `moving` (an `angle`
   * included), or a `zoom` that is not a positive finite number. References
   * that are not finite, or that share an `id` with a moving box, are ignored.
   */
  snap: (moving: Box | readonly Box[], references: readonly Box[], zoom?: number) => SnapResult;
  /**
   * Snap the edges `handle` drags of `box`, which is being resized, to
   * `references`: only those edges move, by alignment with the references'
   * points and by the gap rules, and never past the opposite edge. Call it on
   * every move of one resize gesture with the unsnapped box, as with `snap`.
   * A rotated `box` comes back as it was, with no guides.
   *
   * Throws a RangeError for a non-finite `box`, a `zoom` that is not a
   * positive finite number, or a `handle` that names no edge or names one
   * other than `"low"` or `"high"`.
   */
  resize: (box: Box, handle: ResizeHandle, references: readonly Box[], zoom?: number) => ResizeResult;
  /** Forget the held snap; call it when the gesture ends. */
  reset: () => void;
}

const isEdge = (value: unknown): value is GapEdge => value === "low" || value === "high";

/** Checks a resize handle and returns its edge on each axis (`undefined` where it drags none). */
const handleEdges = (handle: ResizeHandle): Record<Axis, GapEdge | undefined> => {
  const edges = { x: handle.x, y: handle.y };
  for (const axis of AXES) {
    const edge: unknown = edges[axis];
    if (edge !== undefined && !isEdge(edge)) throw new RangeError(`snap-guides: a resize handle's ${axis} must be "low" or "high", got ${JSON.stringify(edge)}`);
  }
  if (edges.x === undefined && edges.y === undefined) throw new RangeError("snap-guides: a resize handle must drag an edge on x, y or both");
  return edges;
};

/** `box` with the edges `edges` names moved by `by` (never past the opposite edge) and the others kept. */
const stretch = (box: Box, edges: Record<Axis, GapEdge | undefined>, by: Vec): Box => {
  const along = (low: number, size: number, edge: GapEdge | undefined, d: number): [number, number] => {
    switch (edge) {
      case undefined: {
        return [low, size];
      }
      // Float rounding can put a target an ulp past the fixed edge; the
      // dragged edge stops at it rather than turning the box inside out.
      case "low": {
        const moved = Math.min(low + d, low + size);
        return [moved, low + size - moved];
      }
      case "high": {
        return [low, Math.max(size + d, 0)];
      }
    }
  };
  const [x, width] = along(box.x, box.width, edges.x, by.x);
  const [y, height] = along(box.y, box.height, edges.y, by.y);
  return { ...box, x, y, width, height };
};

const checkZoom = (zoom: number): void => {
  if (!(Number.isFinite(zoom) && zoom > 0)) throw new RangeError(`snap-guides: zoom must be a positive finite number, got ${String(zoom)}`);
};

/**
 * Gap targets come from the boxes beside the moving one, and which boxes
 * those are depends on where it ends up, on both axes. So the offset is
 * solved again from the neighbours at the snapped position until it stops
 * changing: then snapping the result again finds the same neighbours and
 * every axis already exact (idempotence). A scene that has not settled after
 * a few rounds snaps by alignment alone.
 */
const settle = (gaps: boolean, solve: (withGaps: boolean, offset: Vec) => Vec): Vec => {
  let offset: Vec = { x: 0, y: 0 };
  for (let round = 0; ; round++) {
    const withGaps = gaps && round < GAP_ROUNDS;
    const next = solve(withGaps, offset);
    const settled = next.x === offset.x && next.y === offset.y;
    offset = next;
    if (!withGaps || settled) return offset;
  }
};

/** A snapper for one gesture at a time, with hysteresis between calls. */
export const createSnapper = (options: SnapOptions = {}): Snapper => {
  const opts = { ...DEFAULTS, ...options };
  const sameRole = opts.roles === "same";
  const none = { x: undefined, y: undefined } as const;
  let held: Record<Axis, Held | undefined> = none;

  /**
   * The offset on `axis` for `points`. With `keep`, only targets whose
   * coordinate it accepts count (a resized edge stays on its side).
   */
  const offsetOn = (
    axis: Axis,
    points: readonly SnapPoint[],
    references: readonly SnapPoint[],
    gaps: readonly Candidate[],
    scale: number,
    keep: (at: number) => boolean = () => true,
  ): number | null => {
    const tolerance = EPSILON / scale;
    const reach = opts.threshold / scale + tolerance;
    const candidates = [...collect(points, references, axis, reach, sameRole), ...gaps.filter((c) => Math.abs(c.offset) <= reach)].filter((c) => keep(c.to[axis]));
    // An axis already exactly aligned stays put (snapping is idempotent);
    // otherwise the nearest cluster's smallest offset wins.
    const aligned = candidates.filter((c) => Math.abs(c.offset) <= tolerance);
    const pick = best(aligned.length > 0 ? aligned : nearestCluster(candidates, opts.clusterBreak / scale));
    const fresh = pick ? { offset: pick.offset, held: { index: pick.index, at: pick.to[axis], role: pick.to.role, gap: pick.gap === true } } : null;

    // Keep the held target while it is within the release distance and still
    // there, unless a fresh one is nearer by a clear margin.
    const previous = held[axis];
    // A gap target's index is into the points it was made from (a rotated
    // box's bounding box), not into `points`.
    const from = previous?.gap ? gaps.find((c) => c.index === previous.index)?.from : previous && points[previous.index];
    const stillThere =
      previous &&
      keep(previous.at) &&
      (previous.gap
        ? gaps.some((c) => c.index === previous.index && Math.abs(c.to[axis] - previous.at) <= tolerance)
        : references.some((r) => r.role === previous.role && Math.abs(r[axis] - previous.at) <= tolerance));
    if (previous && from && stillThere) {
      const kept = previous.at - from[axis];
      const beaten = fresh && Math.abs(fresh.offset) + opts.switchAdvantage / scale < Math.abs(kept) - tolerance;
      if (!beaten && Math.abs(kept) <= (opts.threshold / scale) * opts.release + tolerance) return kept;
    }
    if (fresh) {
      held = { ...held, [axis]: fresh.held };
      return fresh.offset;
    }
    held = { ...held, [axis]: undefined };
    return null;
  };

  /**
   * The finite references other than the moving boxes: their bounding boxes
   * (for the gap rules) and their snap points.
   */
  const scene = (moving: readonly Box[], references: readonly Box[]): { others: Box[]; targets: SnapPoint[] } => {
    const movingIds = new Set(moving.map((b) => b.id).filter((id) => id !== undefined));
    const kept = references.filter((r) => isFiniteBox(r) && (r.id === undefined || !movingIds.has(r.id)));
    return { others: kept.map((r) => boundingBox(r)), targets: kept.flatMap((r) => boxPoints(r, opts.centers)) };
  };

  return {
    snap: (moving, references, zoom = 1) => {
      checkZoom(zoom);
      const movingBoxes = isBox(moving) ? [moving] : moving;
      if (movingBoxes.some((b) => !isFiniteBox(b))) throw new RangeError("snap-guides: a moving box has a non-finite coordinate, size or angle");
      // One box snaps by its own points, rotated or not; several move as the
      // box around them all.
      const [single] = movingBoxes;
      const shape = single && movingBoxes.length === 1 ? single : unionBox(movingBoxes);
      const box = boundingBox(shape);
      const { others, targets } = scene(movingBoxes, references);
      const points = boxPoints(shape, opts.centers);
      // Gaps are measured from the bounding box, so its corners carry them.
      const bounds = boxPoints(box, false);
      const tolerance = EPSILON / zoom;
      const before = held;
      const offset = settle(opts.gaps, (withGaps, by) => {
        held = before;
        const at = translate(box, by);
        const blocks = withGaps ? blocksAround(at, others, tolerance) : [];
        const gapsOn = (axis: Axis): Candidate[] => gapTargets(at, blocks, axis, tolerance).flatMap((t) => gapCandidate(bounds, t, EDGE_POINTS[axis][t.edge][0]));
        return {
          x: offsetOn("x", points, targets, gapsOn("x"), zoom) ?? 0,
          y: offsetOn("y", points, targets, gapsOn("y"), zoom) ?? 0,
        };
      });
      const moved = translate(box, offset);
      const movedPoints = boxPoints(translate(shape, offset), opts.centers);
      return {
        offset,
        guides: buildGuides(() => movedPoints, targets, opts.clusterBreak / zoom, sameRole, tolerance),
        gaps: opts.gaps ? gapGuides(moved, blocksAround(moved, others, tolerance), tolerance) : [],
      };
    },
    resize: (input, handle, references, zoom = 1) => {
      checkZoom(zoom);
      if (!isFiniteBox(input)) throw new RangeError("snap-guides: the resized box has a non-finite coordinate, size or angle");
      // As in Excalidraw (snapping.ts, which skips a single rotated element's
      // resize), a rotated box's edges are not snapped: dragging one moves
      // two rotated corners along a slant no guide here can follow.
      if (isRotated(input)) {
        handleEdges(handle);
        return { box: normalize(input), offset: { x: 0, y: 0 }, guides: [], gaps: [] };
      }
      const edges = handleEdges(handle);
      const box = normalize(input);
      const { others, targets } = scene([box], references);
      // Only the corners on a dragged edge move; the centre moves by half and
      // is left out, as in Excalidraw's resize snapping.
      const points = boxPoints(box, false);
      const tolerance = EPSILON / zoom;
      const before = held;
      const offset = settle(opts.gaps, (withGaps, by) => {
        held = before;
        const at = stretch(box, edges, by);
        const blocks = withGaps ? blocksAround(at, others, tolerance) : [];
        const on = (axis: Axis): number => {
          const edge = edges[axis];
          if (edge === undefined) return 0;
          const moving = edgePoints(points, axis, edge);
          // The opposite edge stays put, so the dragged one may meet it but not cross it.
          const fixed = edgePoints(points, axis, edge === "high" ? "low" : "high")[0]?.[axis] ?? 0;
          const keep = (target: number): boolean => (edge === "high" ? target >= fixed : target <= fixed);
          const gaps = gapTargets(at, blocks, axis, tolerance, edge).flatMap((t) => gapCandidate(moving, t, 0));
          return offsetOn(axis, moving, targets, gaps, zoom, keep) ?? 0;
        };
        return { x: on("x"), y: on("y") };
      });
      const resized = stretch(box, edges, offset);
      const resizedPoints = boxPoints(resized, false);
      const movingOn = (axis: Axis): SnapPoint[] => {
        const edge = edges[axis];
        return edge === undefined ? [] : edgePoints(resizedPoints, axis, edge);
      };
      return {
        box: normalize(resized),
        offset,
        guides: buildGuides(movingOn, targets, opts.clusterBreak / zoom, sameRole, tolerance),
        gaps: opts.gaps ? gapGuides(resized, blocksAround(resized, others, tolerance), tolerance) : [],
      };
    },
    reset: () => {
      held = none;
    },
  };
};

/** One-off snap with no memory between calls; use `createSnapper` during a drag. */
export const snapBoxes = (
  moving: Box | readonly Box[],
  references: readonly Box[],
  options: SnapOptions & { readonly zoom?: number } = {},
): SnapResult => createSnapper(options).snap(moving, references, options.zoom);

/** One-off resize snap with no memory between calls; use `createSnapper` during a resize gesture. */
export const snapResize = (
  box: Box,
  handle: ResizeHandle,
  references: readonly Box[],
  options: SnapOptions & { readonly zoom?: number } = {},
): ResizeResult => createSnapper(options).resize(box, handle, references, options.zoom);
