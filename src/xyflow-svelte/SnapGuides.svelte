<!--
  Draws the guides from `useNodeSnap` on the Svelte Flow canvas, in flow
  coordinates (a ViewportPortal), so they pan and zoom with the nodes. Lines
  stay one screen pixel wide at any zoom; each aligned point gets a small cross,
  as in Excalidraw; centre guides are dashed. Equal gaps (`gaps`) are drawn as
  lines with a tick across each end.

  Colour: set `--snap-guide-color` on any ancestor (default a magenta that reads
  on light and dark canvases).
-->
<script lang="ts">
  import { useSvelteFlowStore, ViewportPortal } from "@xyflow/svelte";
  import { guideMarks, type GapGuide, type Guide } from "../core/index.js";

  interface Props {
    guides: readonly Guide[];
    gaps?: readonly GapGuide[];
  }
  const { guides, gaps = [] }: Props = $props();
  // Derived, so it follows the store a <SvelteFlowProvider> swaps in (see node-snap.svelte.ts).
  const store = $derived(useSvelteFlowStore());
  const zoom = $derived(store.viewport.zoom);
</script>

<ViewportPortal target="front">
  <svg class="snap-guides" aria-hidden="true">
    {#each guideMarks(guides, gaps, zoom) as mark (mark.key)}
      {#if mark.kind === "line"}
        <line x1={mark.from.x} y1={mark.from.y} x2={mark.to.x} y2={mark.to.y} stroke-dasharray={mark.dash?.join(" ")} />
      {:else}
        <path d={mark.d} />
      {/if}
    {/each}
  </svg>
</ViewportPortal>

<style>
  .snap-guides {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    inline-size: 1px;
    block-size: 1px;
    overflow: visible;
    pointer-events: none;
    fill: none;
    stroke: var(--snap-guide-color, #e0447c);
    stroke-width: 1px;
  }

  .snap-guides :is(line, path) {
    vector-effect: non-scaling-stroke;
  }
</style>
