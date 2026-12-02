<!--
  The plain DOM example (examples/plain-dom/plain-dom.ts) on a canvas that
  fills the demo frame. The boxes are laid out as fractions of the canvas, so
  they fit at any width; the example itself owns dragging and guides.
-->
<script lang="ts">
  import {mountPlainDom} from '../../../../examples/plain-dom/plain-dom.ts';
  import type {Attachment} from 'svelte/attachments';

  /** Box positions and sizes as fractions of the canvas width and height. */
  const LAYOUT = [
    {id: 'a', x: 0.05, y: 0.08, w: 0.24, h: 0.22},
    {id: 'b', x: 0.38, y: 0.16, w: 0.17, h: 0.3},
    {id: 'c', x: 0.66, y: 0.06, w: 0.27, h: 0.17},
    {id: 'd', x: 0.12, y: 0.58, w: 0.2, h: 0.15},
    {id: 'e', x: 0.52, y: 0.64, w: 0.3, h: 0.24},
  ] as const;

  const mount: Attachment<HTMLElement> = (canvas) => {
    const {clientWidth: w, clientHeight: h} = canvas;
    const boxes = LAYOUT.map((b) => ({
      id: b.id,
      x: Math.round(b.x * w),
      y: Math.round(b.y * h),
      width: Math.round(b.w * w),
      height: Math.round(b.h * h),
    }));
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
