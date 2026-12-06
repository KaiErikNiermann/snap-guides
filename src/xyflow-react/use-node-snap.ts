/*
 * Snapping for dragged React Flow nodes, built on the shared drag gesture.
 *
 * On every pointer move xyflow's drag helper computes the nodes' positions,
 * emits them as position changes through `updateNodePositions` and only then
 * calls `onNodeDrag` (@xyflow/system 1.0.1 src/xydrag/XYDrag.ts:228 and :238).
 * `emitNodeChanges` hands the changes to `onNodesChange` synchronously
 * (@xyflow/react 13.0.3 src/store/index.ts:268-287), and `useNodesState`
 * applies them as a functional `setNodes` update
 * (src/hooks/useNodesEdgesState.ts:59). React runs queued updaters in order,
 * so the snapped position emitted from `onNodeDrag` is applied after the
 * unsnapped one and is the state that renders. A held snap often leaves the
 * position as it was a frame ago, but xyflow compares each frame with its own
 * drag item, never with the nodes state, so nothing is skipped as unchanged.
 * When the drag ends xyflow emits its own unsnapped positions once more
 * (XYDrag.ts:411) before `onNodeDragStop` (:424); that handler emits the
 * snapped ones again after them.
 *
 * The position given to `onNodeDrag` is the drag item's, not the one in
 * `nodeLookup`: in a controlled flow the lookup only follows the `nodes` prop
 * after React has rendered it, so it lags by a frame. Reference boxes come
 * from the lookup, which holds the other nodes where they are drawn.
 *
 * Assumes the default node origin [0, 0] (a node's position is its top-left).
 * Handlers and the gesture are created once, and the options are read through
 * a ref at event time, so an inline `options` object is fine; the snapping
 * options themselves (`threshold`, `centers`, ...) are read once, at the
 * first render.
 */
import { useReactFlowStoreApi, type Node, type OnNodeDrag } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GapGuide, Guide } from "../core/index.js";
import { createDragGesture, NO_GUIDES, xyflowDraggedBox, xyflowDragItems, xyflowReferences, type AdapterOptions, type GuideState } from "../flow/index.js";

type DragEvent = MouseEvent | TouchEvent;

/** The options of `useNodeSnap`: the snapping options, `snapTo`, `angleOf` and `suspend`. */
export type NodeSnapOptions<NodeType extends Node = Node> = AdapterOptions<NodeType, DragEvent>;

export interface NodeSnap<NodeType extends Node = Node> {
  /** The guides to draw now; hand them to `<SnapGuides>`. Empty between drags. */
  readonly guides: readonly Guide[];
  /** The equal gaps to draw now; hand them to `<SnapGuides gaps>`. Empty between drags. */
  readonly gaps: readonly GapGuide[];
  /** Pass to `<ReactFlow onNodeDrag>`. */
  readonly onNodeDrag: OnNodeDrag<NodeType>;
  /** Pass to `<ReactFlow onNodeDragStop>`. */
  readonly onNodeDragStop: OnNodeDrag<NodeType>;
}

/**
 * Create the drag handlers and the live guides. Call it in a component inside
 * `<ReactFlow>` or a `<ReactFlowProvider>`, as for `useReactFlow`. When the
 * same component renders `<ReactFlow>`, wrap it in a provider one level up.
 */
export const useNodeSnap = <NodeType extends Node = Node>(options: NodeSnapOptions<NodeType> = {}): NodeSnap<NodeType> => {
  const stores = useReactFlowStoreApi<NodeType>();
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const [state, setState] = useState<GuideState>(NO_GUIDES);
  const [gesture] = useState(() =>
    createDragGesture<DragEvent>({ ...options, suspend: (event) => (latest.current.suspend ?? ((e: DragEvent) => e.altKey))(event) }, setState),
  );

  const snapTo = useCallback((node: NodeType) => (latest.current.snapTo ?? (() => true))(node), []);
  const angleOf = useCallback((node: NodeType) => latest.current.angleOf?.(node), []);

  const onNodeDrag = useCallback<OnNodeDrag<NodeType>>(
    (event, _node, nodes) => {
      const { nodeLookup } = stores.nodesStore.getState();
      const moving = nodes.map((node) => xyflowDraggedBox(nodeLookup, node, angleOf)).filter((box) => box !== null);
      const ids = nodes.map((node) => node.id);
      const zoom = stores.viewportStore.getState().transform[2];
      const offset = gesture.move(event, moving, () => xyflowReferences(nodeLookup, ids, snapTo, angleOf), zoom);
      if (offset) stores.optionsStore.getState().updateNodePositions(xyflowDragItems(nodeLookup, nodes, offset), true);
    },
    [stores, gesture, snapTo, angleOf],
  );

  const onNodeDragStop = useCallback<OnNodeDrag<NodeType>>(
    (_event, _node, nodes) => {
      const offset = gesture.end();
      if (offset) stores.optionsStore.getState().updateNodePositions(xyflowDragItems(stores.nodesStore.getState().nodeLookup, nodes, offset), false);
    },
    [stores, gesture],
  );

  return useMemo(() => ({ guides: state.guides, gaps: state.gaps, onNodeDrag, onNodeDragStop }), [state, onNodeDrag, onNodeDragStop]);
};
