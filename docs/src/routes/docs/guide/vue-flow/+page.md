---
title: Vue Flow
description: 'Using the Vue Flow adapter: useNodeSnap for node drags, useNodeResizeSnap for NodeResizer, and SnapGuides to draw.'
---

# Vue Flow

The adapter at `@appulsauce/snap-guides/vue-flow` snaps nodes in a [Vue Flow](https://vueflow.dev) canvas: `useNodeSnap` hooks into the flow's node drags and returns the live guides, and `<SnapGuides>` draws them on the canvas. It needs `@vue-flow/core` 1.48 or later, and `@vue-flow/node-resizer` 1.5 or later for resizing.

```vue
<script setup lang="ts">
  import {SnapGuides, useNodeSnap} from '@appulsauce/snap-guides/vue-flow';
  import {VueFlow} from '@vue-flow/core';
  import {ref} from 'vue';

  const nodes = ref([...]);
  const edges = ref([...]);

  const snap = useNodeSnap();
</script>

<template>
  <VueFlow v-model:nodes="nodes" v-model:edges="edges">
    <SnapGuides :guides="snap.guides.value" :gaps="snap.gaps.value" />
  </VueFlow>
</template>
```

`useNodeSnap` registers itself on the flow's `onNodeDrag` and `onNodeDragStop` hooks, as `useVueFlow()` would, so call it in the setup of the component that renders `<VueFlow>`, or of one inside it. With several flows on a page, pass the one to hook into as `flowId`. `guides` and `gaps` are refs, read with `.value` in a script and unwrapped in a template. Put `<SnapGuides>` in the default slot of `<VueFlow>`, like `<MiniMap>`.

## What it does

On each drag frame it takes the dragged nodes at the positions Vue Flow just computed, snaps them as one group against the other nodes at the current zoom, and moves them by the offset. That covers a single node and a dragged selection alike, since both emit the same hook. Nodes inside a parent work too: boxes are taken in absolute coordinates.

A node is used for snapping only once it has been measured. Hidden nodes are skipped.

Vue Flow applies its own position for a frame and then calls the drag hook, all in one task, so the snapped position written from the hook is the last write and is the one rendered. When the drag ends Vue Flow does not write its own positions again, so the nodes stay where they were last snapped and the end of the drag needs no write.

## Snapping a resize

`useNodeResizeSnap` does the same for a node resized with `<NodeResizer>`: only the edges the dragged handle moves are snapped, and the guides and equal gaps are drawn through the same `<SnapGuides>`. Vue Flow puts the resize events on `<NodeResizer>` itself, not on `<VueFlow>`, so pass the three handlers to it, for example from a custom node.

```vue
<script setup lang="ts">
  import type {NodeResizeSnap} from '@appulsauce/snap-guides/vue-flow';
  import {NodeResizer} from '@vue-flow/node-resizer';

  // `resize` is the result of useNodeResizeSnap(), handed down by the parent.
  const props = defineProps<{selected: boolean; resize: NodeResizeSnap}>();
</script>

<template>
  <NodeResizer
    :is-visible="props.selected"
    @resize-start="props.resize.onResizeStart"
    @resize="props.resize.onResize"
    @resize-end="props.resize.onResizeEnd"
  />
</template>
```

```vue
<script setup lang="ts">
  const snap = useNodeSnap();
  const resize = useNodeResizeSnap();
</script>

<template>
  <VueFlow ...>
    <SnapGuides
      :guides="[...snap.guides.value, ...resize.guides.value]"
      :gaps="[...snap.gaps.value, ...resize.gaps.value]"
    />
  </VueFlow>
</template>
```

The resizer emits `resize` with the unsnapped box and then triggers that box as a change in the same task, so the adapter triggers the snapped box in a microtask after it, where it is applied last and before anything is painted. When the resize ends the resizer clears its resizing flag and leaves the size alone, so the last snapped box stays. The handle being dragged is read from the resize control the gesture began on. It takes the same options as `useNodeSnap` (`snapTo`, `suspend`, `flowId`, and everything in [Options](/docs/guide/options)); Alt suspends it too. Limits: a snapped edge can move a node past `minWidth`, `maxWidth` or `keepAspectRatio`, which the resizer enforces only on the unsnapped box, and children of a resized node are not shifted when its top-left snaps.

## Options

Everything in [Options](/docs/guide/options), plus:

| option    | default                               | what it does                                                       |
| --------- | ------------------------------------- | ------------------------------------------------------------------ |
| `flowId`  | the flow the component belongs to     | the id of the flow to hook into, as for `useVueFlow(id)`           |
| `snapTo`  | every node not dragged and not hidden | `(node) => boolean`: which nodes a dragged node may snap to        |
| `suspend` | Alt is held                           | `(event) => boolean`: while it holds, snapping is off              |

```ts
import {useNodeSnap} from '@appulsauce/snap-guides/vue-flow';
// ---cut---
// Snap only to nodes of the same type, and let Shift turn snapping off.
const snap = useNodeSnap({
  threshold: 6,
  snapTo: (node) => node.type === 'step',
  suspend: (event) => event.shiftKey,
});
```

Vue Flow's own `extent` and `snap-to-grid` are not applied to a snapped position.

## Styling the guides

`<SnapGuides>` draws in flow coordinates above the nodes, so guides pan and zoom with the canvas while lines stay one screen pixel wide. Set `--snap-guide-color` on any ancestor to change their colour, and `--snap-guide-z` to change their stacking level (default 5, the level of Vue Flow's panels).
