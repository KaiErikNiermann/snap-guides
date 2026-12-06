<!--
  The Vue Flow example on a canvas that fills the demo frame. The docs site is
  Svelte, so the Vue app is mounted into a plain element and unmounted when
  this component goes. Vue is loaded on the client only, when the demo mounts.
-->
<script lang="ts">
  import '@vue-flow/core/dist/style.css';
  import '@vue-flow/node-resizer/dist/style.css';

  let host = $state<HTMLElement>();

  $effect(() => {
    const element = host;
    if (!element) return;
    let stop: (() => void) | undefined;
    let isGone = false;
    void (async () => {
      const [{createApp}, {VueFlowCanvas}] = await Promise.all([
        import('vue'),
        import('./VueFlowCanvas.ts'),
      ]);
      if (isGone) return;
      const app = createApp(VueFlowCanvas);
      app.mount(element);
      stop = () => app.unmount();
    })();
    return () => {
      isGone = true;
      stop?.();
    };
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

  .canvas :global(.vue-flow__node-resizable) {
    border: var(--hairline);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-ink);
    font-family: var(--font-ui);
    font-size: var(--text-sm);
  }

  .canvas :global(.vue-flow__node-resizable.selected) {
    border-color: var(--color-accent);
  }

  .canvas :global(.vue-flow__node-resizable .label) {
    display: grid;
    place-items: center;
    block-size: 100%;
  }

  .canvas :global(.vue-flow__edge-path) {
    stroke: var(--color-ink-dim);
  }

  .canvas :global(.vue-flow__handle) {
    border: var(--hairline);
    background: var(--color-raised);
  }

  .canvas :global(.vue-flow__resize-control.handle) {
    border-color: var(--color-surface);
    background-color: var(--color-accent);
  }

  .canvas :global(.vue-flow__resize-control.line) {
    border-color: var(--color-accent);
  }

  .canvas :global(.vue-flow__attribution) {
    font-size: var(--text-xs);
  }
</style>
