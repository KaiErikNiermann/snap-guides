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
import {
  useSvelteFlowStore,
  type Node,
  type NodeTargetEventWithPointer,
  type XYPosition,
} from "@xyflow/svelte";
import type { Box, GapGuide, Guide, SnapOptions, Vec } from "../core/index.js";
import { createDragGesture, nodeSize, xyflowParentOrigin, xyflowReferences } from "../flow/index.js";

type DragEvent = MouseEvent | TouchEvent;

export interface NodeSnapOptions<NodeType extends Node = Node> extends SnapOptions {
  /** The nodes a dragged node may snap to. Default: every node not being dragged and not hidden. */
  readonly snapTo?: (node: NodeType) => boolean;
  /** While this holds for the drag's pointer event, snapping is off. Default: Alt is held. */
  readonly suspend?: (event: DragEvent) => boolean;
}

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

const ZERO: Vec = { x: 0, y: 0 };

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

  /** A dragged node's box, from the position xyflow just computed for it. */
  const draggedBox = (node: NodeType): Box | null => {
    const internal = store.nodeLookup.get(node.id);
    const dims = internal ? nodeSize(internal) : null;
    if (!dims) return null;
    const origin = xyflowParentOrigin(store.nodeLookup, node.id);
    return { x: origin.x + node.position.x, y: origin.y + node.position.y, ...dims, id: node.id };
  };

  /** Queue `nodes` at their positions plus `offset`, after xyflow's own change. */
  const place = (nodes: readonly NodeType[], offset: Vec, dragging: boolean): void => {
    // The store reads only `position` from each item; the rest of a drag item
    // is filled in to satisfy its type.
    type DragItem = Parameters<typeof store.updateNodePositions>[0] extends Map<string, infer I> ? I : never;
    const entries: [string, DragItem][] = [];
    for (const node of nodes) {
      const internal = store.nodeLookup.get(node.id);
      const dims = internal ? nodeSize(internal) : null;
      if (!internal || !dims) continue;
      const position: XYPosition = { x: node.position.x + offset.x, y: node.position.y + offset.y };
      entries.push([
        node.id,
        { id: node.id, position, distance: ZERO, measured: dims, internals: { positionAbsolute: internal.internals.positionAbsolute } },
      ]);
    }
    // A throwaway argument, never read reactively; SvelteMap would only add cost.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    store.updateNodePositions(new Map(entries), dragging);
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
      const moving = nodes.flatMap((n) => draggedBox(n) ?? []);
      const offset = gesture.move(event, moving, () => xyflowReferences(store.nodeLookup, ids, snapTo), store.viewport.zoom);
      if (offset) place(nodes, offset, true);
    },
    onnodedragstop: ({ nodes }) => {
      const offset = gesture.end();
      if (offset) place(nodes, offset, false);
    },
  };
};
