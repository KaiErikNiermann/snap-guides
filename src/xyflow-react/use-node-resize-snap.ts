/*
 * Snapping for React Flow nodes resized with `<NodeResizer>`, built on the
 * shared resize gesture.
 *
 * xyflow's resizer keeps its own state from the pointer. On every move it
 * calls `onResize` with the unsnapped box and then, in the same task, emits
 * that box as position and dimension changes (@xyflow/system 1.0.1
 * src/xyresizer/XYResizer.ts:353-354; the emit is @xyflow/react 13.0.3
 * src/additional-components/NodeResizer/NodeResizeControl.tsx:84-155). A
 * change emitted from `onResize` would therefore reach `onNodesChange` before
 * xyflow's own and be overwritten, since `useNodesState` applies changes as
 * functional `setNodes` updates, in the order they were emitted
 * (src/hooks/useNodesEdgesState.ts:59). So the snapped box is emitted in a
 * microtask: it runs after the synchronous emit, and its update comes last.
 * When the resize ends, `onResizeEnd` runs before the resizer emits the
 * unsnapped size once more (XYResizer.ts:357-358, NodeResizeControl.tsx:157-167),
 * so the last snapped box is emitted the same way.
 *
 * `<NodeResizeControl>` sets up its drag handler in an effect that depends on
 * `onResizeStart`, `onResize` and `onResizeEnd`, and the effect's cleanup
 * destroys the handler (NodeResizeControl.tsx:191-203). A handler that
 * changed identity during a resize would end it, so the three handlers
 * returned here keep their identity for the life of the component.
 *
 * The callbacks are shared by every handle of a `<NodeResizer>` and say neither
 * which node nor which handle is dragged, so `onResizeStart` reads both from
 * the DOM element the gesture began on. Assumes the default node origin
 * [0, 0]; a node with children, `keepAspectRatio` or min/max sizes can be
 * pushed past what xyflow would allow, since the snapped box is written over
 * xyflow's.
 */
import { useReactFlowStoreApi, type Node, type OnResize, type OnResizeEnd, type OnResizeStart } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Box, GapGuide, Guide } from "../core/index.js";
import {
  createResizeGesture,
  NO_GUIDES,
  resizeTarget,
  xyflowParentOrigin,
  turnedBy,
  xyflowAngle,
  xyflowReferences,
  xyflowResizeChanges,
  type AdapterOptions,
  type GuideState,
} from "../flow/index.js";

type ResizeEvent = MouseEvent | TouchEvent;

/** The options of `useNodeResizeSnap`: the snapping options, `snapTo`, `angleOf` and `suspend`. */
export type NodeResizeSnapOptions<NodeType extends Node = Node> = AdapterOptions<NodeType, ResizeEvent>;

export interface NodeResizeSnap {
  /** The guides to draw now; hand them to `<SnapGuides>`. Empty between resizes. */
  readonly guides: readonly Guide[];
  /** The equal gaps to draw now; hand them to `<SnapGuides gaps>`. Empty between resizes. */
  readonly gaps: readonly GapGuide[];
  /** Pass to `<NodeResizer onResizeStart>`. Keeps its identity between renders. */
  readonly onResizeStart: OnResizeStart;
  /** Pass to `<NodeResizer onResize>`. Keeps its identity between renders. */
  readonly onResize: OnResize;
  /** Pass to `<NodeResizer onResizeEnd>`. Keeps its identity between renders. */
  readonly onResizeEnd: OnResizeEnd;
}

/**
 * Create the resize handlers and the live guides. Call it in a component
 * inside `<ReactFlow>` or a `<ReactFlowProvider>`, as for `useNodeSnap`. Pass
 * the same `<SnapGuides>` the drag guides go to, e.g.
 * `guides={[...drag.guides, ...resize.guides]}`.
 */
export const useNodeResizeSnap = <NodeType extends Node = Node>(options: NodeResizeSnapOptions<NodeType> = {}): NodeResizeSnap => {
  const stores = useReactFlowStoreApi<NodeType>();
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const [state, setState] = useState<GuideState>(NO_GUIDES);
  const [gesture] = useState(() =>
    createResizeGesture<ResizeEvent>({ ...options, suspend: (event) => (latest.current.suspend ?? ((e: ResizeEvent) => e.altKey))(event) }, setState),
  );

  const snapTo = useCallback((node: NodeType) => (latest.current.snapTo ?? (() => true))(node), []);
  const angleOf = useCallback((node: NodeType) => latest.current.angleOf?.(node), []);

  /** Emit `box` as the node's position and size, after xyflow's own change. */
  const place = useCallback(
    (id: string, box: Box, resizing: boolean) => {
      const changes = xyflowResizeChanges(stores.nodesStore.getState().nodeLookup, id, box, resizing);
      queueMicrotask(() => {
        stores.optionsStore.getState().emitNodeChanges(changes);
      });
    },
    [stores],
  );

  const onResizeStart = useCallback<OnResizeStart>(
    ({ sourceEvent }) => {
      gesture.start(resizeTarget(sourceEvent.target, "react-flow"));
    },
    [gesture],
  );

  const onResize = useCallback<OnResize>(
    ({ sourceEvent }, params) => {
      const id = gesture.target?.id;
      if (id === undefined) return;
      const { nodeLookup } = stores.nodesStore.getState();
      const origin = xyflowParentOrigin(nodeLookup, id);
      // A turned node comes back unsnapped: the core does not snap a rotated box's edges.
      const box = turnedBy({ x: origin.x + params.x, y: origin.y + params.y, width: params.width, height: params.height, id }, xyflowAngle(nodeLookup, id, angleOf));
      const zoom = stores.viewportStore.getState().transform[2];
      const snapped = gesture.move(sourceEvent, box, () => xyflowReferences(nodeLookup, [id], snapTo, angleOf), zoom);
      if (snapped) place(id, snapped, true);
    },
    [stores, gesture, snapTo, angleOf, place],
  );

  const onResizeEnd = useCallback<OnResizeEnd>(() => {
    const last = gesture.end();
    if (last) place(last.id, last.box, false);
  }, [gesture, place]);

  return useMemo(
    () => ({ guides: state.guides, gaps: state.gaps, onResizeStart, onResize, onResizeEnd }),
    [state, onResizeStart, onResize, onResizeEnd],
  );
};
