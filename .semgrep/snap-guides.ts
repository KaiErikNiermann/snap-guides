// Planted cases for snap-guides.yml: `just semgrep-test` must find each ruleid.
import { crossPath, gapPath, GUIDE_MARKS, guideDashArray, guideMarks, type GapGuide, type Guide } from "../src/core/index.js";

declare const g: Guide;
declare const zoom: number;
declare const p: { x: number; y: number };
declare const gap: GapGuide;
declare const store: { updateNodePositions(items: Map<string, unknown>, dragging: boolean): void };

// ruleid: snap-guides-hand-written-guide-dash
export const dash1 = g.role === "center" ? "4 3" : undefined;
// ruleid: snap-guides-hand-written-guide-dash
export const dash2 = GUIDE_MARKS.dash.map((d) => d / zoom);
// ok: snap-guides-hand-written-guide-dash
export const dash3 = guideDashArray(g, zoom);

// ruleid: snap-guides-hand-written-cross
export const cross1 = `M${String(p.x - 3)} ${String(p.y - 3)}L${String(p.x + 3)} ${String(p.y + 3)}M${String(p.x - 3)} ${String(p.y + 3)}`;

// ruleid: snap-guides-hand-written-guide-ends
export const last = g.points.at(-1);
// ok: snap-guides-hand-written-guide-ends
export const first = g.points[0];

// ruleid: snap-guides-hand-written-guide-marks
export const cross2 = crossPath(p, GUIDE_MARKS.cross / zoom);
// ruleid: snap-guides-hand-written-guide-marks
export const ticks = gapPath(gap, GUIDE_MARKS.tick / zoom);
// ok: snap-guides-hand-written-guide-marks
export const marks = guideMarks([g], [gap], zoom);

// ruleid: snap-guides-hand-written-xyflow-writes
store.updateNodePositions(new Map([["a", {}]]), true);
// ruleid: snap-guides-hand-written-xyflow-writes
export const change = { id: "a", type: "dimensions", resizing: true, setAttributes: true, dimensions: { width: 1, height: 1 } };
// ok: snap-guides-hand-written-xyflow-writes
export const vueChange = { id: "a", type: "dimensions", resizing: true, updateStyle: true, dimensions: { width: 1, height: 1 } };
