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
import type { Axis, Box, Guide, Role, SnapOptions, SnapPoint, SnapResult, Vec } from "./types.js";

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
} as const satisfies Required<SnapOptions>;

const AXES = ["x", "y"] as const satisfies readonly Axis[];

/** Rounds away float noise at 1e-6 world units (kept for callers; the core compares in screen pixels). */
export const roundCoordinate = (value: number): number => Math.round(value * 1e6) / 1e6;

const isFiniteBox = (b: Box): boolean => [b.x, b.y, b.width, b.height].every((v) => Number.isFinite(v));

/** The same rectangle with non-negative sizes: a negative width spans `x + width` to `x`. */
const normalize = (b: Box): Box =>
  b.width >= 0 && b.height >= 0
    ? b
    : { ...b, x: Math.min(b.x, b.x + b.width), y: Math.min(b.y, b.y + b.height), width: Math.abs(b.width), height: Math.abs(b.height) };

/** The four corners (edge role) and, with `centers`, the centre of a box. */
export const boxPoints = (box: Box, centers = true): SnapPoint[] => {
  const { x, y, width, height, id } = normalize(box);
  const named = id === undefined ? {} : { id };
  const corners: SnapPoint[] = [
    { x, y, role: "edge", ...named },
    { x: x + width, y, role: "edge", ...named },
    { x, y: y + height, role: "edge", ...named },
    { x: x + width, y: y + height, role: "edge", ...named },
  ];
  return centers ? [...corners, { x: x + width / 2, y: y + height / 2, role: "center", ...named }] : corners;
};

/** The smallest box holding all of `boxes`, which move together (negative sizes are normalised). */
export const unionBox = (boxes: readonly Box[]): Box => {
  const [first, ...rest] = boxes.map((b) => normalize(b));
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

/** Guides through every exact alignment of the (already snapped) moving points. */
const buildGuides = (
  moving: readonly SnapPoint[],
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
    const exact = collect(moving, references, axis, tolerance, sameRole);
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
}

export interface Snapper {
  /**
   * Snap `moving` (one box, or several that move as one) to `references`.
   * `zoom` is screen pixels per world unit, so the options' pixel distances
   * stay the same on screen at any zoom. Call it on every move of one gesture,
   * with the unsnapped position; the snapper remembers what it held.
   *
   * Throws a RangeError for an empty or non-finite `moving`, or a `zoom` that
   * is not a positive finite number. References that are not finite, or that
   * share an `id` with a moving box, are ignored.
   */
  snap: (moving: Box | readonly Box[], references: readonly Box[], zoom?: number) => SnapResult;
  /** Forget the held snap; call it when the gesture ends. */
  reset: () => void;
}

/** A snapper for one gesture at a time, with hysteresis between calls. */
export const createSnapper = (options: SnapOptions = {}): Snapper => {
  const opts = { ...DEFAULTS, ...options };
  const sameRole = opts.roles === "same";
  const none = { x: undefined, y: undefined } as const;
  let held: Record<Axis, Held | undefined> = none;

  const offsetOn = (axis: Axis, points: readonly SnapPoint[], references: readonly SnapPoint[], scale: number): number | null => {
    const tolerance = EPSILON / scale;
    const reach = opts.threshold / scale + tolerance;
    const candidates = collect(points, references, axis, reach, sameRole);
    // An axis already exactly aligned stays put (snapping is idempotent);
    // otherwise the nearest cluster's smallest offset wins.
    const aligned = candidates.filter((c) => Math.abs(c.offset) <= tolerance);
    const pick = best(aligned.length > 0 ? aligned : nearestCluster(candidates, opts.clusterBreak / scale));
    const fresh = pick ? { offset: pick.offset, held: { index: pick.index, at: pick.to[axis], role: pick.to.role } } : null;

    // Keep the held target while it is within the release distance and still
    // there, unless a fresh one is nearer by a clear margin.
    const previous = held[axis];
    const from = previous ? points[previous.index] : undefined;
    const stillThere =
      previous && references.some((r) => r.role === previous.role && Math.abs(r[axis] - previous.at) <= tolerance);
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

  return {
    snap: (moving, references, zoom = 1) => {
      if (!(Number.isFinite(zoom) && zoom > 0)) throw new RangeError(`snap-guides: zoom must be a positive finite number, got ${String(zoom)}`);
      const movingBoxes = isBox(moving) ? [moving] : moving;
      if (movingBoxes.some((b) => !isFiniteBox(b))) throw new RangeError("snap-guides: a moving box has a non-finite coordinate or size");
      const box = unionBox(movingBoxes);
      const movingIds = new Set(movingBoxes.map((b) => b.id).filter((id) => id !== undefined));
      const targets = references
        .filter((r) => isFiniteBox(r) && (r.id === undefined || !movingIds.has(r.id)))
        .flatMap((r) => boxPoints(r, opts.centers));
      const points = boxPoints(box, opts.centers);
      const offset = {
        x: offsetOn("x", points, targets, zoom) ?? 0,
        y: offsetOn("y", points, targets, zoom) ?? 0,
      };
      const snapped = boxPoints(translate(box, offset), opts.centers);
      return { offset, guides: buildGuides(snapped, targets, opts.clusterBreak / zoom, sameRole, EPSILON / zoom) };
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
