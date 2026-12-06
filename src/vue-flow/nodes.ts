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
import { drawnLength, referenceBoxes, turnedBy, type AngleOf } from "../flow/index.js";

/** The part of a Vue Flow `GraphNode` the adapter reads. */
export interface PlacedNode {
  readonly id: string;
  readonly hidden?: boolean | undefined;
  /** Relative to the parent node, or to the flow without one. */
  readonly position: Vec;
  /** Absolute; lags `position` until Vue's next post-flush. */
  readonly computedPosition: Vec;
  /** Measured with `offsetWidth` and `offsetHeight`, so rounded to whole pixels; 0 until measured. */
  readonly dimensions: { readonly width: number; readonly height: number };
  readonly parentNode?: string | undefined;
  /** The size the node was given: a number of pixels, a CSS length, or a function of the node giving one. */
  readonly width?: unknown;
  readonly height?: unknown;
  /** The node's style, or a function of the node giving it; its `width` and `height` win over the node's own. */
  readonly style?: unknown;
}

/** `value`, or what it returns for `node` when it is a function, as Vue Flow resolves `width`, `height` and `style`. */
const resolved = (value: unknown, node: PlacedNode): unknown => (typeof value === "function" ? (value as (n: PlacedNode) => unknown)(node) : value);

/** A length in pixels: a finite number, or a CSS string of pixels such as `"160.5px"`; `undefined` for any other unit. */
const pixels = (value: unknown): number | undefined => {
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value !== "string") return undefined;
  const number = value.trim().toLowerCase();
  if (!number.endsWith("px") || number.length === 2) return undefined;
  const length = Number(number.slice(0, -2));
  return Number.isFinite(length) ? length : undefined;
};

/**
 * The length Vue Flow draws side `key` at: the style's when it sets one, else
 * the node's own, as its node wrapper builds the element's style
 * (vue-flow-core.mjs:9466-9476, v1.48.2). The resizer writes the style
 * (`updateStyle`), in exact pixels.
 */
const givenLength = (node: PlacedNode, key: "width" | "height"): number | undefined => {
  const style = resolved(node.style, node);
  const fromStyle = typeof style === "object" && style !== null ? (style as Record<string, unknown>)[key] : undefined;
  // Vue Flow takes the node's own length when the style's is falsy (unset or ""), so `||`, not `??`.
  return pixels(fromStyle || resolved(node[key], node));
};

/** The origin of a node's coordinate space: its parent's absolute top-left, or the flow's. */
export const parentOrigin = (parent: PlacedNode | undefined): Vec => parent?.computedPosition ?? { x: 0, y: 0 };

/**
 * A node's settled absolute box, turned by `angleOf`, at its drawn size (see
 * `drawnLength`); `null` while unmeasured (a size of 0) or hidden.
 */
export const vueFlowBox = <Node extends PlacedNode>(node: Node, angleOf?: AngleOf<Node>): Box | null => {
  if (node.dimensions.width === 0 || node.dimensions.height === 0 || node.hidden) return null;
  const width = drawnLength(givenLength(node, "width"), node.dimensions.width) ?? node.dimensions.width;
  const height = drawnLength(givenLength(node, "height"), node.dimensions.height) ?? node.dimensions.height;
  return turnedBy({ x: node.computedPosition.x, y: node.computedPosition.y, width, height, id: node.id }, angleOf?.(node));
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
