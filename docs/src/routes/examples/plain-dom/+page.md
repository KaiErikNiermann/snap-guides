---
title: Plain DOM example
description: Live boxes dragged with pointer events and snapped by the core alone.
---

<script lang="ts">
  import Demo from '#lib/components/Demo.svelte';
  import PlainDomDemo from '#lib/demos/PlainDomDemo.svelte';
  import code from '../../../../../examples/plain-dom/plain-dom.ts?highlight';
</script>

# Plain DOM example

Five absolutely positioned boxes, dragged with pointer events and snapped by `createSnapper` with no framework and no adapter. Drag a box near another and try:

- lining up a left edge with another box's left edge, or a box's middle with another's top: the guide shows what met what, with a cross on every aligned point;
- holding <kbd>Alt</kbd> while dragging: the box moves freely and the guides go;
- focusing a box with <kbd>Tab</kbd> and moving it with the arrow keys (<kbd>Shift</kbd> for 10 px steps).

<Demo sources={[{file: 'examples/plain-dom/plain-dom.ts', html: code}]}>
  <PlainDomDemo />
</Demo>

The [Plain DOM guide](/docs/guide/plain-dom) explains the choices in this file: why it sets `box-sizing`, rounds the pointer and keeps boxes inside their container.
