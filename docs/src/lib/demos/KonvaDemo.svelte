<!--
  The Konva example (examples/konva/konva.ts) on a canvas that fills the demo
  frame. Konva draws on a canvas and cannot read CSS, so the site's colour
  tokens are resolved to values here.
-->
<script lang="ts">
  import {mountKonva} from '../../../../examples/konva/konva.ts';
  import type {Attachment} from 'svelte/attachments';

  /** Box positions and sizes as fractions of the canvas width and height. */
  const LAYOUT = [
    {id: 'a', x: 0.05, y: 0.08, w: 0.24, h: 0.22},
    {id: 'b', x: 0.38, y: 0.16, w: 0.17, h: 0.3},
    {id: 'c', x: 0.66, y: 0.06, w: 0.27, h: 0.17},
    {id: 'd', x: 0.12, y: 0.58, w: 0.2, h: 0.15},
    {id: 'e', x: 0.52, y: 0.64, w: 0.3, h: 0.24},
  ] as const;

  /** The computed value of a colour token, as canvas understands it. */
  const resolve = (el: HTMLElement, token: string): string => {
    const probe = document.createElement('span');
    probe.style.color = `var(${token})`;
    el.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  };

  const build = (canvas: HTMLDivElement): (() => void) => {
    const {clientWidth: w, clientHeight: h} = canvas;
    return mountKonva(canvas, {
      boxes: LAYOUT.map((b) => ({
        id: b.id,
        x: Math.round(b.x * w),
        y: Math.round(b.y * h),
        width: Math.round(b.w * w),
        height: Math.round(b.h * h),
      })),
      colors: {
        fill: resolve(canvas, '--color-surface'),
        stroke: resolve(canvas, '--color-ink-dim'),
        text: resolve(canvas, '--color-ink-dim'),
        guide: resolve(canvas, '--color-guide'),
      },
      fontFamily: getComputedStyle(canvas).fontFamily,
    });
  };

  // The tokens switch on the root's data-theme, so the stage is rebuilt when
  // that attribute changes, after the new colours apply.
  const mount: Attachment<HTMLDivElement> = (canvas) => {
    let destroy = build(canvas);
    const observer = new MutationObserver(() => {
      destroy();
      destroy = build(canvas);
    });
    observer.observe(document.documentElement, {
      attributeFilter: ['data-theme'],
    });
    return () => {
      observer.disconnect();
      destroy();
    };
  };
</script>

<div class="canvas" {@attach mount}></div>

<style>
  .canvas {
    align-self: stretch;
    justify-self: stretch;
    block-size: var(--demo-canvas-height);
    overflow: hidden;
    font-family: var(--font-ui);
  }
</style>
