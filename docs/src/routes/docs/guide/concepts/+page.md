---
title: Concepts
description: Boxes, the snapper, guides and zoom.
---

<script lang="ts">
  import Figure from '#lib/figures/Figure.svelte';
  import {scenes} from '#lib/figures/concepts.ts';
</script>

# Concepts

Each section has a figure drawn by the core itself. It opens snapped, with the box as the pointer left it dashed behind; drag the accented box to try it, or focus the figure and use the arrow keys (<kbd>Shift</kbd> for steps of 10). The magenta lines are the guides the snapper returned.

## Boxes

Everything the core knows is a box: `{x, y, width, height, angle?, id?}`, `x` and `y` its top-left corner before any rotation (see [Rotation](#rotation)). A box is the rectangle that should line up. For a DOM element that is its border box: borders included, outlines and shadows not. With CSS `box-sizing: content-box` and a border, the element is drawn larger than its `width` says, and boxes with different borders then line up by their content while their visible edges stay apart; give such elements `box-sizing: border-box`, or measure them with `getBoundingClientRect()`.

A negative width or height is allowed and spans from `x + width` to `x`, as a selection rectangle dragged up and left does.

<Figure {...scenes.boxes} />

## Snap points

Each box offers five points: its four corners and, unless `centers: false`, its centre. On the x axis that is its left edge, centre and right edge; on the y axis its top, middle and bottom. By default any of a moving box's points may meet any of a reference's, so one box's middle can line up with another's top, as in Excalidraw; `roles: 'same'` limits edges to edges and centres to centres.

<Figure {...scenes.points} />

## The snapper

`createSnapper(options)` returns a snapper for one gesture. Each axis is decided on its own:

1. Every pair of points, one moving and one reference, that is within the threshold on that axis is a candidate.
2. If a candidate is already exactly aligned, the axis stays where it is.
3. Otherwise the candidates are taken in order of distance and cut where the distance jumps by more than `clusterBreak`, so a far box does not win over a near group by a fraction of a pixel; the smallest offset among the rest wins.
4. A snap that is held keeps holding until the pointer moves past `release` times the threshold, or a new target is nearer by `switchAdvantage`.

Step 1, the threshold: the shaded bands reach the threshold either side of each of A's lines, and a line of B that enters one snaps onto it.

<Figure {...scenes.reach} />

Step 3, the nearest group: F's top is closer to B's than N's is, but F is far off, so the near group of N wins. Turn `clusterBreak` off and F takes the snap.

<Figure {...scenes.cluster} />

Step 4, hysteresis: once B snaps, drag it slowly away. It holds until its edge leaves the dashed release band, `release` times as wide as the threshold, and then moves freely until a line comes within the threshold again.

<Figure {...scenes.hysteresis} />

Several boxes that move together are passed as an array and snap as their union, the smallest box holding them all.

## Guides

After snapping, every reference point that lies exactly on a snapped moving point's coordinate is gathered into guides: one per line, holding every aligned point of the boxes in the nearest group, so a guide spans the boxes it joins rather than stopping at the closest corners. `ids` lists the reference boxes on the guide. A centre guide is left out when edge guides on both sides already pass through the same boxes, as they do for two aligned boxes of equal size.

<Figure {...scenes.guides} />

## Gaps

With `gaps` on (the default), a box also snaps to equal spacing. On each axis it looks at the boxes beside it: those that overlap it across the axis and lie wholly to one side along it. It can repeat the gap between the two nearest on one side, so a row of evenly spaced boxes continues, or sit midway between its nearest box on each side. Each equal spacing it ends up in comes back in `gaps` as a `GapGuide`: its axis, its kind (`continue` or `center`), its length and the gaps to draw, each from one box to the next. When further boxes in the row repeat the same gap, the guide runs on over them, so a row of five evenly spaced boxes shows four gaps.

Drag M between B and C: it continues the gap of A and B, then sits midway between B and C.

<Figure {...scenes.gaps} />

References that overlap or nest count as one box, their bounding box, so a card inside a frame makes no gaps of its own beside the frame. References that overlap the moving box are left out first: a box dragged inside a frame still spaces itself against the cards around it.

Which boxes are beside the moving one depends on where it is across the axis, so snapping one axis can change the gaps on the other. The snapper solves the offset again from the boxes beside the snapped position until it stops changing, which keeps snapping idempotent; a scene that has not settled after four rounds snaps by alignment alone.

## Resizing

`snapper.resize(box, handle, references, zoom)` snaps a box being resized. The handle names the edge it drags on each axis, `"low"` for the left or top and `"high"` for the right or bottom, of the box with its sizes made non-negative; a corner handle names both axes, a side handle one. Only the corners on a dragged edge are snapped (the centre moves by half as much and is left out), so a dragged edge lines up with other boxes' edges and centres. The gap rules stretch the box rather than move it: the dragged edge can continue the gap of the two boxes beyond it, or stop where its gap to the next box matches the gap on the fixed side. A target past the fixed edge is not offered, so the box never turns inside out. The result is a `ResizeResult`: the snapped `box`, the `offset` each dragged edge moved by, and the guides and gaps of the dragged edges. Hysteresis works as for a move, and `reset()` ends the gesture.

Drag any edge or corner of B: only the edges being dragged snap, here to A's lines.

<Figure {...scenes.resize} />

## Rotation

A box may carry an `angle` in radians, turned about its centre, clockwise on screen as CSS `rotate()` turns it. A rotated box, moving or reference, offers its four corners where they are drawn, plus its centre: so the tip of a diamond lines up with another box's top, where the corner of its unrotated box would sit well inside. Guides still run across and down the screen. Equal spacing and the box around several moving boxes use each rotated box's bounding box, the smallest upright box around its drawn corners (`boundingBox`). A rotated box is not snapped while it is resized: dragging an edge of it moves two corners along a slant that no upright guide can follow, so `snapper.resize` returns it as it was, as Excalidraw does.

Drag M up and down: its top and bottom corners, not the corners of its unrotated square, line up with A.

<Figure {...scenes.rotation} />

## Snapping an angle

`snapAngle(angle, options)` snaps the angle of a box being rotated. It locks to every multiple of `step` (15° by default, as Excalidraw does with <kbd>Shift</kbd> held; `0` turns steps off) and to the angle of each box in `references`, within `threshold` (2° by default). A box looks the same every quarter turn, so a reference at 20° also offers 110°, 200° and 290°, and an upright one every right angle. The nearest target wins, a reference on a tie with a step, and the result names it: `{kind: "step", index}`, `{kind: "references", ids}` or `{kind: "none"}`, so an editor can highlight the box whose angle it took. `lock: true` snaps to the nearest step whatever the distance, for a held <kbd>Shift</kbd>. As with positions, a target is held past its reach so it does not flicker at the edge: pass each move's result to the next as `held`, and its target is kept up to `release` times the threshold (1.5 by default) while no other target is within the threshold and it is still there. The adapters' rotate hooks do this for you.

Drag M's handle (or focus the figure and use the left and right arrow keys) to turn it: it takes A's angle, or B's, or a whole number of steps. The shaded arcs on the handle's path are where it snaps, `threshold` either side of each angle it locks to. The dashed arc around the one M holds is how far it reaches before it lets go. The figure uses 5° so the arcs are easy to hit; an angle is a turn about the centre, so the same threshold covers more of the pointer's path the further out the handle is.

<Figure {...scenes.angles} />

## Zoom

Every distance in the options is in screen pixels, and `snap` takes the zoom as screen pixels per world unit. At zoom 2 the threshold of 8 is 4 world units; at zoom 0.5 it is 16. Coordinates count as equal when they are within a millionth of a screen pixel.

Zoom in: the scene grows, the band keeps its width on screen, so it covers fewer world units. B is 4 units from A: once the zoom makes that more than 8 screen pixels, B no longer snaps.

<Figure {...scenes.zoom} />

## What the core guarantees

These hold for any finite boxes and a zoom that is a positive finite number, and are checked by property-based tests over generated scenes:

- Snapping is idempotent: snapping a box that was just snapped moves it no further. The same holds for resizing.
- A resize moves only the dragged edges, each by at most `threshold / zoom` when fresh, and never past the opposite edge.
- The result, gaps included, does not depend on the order of the references. Exact ties are broken by offset, then distance, then the reference point's coordinates.
- A fresh snap moves each axis by at most `threshold / zoom`; a held one by at most `max(1, release) × threshold / zoom`.
- Every snapped axis has a guide or a gap, every guide passes through a snapped moving point and a reference point, and there is at most one guide per line.
- Every gap of a gap guide is the guide's length, measured along its axis.
- A reference that shares an `id` with a moving box is ignored.
- Rotated boxes keep every law above, with guides through their corners as drawn.
- `snapAngle` corrects an angle by at most the threshold (half a step with `lock`), is idempotent, and does not depend on the order of the references; the target it names is at the result's angle, up to a step or a quarter turn.
- References whose coordinates, sizes or angles are not finite are ignored. A moving box that is not finite (its angle included), a zoom that is not a positive finite number, or an empty list of moving boxes throws a `RangeError`, and so does a resize handle that names no edge or names one other than `"low"` or `"high"`.

Limits:

- Coordinates are compared to a millionth of a screen pixel, which holds while they stay within about a billion screen pixels of the origin. Beyond that, float spacing is coarser than the tolerance, and a snap can arrive without its guide.
- Mirroring a scene does not always mirror an exact tie, since ties are broken by coordinate.
- A held snap is kept while any reference point of its role stays on its line, not only the one it first snapped to.

[How it works](/docs/guide/how-it-works) goes through the algorithm in more detail.
