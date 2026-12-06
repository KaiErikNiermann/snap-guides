<!--
  The fuzzed board. Zoom stays at 1 with no pan, so flow and page coordinates
  differ only by the viewport's offset. The model (positions, sizes, angles)
  are written to a data attribute for the spec.
-->
<script lang="ts">
  import { SvelteFlow, type Node } from "@xyflow/svelte";
  import { SnapGuides, useNodeResizeSnap, useNodeRotateSnap, useNodeSnap } from "../../src/xyflow-svelte/index.js";
  import FuzzNode from "./FuzzNode.svelte";

  const angleOf = (node: Node): number | undefined => (typeof node.data["angle"] === "number" ? node.data["angle"] : undefined);
  const snap = useNodeSnap({ angleOf });
  const resize = useNodeResizeSnap({ angleOf });
  const rotate = useNodeRotateSnap({ angleOf });
  const nodeTypes = { fuzz: FuzzNode };

  const node = (id: string, x: number, y: number, width: number, height: number, angle = 0): Node => ({
    id,
    type: "fuzz",
    position: { x, y },
    data: { label: id, resize, rotate, angle },
    width,
    height,
  });
  let nodes = $state.raw<Node[]>([
    node("a", 40.25, 40.5, 160.5, 70.25),
    node("b", 300.75, 60.125, 121, 99.5, Math.PI / 12),
    node("c", 520.333, 30.666, 150.796875, 60.5),
    node("d", 90.5, 260.5, 141, 61, -Math.PI / 5),
    node("e", 400, 300.25, 180.5, 80.75),
    node("f", 650, 380, 90, 90, Math.PI / 4),
  ]);

  const model = $derived(
    JSON.stringify(
      nodes.map((n) => ({ id: n.id, x: n.position.x, y: n.position.y, w: n.width, h: n.height, angle: n.data["angle"] })),
    ),
  );
</script>

<div class="fuzz-root" data-model={model} style:inline-size="100%" style:block-size="100%">
  <SvelteFlow
    bind:nodes
    {nodeTypes}
    initialViewport={{ x: 0, y: 0, zoom: 1 }}
    panOnDrag={false}
    zoomOnScroll={false}
    zoomOnDoubleClick={false}
    onnodedrag={snap.onnodedrag}
    onnodedragstop={snap.onnodedragstop}
  >
    <SnapGuides guides={[...snap.guides, ...resize.guides]} gaps={[...snap.gaps, ...resize.gaps]} />
  </SvelteFlow>
</div>
