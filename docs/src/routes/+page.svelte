<script lang="ts">
  import {resolve} from '$app/paths';

  import Demo from '#lib/components/Demo.svelte';
  import PlainDomDemo from '#lib/demos/PlainDomDemo.svelte';
  import Icon from '#lib/components/Icon.svelte';
</script>

<section class="flex flex-col gap-6 pt-6">
  <h1 class="font-ui text-2xl font-semibold tracking-tight">
    Alignment snapping with guide lines
  </h1>
  <p class="max-w-(--measure) text-lg text-ink-dim">
    <code class="font-mono text-ink">@appulsauce/snap-guides</code> snaps boxes to
    each other as they are dragged and reports the guide lines to draw. The core works
    on plain boxes with no framework or DOM, and an adapter covers Svelte Flow.
  </p>
  <div class="flex flex-wrap gap-3">
    <a
      href={resolve('/docs/quickstart')}
      class="flex h-9 items-center gap-2 rounded-md bg-accent px-4 font-ui text-sm font-medium text-on-accent no-underline hover:opacity-90"
    >
      Quickstart <Icon name="arrow-right" size={14} />
    </a>
    <a
      href={resolve('/docs/installation')}
      class="flex h-9 items-center gap-2 rounded-md border border-edge px-4 font-ui text-sm font-medium text-ink no-underline hover:border-accent"
    >
      Installation
    </a>
  </div>
</section>

<div class="flex flex-col gap-2">
  <Demo>
    <PlainDomDemo />
  </Demo>
  <p class="text-sm text-ink-dim">
    Drag a box near another to see it snap. Hold <kbd>Alt</kbd> to drag freely, or
    focus a box and use the arrow keys.
  </p>
</div>
