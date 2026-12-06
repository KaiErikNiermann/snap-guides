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

<Demo sources={[{file: 'ReactFlowCanvas.ts', html: canvas}, {file: 'ReactFlowDemo.svelte', html: shell}]}>
  <ReactFlowDemo />
</Demo>

The [React Flow guide](/docs/guide/react-flow) covers the adapter's options.
