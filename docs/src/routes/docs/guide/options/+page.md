---
title: Options
description: Tuning the threshold, centres, roles, cluster, release and switch advantage.
---

# Options

`createSnapper(options)`, `snapBoxes(moving, others, options)` and the Svelte Flow adapter's `useNodeSnap(options)` all take the same options. Distances are in screen pixels.

| option            | default | what it does                                                                                                      |
| ----------------- | ------- | ----------------------------------------------------------------------------------------------------------------- |
| `threshold`       | `8`     | How close a point must come to snap.                                                                              |
| `centers`         | `true`  | Snap and draw centres as well as edges.                                                                           |
| `roles`           | `'any'` | `'any'` lets a centre meet an edge; `'same'` matches edges only with edges and centres only with centres.         |
| `clusterBreak`    | `200`   | Among targets in reach, keep the nearest group: cut where the distance to the next one jumps by more than this.   |
| `release`         | `1.5`   | A held snap is let go only past this many thresholds.                                                             |
| `switchAdvantage` | `2`     | A new target replaces a held one only when its offset is smaller by more than this.                               |
| `gaps`            | `true`  | Snap to equal spacing too: repeat the gap between the two nearest boxes on a side, or centre between two neighbours. |

## threshold

8 is Excalidraw's value. Larger values make snapping easier to hit and harder to avoid; users can always hold <kbd>Alt</kbd> in the [Svelte Flow adapter](/docs/guide/svelte-flow) or the [Plain DOM example](/examples/plain-dom) to drag freely.

## roles

`'any'` gives more alignments, including ones that are easy to miss, such as a small box centred on a large box's edge. `'same'` gives fewer, each of them obvious. Both draw a centre guide dashed only when centres met centres.

## clusterBreak

Without it, a box 900 pixels away that happens to be one pixel closer on x wins over the box right next to the one being dragged. `Infinity` turns the filter off, so the smallest offset in reach wins, as in Excalidraw today; its open [PR #11316](https://github.com/excalidraw/excalidraw/pull/11316) proposes preferring nearby references in the same way.

## release and switchAdvantage

Together they stop a box flickering between targets. With `release: 1` a held snap is let go as soon as it is out of reach. It is still kept while it is in reach even if the nearest-cluster rule would now pick something else, and a new target still needs `switchAdvantage` to take over: set `switchAdvantage: 0` as well for snapping with no memory between moves, or use `snapBoxes`.

## gaps

With `gaps: true` a box also snaps so that it repeats the gap between the two boxes nearest to it on one side, or sits midway between its nearest box on each side. Only boxes beside the moving one count, those that overlap it across the axis, and only the nearest two on a side, so a box does not pick up the spacing of a pair far away or of a pair with another box between them. References that overlap or nest count as one box. A gap snap uses the same `threshold`, `release` and `switchAdvantage` as alignment, and when the two move a box equally far, alignment wins. `false` turns it off, and `gaps` in the result is then always empty.
