/*
 * The xyflow side of the Svelte Flow and React Flow adapters, both on
 * @xyflow/system: reading boxes out of a `nodeLookup`, and the drag items and
 * node changes that write a snapped box back. The node shapes are written out
 * structurally, so this needs neither package; each adapter hands the result
 * to its own store.
 */
import type { Box, Vec } from "../core/index.js";
import { nodeSize, referenceBoxes, turnedBy, type AngleOf, type SizedNode } from "./boxes.js";

/** The part of an xyflow internal node (`nodeLookup` entry) the adapters read. */
export interface XyInternalNode<UserNode> extends SizedNode {
  readonly id: string;
  readonly hidden?: boolean | undefined;
  readonly parentId?: string | undefined;
  readonly internals: { readonly positionAbsolute: { readonly x: number; readonly y: number }; readonly userNode: UserNode };
}

/** The absolute box of an xyflow internal node, turned by `angleOf` its user node; `null` while unmeasured or hidden. */
const xyflowBox = <UserNode>(internal: XyInternalNode<UserNode>, angleOf?: AngleOf<UserNode>): Box | null => {
  const dims = nodeSize(internal);
  if (!dims || internal.hidden) return null;
  const { x, y } = internal.internals.positionAbsolute;
  return turnedBy({ x, y, ...dims, id: internal.id }, angleOf?.(internal.internals.userNode));
};

/** The reference boxes of an xyflow `nodeLookup`, with `snapTo` and `angleOf` asked about the user's node. */
export const xyflowReferences = <UserNode>(
  lookup: ReadonlyMap<string, XyInternalNode<UserNode>>,
  exclude: readonly string[],
  snapTo: (node: UserNode) => boolean,
  angleOf?: AngleOf<UserNode>,
): Box[] =>
  referenceBoxes(
    lookup.values(),
    (internal) => xyflowBox(internal, angleOf),
    exclude,
    (internal) => snapTo(internal.internals.userNode),
  );

/** The angle `angleOf` gives the user node `id` of an xyflow `nodeLookup`, `undefined` without one. */
export const xyflowAngle = <UserNode>(lookup: ReadonlyMap<string, XyInternalNode<UserNode>>, id: string, angleOf?: AngleOf<UserNode>): number | undefined => {
  const node = lookup.get(id)?.internals.userNode;
  return node === undefined ? undefined : angleOf?.(node);
};

/** The absolute top-left of `id`'s parent in an xyflow `nodeLookup`, the origin when it has none. */
export const xyflowParentOrigin = <UserNode>(lookup: ReadonlyMap<string, XyInternalNode<UserNode>>, id: string): { x: number; y: number } => {
  const parentId = lookup.get(id)?.parentId;
  return (parentId === undefined ? undefined : lookup.get(parentId)?.internals.positionAbsolute) ?? { x: 0, y: 0 };
};

const ZERO: Vec = { x: 0, y: 0 };

/** The part of a user node a drag hands the adapters. */
export interface XyUserNode {
  readonly id: string;
  /** Relative to the parent node, or to the flow without one. */
  readonly position: Vec;
}

/** A dragged node's absolute box, from the position xyflow just computed for it, turned by `angleOf`; `null` before it is measured. */
export const xyflowDraggedBox = <UserNode extends XyUserNode>(
  lookup: ReadonlyMap<string, XyInternalNode<UserNode>>,
  node: UserNode,
  angleOf?: AngleOf<UserNode>,
): Box | null => {
  const measured = nodeSize(lookup.get(node.id) ?? {});
  const origin = xyflowParentOrigin(lookup, node.id);
  return measured ? turnedBy({ x: origin.x + node.position.x, y: origin.y + node.position.y, ...measured, id: node.id }, angleOf?.(node)) : null;
};

/** One entry of the map `updateNodePositions` takes, as far as xyflow reads it. */
export interface XyDragItem {
  readonly id: string;
  readonly position: Vec;
  readonly distance: Vec;
  readonly measured: { readonly width: number; readonly height: number };
  readonly internals: { readonly positionAbsolute: Vec };
}

/**
 * The drag items for `nodes` moved by `offset`, in the shape the store's
 * `updateNodePositions` takes. A node missing from `lookup` or not measured
 * yet is left out.
 */
export const xyflowDragItems = <UserNode>(
  lookup: ReadonlyMap<string, XyInternalNode<UserNode>>,
  nodes: readonly XyUserNode[],
  offset: Vec,
): Map<string, XyDragItem> => {
  const items = new Map<string, XyDragItem>();
  for (const node of nodes) {
    const measured = nodeSize(lookup.get(node.id) ?? {});
    if (!measured) continue;
    const origin = xyflowParentOrigin(lookup, node.id);
    const position = { x: node.position.x + offset.x, y: node.position.y + offset.y };
    items.set(node.id, { id: node.id, position, distance: ZERO, measured, internals: { positionAbsolute: { x: origin.x + position.x, y: origin.y + position.y } } });
  }
  return items;
};

/** A node change of the kinds `xyflowResizeChanges` makes, as xyflow's `NodeChange` takes them. */
export type XyResizeChange =
  | { readonly id: string; readonly type: "position"; readonly position: Vec }
  | {
      readonly id: string;
      readonly type: "dimensions";
      readonly resizing: boolean;
      readonly setAttributes: true;
      readonly dimensions: { readonly width: number; readonly height: number };
    };

/**
 * The node changes that put node `id` at `box` (absolute), with its parent's
 * absolute top-left read from `lookup`: a position and a dimensions change,
 * the pair xyflow's own resizer emits.
 */
export const xyflowResizeChanges = <UserNode>(
  lookup: ReadonlyMap<string, XyInternalNode<UserNode>>,
  id: string,
  box: Box,
  resizing: boolean,
): XyResizeChange[] => {
  const origin = xyflowParentOrigin(lookup, id);
  return [
    { id, type: "position", position: { x: box.x - origin.x, y: box.y - origin.y } },
    { id, type: "dimensions", resizing, setAttributes: true, dimensions: { width: box.width, height: box.height } },
  ];
};
