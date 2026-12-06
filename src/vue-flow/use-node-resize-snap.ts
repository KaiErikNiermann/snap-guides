/*
 * Snapping for Vue Flow nodes resized with `<NodeResizer>`, built on the
 * shared resize gesture.
 *
 * The resizer (@vue-flow/node-resizer 1.5.1, vue-flow-node-resizer.mjs) keeps
 * its own state from the pointer (`startValues`, `prevValues`, lines 1053-1054
 * and 1072-1083) and on every move emits `resize` with the unsnapped box
 * (line 1184) and then triggers the `nodesChange` hook with it (line 1185),
 * which Vue Flow applies at once. A change triggered from `onResize` would
 * therefore be overwritten by the one that follows it in the same task, so the
 * snapped box is triggered in a microtask instead: it runs after that task's
 * unsnapped write and before the browser renders, so the DOM is never painted
 * unsnapped; Vue Flow's ResizeObserver then measures the node from the DOM, at
 * the snapped size (vue-flow-core.mjs:9782-9791). The resizer
 * diffs against its own `prevValues` (lines 1131-1132), not against the node,
 * so what is written over the node does not change what it writes next frame.
 * The snapped change carries `updateStyle`, as the resizer's own does (line
 * 1157), because the node's width and height come from its inline style.
 *
 * When the resize ends the resizer triggers a dimension change with only
 * `resizing: false` (lines 1190-1195), which `applyChanges` reads as "leave the
 * size alone" (vue-flow-core.mjs:4014-4020). The last snapped box stays, and
 * `onResizeEnd` only resets the gesture and clears the guides. (Svelte Flow
 * writes the unsnapped size again at the end, so its adapter writes the
 * snapped one again.)
 *
 * The callbacks are shared by every `<NodeResizer>` they are given to and
 * say neither which node nor which edges are dragged, so `onResizeStart`
 * reads both from the DOM element the gesture began on. Assumes the default
 * node origin; `keepAspectRatio` and min/max sizes can be overridden, since the
 * snapped box is written over the resizer's.
 */
import { useVueFlow, type GraphNode } from "@vue-flow/core";
import type { OnResize, OnResizeEnd, OnResizeStart } from "@vue-flow/node-resizer";
import type { Box } from "../core/index.js";
import { createResizeGesture, resizeTarget, turnedBy, type AdapterOptions } from "../flow/index.js";
import { createGuideRefs, type GuideRefs } from "./guide-state.js";
import { pointerEventOf, parentOrigin, vueFlowReferences } from "./nodes.js";

export interface NodeResizeSnapOptions extends AdapterOptions<GraphNode, MouseEvent | TouchEvent> {
  /** The id of the flow the nodes are in, as for `useVueFlow(id)`. Default: the flow the calling component belongs to. */
  readonly flowId?: string;
}

export interface NodeResizeSnap extends GuideRefs {
  /** Pass to `<NodeResizer @resize-start>`. */
  readonly onResizeStart: (event: OnResizeStart) => void;
  /** Pass to `<NodeResizer @resize>`. */
  readonly onResize: (event: OnResize) => void;
  /** Pass to `<NodeResizer @resize-end>`. */
  readonly onResizeEnd: (event: OnResizeEnd) => void;
}

/**
 * Create the resize handlers and the live guides. Call it in the setup of a
 * component inside `<VueFlow>`, or the one that renders it, as for
 * `useVueFlow()`. Pass the same `<SnapGuides>` the drag guides go to, e.g.
 * `:guides="[...drag.guides.value, ...resize.guides.value]"`.
 */
export const useNodeResizeSnap = (options: NodeResizeSnapOptions = {}): NodeResizeSnap => {
  const flow = useVueFlow(options.flowId);
  const snapTo = options.snapTo ?? (() => true);
  const { set, ...refs } = createGuideRefs();
  const gesture = createResizeGesture<MouseEvent | TouchEvent>(options, set);

  const parentOf = (node: GraphNode): GraphNode | undefined => (node.parentNode === undefined ? undefined : flow.findNode(node.parentNode));

  /** Trigger `box` (absolute) as the node's position and size, after the resizer's own change. */
  const place = (box: Box): void => {
    queueMicrotask(() => {
      const node = box.id === undefined ? undefined : flow.findNode(box.id);
      if (!node) return;
      const origin = parentOrigin(parentOf(node));
      void flow.emits.nodesChange([
        { id: node.id, type: "position", from: { x: node.position.x, y: node.position.y }, position: { x: box.x - origin.x, y: box.y - origin.y } },
        { id: node.id, type: "dimensions", resizing: true, updateStyle: true, dimensions: { width: box.width, height: box.height } },
      ]);
    });
  };

  return {
    ...refs,
    onResizeStart: ({ event }) => {
      gesture.start(resizeTarget(pointerEventOf(event.sourceEvent)?.target ?? null, "vue-flow"));
    },
    onResize: ({ event, params }) => {
      const id = gesture.target?.id;
      const source = pointerEventOf(event.sourceEvent);
      const node = id === undefined ? undefined : flow.findNode(id);
      if (id === undefined || !source || !node) return;
      const origin = parentOrigin(parentOf(node));
      // A turned node comes back unsnapped: the core does not snap a rotated box's edges.
      const box = turnedBy({ x: origin.x + params.x, y: origin.y + params.y, width: params.width, height: params.height, id }, options.angleOf?.(node));
      const snapped = gesture.move(source, box, () => vueFlowReferences(flow.nodes.value, [id], snapTo, options.angleOf), flow.viewport.value.zoom);
      if (snapped) place(snapped);
    },
    onResizeEnd: () => {
      gesture.end();
    },
  };
};
