<!--
  The board in the README's preview: an order pipeline in Svelte Flow whose
  nodes snap with useNodeSnap. `scripts/readme-preview.ts` drags "Reserve
  stock" into the empty slot of its column and photographs the guides.
-->
<script lang="ts">
  import {SnapGuides, useNodeSnap} from '@appulsauce/snap-guides/xyflow-svelte';
  import {
    Background,
    BackgroundVariant,
    Position,
    SvelteFlow,
    type Edge,
    type Node,
  } from '@xyflow/svelte';

  import BoardNode from './BoardNode.svelte';

  const snap = useNodeSnap();
  const nodeTypes = {card: BoardNode};

  const W = 180;
  const H = 64;
  const card = (
    id: string,
    x: number,
    y: number,
    kind: string,
    title: string
  ): Node => ({
    id,
    type: 'card',
    position: {x, y},
    data: {kind, title},
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    class: 'board-card',
    width: W,
    height: H,
  });

  // Four columns 260 apart, rows 110 apart. "Reserve stock" starts out of
  // place; dragged into the third column's free row, it lines up with the
  // cards above it and beside it and continues their spacing.
  let nodes = $state.raw<Node[]>([
    card('checkout', 0, 110, 'trigger', 'Checkout'),
    card('validate', 260, 0, 'check', 'Validate order'),
    card('fraud', 260, 110, 'check', 'Fraud check'),
    card('coupon', 260, 220, 'action', 'Apply coupon'),
    card('charge', 520, 0, 'action', 'Charge card'),
    card('capture', 520, 110, 'action', 'Capture payment'),
    card('reserve', 600, 250, 'action', 'Reserve stock'),
    card('ship', 780, 55, 'action', 'Ship order'),
    card('receipt', 780, 220, 'notify', 'Email receipt'),
  ]);
  let edges = $state.raw<Edge[]>([
    {id: 'e1', source: 'checkout', target: 'validate'},
    {id: 'e2', source: 'checkout', target: 'fraud'},
    {id: 'e3', source: 'checkout', target: 'coupon'},
    {id: 'e4', source: 'validate', target: 'charge'},
    {id: 'e5', source: 'fraud', target: 'capture'},
    {id: 'e6', source: 'coupon', target: 'reserve'},
    {id: 'e7', source: 'charge', target: 'ship'},
    {id: 'e8', source: 'capture', target: 'ship'},
    {id: 'e9', source: 'reserve', target: 'receipt'},
  ]);
</script>

<SvelteFlow
  bind:nodes
  bind:edges
  {nodeTypes}
  initialViewport={{x: 48, y: 40, zoom: 1}}
  onnodedrag={snap.onnodedrag}
  onnodedragstop={snap.onnodedragstop}
>
  <Background variant={BackgroundVariant.Dots} />
  <SnapGuides guides={snap.guides} gaps={snap.gaps} />
</SvelteFlow>

<style>
  :global(.svelte-flow__node.board-card) {
    border: var(--hairline);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }
</style>
