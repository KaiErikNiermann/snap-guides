/*
 * Reading boxes and resize handles out of a node editor, shared by the
 * framework adapters. Nothing here imports a framework: the xyflow node shape
 * is written out structurally, so it covers Svelte Flow and React Flow (both
 * on @xyflow/system) without depending on either.
 */
import type { Box, ResizeHandle } from "../core/index.js";

/** A node's size: the measured one, else the one it was given. */
export interface SizedNode {
  readonly measured?: { readonly width?: number | undefined; readonly height?: number | undefined } | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
}

/** The part of an xyflow internal node (`nodeLookup` entry) the adapters read. */
export interface XyInternalNode<UserNode> extends SizedNode {
  readonly id: string;
  readonly hidden?: boolean | undefined;
  readonly parentId?: string | undefined;
  readonly internals: { readonly positionAbsolute: { readonly x: number; readonly y: number }; readonly userNode: UserNode };
}

/** A node's measured size, or `null` before it is measured. */
export const nodeSize = (node: SizedNode): { width: number; height: number } | null => {
  const width = node.measured?.width ?? node.width;
  const height = node.measured?.height ?? node.height;
  return width === undefined || height === undefined ? null : { width, height };
};

/**
 * The boxes of every node `boxOf` can measure, that is not in `exclude` and
 * that `snapTo` accepts. `boxOf` returns `null` for a node that has no box
 * yet or is hidden.
 */
const referenceBoxes = <Node>(
  nodes: Iterable<Node>,
  boxOf: (node: Node) => Box | null,
  exclude: readonly string[],
  snapTo: (node: Node) => boolean,
): Box[] => {
  const boxes: Box[] = [];
  for (const node of nodes) {
    const box = boxOf(node);
    if (box?.id !== undefined && !exclude.includes(box.id) && snapTo(node)) boxes.push(box);
  }
  return boxes;
};

/** The absolute box of an xyflow internal node, `null` while unmeasured or hidden. */
const xyflowBox = <UserNode>(internal: XyInternalNode<UserNode>): Box | null => {
  const dims = nodeSize(internal);
  if (!dims || internal.hidden) return null;
  const { x, y } = internal.internals.positionAbsolute;
  return { x, y, ...dims, id: internal.id };
};

/** The reference boxes of an xyflow `nodeLookup`, with `snapTo` asked about the user's node. */
export const xyflowReferences = <UserNode>(
  lookup: ReadonlyMap<string, XyInternalNode<UserNode>>,
  exclude: readonly string[],
  snapTo: (node: UserNode) => boolean,
): Box[] => referenceBoxes(lookup.values(), xyflowBox, exclude, (internal) => snapTo(internal.internals.userNode));

/** The absolute top-left of `id`'s parent in an xyflow `nodeLookup`, the origin when it has none. */
export const xyflowParentOrigin = <UserNode>(lookup: ReadonlyMap<string, XyInternalNode<UserNode>>, id: string): { x: number; y: number } => {
  const parentId = lookup.get(id)?.parentId;
  return (parentId === undefined ? undefined : lookup.get(parentId)?.internals.positionAbsolute) ?? { x: 0, y: 0 };
};

/**
 * The edges a resize control drags, from its class list: xyflow and Vue Flow
 * put the control's position (`top`, `bottom-left`, ...) on it as classes.
 * `null` when it names no edge.
 */
export const handleOfClasses = (classes: Iterable<string>): ResizeHandle | null => {
  const set = new Set(classes);
  const x = ([["left", "low"], ["right", "high"]] as const).find(([name]) => set.has(name))?.[1];
  const y = ([["top", "low"], ["bottom", "high"]] as const).find(([name]) => set.has(name))?.[1];
  return x === undefined && y === undefined ? null : { ...(x && { x }), ...(y && { y }) };
};

/** The node a resize gesture is on and the edges it drags. */
export interface ResizeTarget {
  readonly id: string;
  readonly handle: ResizeHandle;
}

/**
 * The node and handle of a resize gesture that began on `target`, found
 * through the DOM: the control has the class `<prefix>__resize-control` and
 * sits inside the node's element, `<prefix>__node` with a `data-id`. The
 * prefix is `svelte-flow`, `react-flow` or `vue-flow`. `null` when `target` is
 * not inside such a control.
 */
export const resizeTarget = (target: EventTarget | null, prefix: string): ResizeTarget | null => {
  const element = target instanceof Element ? target : null;
  const control = element?.closest(`.${prefix}__resize-control`);
  const id = control?.closest<HTMLElement>(`.${prefix}__node`)?.dataset["id"];
  const handle = control ? handleOfClasses(control.classList) : null;
  return id !== undefined && handle ? { id, handle } : null;
};
