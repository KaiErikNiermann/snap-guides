<!--
  The README preview board at the size it is photographed: the provider lets
  BoardCanvas call useNodeSnap where it renders <SvelteFlow>.
-->
<script lang="ts">
  import '@xyflow/svelte/dist/style.css';
  import {SvelteFlowProvider} from '@xyflow/svelte';

  import BoardCanvas from './BoardCanvas.svelte';
</script>

<div class="board" data-testid="readme-preview">
  <SvelteFlowProvider>
    <BoardCanvas />
  </SvelteFlowProvider>
</div>

<style>
  .board {
    /* The scene once snapped (960 by 284 flow units at zoom 1), with a
       margin round it. */
    inline-size: 66rem;
    block-size: 23rem;
    --snap-guide-color: var(--color-guide);
  }

  /* xyflow sets its attribution at 10px, under the site's 12px floor. */
  .board :global(.svelte-flow__attribution) {
    font-size: var(--text-xs);
  }
</style>
