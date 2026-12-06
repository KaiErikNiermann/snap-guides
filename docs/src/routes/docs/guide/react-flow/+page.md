---
title: React Flow
description: 'Using the xyflow adapter for React: useNodeSnap in the drag handlers, useNodeResizeSnap for NodeResizer, and SnapGuides to draw.'
---

# React Flow

The adapter at `@appulsauce/snap-guides/xyflow-react` snaps nodes in a [React Flow](https://reactflow.dev) canvas: `useNodeSnap` gives two drag handlers and the live guides, and `<SnapGuides>` draws them on the canvas. It needs `@xyflow/react` 13 and React 19.

```tsx
// @jsx: react-jsx
import {ReactFlow, ReactFlowProvider, useNodesState, type Edge, type Node} from '@xyflow/react';
import {SnapGuides, useNodeSnap} from '@appulsauce/snap-guides/xyflow-react';
// ---cut-start---
declare const initialNodes: Node[];
declare const edges: Edge[];
// ---cut-end---

function Canvas() {
  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const snap = useNodeSnap();
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onNodeDrag={snap.onNodeDrag}
      onNodeDragStop={snap.onNodeDragStop}
    >
      <SnapGuides guides={snap.guides} gaps={snap.gaps} />
    </ReactFlow>
  );
}

export const Flow = () => (
  <ReactFlowProvider>
    <Canvas />
  </ReactFlowProvider>
);
```

`useNodeSnap` reads the flow's store, so call it in a component inside `<ReactFlow>` or inside a `<ReactFlowProvider>`, as for `useReactFlow`. When the same component renders `<ReactFlow>`, wrap it in a provider one level up, as the [example](/examples/react-flow) does. The flow can be controlled (`useNodesState`, as above) or uncontrolled (`defaultNodes`).

## What it does

On each drag frame it takes the dragged nodes at the positions xyflow just computed, snaps them as one group against the other nodes at the current zoom, and emits them again moved by the offset. xyflow reports each frame to `onNodesChange` before it calls `onNodeDrag`, and React applies the updates in that order, so the snapped position is the one that renders. On drag stop it emits the last offset once more, with dragging off, after xyflow's own final position, so the nodes end where they were last snapped. Nodes inside a parent work too: boxes are taken in absolute coordinates.

A node is used for snapping only once it has been measured. Hidden nodes are skipped.

## Snapping a resize

`useNodeResizeSnap` does the same for a node resized with `<NodeResizer>`: only the edges the dragged handle moves are snapped, and the guides and equal gaps are drawn through the same `<SnapGuides>`. xyflow puts the resize callbacks on `<NodeResizer>` itself, not on `<ReactFlow>`, so pass the three handlers to it, for example from a custom node. They keep their identity between renders, which `<NodeResizer>` needs: it ends a resize in progress when a handler changes. Hand them to the node through context rather than through `data`.

```tsx
// @jsx: react-jsx
import {createContext, useContext, type ReactNode} from 'react';
import {NodeResizer, type NodeProps} from '@xyflow/react';
import {
  SnapGuides,
  useNodeResizeSnap,
  useNodeSnap,
  type NodeResizeSnap,
} from '@appulsauce/snap-guides/xyflow-react';

const ResizeContext = createContext<NodeResizeSnap | null>(null);

// Inside <ReactFlow>: hand `resize` to the nodes through a context, and draw
// its guides together with the drag guides.
export function Guides({children}: {children: ReactNode}) {
  const snap = useNodeSnap();
  const resize = useNodeResizeSnap();
  return (
    <ResizeContext.Provider value={resize}>
      {children}
      <SnapGuides
        guides={[...snap.guides, ...resize.guides]}
        gaps={[...snap.gaps, ...resize.gaps]}
      />
    </ResizeContext.Provider>
  );
}

// The custom node:
export function ResizableNode({selected}: NodeProps) {
  const resize = useContext(ResizeContext);
  if (!resize) return null;
  return (
    <NodeResizer
      isVisible={selected}
      onResizeStart={resize.onResizeStart}
      onResize={resize.onResize}
      onResizeEnd={resize.onResizeEnd}
    />
  );
}
```

The resizer calls `onResize` with the unsnapped box and emits that box as changes in the same task, and again when the resize ends, so the adapter emits the snapped box in a microtask after each, where it is applied last. The handle being dragged is read from the resize control the gesture began on. It takes the same options as `useNodeSnap` (`snapTo`, `suspend`, and everything in [Options](/docs/guide/options)); Alt suspends it too. Limits: a snapped edge can move a node past `minWidth`, `maxWidth` or `keepAspectRatio`, which xyflow enforces only on the unsnapped box, children of a resized node are not shifted when its top-left snaps, and node origins other than the default `[0, 0]` are not handled.

## Rotated nodes

React Flow has no rotation of its own, so an app that turns nodes keeps each node's angle itself, in its data for example, and draws it by turning the node's content with CSS `rotate()` about its centre (the default `transform-origin`). Tell the hooks where the angle is with `angleOf`, in radians, clockwise on screen. `useNodeSnap` then snaps a turned node by its corners as drawn, and other nodes offer theirs, as in [Rotation](/docs/guide/concepts#rotation). `useNodeResizeSnap` leaves a turned node's resize unsnapped. Pass the same `angleOf` to every hook.

`useNodeRotateSnap` snaps the angle while the app's own rotate handle turns a node: pass each unsnapped angle to `snap(event, id, angle)` and store what it returns. It locks to 15° steps and to other nodes' angles up to quarter turns, within 2°, held to 1.5 times that once taken (`step`, `threshold` and `release` change them, see [Snapping an angle](/docs/guide/concepts#snapping-an-angle)), locks to steps whatever the distance while <kbd>Shift</kbd> is held (`lock`), and lets go while <kbd>Alt</kbd> is held (`suspend`). Its `target` says what it snapped to; with `kind: "references"`, `ids` names the nodes whose angle it took, to highlight them. Call `end()` when the rotation ends. The [example](/examples/react-flow) turns its nodes with a knob built this way.

```tsx
// @jsx: react-jsx
// ---cut-start---
import {useNodeRotateSnap, useNodeSnap} from '@appulsauce/snap-guides/xyflow-react';
import type {Node} from '@xyflow/react';
declare const event: PointerEvent;
declare const unsnapped: number;
// ---cut-end---
// Each node keeps its angle, in radians, in its data.
const angleOf = (node: Node): number | undefined =>
  typeof node.data?.['angle'] === 'number' ? node.data['angle'] : undefined;

const snap = useNodeSnap({angleOf});
const rotate = useNodeRotateSnap({angleOf});

// In the rotate handle's pointer move, for node "check":
const angle = rotate.snap(event, 'check', unsnapped);
```

The editors measure a node's connection handles on its upright box, so edges keep meeting the sides of the unturned node.

## Options

Everything in [Options](/docs/guide/options), plus:

| option    | default                               | what it does                                                  |
| --------- | ------------------------------------- | ------------------------------------------------------------- |
| `snapTo`  | every node not dragged and not hidden | `(node) => boolean`: which nodes a dragged node may snap to   |
| `suspend` | Alt is held                           | `(event) => boolean`: while it holds, snapping is off         |
| `angleOf` | none: every node is upright | `(node) => number \| undefined`: how the node is turned, in radians (see [Rotated nodes](#rotated-nodes)) |

`snapTo` and `suspend` are read when an event arrives, so an inline function is fine. The snapping options (`threshold`, `centers`, and the rest) are read once, at the first render.

```tsx
// @jsx: react-jsx
// ---cut-start---
import {useNodeSnap} from '@appulsauce/snap-guides/xyflow-react';
// ---cut-end---
// Snap only to nodes of the same type, and let Shift turn snapping off.
const snap = useNodeSnap({
  threshold: 6,
  snapTo: (node) => node.type === 'step',
  suspend: (event) => event.shiftKey,
});
```

## Styling the guides

`<SnapGuides>` draws in flow coordinates in front of the nodes, so guides pan and zoom with the canvas while lines stay one screen pixel wide. It carries its own styles, so there is no stylesheet to import. Set `--snap-guide-color` on any ancestor to change their colour. The drawing sits at `z-index: 1001` to stay in front of a selected node, which xyflow lifts to 1000; set `--snap-guide-z` to change that.
