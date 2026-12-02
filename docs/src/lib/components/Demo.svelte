<!--
  A live example: a framed stage the demo renders into, with the source of
  the files that make it under it. The page passes its own demo as the
  children, and the highlighted source (from `import html from
  './file.ts?highlight'`) as `sources`.
-->
<script lang="ts" module>
  /** A file shown under the demo: its name and highlighted source. */
  export interface Source {
    readonly file: string;
    /** From `import html from '...?highlight'`. */
    readonly html: string;
  }
</script>

<script lang="ts">
  import type {Snippet} from 'svelte';

  interface Props {
    /** The files that make this demo, shown under it in order. */
    sources?: readonly Source[];
    /** The live demo. Empty until a page provides one. */
    children?: Snippet;
  }

  let {sources = [], children}: Props = $props();
</script>

<figure class="flex flex-col overflow-hidden rounded-md border border-edge">
  <div class="demo-stage bg-raised">
    {#if children}
      {@render children()}
    {:else}
      <p class="font-ui text-sm text-ink-dim">The live demo goes here.</p>
    {/if}
  </div>

  {#each sources as source (source.file)}
    <figcaption
      class="border-t border-edge px-4 py-1.5 font-mono text-xs text-ink-dim"
    >
      {source.file}
    </figcaption>
    <div class="demo-code">
      <!-- eslint-disable-next-line svelte/no-at-html-tags -- the example's own source, highlighted at build time -->
      {@html source.html}
    </div>
  {/each}
</figure>

<style>
  /* A fixed-height stage the demo fills; it keeps its size while the demo
     loads, so the page below does not move. */
  .demo-stage {
    display: grid;
    min-block-size: 20rem;
    place-items: center;
    padding: calc(var(--spacing) * 4);
  }

  /* The block sits flush in the frame, which draws the border. */
  .demo-code :global(.shiki) {
    border: 0;
    border-radius: 0;
  }
</style>
