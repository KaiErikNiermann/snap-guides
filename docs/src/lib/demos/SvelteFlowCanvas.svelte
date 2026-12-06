<!--
  A Svelte Flow canvas whose nodes snap to each other. It must sit inside a
  <SvelteFlowProvider> (or be a child of <SvelteFlow>), where useNodeSnap can
  reach the flow's store.
-->
<script lang="ts">
  import {
    SnapGuides,
    useNodeResizeSnap,
    useNodeRotateSnap,
    useNodeSnap,
  } from '@appulsauce/snap-guides/xyflow-svelte';
  import {
    Background,
    Position,
    SvelteFlow,
    type Edge,
    type Node,
  } from '@xyflow/svelte';

  import ResizableNode from './ResizableNode.svelte';
  import {theme} from '#lib/theme.svelte.ts';

  // Svelte Flow keeps no rotation: each node's angle is in its data, in
  // radians, and every hook reads it from there.
  const angleOf = (node: Node): number | undefined =>
    typeof node.data['angle'] === 'number' ? node.data['angle'] : undefined;
  const snap = useNodeSnap({angleOf});
  const resize = useNodeResizeSnap({angleOf});
  const rotate = useNodeRotateSnap({angleOf});
  const nodeTypes = {resizable: ResizableNode};

  // Left to right: inputs on the left of each node, outputs on the right.
  const sides = {sourcePosition: Position.Right, targetPosition: Position.Left};

  let nodes = $state.raw<Node[]>([
    {
      id: 'source',
      type: 'resizable',
      position: {x: 0, y: 40},
      data: {label: 'Source', resize, rotate},
      ...sides,
      width: 110,
      height: 40,
    },
    {
      id: 'parse',
      type: 'resizable',
      position: {x: 230, y: 0},
      data: {label: 'Parse', resize, rotate},
      ...sides,
      width: 110,
      height: 40,
    },
    {
      id: 'check',
      type: 'resizable',
      position: {x: 250, y: 150},
      data: {label: 'Check', resize, rotate, angle: Math.PI / 12},
      ...sides,
      width: 110,
      height: 40,
    },
    {
      id: 'emit',
      type: 'resizable',
      position: {x: 470, y: 70},
      data: {label: 'Emit', resize, rotate},
      ...sides,
      width: 110,
      height: 40,
    },
    {
      id: 'report',
      type: 'resizable',
      position: {x: 90, y: 230},
      data: {label: 'Report', resize, rotate},
      ...sides,
      width: 110,
      height: 40,
    },
  ]);
  let edges = $state.raw<Edge[]>([
    {id: 'source-parse', source: 'source', target: 'parse'},
    {id: 'parse-check', source: 'parse', target: 'check'},
    {id: 'check-emit', source: 'check', target: 'emit'},
    {id: 'check-report', source: 'check', target: 'report'},
  ]);
</script>

<SvelteFlow
  bind:nodes
  bind:edges
  fitView
  {nodeTypes}
  forceColorMode={theme.dark ? 'dark' : 'light'}
  onnodedrag={snap.onnodedrag}
  onnodedragstop={snap.onnodedragstop}
>
  <Background />
  <SnapGuides
    guides={[...snap.guides, ...resize.guides]}
    gaps={[...snap.gaps, ...resize.gaps]}
  />
</SvelteFlow>
