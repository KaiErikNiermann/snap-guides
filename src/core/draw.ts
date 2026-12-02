/**
 * Geometry for drawing guides, shared by every renderer so they draw the same
 * marks: a line between a guide's outermost points, a small cross on each
 * aligned point, and dashes for centre guides, as in Excalidraw.
 */
import type { Guide, Vec } from "./types.js";

/** Half the cross size and the centre-guide dash pattern, in screen pixels. */
export const GUIDE_MARKS = { cross: 3, dash: [4, 3] } as const;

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
