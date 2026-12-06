<!--
  A Svelte Flow node for the demo, with resize handles and a rotate knob.
  The resize and rotate snapping come from useNodeResizeSnap and
  useNodeRotateSnap, passed down through the node's data. The node's angle
  is kept in `data.angle` (radians) and drawn by turning the card inside the
  upright node element; a turned node has no resizer, since its resize is not
  snapped.
-->
<script lang="ts">
  import {
    Handle,
    NodeResizer,
    Position,
    useSvelteFlow,
    type NodeProps,
  } from '@xyflow/svelte';
  import type {
    NodeResizeSnap,
    NodeRotateSnap,
  } from '@appulsauce/snap-guides/xyflow-svelte';

  import {startRotate} from './rotate-handle.ts';

  const {id, data, selected}: NodeProps = $props();
  const resize = $derived(data.resize as NodeResizeSnap);
  const rotate = $derived(data.rotate as NodeRotateSnap);
  const angle = $derived(Number(data.angle ?? 0));
  const isMatched = $derived(
    rotate.target.kind === 'references' && rotate.target.ids.includes(id)
  );
  const {updateNodeData} = useSvelteFlow();

  let card = $state<HTMLElement>();

  const onknobdown = (e: PointerEvent): void => {
    if (!card) return;
    startRotate(e, {
      element: card,
      angle,
      onTurn: (raw, event) => {
        updateNodeData(id, {angle: rotate.snap(event, id, raw)});
      },
      onEnd: () => rotate.end(),
    });
  };
</script>

<div
  class="flow-card"
  data-selected={selected}
  data-matched={isMatched}
  style:--card-angle="{angle}rad"
  bind:this={card}
>
  {data.label}
  {#if selected}
    <button
      type="button"
      class="flow-knob nodrag"
      aria-label="Rotate {data.label}"
      onpointerdown={onknobdown}
    ></button>
  {/if}
</div>
<!-- After the card, so the resizer's hit areas are not under it; the
     connection handles last, so they stay above the resizer. -->
<NodeResizer
  isVisible={selected && angle === 0}
  minWidth={60}
  minHeight={30}
  onResizeStart={resize.onresizestart}
  onResize={resize.onresize}
  onResizeEnd={resize.onresizeend}
/>
<Handle type="target" position={Position.Left} />
<Handle type="source" position={Position.Right} />
