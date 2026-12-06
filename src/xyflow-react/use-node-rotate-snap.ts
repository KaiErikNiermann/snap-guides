/*
 * Angle snapping for React Flow nodes the app rotates itself. xyflow has no
 * rotation of its own: an app that turns nodes keeps each node's angle (in
 * its data, say), draws it with CSS `rotate()` on the node's content, and
 * runs its own rotate handle. That handle passes each unsnapped angle through
 * `snap` and stores what comes back. The options are read through a ref at
 * event time; `step` and `threshold` once, at the first render.
 */
import { useReactFlowStoreApi, type Node } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AngleTarget } from "../core/index.js";
import { createRotateGesture, NO_TARGET, xyflowReferences, type AdapterRotateOptions, type RotateEvent } from "../flow/index.js";

/** The options of `useNodeRotateSnap`: `step`, `threshold`, `snapTo`, `angleOf`, `suspend` and `lock`. */
export type NodeRotateSnapOptions<NodeType extends Node = Node> = AdapterRotateOptions<NodeType>;

export interface NodeRotateSnap {
  /** What the angle last snapped to: a step, the nodes whose angle it took (to highlight them), or none. */
  readonly target: AngleTarget;
  /** The angle to give node `id`, in radians, for its unsnapped `angle` at this pointer event. Keeps its identity between renders. */
  readonly snap: (event: RotateEvent, id: string, angle: number) => number;
  /** Call when the rotation ends: clears `target`. Keeps its identity between renders. */
  readonly end: () => void;
}

/**
 * Create the angle snapping for a rotate handle. Call it in a component inside
 * `<ReactFlow>` or a `<ReactFlowProvider>`, as for `useNodeSnap`. Other nodes
 * offer their `angleOf` angle up to quarter turns.
 */
export const useNodeRotateSnap = <NodeType extends Node = Node>(options: NodeRotateSnapOptions<NodeType> = {}): NodeRotateSnap => {
  const stores = useReactFlowStoreApi<NodeType>();
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const [target, setTarget] = useState<AngleTarget>(NO_TARGET);
  const [gesture] = useState(() =>
    createRotateGesture(
      {
        ...options,
        suspend: (event) => (latest.current.suspend ?? ((e: RotateEvent) => e.altKey))(event),
        lock: (event) => (latest.current.lock ?? ((e: RotateEvent) => e.shiftKey))(event),
      },
      setTarget,
    ),
  );

  const snap = useCallback(
    (event: RotateEvent, id: string, angle: number) =>
      gesture.move(event, angle, () =>
        xyflowReferences(
          stores.nodesStore.getState().nodeLookup,
          [id],
          (node) => (latest.current.snapTo ?? (() => true))(node),
          (node) => latest.current.angleOf?.(node),
        ),
      ),
    [stores, gesture],
  );
  const end = useCallback(() => {
    gesture.end();
  }, [gesture]);

  return useMemo(() => ({ target, snap, end }), [target, snap, end]);
};
