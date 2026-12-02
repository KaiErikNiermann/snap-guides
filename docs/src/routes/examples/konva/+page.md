---
title: Konva example
description: Konva shapes on a stage that pans and zooms, snapped by the core.
---

<script lang="ts">
  import Demo from '#lib/components/Demo.svelte';
  import KonvaDemo from '#lib/demos/KonvaDemo.svelte';
  import code from '../../../../../examples/konva/konva.ts?highlight';
</script>

# Konva example

Five draggable [Konva](https://konvajs.org) groups, snapped by `createSnapper` in Konva's `dragmove` event, with the guides in a layer of their own. Konva snaps rotation in its Transformer but not position; its own [snapping demo](https://konvajs.org/docs/sandbox/Objects_Snapping.html) is code to copy into a project. Try:

- dragging a box near another: the guides and crosses show what met what;
- zooming with <kbd>Ctrl</kbd> and the wheel, then dragging again: the snap distance stays 8 screen pixels;
- dragging the empty stage to pan;
- holding <kbd>Alt</kbd> while dragging to move freely.

<Demo sources={[{file: 'examples/konva/konva.ts', html: code}]}>
  <KonvaDemo />
</Demo>

The approach is the one in the [Plain DOM guide](/docs/guide/plain-dom): snap the position the pointer alone gives, and add the offset. Konva sets a dragged node to the pointer minus where it was grabbed on every move, so the position `dragmove` sees is already the unsnapped one. Konva centres a stroke on a shape's outline, so the snapped rectangle is the outline itself, and two aligned edges with the same stroke draw on top of each other.

Shapes on a canvas cannot take keyboard focus, so unlike the plain DOM example this one has no arrow-key nudging.
