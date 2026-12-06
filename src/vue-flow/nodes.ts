/*
 * Reading boxes out of Vue Flow nodes. Vue Flow keeps two positions on a node:
 * `position`, relative to its parent and updated synchronously by every
 * position change, and `computedPosition`, the absolute one, recomputed by a
 * `flush: "post"` watcher (vue-flow-core.mjs:9505-9546, v1.48.2), so it lags
 * until the next flush. A node a gesture has just moved is therefore read from
 * `parent.computedPosition + position`; every other node from
 * `computedPosition`. The node shape is written out structurally, so these
 * functions need no Vue Flow import at run time.
 */
import type { Box, Vec } from "../core/index.js";
import { referenceBoxes, turnedBy, type AngleOf } from "../flow/index.js";

/** The part of a Vue Flow `GraphNode` the adapter reads. */
export interface PlacedNode {
  readonly id: string;
  readonly hidden?: boolean | undefined;
  /** Relative to the parent node, or to the flow without one. */
  readonly position: Vec;
  /** Absolute; lags `position` until Vue's next post-flush. */
  readonly computedPosition: Vec;
  readonly dimensions: { readonly width: number; readonly height: number };
  readonly parentNode?: string | undefined;
}

/** The origin of a node's coordinate space: its parent's absolute top-left, or the flow's. */
export const parentOrigin = (parent: PlacedNode | undefined): Vec => parent?.computedPosition ?? { x: 0, y: 0 };

/** A node's settled absolute box, turned by `angleOf`; `null` while unmeasured (a size of 0) or hidden. */
export const vueFlowBox = <Node extends PlacedNode>(node: Node, angleOf?: AngleOf<Node>): Box | null => {
  const { width, height } = node.dimensions;
  return width === 0 || height === 0 || node.hidden
    ? null
    : turnedBy({ x: node.computedPosition.x, y: node.computedPosition.y, width, height, id: node.id }, angleOf?.(node));
};

/** The absolute box of a node a gesture just moved, from its up-to-date relative `position`. */
export const vueFlowLiveBox = <Node extends PlacedNode>(node: Node, parent: PlacedNode | undefined, angleOf?: AngleOf<Node>): Box | null => {
  const box = vueFlowBox(node, angleOf);
  if (!box) return null;
  const origin = parentOrigin(parent);
  return { ...box, x: origin.x + node.position.x, y: origin.y + node.position.y };
};

/** The reference boxes of `nodes`, turned by `angleOf`: measured, visible, not in `exclude`, and accepted by `snapTo`. */
export const vueFlowReferences = <Node extends PlacedNode>(
  nodes: Iterable<Node>,
  exclude: readonly string[],
  snapTo: (node: Node) => boolean,
  angleOf?: AngleOf<Node>,
): Box[] => referenceBoxes(nodes, (node) => vueFlowBox(node, angleOf), exclude, snapTo);

/**
 * The pointer event under a d3-drag event (its `sourceEvent` is typed `any`),
 * `null` when it is not one. Checked by shape (`altKey` is a boolean, as on every
 * mouse and touch event), so it does not depend on a `TouchEvent` global.
 */
export const pointerEventOf = (sourceEvent: unknown): MouseEvent | TouchEvent | null =>
  typeof sourceEvent === "object" && sourceEvent !== null && "altKey" in sourceEvent && typeof sourceEvent.altKey === "boolean"
    ? (sourceEvent as MouseEvent | TouchEvent)
    : null;
