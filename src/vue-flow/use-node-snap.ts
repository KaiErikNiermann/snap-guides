/*
 * Snapping for dragged Vue Flow nodes, built on the shared drag gesture.
 *
 * Vue Flow's own drag (useDrag, vue-flow-core.mjs, v1.48.2) recomputes every
 * dragged node's position from the pointer on each move. `updateNodes` first
 * triggers the `nodesChange` hook with the unsnapped positions (line 4940),
 * which the default handler applies to the nodes at once (the hook calls its
 * listeners synchronously, line 4132; `applyChanges` writes `node.position`,
 * lines 3998-4001), and only then calls `onDrag` (line 4948), which is the
 * `nodeDrag` hook. So a handler on `nodeDrag` runs after the unsnapped write,
 * in the same task and before anything is rendered: the snapped position it
 * triggers is the last write of the frame and wins. Vue Flow keeps its own
 * pointer-derived position in its drag items (`n.position`, line 4933), not in
 * the node, so the next frame starts from the pointer again and the offset
 * never accumulates.
 *
 * When the drag ends Vue Flow does not write the unsnapped positions again:
 * it triggers a position change with no `position` (`changed` is false, lines
 * 5046 and 6283-6297), which `applyChanges` reads as "only clear `dragging`"
 * (lines 3998-4004). The last snapped position therefore stays, and
 * `nodeDragStop` only resets the gesture and clears the guides. (Svelte Flow
 * does write the unsnapped positions at the end, so its adapter writes the
 * snapped ones again.)
 *
 * The handlers are registered through `useVueFlow()`'s `onNodeDrag` and
 * `onNodeDragStop` hooks, which run for a single node's drag and for a drag of
 * the selection box alike (NodesSelection emits `nodeDrag` as well, line
 * 8130), and which a `@node-drag` listener on `<VueFlow>` does not replace.
 *
 * Assumes Vue Flow applies its changes itself (the default `applyDefault`),
 * so `node.position` is current inside `nodeDrag`; the snapped position is
 * written over `extent` and `snapToGrid`, which are not applied again.
 */
import { useVueFlow, type GraphNode, type MouseTouchEvent } from "@vue-flow/core";
import { createDragGesture, type AdapterOptions } from "../flow/index.js";
import { createGuideRefs, type GuideRefs } from "./guide-state.js";
import { vueFlowLiveBox, vueFlowReferences } from "./nodes.js";

export interface NodeSnapOptions extends AdapterOptions<GraphNode, MouseTouchEvent> {
  /** The id of the flow to hook into, as for `useVueFlow(id)`. Default: the flow the calling component belongs to. */
  readonly flowId?: string;
}

export type NodeSnap = GuideRefs;

/**
 * Hook snapping into a flow's node drags and return the live guides. Call it
 * in the setup of the component that renders `<VueFlow>` (or one inside it),
 * as for `useVueFlow()`; the hooks go away with that component. Hand the
 * guides to `<SnapGuides>`.
 */
export const useNodeSnap = (options: NodeSnapOptions = {}): NodeSnap => {
  const flow = useVueFlow(options.flowId);
  const snapTo = options.snapTo ?? (() => true);
  const { set, ...refs } = createGuideRefs();
  const gesture = createDragGesture<MouseTouchEvent>(options, set);

  flow.onNodeDrag(({ event, nodes }) => {
    const ids = nodes.map((node) => node.id);
    const moving = nodes.flatMap((node) => vueFlowLiveBox(node, node.parentNode === undefined ? undefined : flow.findNode(node.parentNode), options.angleOf) ?? []);
    const offset = gesture.move(event, moving, () => vueFlowReferences(flow.nodes.value, ids, snapTo, options.angleOf), flow.viewport.value.zoom);
    if (!offset) return;
    void flow.emits.nodesChange(
      nodes.map((node) => ({
        id: node.id,
        type: "position",
        dragging: true,
        from: { x: node.computedPosition.x, y: node.computedPosition.y },
        position: { x: node.position.x + offset.x, y: node.position.y + offset.y },
      })),
    );
  });

  flow.onNodeDragStop(() => {
    gesture.end();
  });

  return refs;
};
