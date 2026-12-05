/*
 * Snapping for Svelte Flow nodes resized with `<NodeResizer>`, built on the
 * core snapper.
 *
 * xyflow's resizer keeps its own state from the pointer and, on every move,
 * calls `onResize` with the unsnapped box and then queues that box as a
 * change, in the same task. A change queued from `onResize` would land before
 * it and be overwritten, so the snapped box is queued in a microtask instead:
 * xyflow flushes its changes in a later microtask, applies them in order, and
 * the snapped ones come last. When the resize ends xyflow queues the unsnapped
 * size once more (after `onResizeEnd`), so the last snapped box is queued
 * again the same way.
 *
 * The callbacks are shared by every handle of a `<NodeResizer>` and say neither
 * which node nor which handle is dragged, so `onresizestart` reads both from
 * the DOM element the gesture began on. Assumes the default node origin
 * [0, 0]; a node with children, `keepAspectRatio` or min/max sizes can be
 * pushed past what xyflow would allow, since the snapped box is written over
 * xyflow's.
 */
import { useSvelteFlowStore, type Node } from "@xyflow/svelte";
import { createSnapper, type Box, type GapGuide, type Guide, type ResizeHandle, type SnapOptions, type Vec } from "../core/index.js";
import { handleOfClasses, referenceBoxes } from "./boxes.js";

type ResizeEvent = { sourceEvent: MouseEvent | TouchEvent };
type ResizeParams = { x: number; y: number; width: number; height: number };

export interface NodeResizeSnapOptions<NodeType extends Node = Node> extends SnapOptions {
  /** The nodes a resized node may snap to. Default: every node but the resized one that is not hidden. */
  readonly snapTo?: (node: NodeType) => boolean;
  /** While this holds for the resize's pointer event, snapping is off. Default: Alt is held. */
  readonly suspend?: (event: MouseEvent | TouchEvent) => boolean;
}

export interface NodeResizeSnap {
  /** The guides to draw now; hand them to `<SnapGuides>`. Empty between resizes. */
  readonly guides: readonly Guide[];
  /** The equal gaps to draw now; hand them to `<SnapGuides gaps>`. Empty between resizes. */
  readonly gaps: readonly GapGuide[];
  /** Pass to `<NodeResizer onResizeStart>`. */
  readonly onresizestart: (event: ResizeEvent, params: ResizeParams) => void;
  /** Pass to `<NodeResizer onResize>`. */
  readonly onresize: (event: ResizeEvent, params: ResizeParams) => void;
  /** Pass to `<NodeResizer onResizeEnd>`. */
  readonly onresizeend: (event: ResizeEvent, params: ResizeParams) => void;
}

interface Gesture {
  readonly id: string;
  readonly handle: ResizeHandle;
  /** The last snapped box in absolute coordinates, `null` while snapping is off or nothing snapped. */
  snapped: Box | null;
}

/**
 * Create the resize handlers and the live guides. Call it during the init of
 * a component inside `<SvelteFlow>` or a `<SvelteFlowProvider>`, as for
 * `useNodeSnap`. Pass the same `<SnapGuides>` the drag guides go to, e.g.
 * `guides={[...drag.guides, ...resize.guides]}`.
 */
export const useNodeResizeSnap = <NodeType extends Node = Node>(options: NodeResizeSnapOptions<NodeType> = {}): NodeResizeSnap => {
  const store = $derived(useSvelteFlowStore<NodeType>());
  const snapper = createSnapper(options);
  const snapTo = options.snapTo ?? (() => true);
  const suspend = options.suspend ?? ((event: MouseEvent | TouchEvent) => event.altKey);

  let guides = $state.raw<readonly Guide[]>([]);
  let gaps = $state.raw<readonly GapGuide[]>([]);
  let gesture: Gesture | null = null;

  const parentOrigin = (id: string): Vec => {
    const parentId = store.nodeLookup.get(id)?.parentId;
    return (parentId === undefined ? undefined : store.nodeLookup.get(parentId)?.internals.positionAbsolute) ?? { x: 0, y: 0 };
  };

  /** Queue `box` (absolute) as the node's position and size, after xyflow's own change. */
  const place = (id: string, box: Box, resizing: boolean): void => {
    const origin = parentOrigin(id);
    queueMicrotask(() => {
      store.queueNodeChanges([
        { id, type: "position", position: { x: box.x - origin.x, y: box.y - origin.y } },
        { id, type: "dimensions", resizing, setAttributes: true, dimensions: { width: box.width, height: box.height } },
      ]);
    });
  };

  const stop = (): void => {
    snapper.reset();
    guides = [];
    gaps = [];
    gesture = null;
  };

  return {
    get guides() {
      return guides;
    },
    get gaps() {
      return gaps;
    },
    onresizestart: ({ sourceEvent }) => {
      stop();
      const target = sourceEvent.target instanceof Element ? sourceEvent.target : null;
      const control = target?.closest(".svelte-flow__resize-control");
      const id = control?.closest<HTMLElement>(".svelte-flow__node")?.dataset["id"];
      const handle = control ? handleOfClasses(control.classList) : null;
      if (id !== undefined && handle) gesture = { id, handle, snapped: null };
    },
    onresize: ({ sourceEvent }, params) => {
      if (!gesture) return;
      if (suspend(sourceEvent)) {
        const { id, handle } = gesture;
        stop();
        gesture = { id, handle, snapped: null };
        return;
      }
      const origin = parentOrigin(gesture.id);
      const box: Box = { x: origin.x + params.x, y: origin.y + params.y, width: params.width, height: params.height, id: gesture.id };
      const result = snapper.resize(box, gesture.handle, referenceBoxes(store, [gesture.id], snapTo), store.viewport.zoom);
      guides = result.guides;
      gaps = result.gaps;
      gesture.snapped = result.offset.x === 0 && result.offset.y === 0 ? null : result.box;
      if (gesture.snapped) place(gesture.id, gesture.snapped, true);
    },
    onresizeend: () => {
      if (gesture?.snapped) place(gesture.id, gesture.snapped, false);
      stop();
    },
  };
};
