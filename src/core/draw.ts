/**
 * Geometry for drawing guides, shared by every renderer so they draw the same
 * marks: a line between a guide's outermost points, a small cross on each
 * aligned point, and dashes for centre guides, as in Excalidraw; for equal
 * gaps, each gap as a line with a short tick across either end.
 */
import type { GapGuide, Guide, Vec } from "./types.js";

/** Half the cross size, the centre-guide dash pattern and half a gap's end tick, in screen pixels. */
export const GUIDE_MARKS = { cross: 3, dash: [4, 3], tick: 4 } as const;

/** A stable key for a guide within one frame's list, for keyed rendering. */
export const guideKey = (guide: Guide): string => `${guide.axis}:${String(guide.at)}:${guide.role}`;

/** The two ends of a guide's line: its first and last points, or null if it has none. */
export const guideEnds = (guide: Guide): readonly [Vec, Vec] | null => {
  const first = guide.points[0];
  const last = guide.points.at(-1);
  return first && last ? [first, last] : null;
};

/**
 * SVG path data for a cross on `p` whose arms reach `half` world units along
 * each axis: $\overline{(p_x - h, p_y - h)(p_x + h, p_y + h)}$ and
 * $\overline{(p_x - h, p_y + h)(p_x + h, p_y - h)}$ with $h = $ `half`.
 */
export const crossPath = (p: Vec, half: number): string => {
  const [x0, x1, y0, y1] = [String(p.x - half), String(p.x + half), String(p.y - half), String(p.y + half)] as const;
  return `M${x0} ${y0}L${x1} ${y1}M${x0} ${y1}L${x1} ${y0}`;
};

/**
 * The dash pattern for a guide at `zoom` as lengths in world units, for a
 * canvas `setLineDash` or Konva's `dash`; undefined for a solid edge guide.
 */
export const guideDashArray = (guide: Guide, zoom: number): readonly number[] | undefined =>
  guide.role === "center" ? GUIDE_MARKS.dash.map((d) => d / zoom) : undefined;

/** The dash pattern for a guide at `zoom`, as an SVG `stroke-dasharray`, or undefined for a solid edge guide. */
export const guideDash = (guide: Guide, zoom: number): string | undefined => guideDashArray(guide, zoom)?.join(" ");

/** A stable key for a gap guide within one frame's list, for keyed rendering. */
export const gapKey = (gap: GapGuide): string =>
  [gap.axis, gap.kind, ...gap.segments.flatMap(([a, b]) => [a.x, a.y, b.x, b.y].map(String))].join(":");

/**
 * SVG path data for a gap guide: each gap a line from its start to its end,
 * with a tick across either end reaching `half` world units each way (for a
 * gap along x, from $(x, c - h)$ to $(x, c + h)$ with $h = $ `half`).
 */
export const gapPath = (gap: GapGuide, half: number): string =>
  gap.segments
    .map(([a, b]) => {
      const tick = (p: Vec): string =>
        gap.axis === "x"
          ? `M${String(p.x)} ${String(p.y - half)}L${String(p.x)} ${String(p.y + half)}`
          : `M${String(p.x - half)} ${String(p.y)}L${String(p.x + half)} ${String(p.y)}`;
      return `M${String(a.x)} ${String(a.y)}L${String(b.x)} ${String(b.y)}${tick(a)}${tick(b)}`;
    })
    .join("");

/**
 * One mark to draw: a guide's line (`dash` in world units, undefined when
 * solid) or a path (a cross or a gap with its ticks). `key` is stable within
 * one frame's list, for keyed rendering.
 */
export type GuideMark =
  | {
      readonly kind: "line";
      readonly key: string;
      readonly from: Vec;
      readonly to: Vec;
      readonly dash: readonly number[] | undefined;
    }
  | { readonly kind: "path"; readonly key: string; readonly d: string };

/**
 * Every mark for `guides` and `gaps` at `zoom`, in world units, in drawing
 * order: each guide's line and the crosses on its points, then the gaps.
 * Sizes are divided by `zoom` so they come out the same on screen at any zoom.
 */
export const guideMarks = (guides: readonly Guide[], gaps: readonly GapGuide[], zoom: number): GuideMark[] => [
  ...guides.flatMap((guide): GuideMark[] => {
    const key = guideKey(guide);
    const ends = guideEnds(guide);
    return [
      ...(ends ? [{ kind: "line", key: `${key}:line`, from: ends[0], to: ends[1], dash: guideDashArray(guide, zoom) } as const] : []),
      ...guide.points.map((p) => ({ kind: "path", key: `${key}:${String(p.x)},${String(p.y)}`, d: crossPath(p, GUIDE_MARKS.cross / zoom) }) as const),
    ];
  }),
  ...gaps.map((gap) => ({ kind: "path", key: gapKey(gap), d: gapPath(gap, GUIDE_MARKS.tick / zoom) }) as const),
];
