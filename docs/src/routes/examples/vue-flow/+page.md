---
title: Vue Flow example
description: Nodes on a Vue Flow canvas that snap to each other while dragged and resized.
---

<script lang="ts">
  import Demo from '#lib/components/Demo.svelte';
  import VueFlowDemo from '#lib/demos/VueFlowDemo.svelte';
  import canvas from '#lib/demos/VueFlowCanvas.ts?highlight';
  import node from '#lib/demos/VueFlowResizableNode.ts?highlight';
  import shell from '#lib/demos/VueFlowDemo.svelte?highlight';
</script>

# Vue Flow example

A five-node flow with the adapter's drag and resize hooks and its guide overlay. Drag a node near another, zoom with the wheel and drag again: the snap distance stays 8 screen pixels at any zoom. Select a node and drag one of its edges or corners near another node's edge to snap the resize. Hold <kbd>Alt</kbd> to drag or resize without snapping. Select several nodes (<kbd>Shift</kbd>-drag a box around them) and drag them together: they snap as one.

Check starts turned by 15°, and drags by its corners as drawn. Select a node and turn it by the knob above it: its angle locks to 15° steps and to Check's angle (Check is outlined while it holds), and <kbd>Shift</kbd> locks it to steps. A turned node has no resize handles, since its resize is not snapped. Each node keeps its angle in its data, which the hooks read through `angleOf`.

<Demo sources={[{file: 'VueFlowCanvas.ts', html: canvas}, {file: 'VueFlowResizableNode.ts', html: node}, {file: 'VueFlowDemo.svelte', html: shell}]}>
  <VueFlowDemo />
</Demo>

The docs site is written in Svelte, so `VueFlowDemo.svelte` only mounts the Vue app; the adapter is used as in any Vue application. The [Vue Flow guide](/docs/guide/vue-flow) covers the adapter's options.
