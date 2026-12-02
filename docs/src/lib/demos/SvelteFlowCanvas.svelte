<!--
  A Svelte Flow canvas whose nodes snap to each other. It must sit inside a
  <SvelteFlowProvider> (or be a child of <SvelteFlow>), where useNodeSnap can
  reach the flow's store.
-->
<script lang="ts">
  import {SnapGuides, useNodeSnap} from '@appulsauce/snap-guides/xyflow-svelte';
  import {
    Background,
    Position,
    SvelteFlow,
    type Edge,
    type Node,
  } from '@xyflow/svelte';

  import {theme} from '#lib/theme.svelte.ts';

  // Left to right: inputs on the left of each node, outputs on the right.
  const sides = {sourcePosition: Position.Right, targetPosition: Position.Left};

  let nodes = $state.raw<Node[]>([
    {id: 'source', position: {x: 0, y: 40}, data: {label: 'Source'}, ...sides},
    {id: 'parse', position: {x: 230, y: 0}, data: {label: 'Parse'}, ...sides},
    {id: 'check', position: {x: 250, y: 150}, data: {label: 'Check'}, ...sides},
    {id: 'emit', position: {x: 470, y: 70}, data: {label: 'Emit'}, ...sides},
    {
      id: 'report',
      position: {x: 90, y: 230},
      data: {label: 'Report'},
      ...sides,
    },
  ]);
  let edges = $state.raw<Edge[]>([
    {id: 'source-parse', source: 'source', target: 'parse'},
    {id: 'parse-check', source: 'parse', target: 'check'},
    {id: 'check-emit', source: 'check', target: 'emit'},
    {id: 'check-report', source: 'check', target: 'report'},
  ]);

  const snap = useNodeSnap();
</script>

<SvelteFlow
  bind:nodes
  bind:edges
  fitView
  forceColorMode={theme.dark ? 'dark' : 'light'}
  onnodedrag={snap.onnodedrag}
  onnodedragstop={snap.onnodedragstop}
>
  <Background />
  <SnapGuides guides={snap.guides} gaps={snap.gaps} />
</SvelteFlow>
