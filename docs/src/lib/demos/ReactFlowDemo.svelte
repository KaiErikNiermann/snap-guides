<!--
  The React Flow example on a canvas that fills the demo frame. The canvas is
  a React tree, mounted into this element with its own root and unmounted with
  the component; the theme is passed down as a prop whenever it changes.
-->
<script lang="ts">
  import '@xyflow/react/dist/style.css';
  import {createElement} from 'react';
  import {createRoot, type Root} from 'react-dom/client';

  import {ReactFlowCanvas} from './ReactFlowCanvas.ts';
  import {theme} from '#lib/theme.svelte.ts';

  let host = $state<HTMLDivElement>();
  let root = $state.raw<Root>();

  $effect(() => {
    if (!host) return;
    const mounted = createRoot(host);
    root = mounted;
    return () => {
      root = undefined;
      mounted.unmount();
    };
  });

  $effect(() => {
    root?.render(createElement(ReactFlowCanvas, {dark: theme.dark}));
  });
</script>

<div class="canvas" bind:this={host}></div>

<style>
  .canvas {
    align-self: stretch;
    justify-self: stretch;
    block-size: var(--demo-canvas-height);
    --snap-guide-color: var(--color-guide);
  }

  /* xyflow sets its attribution at 10px, under the site's 12px floor. */
  .canvas :global(.react-flow__attribution) {
    font-size: var(--text-xs);
  }

  :global(.react-flow__node.box) {
    background: var(--xy-node-background-color-default);
    border: 1px solid var(--xy-node-border-default);
    border-radius: 3px;
    font-size: 12px;
  }

  :global(.react-flow__node.box .label) {
    display: grid;
    place-items: center;
    block-size: 100%;
  }
</style>
