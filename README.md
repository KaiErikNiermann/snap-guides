# snap-guides

[![npm](https://img.shields.io/npm/v/@appulsauce/snap-guides)](https://www.npmjs.com/package/@appulsauce/snap-guides) [![CI](https://github.com/KaiErikNiermann/snap-guides/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/KaiErikNiermann/snap-guides/actions/workflows/ci.yml) [![docs](https://img.shields.io/badge/docs-online-blue)](https://kaierikniermann.github.io/snap-guides/)

Alignment snapping with guide lines for node editors and canvases, as in Excalidraw, Figma or PowerPoint: drag a box near another and its edges or centre lock onto the other's, with a line showing what it lined up with.

The core works on plain boxes and has no framework or DOM dependency. Adapters for [Svelte Flow](https://svelteflow.dev), [React Flow](https://reactflow.dev) and [Vue Flow](https://vueflow.dev) feed it the dragged and resized nodes and draw the guides on the canvas.

![A Svelte Flow board of an order pipeline. The card "Reserve stock" is being dragged into the free slot of its column: it has snapped there, with magenta guides along its edges running through the cards above it and the cards beside it in its row, and tick marks showing it continues the column's spacing.](https://raw.githubusercontent.com/KaiErikNiermann/snap-guides/main/.github/assets/preview.png)

A [Svelte Flow](https://svelteflow.dev) board with `useNodeSnap`: "Reserve stock", mid-drag, has snapped into its column, lined up with the cards above and beside it and spaced like the column. `just readme-preview` takes this picture again.

## What it does

- Snaps the moving box's left, centre and right to other boxes' lefts, centres and rights, and the same for top, middle and bottom, within 8 screen pixels at any zoom.
- Any of these may meet any other, as in Excalidraw: one box's middle can line up with another's top. `roles: "same"` restricts it to edges with edges and centres with centres.
- When several boxes are in reach, it prefers the nearest group of them over a far box that is a hair closer on one axis.
- A snap holds until the pointer is 1.5 times the threshold away, and a new target takes over only when it is clearly nearer, so the box does not flicker between targets.
- Guides run across every box that shares the coordinate, with a cross on each aligned point; a centre guide that edge guides on both sides already explain is left out.
- Snaps to equal spacing too (`gaps`, on by default): a box repeats the gap between the two boxes nearest to it on one side, or sits midway between its nearest box on each side. Boxes that overlap or nest count as one, and a run of equal gaps is drawn whole.
- Snaps while resizing (`snapper.resize`, and `useNodeResizeSnap` for each adapter's `NodeResizer`): only the dragged edges move, to other boxes' edges and centres or to equal spacing, and never past the opposite edge.
- Rotated boxes (`angle`) snap by their corners as drawn, and `snapAngle` locks the angle of a box being rotated to 15° steps or to another box's angle. In the adapters, `angleOf` says how each node is turned, and `useNodeRotateSnap` snaps the angle under an app's own rotate handle.

The documentation is at https://kaierikniermann.github.io/snap-guides/, and also as plain text for language models: [llms.txt](https://kaierikniermann.github.io/snap-guides/llms.txt), an index of the pages, and [llms-full.txt](https://kaierikniermann.github.io/snap-guides/llms-full.txt), every page and the API reference in one file.

## Core

```ts
import { createSnapper } from "@appulsauce/snap-guides";

const snapper = createSnapper(); // one per gesture; it remembers the held snap

// on every pointer move, with the unsnapped position:
const { offset, guides } = snapper.snap(movingBox, otherBoxes, zoom);
moveTo(movingBox.x + offset.x, movingBox.y + offset.y);
draw(guides);

// when the gesture ends:
snapper.reset();

// resizing from the right edge, on every pointer move:
const { box } = snapper.resize(resizedBox, { x: "high" }, otherBoxes, zoom);
```

A box is `{ x, y, width, height, id? }` with `x`/`y` its top-left corner, in your world units. `zoom` is screen pixels per world unit. Pass an array as the first argument to move several boxes as one. `snapBoxes(moving, others, options)` is a one-off snap with no memory between calls, and `snapResize(box, handle, others, options)` the same for a resize. A resize handle names the dragged edge on each axis, `"low"` (left, top) or `"high"` (right, bottom): `{ x: "high", y: "high" }` is the bottom-right corner.

A guide is `{ axis, at, role, points, ids }`: for `axis: "x"` the vertical line `x = at`, for `"y"` the horizontal line `y = at`; `points` are sorted along it, so the first and last are its ends; `ids` are the reference boxes it passes through.

Options (distances in screen pixels): `threshold` (8), `centers` (true), `roles` (`"any"`), `clusterBreak` (200), `release` (1.5, a multiple of the threshold), `switchAdvantage` (2).

## Svelte Flow

```svelte
<script lang="ts">
  import { SvelteFlow } from "@xyflow/svelte";
  import { SnapGuides, useNodeSnap } from "@appulsauce/snap-guides/xyflow-svelte";

  // In a component inside <SvelteFlow> or a <SvelteFlowProvider>.
  const snap = useNodeSnap();
</script>

<SvelteFlow bind:nodes bind:edges onnodedrag={snap.onnodedrag} onnodedragstop={snap.onnodedragstop}>
  <SnapGuides guides={snap.guides} />
</SvelteFlow>
```

Holding Alt during a drag turns snapping off (`suspend` changes the key). `snapTo: (node) => boolean` limits which nodes are targets. Set `--snap-guide-color` on an ancestor to colour the guides. The adapter assumes the default node origin `[0, 0]`.

## React Flow

```ts
import { ReactFlow } from "@xyflow/react";
import { createElement } from "react";
import { SnapGuides, useNodeSnap } from "@appulsauce/snap-guides/xyflow-react";

// In a component inside <ReactFlow> or a <ReactFlowProvider>.
const snap = useNodeSnap();
createElement(ReactFlow, { nodes, onNodesChange, onNodeDrag: snap.onNodeDrag, onNodeDragStop: snap.onNodeDragStop }, createElement(SnapGuides, { guides: snap.guides, gaps: snap.gaps }));
```

For `@xyflow/react` 13 and React 19. `useNodeResizeSnap` returns `onResizeStart`, `onResize` and `onResizeEnd` for `<NodeResizer>`; they keep their identity between renders, which the resizer needs. `<SnapGuides>` draws in the flow's `ViewportPortal`, with no stylesheet to import. The options are the Svelte adapter's.

## Vue Flow

```ts
import { useNodeSnap, useNodeResizeSnap, SnapGuides } from "@appulsauce/snap-guides/vue-flow";

// In the setup of the component that renders <VueFlow>, or one inside it.
const drag = useNodeSnap(); // hooks into the flow's node drags itself
const resize = useNodeResizeSnap(); // @resize-start, @resize, @resize-end on <NodeResizer>
// In <VueFlow>'s default slot:
// <SnapGuides :guides="[...drag.guides.value, ...resize.guides.value]" :gaps="[...drag.gaps.value, ...resize.gaps.value]" />
```

For `@vue-flow/core` 1.48 and `@vue-flow/node-resizer` 1.5. `guides` and `gaps` are refs. `flowId` picks the flow when there is more than one. The options are otherwise the Svelte adapter's.

## Credits

The algorithm follows Excalidraw's `packages/excalidraw/snapping.ts`. The optional like-with-like roles, the nearest-cluster preference, hysteresis and dropping explained centre guides follow the tikz-editor's redesign of its port (`design/snapping-redesign.md` in [DominikPeters/tikz-editor](https://github.com/DominikPeters/tikz-editor)), which in turn takes the cluster rule from Excalidraw PR #11316. Both are MIT; see `LICENSE`.

## Development

`just check` runs lint, type-check, tests and the package build; the pre-push hook runs it too. `just --list` shows the rest.
