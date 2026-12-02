// Planted cases for snap-guides.yml: `just semgrep-test` must find each ruleid.
import { GUIDE_MARKS, guideDashArray, type Guide } from "../src/core/index.js";

declare const g: Guide;
declare const zoom: number;
declare const p: { x: number; y: number };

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
