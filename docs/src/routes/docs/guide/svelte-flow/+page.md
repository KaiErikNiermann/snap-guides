---
title: Svelte Flow
description: 'Using the xyflow adapter: useNodeSnap in the drag handlers and SnapGuides to draw.'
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
