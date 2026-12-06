/*
 * Draws the guides from `useNodeSnap` and `useNodeResizeSnap` on the React Flow
 * canvas, in flow coordinates (a ViewportPortal), so they pan and zoom with the
 * nodes. Lines stay one screen pixel wide at any zoom; each aligned point gets
 * a small cross, as in Excalidraw; centre guides are dashed. Equal gaps are
 * drawn as lines with a tick across each end.
 *
 * Colour: set `--snap-guide-color` on any ancestor (default a magenta that
 * reads on light and dark canvases). Stacking: ViewportPortal's container
 * comes after the nodes and has no z-index, and xyflow lifts a selected node
 * to z-index 1000 (@xyflow/system 1.0.1 src/utils/store.ts:34), so the drawing
 * sits at `--snap-guide-z`, default 1001, to stay in front of the dragged node.
 *
 * Written with `createElement` in a `.ts` file: the library is built by
 * svelte-package, which copies `.tsx` files without compiling them. The
 * styles are inline, so there is no stylesheet to import.
 */
import { useViewportStore, ViewportPortal } from "@xyflow/react";
import { createElement, type CSSProperties, type ReactElement } from "react";
import { guideMarks, type GapGuide, type Guide } from "../core/index.js";

export interface SnapGuidesProps {
  readonly guides: readonly Guide[];
  readonly gaps?: readonly GapGuide[];
}

const SVG_STYLE: CSSProperties = {
  position: "absolute",
  insetBlockStart: 0,
  insetInlineStart: 0,
  inlineSize: 1,
  blockSize: 1,
  overflow: "visible",
  pointerEvents: "none",
  zIndex: "var(--snap-guide-z, 1001)",
  fill: "none",
  stroke: "var(--snap-guide-color, #e0447c)",
  strokeWidth: 1,
};

const STROKE = { vectorEffect: "non-scaling-stroke" } as const;

/** The SVG elements for `guides` and `gaps` at `zoom`: lines, crosses and gap ticks. */
export const snapGuideMarks = (guides: readonly Guide[], gaps: readonly GapGuide[], zoom: number): ReactElement[] =>
  guideMarks(guides, gaps, zoom).map((mark) =>
    mark.kind === "line"
      ? createElement("line", { key: mark.key, x1: mark.from.x, y1: mark.from.y, x2: mark.to.x, y2: mark.to.y, strokeDasharray: mark.dash?.join(" "), ...STROKE })
      : createElement("path", { key: mark.key, d: mark.d, ...STROKE }),
  );

/** The guides and equal gaps of a gesture, drawn in front of the nodes. Render it as a child of `<ReactFlow>`. */
export const SnapGuides = ({ guides, gaps = [] }: SnapGuidesProps): ReactElement => {
  const zoom = useViewportStore((state) => state.transform[2]);
  return createElement(ViewportPortal, null, createElement("svg", { "aria-hidden": true, style: SVG_STYLE }, snapGuideMarks(guides, gaps, zoom)));
};
