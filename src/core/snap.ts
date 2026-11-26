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

/** Coordinates closer than this are the same coordinate. */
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

/** Rounds away float noise, so equal coordinates compare and key as equal. */
export const roundCoordinate = (value: number): number => Math.round(value * 1e6) / 1e6;

/** The four corners (edge role) and, with `centers`, the centre of a box. */
export const boxPoints = (box: Box, centers = true): SnapPoint[] => {
  const { x, y, width, height, id } = box;
  const named = id === undefined ? {} : { id };
  const corners: SnapPoint[] = [
    { x, y, role: "edge", ...named },
    { x: x + width, y, role: "edge", ...named },
    { x, y: y + height, role: "edge", ...named },
    { x: x + width, y: y + height, role: "edge", ...named },
  ];
  return centers ? [...corners, { x: x + width / 2, y: y + height / 2, role: "center", ...named }] : corners;
};

/** The smallest box holding all of `boxes`, which move together. */
export const unionBox = (boxes: readonly Box[]): Box => {
  const [first, ...rest] = boxes;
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
      .filter((to) => (!sameRole || to.role === from.role) && Math.abs(to[axis] - from[axis]) <= reach + EPSILON)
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

/** The candidates with the smallest offset (ties kept: they all draw). */
const smallest = (candidates: readonly Candidate[]): Candidate[] => {
  const least = Math.min(...candidates.map((c) => Math.abs(c.offset)));
  return candidates.filter((c) => Math.abs(c.offset) <= least + EPSILON);
};

const isBox = (value: Box | readonly Box[]): value is Box => "width" in value;

const translate = (box: Box, by: Vec): Box => ({ ...box, x: box.x + by.x, y: box.y + by.y });

const other = (axis: Axis): Axis => (axis === "x" ? "y" : "x");

/** Points deduplicated and sorted along the guide (by the other axis). */
const alongGuide = (axis: Axis, points: readonly Vec[]): Vec[] => {
  const seen = new Map<string, Vec>();
  for (const p of points) seen.set(`${String(roundCoordinate(p.x))},${String(roundCoordinate(p.y))}`, p);
  const across = other(axis);
  return [...seen.values()].toSorted((a, b) => a[across] - b[across]);
};

/** Guides through every exact alignment of the (already snapped) moving points. */
const buildGuides = (
  moving: readonly SnapPoint[],
  references: readonly SnapPoint[],
  clusterBreak: number,
  sameRole: boolean,
): Guide[] => {
  const guides: Guide[] = [];
  for (const axis of AXES) {
    const groups = new Map<string, { at: number; role: Role; points: Vec[]; ids: Set<string> }>();
    // The nearest cluster decides which reference boxes take part; every
    // aligned point of those boxes then goes on the guide, so it spans them
    // whole rather than stopping at the nearest corners.
    const exact = collect(moving, references, axis, 0, sameRole);
    const near = nearestCluster(exact, clusterBreak);
    const boxes = new Set(near.map((c) => c.to.id).filter((id) => id !== undefined));
    const aligned = exact.filter((c) => near.includes(c) || (c.to.id !== undefined && boxes.has(c.to.id)));
    for (const c of aligned) {
      const at = roundCoordinate(c.to[axis]);
      const role: Role = c.from.role === "center" && c.to.role === "center" ? "center" : "edge";
      const key = `${String(at)}:${role}`;
      const group = groups.get(key) ?? { at, role, points: [], ids: new Set<string>() };
      groups.set(key, group);
      // The moving point sits on the line up to float noise; put it exactly on.
      group.points.push(axis === "x" ? { x: at, y: c.from.y } : { x: c.from.x, y: at }, { x: c.to.x, y: c.to.y });
      if (c.to.id !== undefined) group.ids.add(c.to.id);
    }
    for (const g of groups.values()) {
      guides.push({ axis, at: g.at, role: g.role, points: alongGuide(axis, g.points), ids: [...g.ids] });
    }
  }
  return withoutBracketedCenters(guides);
};

/**
 * When edge guides lie on both sides of a centre guide on the same axis (two
 * boxes of equal size, aligned), the centre guide says nothing new: drop it.
 */
const withoutBracketedCenters = (guides: readonly Guide[]): Guide[] =>
  guides.filter((g) => {
    if (g.role !== "center") return true;
    const edges = guides.filter((e) => e.axis === g.axis && e.role === "edge");
    return !(edges.some((e) => e.at < g.at - EPSILON) && edges.some((e) => e.at > g.at + EPSILON));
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
    const reach = opts.threshold / scale;
    const best = smallest(nearestCluster(collect(points, references, axis, reach, sameRole), opts.clusterBreak / scale))[0];
    const fresh = best ? { offset: best.offset, held: { index: best.index, at: best.to[axis], role: best.to.role } } : null;

    // Keep the held target while it is within the release distance and still
    // there, unless a fresh one is nearer by a clear margin.
    const previous = held[axis];
    const from = previous ? points[previous.index] : undefined;
    const stillThere =
      previous && references.some((r) => r.role === previous.role && Math.abs(r[axis] - previous.at) <= EPSILON);
    if (previous && from && stillThere) {
      const kept = previous.at - from[axis];
      const beaten = fresh && Math.abs(fresh.offset) + opts.switchAdvantage / scale < Math.abs(kept) - EPSILON;
      if (!beaten && Math.abs(kept) <= reach * opts.release + EPSILON) return kept;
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
      const box = unionBox(isBox(moving) ? [moving] : moving);
      const points = boxPoints(box, opts.centers);
      const targets = references.flatMap((r) => boxPoints(r, opts.centers));
      const offset = {
        x: offsetOn("x", points, targets, zoom) ?? 0,
        y: offsetOn("y", points, targets, zoom) ?? 0,
      };
      const snapped = boxPoints(translate(box, offset), opts.centers);
      return { offset, guides: buildGuides(snapped, targets, opts.clusterBreak / zoom, sameRole) };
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
