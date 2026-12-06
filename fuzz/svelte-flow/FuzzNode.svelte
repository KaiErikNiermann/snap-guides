<!--
  A fuzzed node: resize handles while selected and upright, and a rotate knob
  that is always shown (so the spec need not select first). The card says
  whether it is being resized or turned, and whether the rotation matched it.
-->
<script lang="ts">
  import { NodeResizer, useSvelteFlow, type NodeProps } from "@xyflow/svelte";
  import type { NodeResizeSnap, NodeRotateSnap } from "../../src/xyflow-svelte/index.js";
  import { startRotate } from "../../docs/src/lib/demos/rotate-handle.ts";

  const { id, data, selected }: NodeProps = $props();
  const resize = $derived(data["resize"] as NodeResizeSnap);
  const rotate = $derived(data["rotate"] as NodeRotateSnap);
  const angle = $derived(Number(data["angle"] ?? 0));
  const { getNode, updateNodeData } = useSvelteFlow();

  let card = $state<HTMLElement>();
  const active = $state({ resizing: false, turning: false });

  const onknobdown = (e: PointerEvent): void => {
    if (!card) return;
    active.turning = true;
    // What this turn's previous move snapped to, for the spec's hold check.
    let held: { angle: number; target: unknown } | null = null;
    startRotate(e, {
      element: card,
      angle,
      onTurn: (raw, event) => {
        const snapped = rotate.snap(event, id, raw);
        updateNodeData(id, { angle: snapped });
        // The spec checks each snap after the fact, since a turn is one action.
        const refs = rotate.target.kind === "references" ? Object.fromEntries(rotate.target.ids.map((other) => [other, getNode(other)?.data["angle"] ?? 0])) : {};
        document.body.dataset["lastTurn"] = JSON.stringify({ id, raw, angle: snapped, target: rotate.target, shift: event.shiftKey, alt: event.altKey, refs, held });
        held = event.altKey ? null : { angle: snapped, target: rotate.target };
      },
      onEnd: () => {
        active.turning = false;
        rotate.end();
      },
    });
  };
</script>

<NodeResizer
  isVisible={selected && angle === 0}
  minWidth={60}
  minHeight={30}
  onResizeStart={(event, params) => {
    active.resizing = true;
    resize.onresizestart(event, params);
  }}
  onResize={resize.onresize}
  onResizeEnd={(event, params) => {
    resize.onresizeend(event, params);
    active.resizing = false;
  }}
/>
<div class="fuzz-card" data-id={id} data-resizing={active.resizing} data-turning={active.turning} style:--card-angle="{angle}rad" bind:this={card}>
  {data["label"]}
  <button type="button" class="fuzz-knob nodrag" aria-label="Rotate {id}" onpointerdown={onknobdown}></button>
</div>
