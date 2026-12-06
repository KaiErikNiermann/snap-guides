/*
 * Angle snapping for Svelte Flow nodes the app rotates itself. xyflow has no
 * rotation of its own: an app that turns nodes keeps each node's angle (in
 * its data, say), draws it with CSS `rotate()` on the node's content, and
 * runs its own rotate handle. That handle passes each unsnapped angle through
 * `snap` and stores what comes back.
 */
import { useSvelteFlowStore, type Node } from "@xyflow/svelte";
import type { AngleTarget } from "../core/index.js";
import { createRotateGesture, NO_TARGET, xyflowReferences, type AdapterRotateOptions, type RotateEvent } from "../flow/index.js";

/** The options of `useNodeRotateSnap`: `step`, `threshold`, `snapTo`, `angleOf`, `suspend` and `lock`. */
export type NodeRotateSnapOptions<NodeType extends Node = Node> = AdapterRotateOptions<NodeType>;

export interface NodeRotateSnap {
  /** What the angle last snapped to: a step, the nodes whose angle it took (to highlight them), or none. */
  readonly target: AngleTarget;
  /** The angle to give node `id`, in radians, for its unsnapped `angle` at this pointer event. */
  snap(event: RotateEvent, id: string, angle: number): number;
  /** Call when the rotation ends: clears `target`. */
  end(): void;
}

/**
 * Create the angle snapping for a rotate handle. Call it during the init of a
 * component inside `<SvelteFlow>` or a `<SvelteFlowProvider>`, as for
 * `useNodeSnap`. Other nodes offer their `angleOf` angle up to quarter turns.
 */
export const useNodeRotateSnap = <NodeType extends Node = Node>(options: NodeRotateSnapOptions<NodeType> = {}): NodeRotateSnap => {
  const store = $derived(useSvelteFlowStore<NodeType>());
  const snapTo = options.snapTo ?? (() => true);
  let target = $state.raw<AngleTarget>(NO_TARGET);
  const gesture = createRotateGesture(options, (next) => {
    target = next;
  });
  return {
    get target() {
      return target;
    },
    snap: (event, id, angle) => gesture.move(event, angle, () => xyflowReferences(store.nodeLookup, [id], snapTo, options.angleOf)),
    end: () => {
      gesture.end();
    },
  };
};
