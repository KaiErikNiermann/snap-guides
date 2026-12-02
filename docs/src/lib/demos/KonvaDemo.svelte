<!--
  The Konva example (examples/konva/konva.ts) on a canvas that fills the demo
  frame. Konva draws on a canvas and cannot read CSS, so the site's colour
  tokens are resolved to values here.
-->
<script lang="ts">
  import {mountKonva} from '../../../../examples/konva/konva.ts';
  import type {Attachment} from 'svelte/attachments';

  import {demoBoxes} from './layout.ts';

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
      boxes: demoBoxes(w, h),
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
