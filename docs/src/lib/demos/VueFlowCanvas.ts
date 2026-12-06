/*
 * A Vue Flow canvas whose nodes snap to each other. It is built with h(), and
 * calls useNodeSnap and useNodeResizeSnap in the component that renders
 * <VueFlow>, where `useVueFlow()` creates the store the flow then uses.
 */
import {
  SnapGuides,
  useNodeResizeSnap,
  useNodeRotateSnap,
  useNodeSnap,
} from '@appulsauce/snap-guides/vue-flow';
import {
  Position,
  VueFlow,
  type Edge,
  type GraphNode,
  type Node,
} from '@vue-flow/core';
import {defineComponent, h, ref, type Component} from 'vue';

import {demoBoxes} from './layout.ts';
import {createResizableNode} from './VueFlowResizableNode.ts';

// Vue Flow's component type does not satisfy `h()` under
// exactOptionalPropertyTypes (its optional props lack `| undefined`), so it is
// passed as a plain component. A project without that flag can pass it as is.
const Flow = VueFlow as unknown as Component;

const LABELS: Record<string, string> = {
  a: 'Source',
  b: 'Parse',
  c: 'Check',
  d: 'Emit',
  e: 'Report',
};

const EDGES: Edge[] = [
  {id: 'a-b', source: 'a', target: 'b'},
  {id: 'b-c', source: 'b', target: 'c'},
  {id: 'c-d', source: 'c', target: 'd'},
  {id: 'c-e', source: 'c', target: 'e'},
];

// Vue Flow keeps no rotation: each node's angle is in its data, in radians,
// and every hook reads it from there.
const angleOf = (node: GraphNode): number | undefined =>
  typeof node.data?.angle === 'number' ? node.data.angle : undefined;

export const VueFlowCanvas = defineComponent({
  name: 'VueFlowCanvas',
  setup() {
    const snap = useNodeSnap({angleOf});
    const resize = useNodeResizeSnap({angleOf});
    const rotate = useNodeRotateSnap({angleOf});
    const nodeTypes = {resizable: createResizableNode(resize, rotate)};

    const nodes = ref<Node[]>(
      demoBoxes(600, 300).map(({id, x, y, width, height}) => ({
        id,
        type: 'resizable',
        position: {x, y},
        width,
        height,
        data: {
          label: LABELS[id] ?? id,
          ...(id === 'c' && {angle: Math.PI / 12}),
        },
        // Left to right: inputs on the left of each node, outputs on the right.
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      }))
    );

    return () =>
      h(
        Flow,
        {
          nodes: nodes.value,
          'onUpdate:nodes': (next: Node[]) => (nodes.value = next),
          edges: EDGES,
          nodeTypes,
          fitViewOnInit: true,
        },
        {
          default: () =>
            h(SnapGuides, {
              guides: [...snap.guides.value, ...resize.guides.value],
              gaps: [...snap.gaps.value, ...resize.gaps.value],
            }),
        }
      );
  },
});
