---
title: Svelte Flow
description: 'Using the xyflow adapter: useNodeSnap in the drag handlers, useNodeResizeSnap for NodeResizer, and SnapGuides to draw.'
---

# Svelte Flow

The adapter at `@appulsauce/snap-guides/xyflow-svelte` snaps nodes in a [Svelte Flow](https://svelteflow.dev) canvas: `useNodeSnap` gives two drag handlers and the live guides, and `<SnapGuides>` draws them on the canvas.

```svelte
<script lang="ts">
  import {SnapGuides, useNodeSnap} from '@appulsauce/snap-guides/xyflow-svelte';
  import {SvelteFlow, type Edge, type Node} from '@xyflow/svelte';

  let nodes = $state.raw<Node[]>([...]);
  let edges = $state.raw<Edge[]>([...]);

  const snap = useNodeSnap();
</script>

<SvelteFlow
  bind:nodes
  bind:edges
  onnodedrag={snap.onnodedrag}
  onnodedragstop={snap.onnodedragstop}
>
  <SnapGuides guides={snap.guides} gaps={snap.gaps} />
</SvelteFlow>
```

`useNodeSnap` reads the flow's store, so call it in a component inside `<SvelteFlow>` or inside a `<SvelteFlowProvider>`, as for `useSvelteFlow`. When the same component renders `<SvelteFlow>`, wrap it in a provider one level up, as the [example](/examples/svelte-flow) does.

## What it does

On each drag frame it takes the dragged nodes at the positions xyflow just computed, snaps them as one group against the other nodes at the current zoom, and moves them by the offset. On drag stop it applies the last offset once more, with dragging off, so the nodes end where they were last snapped. Nodes inside a parent work too: boxes are taken in absolute coordinates.

A node is used for snapping only once it has been measured. Hidden nodes are skipped.

## Snapping a resize

`useNodeResizeSnap` does the same for a node resized with `<NodeResizer>`: only the edges the dragged handle moves are snapped, and the guides and equal gaps are drawn through the same `<SnapGuides>`. xyflow puts the resize callbacks on `<NodeResizer>` itself, not on `<SvelteFlow>`, so pass the three handlers to it, for example from a custom node.

```svelte
<script lang="ts">
  import {NodeResizer} from '@xyflow/svelte';
  import type {NodeResizeSnap} from '@appulsauce/snap-guides/xyflow-svelte';

  // `resize` is the result of useNodeResizeSnap(), handed down in `data`.
  const {data, selected} = $props();
  const resize: NodeResizeSnap = data.resize;
</script>

<NodeResizer
  isVisible={selected}
  onResizeStart={resize.onresizestart}
  onResize={resize.onresize}
  onResizeEnd={resize.onresizeend}
/>
```

```svelte
<script lang="ts">
  const snap = useNodeSnap();
  const resize = useNodeResizeSnap();
</script>

<SvelteFlow ... onnodedrag={snap.onnodedrag} onnodedragstop={snap.onnodedragstop}>
  <SnapGuides guides={[...snap.guides, ...resize.guides]} gaps={[...snap.gaps, ...resize.gaps]} />
</SvelteFlow>
```

The resizer calls `onResize` with the unsnapped box and queues that box as a change in the same task, and again when the resize ends, so the adapter queues the snapped box in a microtask after each, where it is applied last. The handle being dragged is read from the resize control the gesture began on. It takes the same options as `useNodeSnap` (`snapTo`, `suspend`, and everything in [Options](/docs/guide/options)); Alt suspends it too. Limits: a snapped edge can move a node past `minWidth`, `maxWidth` or `keepAspectRatio`, which xyflow enforces only on the unsnapped box, and children of a resized node are not shifted when its top-left snaps.

## Options

Everything in [Options](/docs/guide/options), plus:

| option    | default                             | what it does                                                  |
| --------- | ----------------------------------- | ------------------------------------------------------------- |
| `snapTo`  | every node not dragged and not hidden | `(node) => boolean`: which nodes a dragged node may snap to |
| `suspend` | Alt is held                         | `(event) => boolean`: while it holds, snapping is off         |

```ts
import {useNodeSnap} from '@appulsauce/snap-guides/xyflow-svelte';
// ---cut---
// Snap only to nodes of the same type, and let Shift turn snapping off.
const snap = useNodeSnap({
  threshold: 6,
  snapTo: (node) => node.type === 'step',
  suspend: (event) => event.shiftKey,
});
```

## Styling the guides

`<SnapGuides>` draws in flow coordinates in front of the nodes, so guides pan and zoom with the canvas while lines stay one screen pixel wide. Set `--snap-guide-color` on any ancestor to change their colour.
