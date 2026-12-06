/*
 * Snapping for dragged Svelte Flow nodes, built on the shared drag gesture.
 *
 * xyflow recomputes a dragged node's position from the pointer on every move
 * and queues it as a change; `onnodedrag` runs after that, so a snapped
 * position queued here lands later in the same batch and wins. A held snap
 * often leaves the position unchanged from the last frame, which
 * `useSvelteFlow().updateNode` would skip as a no-op, so this writes through
 * the store's `updateNodePositions`, which always queues. When the drag ends
 * xyflow queues its own unsnapped positions once more, before
 * `onnodedragstop`; that handler queues the snapped ones again after them.
 *
 * Assumes the default node origin [0, 0] (a node's position is its top-left).
 * The guides component reads the zoom the same way, through a derived store.
 */
import { useSvelteFlowStore, type Node, type NodeTargetEventWithPointer } from "@xyflow/svelte";
import type { GapGuide, Guide, Vec } from "../core/index.js";
import { createDragGesture, xyflowDraggedBox, xyflowDragItems, xyflowReferences, type AdapterOptions } from "../flow/index.js";

type DragEvent = MouseEvent | TouchEvent;

/** The options of `useNodeSnap`: the snapping options, `snapTo`, `angleOf` and `suspend`. */
export type NodeSnapOptions<NodeType extends Node = Node> = AdapterOptions<NodeType, DragEvent>;

export interface NodeSnap<NodeType extends Node = Node> {
  /** The guides to draw now; hand them to `<SnapGuides>`. Empty between drags. */
  readonly guides: readonly Guide[];
  /** The equal gaps to draw now; hand them to `<SnapGuides gaps>`. Empty between drags. */
  readonly gaps: readonly GapGuide[];
  /** Pass to `<SvelteFlow onnodedrag>`. */
  readonly onnodedrag: NodeTargetEventWithPointer<DragEvent, NodeType>;
  /** Pass to `<SvelteFlow onnodedragstop>`. */
  readonly onnodedragstop: NodeTargetEventWithPointer<DragEvent, NodeType>;
}

/**
 * Create the drag handlers and the live guides. Call it during the init of a
 * component inside `<SvelteFlow>` or a `<SvelteFlowProvider>`, as for
 * `useSvelteFlow`.
 */
export const useNodeSnap = <NodeType extends Node = Node>(options: NodeSnapOptions<NodeType> = {}): NodeSnap<NodeType> => {
  // Under a <SvelteFlowProvider> the context first holds a placeholder store,
  // replaced when <SvelteFlow> mounts; a plain call here would keep the empty
  // placeholder. Deriving it re-reads the current one, as useSvelteFlow does.
  const store = $derived(useSvelteFlowStore<NodeType>());
  const snapTo = options.snapTo ?? (() => true);

  let guides = $state.raw<readonly Guide[]>([]);
  let gaps = $state.raw<readonly GapGuide[]>([]);
  const gesture = createDragGesture<DragEvent>(options, (state) => {
    guides = state.guides;
    gaps = state.gaps;
  });

  /** Queue `nodes` at their positions plus `offset`, after xyflow's own change. */
  const place = (nodes: readonly NodeType[], offset: Vec, dragging: boolean): void => {
    store.updateNodePositions(xyflowDragItems(store.nodeLookup, nodes, offset), dragging);
  };

  return {
    get guides() {
      return guides;
    },
    get gaps() {
      return gaps;
    },
    onnodedrag: ({ nodes, event }) => {
      const ids = nodes.map((n) => n.id);
      const moving = nodes.flatMap((n) => xyflowDraggedBox(store.nodeLookup, n, options.angleOf) ?? []);
      const offset = gesture.move(event, moving, () => xyflowReferences(store.nodeLookup, ids, snapTo, options.angleOf), store.viewport.zoom);
      if (offset) place(nodes, offset, true);
    },
    onnodedragstop: ({ nodes }) => {
      const offset = gesture.end();
      if (offset) place(nodes, offset, false);
    },
  };
};
