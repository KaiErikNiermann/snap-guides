<!--
  A card on the README preview board: what kind of step it is, and its name.
-->
<script lang="ts">
  import {Handle, Position, type NodeProps} from '@xyflow/svelte';

  const {data}: NodeProps = $props();
</script>

<Handle type="target" position={Position.Left} />
<div class="card" data-kind={data.kind}>
  <span class="kind">{data.kind}</span>
  <span class="title">{data.title}</span>
</div>
<Handle type="source" position={Position.Right} />

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    justify-content: center;
    block-size: 100%;
    padding-inline: var(--space-3);
    font-family: var(--font-ui);
  }

  .kind {
    display: flex;
    gap: var(--space-1);
    align-items: center;
    color: var(--color-ink-dim);
    font-size: var(--text-xs);
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .kind::before {
    content: '';
    inline-size: var(--space-2);
    block-size: var(--space-2);
    border-radius: 50%;
    background: var(--_dot);
  }

  .card {
    --_dot: var(--color-ink-dim);
  }

  .card[data-kind='trigger'] {
    --_dot: var(--color-accent);
  }

  .card[data-kind='check'] {
    --_dot: var(--color-warn);
  }

  .title {
    color: var(--color-ink);
    font-size: var(--text-sm);
    font-weight: 600;
  }
</style>
