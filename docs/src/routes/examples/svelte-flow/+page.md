---
title: Svelte Flow example
description: Nodes on a Svelte Flow canvas that snap to each other while dragged.
---

<script lang="ts">
  import Demo from '#lib/components/Demo.svelte';
  import SvelteFlowDemo from '#lib/demos/SvelteFlowDemo.svelte';
  import canvas from '#lib/demos/SvelteFlowCanvas.svelte?highlight';
  import shell from '#lib/demos/SvelteFlowDemo.svelte?highlight';
</script>

# Svelte Flow example

A five-node flow with the adapter's two drag handlers and its guide overlay. Drag a node near another, zoom with the wheel and drag again: the snap distance stays 8 screen pixels at any zoom. Hold <kbd>Alt</kbd> to drag without snapping. Select several nodes (<kbd>Shift</kbd>-drag a box around them) and drag them together: they snap as one.

Check starts turned by 15°, and drags by its corners as drawn. Select a node and turn it by the knob above it: its angle locks to 15° steps and to Check's angle (Check is outlined while it holds), and <kbd>Shift</kbd> locks it to steps. A turned node has no resize handles, since its resize is not snapped. Each node keeps its angle in its data, which the hooks read through `angleOf`.

<Demo sources={[{file: 'SvelteFlowCanvas.svelte', html: canvas}, {file: 'SvelteFlowDemo.svelte', html: shell}]}>
  <SvelteFlowDemo />
</Demo>

The [Svelte Flow guide](/docs/guide/svelte-flow) covers the adapter's options.
