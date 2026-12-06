/*
 * Reading boxes and resize handles out of a node editor, shared by the
 * framework adapters. Nothing here imports a framework.
 */
import type { Box, ResizeHandle } from "../core/index.js";

/** A node's size: the one it was given, else the measured one. */
export interface SizedNode {
  readonly measured?: { readonly width?: number | undefined; readonly height?: number | undefined } | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
}

/** How a node is turned, in radians about its centre: the `angleOf` option of every adapter hook. */
export type AngleOf<Node> = (node: Node) => number | undefined;

/** `box` turned by `angle` when that is set and not 0; an upright box keeps no `angle` key. */
export const turnedBy = (box: Box, angle: number | undefined): Box => (angle === undefined || angle === 0 ? box : { ...box, angle });

/**
 * A node's size as drawn, or `null` before it is measured. A size the node was
 * given wins over the measured one: xyflow measures with `offsetWidth` and
 * `offsetHeight`, which round to whole pixels, so a node 160.5 wide measures
 * 161 and would snap half a pixel off its drawn edge.
 */
export const nodeSize = (node: SizedNode): { width: number; height: number } | null => {
  const width = node.width ?? node.measured?.width;
  const height = node.height ?? node.measured?.height;
  return width === undefined || height === undefined ? null : { width, height };
};

/**
 * The boxes of every node `boxOf` can measure, that is not in `exclude` and
 * that `snapTo` accepts. `boxOf` returns `null` for a node that has no box
 * yet or is hidden.
 */
export const referenceBoxes = <Node>(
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
