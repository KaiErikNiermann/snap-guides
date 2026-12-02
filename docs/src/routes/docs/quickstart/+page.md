---
title: Quickstart
description: Snapping a dragged box and reading its guides in a few lines.
---

# Quickstart

Snapping happens in three places in a drag: a snapper is made when it starts, asked for an offset on every move, and reset when it ends. The [Plain DOM example](/examples/plain-dom) is this page running in a browser.

## Snap on every move

Make one snapper per gesture. On each pointer move, give it the box where the pointer would put it, the boxes it may snap to, and the zoom. It returns an offset to add and the guides to draw.

```ts
import type {Guide} from '@appulsauce/snap-guides';
declare function moveTo(x: number, y: number): void;
declare function drawGuides(guides: readonly Guide[]): void;
// ---cut---
import {createSnapper, type Box} from '@appulsauce/snap-guides';

const snapper = createSnapper();

function onMove(moving: Box, others: readonly Box[], zoom: number) {
  const {offset, guides} = snapper.snap(moving, others, zoom);
  moveTo(moving.x + offset.x, moving.y + offset.y);
  drawGuides(guides);
}

function onEnd() {
  snapper.reset();
  drawGuides([]);
}
```

Pass the unsnapped position every time, not the position the last snap produced: the snapper remembers what it held and lets go once the pointer is far enough away.

## What goes in

A box is `{x, y, width, height, id?}`, with `x` and `y` its top-left corner, in whatever units your canvas uses. Give boxes an `id`: guides report the ids they pass through, and a reference that shares an id with the moving box is skipped, so passing every box on the board as references is safe.

`zoom` is screen pixels per world unit: 1 for a page with no zoom, 2 when the canvas is drawn at 200%. The snap distance (8 by default) is in screen pixels, so it feels the same at any zoom.

## What comes out

`offset` is `{x, y}`, zero on an axis that did not snap. `guides` is a list of lines, each with an `axis` (`'x'` for a vertical line at `x = at`, `'y'` for a horizontal one), the coordinate `at`, a `role` (`'center'` when centres met centres, which is usually drawn dashed) and the `points` that line up on it, sorted along the line. [Drawing guides](/docs/guide/drawing-guides) turns them into SVG.

## Without a drag

`snapBoxes(moving, others, {zoom})` snaps once with no memory, for a box dropped from a palette or placed by a keyboard command.

```ts
import type {Box} from '@appulsauce/snap-guides';
declare const dropped: Box;
declare const boardBoxes: readonly Box[];
// ---cut---
import {snapBoxes} from '@appulsauce/snap-guides';

const {offset} = snapBoxes(dropped, boardBoxes, {zoom: 1});
```

Using Svelte Flow? The [adapter](/docs/guide/svelte-flow) does all of this for nodes in two handlers.
