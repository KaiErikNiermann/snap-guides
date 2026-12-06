<!--
  The Svelte Flow example on a canvas that fills the demo frame. The provider
  lets SvelteFlowCanvas call useNodeSnap in the same component that renders
  <SvelteFlow>.
-->
<script lang="ts">
  import '@xyflow/svelte/dist/style.css';
  import './flow-node.css';
  import {SvelteFlowProvider} from '@xyflow/svelte';

  import SvelteFlowCanvas from './SvelteFlowCanvas.svelte';
</script>

<div class="canvas">
  <SvelteFlowProvider>
    <SvelteFlowCanvas />
  </SvelteFlowProvider>
</div>

<style>
  .canvas {
    align-self: stretch;
    justify-self: stretch;
    block-size: var(--demo-canvas-height);
    --snap-guide-color: var(--color-guide);
  }

  /* xyflow sets its attribution at 10px, under the site's 12px floor. */
  .canvas :global(.svelte-flow__attribution) {
    font-size: var(--text-xs);
  }
</style>
