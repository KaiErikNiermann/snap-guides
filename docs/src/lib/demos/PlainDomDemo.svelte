<!--
  The plain DOM example (examples/plain-dom/plain-dom.ts) on a canvas that
  fills the demo frame. The boxes are laid out as fractions of the canvas, so
  they fit at any width; the example itself owns dragging and guides.
-->
<script lang="ts">
  import {mountPlainDom} from '../../../../examples/plain-dom/plain-dom.ts';
  import type {Attachment} from 'svelte/attachments';

  import {demoBoxes} from './layout.ts';

  const mount: Attachment<HTMLElement> = (canvas) => {
    const {clientWidth: w, clientHeight: h} = canvas;
    const boxes = demoBoxes(w, h);
    return mountPlainDom(canvas, {boxes});
  };
</script>

<div class="canvas" {@attach mount}></div>

<style>
  .canvas {
    position: relative;
    align-self: stretch;
    justify-self: stretch;
    block-size: var(--demo-canvas-height);
    overflow: hidden;
  }

  .canvas :global(.snap-demo-box) {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    display: grid;
    place-items: center;
    border: var(--hairline);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-ink-dim);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
    cursor: grab;
    touch-action: none;
    user-select: none;
  }

  .canvas :global(.snap-demo-box:focus-visible) {
    outline: var(--focus-ring);
  }

  .canvas :global(.snap-demo-box[data-dragging]) {
    border-color: var(--color-accent);
    cursor: grabbing;
  }

  .canvas :global(.snap-demo-guides) {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    overflow: visible;
    pointer-events: none;
    fill: none;
    stroke: var(--color-guide);
    stroke-width: 1px;
  }
</style>
