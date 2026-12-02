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

## 4. Choose

If any candidate is already aligned, within a millionth of a screen pixel, the axis does not move: one of those is the target. Otherwise the candidates are sorted by distance and cut at the first gap wider than `clusterBreak`, which keeps the nearest group of boxes. Among those, the smallest offset wins; equal offsets fall back to distance, then to the reference point's x and y, so the winner never depends on the order the references came in.

## 5. Hold

The snapper remembers its target per axis. On the next call, the held target is kept if a reference point of its role is still on its line, the offset to it is within `release` thresholds, and the newly chosen candidate's offset is not smaller by more than `switchAdvantage`. Otherwise the new candidate takes over, or, with none in reach, the axis is let go. `reset()` forgets everything.

## 6. Guides

With the offset applied, every pair of a moving point and a reference point that now share a coordinate, within the tolerance, is an alignment. The nearest cluster of those alignments decides which reference boxes take part, and every aligned point of those boxes goes on a guide, so a guide spans the boxes whole rather than stopping at the nearest corners. There is one guide per line, its points sorted along it, and it counts as a centre guide only if every match on it is centre to centre. A centre guide is dropped when edge guides on both sides of it pass through all of its boxes, since they already show the alignment.

## Where it comes from

The algorithm follows Excalidraw's `packages/excalidraw/snapping.ts`. Like-with-like roles, the nearest-cluster rule, hysteresis and dropping explained centre guides follow the redesign of the tikz-editor's port ([design/snapping-redesign.md](https://github.com/DominikPeters/tikz-editor/blob/master/design/snapping-redesign.md)), which takes the cluster rule and the redundant-centre rule from Excalidraw's open [PR #11316](https://github.com/excalidraw/excalidraw/pull/11316). Both projects are MIT licensed.

Not here yet: Excalidraw's gap snapping (equal spacing between boxes), and snapping to a grid.
