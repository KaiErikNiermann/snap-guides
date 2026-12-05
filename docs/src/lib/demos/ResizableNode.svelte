<!--
  A Svelte Flow node with resize handles, for the demo: the resize handlers
  come from useNodeResizeSnap and are passed down through the node's data.
-->
<script lang="ts">
  import {Handle, NodeResizer, Position, type NodeProps} from '@xyflow/svelte';
  import type {NodeResizeSnap} from '@appulsauce/snap-guides/xyflow-svelte';

  const {data, selected}: NodeProps = $props();
  const resize = $derived(data.resize as NodeResizeSnap);
</script>

<NodeResizer
  isVisible={selected}
  minWidth={60}
  minHeight={30}
  onResizeStart={resize.onresizestart}
  onResize={resize.onresize}
  onResizeEnd={resize.onresizeend}
/>
<Handle type="target" position={Position.Left} />
<div class="label">{data.label}</div>
<Handle type="source" position={Position.Right} />

<style>
  .label {
    display: grid;
    place-items: center;
    block-size: 100%;
  }
</style>
