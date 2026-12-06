/*
 * Angle snapping for Vue Flow nodes the app rotates itself. Vue Flow has no
 * rotation of its own: an app that turns nodes keeps each node's angle (in
 * its data, say), draws it with CSS `rotate()` on the node's content, and
 * runs its own rotate handle. That handle passes each unsnapped angle through
 * `snap` and stores what comes back.
 */
import { useVueFlow, type GraphNode } from "@vue-flow/core";
import { computed, shallowRef, type ComputedRef } from "vue";
import type { AngleTarget } from "../core/index.js";
import { createRotateGesture, NO_TARGET, type AdapterRotateOptions, type RotateEvent } from "../flow/index.js";
import { vueFlowReferences } from "./nodes.js";

export interface NodeRotateSnapOptions extends AdapterRotateOptions<GraphNode> {
  /** The id of the flow the nodes are in, as for `useVueFlow(id)`. Default: the flow the calling component belongs to. */
  readonly flowId?: string;
}

export interface NodeRotateSnap {
  /** What the angle last snapped to: a step, the nodes whose angle it took (to highlight them), or none. */
  readonly target: ComputedRef<AngleTarget>;
  /** The angle to give node `id`, in radians, for its unsnapped `angle` at this pointer event. */
  readonly snap: (event: RotateEvent, id: string, angle: number) => number;
  /** Call when the rotation ends: clears `target`. */
  readonly end: () => void;
}

/**
 * Create the angle snapping for a rotate handle. Call it in the setup of a
 * component inside `<VueFlow>`, or the one that renders it, as for
 * `useVueFlow()`. Other nodes offer their `angleOf` angle up to quarter turns.
 */
export const useNodeRotateSnap = (options: NodeRotateSnapOptions = {}): NodeRotateSnap => {
  const flow = useVueFlow(options.flowId);
  const snapTo = options.snapTo ?? (() => true);
  const target = shallowRef<AngleTarget>(NO_TARGET);
  const gesture = createRotateGesture(options, (next) => {
    target.value = next;
  });
  return {
    target: computed(() => target.value),
    snap: (event, id, angle) => gesture.move(event, angle, () => vueFlowReferences(flow.nodes.value, [id], snapTo, options.angleOf)),
    end: () => {
      gesture.end();
    },
  };
};
