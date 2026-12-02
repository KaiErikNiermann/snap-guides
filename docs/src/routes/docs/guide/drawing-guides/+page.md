---
title: Drawing guides
description: Rendering the guides yourself, in any renderer.
---

# Drawing guides

`snap` returns guides as data; drawing them is up to the renderer. The core exports the geometry the Svelte Flow adapter and the plain DOM example both use, so every renderer draws the same marks: a line between a guide's outermost points, a small cross on each aligned point, and dashes on centre guides. Equal gaps come back separately, in `gaps`, and are drawn as a line across each gap with a short tick at either end.

| export          | gives                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------ |
| `guideEnds(g)`  | the line's two ends, its first and last points, or `null` for a guide with no points       |
| `crossPath(p, half)` | SVG path data for a cross on `p` whose arms reach `half` along each axis              |
| `guideDash(g, zoom)` | the `stroke-dasharray` for a centre guide at `zoom`, or `undefined` for an edge guide |
| `guideDashArray(g, zoom)` | the same as lengths, for a canvas `setLineDash` or Konva's `dash` |
| `guideKey(g)`   | a key unique within one frame's guides, for keyed lists                                    |
| `gapPath(gap, half)` | SVG path data for a gap guide: each gap as a line, with a tick reaching `half` either side of its ends |
| `gapKey(gap)`   | a key unique within one frame's gaps, for keyed lists                                      |
| `GUIDE_MARKS`   | the sizes in screen pixels: `cross: 3` (half the cross), `dash: [4, 3]`, `tick: 4` (half a gap's end tick) |

## In SVG

Draw into an SVG laid over the canvas in the same coordinates as the boxes. With the canvas zoomed, divide screen sizes by the zoom so marks keep their size on screen, and give lines `vector-effect: non-scaling-stroke`:

```ts
import {crossPath, GUIDE_MARKS, guideDash, guideEnds, type Guide} from '@appulsauce/snap-guides';

function marks(guides: readonly Guide[], zoom: number): string {
  return guides
    .map((g) => {
      const ends = guideEnds(g);
      const dash = guideDash(g, zoom);
      const line = ends
        ? `<line x1="${ends[0].x}" y1="${ends[0].y}" x2="${ends[1].x}" y2="${ends[1].y}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`
        : '';
      const crosses = g.points.map((p) => `<path d="${crossPath(p, GUIDE_MARKS.cross / zoom)}"/>`);
      return line + crosses.join('');
    })
    .join('');
}
```

Gaps are one path each: `<path d="${gapPath(gap, GUIDE_MARKS.tick / zoom)}"/>`. The [plain DOM example](/examples/plain-dom) builds the same elements with `createElementNS` rather than a string.

## On a canvas

With the 2D context, draw in world coordinates under the canvas's transform: `new Path2D(crossPath(p, GUIDE_MARKS.cross / zoom))` for the crosses, and `ctx.setLineDash([...(guideDashArray(g, zoom) ?? [])])` before stroking a line, with `ctx.lineWidth = 1 / zoom`. A gap guide is `new Path2D(gapPath(gap, GUIDE_MARKS.tick / zoom))`, stroked solid.

## Clear them

Guides and gaps describe one moment of a drag. Clear them when the drag ends, when snapping is suspended (Alt held), and when anything else moves the box, such as a keyboard nudge, or they will show an alignment that is no longer there.
