/*
 * Reading boxes out of the Svelte Flow store, shared by the drag and resize
 * hooks. Both assume the default node origin [0, 0].
 */
import type { useSvelteFlowStore, InternalNode, Node } from "@xyflow/svelte";
import type { Box, ResizeHandle } from "../core/index.js";

export type FlowStore<NodeType extends Node = Node> = ReturnType<typeof useSvelteFlowStore<NodeType>>;

/** A node's measured size, or `null` before it is measured. */
export const nodeSize = (internal: Pick<InternalNode, "measured"> & { width?: number | undefined; height?: number | undefined }): { width: number; height: number } | null => {
  const width = internal.measured.width ?? internal.width;
  const height = internal.measured.height ?? internal.height;
  return width === undefined || height === undefined ? null : { width, height };
};

/** The boxes of every measured, visible node not in `exclude` that `snapTo` accepts. */
export const referenceBoxes = <NodeType extends Node>(
  store: FlowStore<NodeType>,
  exclude: readonly string[],
  snapTo: (node: NodeType) => boolean,
): Box[] => {
  const boxes: Box[] = [];
  for (const internal of store.nodeLookup.values()) {
    const dims = nodeSize(internal);
    if (!dims || exclude.includes(internal.id) || internal.hidden || !snapTo(internal.internals.userNode)) continue;
    const { x, y } = internal.internals.positionAbsolute;
    boxes.push({ x, y, ...dims, id: internal.id });
  }
  return boxes;
};

/**
 * The edges a `NodeResizer` control drags, from its class list: xyflow puts
 * the control's position (`top`, `bottom-left`, ...) on it as classes. `null`
 * when it names no edge.
 */
export const handleOfClasses = (classes: Iterable<string>): ResizeHandle | null => {
  const set = new Set(classes);
  const x = ([["left", "low"], ["right", "high"]] as const).find(([name]) => set.has(name))?.[1];
  const y = ([["top", "low"], ["bottom", "high"]] as const).find(([name]) => set.has(name))?.[1];
  return x === undefined && y === undefined ? null : { ...(x && { x }), ...(y && { y }) };
};
