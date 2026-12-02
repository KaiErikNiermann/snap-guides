---
title: Plain DOM
description: Using the core directly, with no adapter, on boxes in the page.
---

# Plain DOM

Without an adapter, the core needs three things from a page: the boxes, the moving box where the pointer would put it, and somewhere to draw. The [plain DOM example](/examples/plain-dom) is about 200 lines; this page goes through the choices in it that are easy to get wrong.

## Make the box what you measure

The core lines up the rectangles it is given. With CSS's default `box-sizing: content-box`, an element with a border is drawn wider and taller than its `width` and `height`, so two boxes that the core aligned show visible edges a border apart. The example sets `box-sizing: border-box` inline on each box, so the drawn border box is exactly the rectangle it passes. If you measure elements instead, `getBoundingClientRect()` gives the border box too, in screen pixels: divide by the zoom.

## Feed it the unsnapped position

On each move, compute where the pointer alone would put the box, from where the drag started, and snap that. Feeding back the snapped position makes the box stick: it never gets far enough from a target to let go.

```ts
import {createSnapper, type Box, type Vec} from '@appulsauce/snap-guides';
declare const drag: {start: Vec; origin: Vec};
declare const event: PointerEvent;
declare const box: Box;
declare const others: readonly Box[];
const snapper = createSnapper();
// ---cut---
const free = {
  x: drag.origin.x + Math.round(event.clientX - drag.start.x),
  y: drag.origin.y + Math.round(event.clientY - drag.start.y),
};
const {offset, guides} = snapper.snap({...box, ...free}, others);
```

The rounding keeps positions in whole CSS pixels. Pointer coordinates are fractional at most device pixel ratios, and two boxes whose positions differ by a fraction can render a device pixel apart even when the core treats their edges as aligned.

## Keep it inside

The example clamps the free position to its container. A snap can still push a box past the edge; it drops that axis's offset and its guides, so a guide never claims an alignment the box did not take.

## End cleanly

`snapper.reset()` and clearing the guides go in one `end` function, called on `pointerup`, on `pointercancel`, at the start of a new `pointerdown` (a drag whose `pointerup` never came, after focus loss, ends there), and before a keyboard nudge, which moves the box without snapping.

## Keyboard

Each box has `tabIndex = 0` and an `aria-label`; the arrow keys move the focused box by 1 pixel and by 10 with Shift. Focusing a box on `pointerdown` uses `focus({preventScroll: true})`, since a scroll would move every box under the pointer.

## Tested

The example is fuzzed with [Bombadil](https://github.com/antithesishq/bombadil): random drags, Alt and nudges, checked against properties such as "guides show only while dragging", "every guide touches the dragged box and another box" and "boxes stay inside the container". `just fuzz-dom` runs it; see [Contributing](/docs/guide/contributing).
