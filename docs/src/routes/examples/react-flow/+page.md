---
title: React Flow example
description: Nodes on a React Flow canvas that snap to each other while dragged and resized.
---

<script lang="ts">
  import Demo from '#lib/components/Demo.svelte';
  import ReactFlowDemo from '#lib/demos/ReactFlowDemo.svelte';
  import canvas from '#lib/demos/ReactFlowCanvas.ts?highlight';
  import shell from '#lib/demos/ReactFlowDemo.svelte?highlight';
</script>

# React Flow example

A five-node flow with the adapter's two drag handlers, its resize handlers and its guide overlay. Drag a node near another, zoom with the wheel and drag again: the snap distance stays 8 screen pixels at any zoom. Click a node to show its resize handles and drag an edge near another node's edge: the size snaps. Hold <kbd>Alt</kbd> to move or resize without snapping.

Check starts turned by 15°, and drags by its corners as drawn. Select a node and turn it by the knob above it: its angle locks to 15° steps and to Check's angle (Check is outlined while it holds), and <kbd>Shift</kbd> locks it to steps. A turned node has no resize handles, since its resize is not snapped. Each node keeps its angle in its data, which the hooks read through `angleOf`.

<Demo sources={[{file: 'ReactFlowCanvas.ts', html: canvas}, {file: 'ReactFlowDemo.svelte', html: shell}]}>
  <ReactFlowDemo />
</Demo>

The [React Flow guide](/docs/guide/react-flow) covers the adapter's options.
