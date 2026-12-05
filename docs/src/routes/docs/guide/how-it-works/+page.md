---
title: How it works
description: The snapping algorithm step by step, and the work it builds on.
---

# How it works

One call to `snap(moving, references, zoom)` runs these steps. Distances below are in world units: each option in screen pixels is divided by `zoom` first.

## 1. Clean the input

The moving boxes are checked (a non-finite one, or none, throws a `RangeError`) and joined into their union. References that are not finite, or that share an `id` with a moving box, are dropped. Negative sizes are normalised.

## 2. Points

Each box gives its corners and, with `centers` on, its centre, each tagged with a role, `edge` or `center`.

## 3. Candidates, per axis

For x, every pair of a moving point and a reference point whose x coordinates are within the threshold is a candidate, with its offset (how far the moving box must move) and the straight-line distance between the two points. With `roles: 'same'` only pairs of the same role count. y is the same, on its own.

## 3a. Gap candidates

With `gaps` on, each axis also gets a candidate per equal spacing in reach. References that overlap the moving box are set aside, and those left that intersect or nest are merged into their bounding box. The references beside the moving box are those that overlap it across the axis and lie wholly to one side; on each side the nearest is taken, and the nearest beyond that. Three rules give targets for the moving box's edges: repeat the gap between the two nearest before it, repeat the gap between the two nearest after it, and centre between the nearest on each side when that leaves a gap on both sides. A gap candidate competes with the point candidates under the same rules below; on an equal offset a point candidate wins.

## 4. Choose

If any candidate is already aligned, within a millionth of a screen pixel, the axis does not move: one of those is the target. Otherwise the candidates are sorted by distance and cut at the first gap wider than `clusterBreak`, which keeps the nearest group of boxes. Among those, the smallest offset wins; equal offsets fall back to distance, then to the reference point's x and y, so the winner never depends on the order the references came in.

## 5. Hold

The snapper remembers its target per axis. On the next call, the held target is kept if a reference point of its role is still on its line, the offset to it is within `release` thresholds, and the newly chosen candidate's offset is not smaller by more than `switchAdvantage`. Otherwise the new candidate takes over, or, with none in reach, the axis is let go. `reset()` forgets everything.

## 5a. Settle

Which references are beside the moving box depends on where it is across each axis, so the offsets from steps 3 to 5 can take a box out of the gap it snapped to on the other axis. The offset is solved again, with gap candidates from the references beside the box at its snapped position, until it stops changing; after four rounds without settling, it is solved from alignment alone. At a settled offset, snapping again finds the same references beside the box and every axis already exact.

## 6. Guides

With the offset applied, every pair of a moving point and a reference point that now share a coordinate, within the tolerance, is an alignment. The nearest cluster of those alignments decides which reference boxes take part, and every aligned point of those boxes goes on a guide, so a guide spans the boxes whole rather than stopping at the nearest corners. There is one guide per line, its points sorted along it, and it counts as a centre guide only if every match on it is centre to centre. A centre guide is dropped when edge guides on both sides of it pass through all of its boxes, since they already show the alignment. With `gaps` on, the gap rules are applied once more at the snapped position, and each one the box now meets exactly becomes a gap guide, extended over every further neighbour that repeats the same gap.

## Resizing

`resize` runs the same steps with three changes. Only the corners on the dragged edges are moving points, on the axis they are dragged along. The gap rules stretch instead of move: a gap continues only from the dragged side, and centring puts the dragged edge where its gap to the next box equals the gap on the fixed side. A candidate whose target lies past the fixed edge is dropped before choosing, and the offset moves the dragged edges alone.

## Where it comes from

The algorithm follows Excalidraw's `packages/excalidraw/snapping.ts`. Like-with-like roles, the nearest-cluster rule, hysteresis and dropping explained centre guides follow the redesign of the tikz-editor's port ([design/snapping-redesign.md](https://github.com/DominikPeters/tikz-editor/blob/master/design/snapping-redesign.md)), which takes the cluster rule and the redundant-centre rule from Excalidraw's open [PR #11316](https://github.com/excalidraw/excalidraw/pull/11316). Both projects are MIT licensed.

Gap snapping takes its neighbour rule from Graphite ([`spacing.rs`](https://github.com/GraphiteEditor/Graphite/blob/ebc49b40fc1d27bb4343c0f5138a2e8c922a1f34/libraries/snapping/src/spacing.rs#L151-L186), Apache-2.0): only the nearest two boxes on a side, which overlap the moving box across the axis. Excalidraw ([`getVisibleGaps`](https://github.com/excalidraw/excalidraw/blob/c2fe379867cca5c275efa78a443b20fdcf02af0d/packages/excalidraw/snapping.ts#L328-L380)) and tldraw ([`getVisibleGaps`](https://github.com/tldraw/tldraw/blob/16dc977d8c88f294a1769c60e9343817d15730c9/packages/editor/src/lib/editor/managers/SnapManager/BoundsSnaps.ts#L263-L300)) instead pair every two references that overlap across the axis, which lets a gap continue past a box standing between the pair, as the tikz-editor's redesign notes. Excalidraw's [second pass at zero distance](https://github.com/excalidraw/excalidraw/blob/c2fe379867cca5c275efa78a443b20fdcf02af0d/packages/excalidraw/snapping.ts#L762-L800), which keeps only exact snaps for drawing, is the model for the gap guides.

Merging overlapping references follows Graphite's earlier distribution snapper ([`merge_intersecting`](https://github.com/GraphiteEditor/Graphite/blob/0798f0f6d2dd8fc0f4441ba2882ddb9bc02d8a75/editor/src/messages/tool/common_functionality/snapping/distribution_snapper.rs#L108-L126)), and the stretch rules for resizing follow Graphite's current ones ([`spacing.rs`](https://github.com/GraphiteEditor/Graphite/blob/ebc49b40fc1d27bb4343c0f5138a2e8c922a1f34/libraries/snapping/src/spacing.rs#L296-L314)). Runs of equal gaps drawn as one guide follow tldraw ([`findAdjacentGaps`](https://github.com/tldraw/tldraw/blob/16dc977d8c88f294a1769c60e9343817d15730c9/packages/editor/src/lib/editor/managers/SnapManager/BoundsSnaps.ts#L114-L159)).

Not here yet: snapping to a grid.
