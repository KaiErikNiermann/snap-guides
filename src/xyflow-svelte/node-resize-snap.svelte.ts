/*
 * Snapping for Svelte Flow nodes resized with `<NodeResizer>`, built on the
 * shared resize gesture.
 *
 * xyflow's resizer keeps its own state from the pointer and, on every move,
 * calls `onResize` with the unsnapped box and then queues that box as a
 * change, in the same task. A change queued from `onResize` would land before
 * it and be overwritten, so the snapped box is queued in a microtask instead:
 * xyflow flushes its changes in a later microtask, applies them in order, and
 * the snapped ones come last. When the resize ends xyflow queues the unsnapped
 * size once more (after `onResizeEnd`), so the last snapped box is queued
 * again the same way.
 *
 * The callbacks are shared by every handle of a `<NodeResizer>` and say neither
 * which node nor which handle is dragged, so `onresizestart` reads both from
 * the DOM element the gesture began on. Assumes the default node origin
 * [0, 0]; a node with children, `keepAspectRatio` or min/max sizes can be
 * pushed past what xyflow would allow, since the snapped box is written over
 * xyflow's.
 */
import { useSvelteFlowStore, type Node } from "@xyflow/svelte";
import type { Box, GapGuide, Guide, SnapOptions } from "../core/index.js";
import { createResizeGesture, resizeTarget, xyflowParentOrigin, xyflowReferences } from "../flow/index.js";

type ResizeEvent = { sourceEvent: MouseEvent | TouchEvent };
type ResizeParams = { x: number; y: number; width: number; height: number };

export interface NodeResizeSnapOptions<NodeType extends Node = Node> extends SnapOptions {
  /** The nodes a resized node may snap to. Default: every node but the resized one that is not hidden. */
  readonly snapTo?: (node: NodeType) => boolean;
  /** While this holds for the resize's pointer event, snapping is off. Default: Alt is held. */
  readonly suspend?: (event: MouseEvent | TouchEvent) => boolean;
}

export interface NodeResizeSnap {
  /** The guides to draw now; hand them to `<SnapGuides>`. Empty between resizes. */
  readonly guides: readonly Guide[];
  /** The equal gaps to draw now; hand them to `<SnapGuides gaps>`. Empty between resizes. */
  readonly gaps: readonly GapGuide[];
  /** Pass to `<NodeResizer onResizeStart>`. */
  readonly onresizestart: (event: ResizeEvent, params: ResizeParams) => void;
  /** Pass to `<NodeResizer onResize>`. */
  readonly onresize: (event: ResizeEvent, params: ResizeParams) => void;
  /** Pass to `<NodeResizer onResizeEnd>`. */
  readonly onresizeend: (event: ResizeEvent, params: ResizeParams) => void;
}

/**
 * Create the resize handlers and the live guides. Call it during the init of
 * a component inside `<SvelteFlow>` or a `<SvelteFlowProvider>`, as for
 * `useNodeSnap`. Pass the same `<SnapGuides>` the drag guides go to, e.g.
 * `guides={[...drag.guides, ...resize.guides]}`.
 */
export const useNodeResizeSnap = <NodeType extends Node = Node>(options: NodeResizeSnapOptions<NodeType> = {}): NodeResizeSnap => {
  const store = $derived(useSvelteFlowStore<NodeType>());
  const snapTo = options.snapTo ?? (() => true);

  let guides = $state.raw<readonly Guide[]>([]);
  let gaps = $state.raw<readonly GapGuide[]>([]);
  const gesture = createResizeGesture<MouseEvent | TouchEvent>(options, (state) => {
    guides = state.guides;
    gaps = state.gaps;
  });

  /** Queue `box` (absolute) as the node's position and size, after xyflow's own change. */
  const place = (id: string, box: Box, resizing: boolean): void => {
    const origin = xyflowParentOrigin(store.nodeLookup, id);
    queueMicrotask(() => {
      store.queueNodeChanges([
        { id, type: "position", position: { x: box.x - origin.x, y: box.y - origin.y } },
        { id, type: "dimensions", resizing, setAttributes: true, dimensions: { width: box.width, height: box.height } },
      ]);
    });
  };

  return {
    get guides() {
      return guides;
    },
    get gaps() {
      return gaps;
    },
    onresizestart: ({ sourceEvent }) => {
      gesture.start(resizeTarget(sourceEvent.target, "svelte-flow"));
    },
    onresize: ({ sourceEvent }, params) => {
      const id = gesture.target?.id;
      if (id === undefined) return;
      const origin = xyflowParentOrigin(store.nodeLookup, id);
      const box: Box = { x: origin.x + params.x, y: origin.y + params.y, width: params.width, height: params.height, id };
      const snapped = gesture.move(sourceEvent, box, () => xyflowReferences(store.nodeLookup, [id], snapTo), store.viewport.zoom);
      if (snapped) place(id, snapped, true);
    },
    onresizeend: () => {
      const last = gesture.end();
      if (last) place(last.id, last.box, false);
    },
  };
};
