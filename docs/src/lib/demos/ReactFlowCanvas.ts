/**
 * A React Flow canvas whose nodes snap to each other, to their resized edges
 * and to each other's angles while turned by their knob. Written with createElement so it stays a plain module the Svelte
 * demo mounts; the five boxes come from the same layout as the other demos.
 * `useNodeSnap` and `useNodeResizeSnap` read the flow's store, so they run in
 * a component under the provider, not in the one that renders `ReactFlow`.
 */
import {
  SnapGuides,
  useNodeResizeSnap,
  useNodeRotateSnap,
  useNodeSnap,
  type NodeResizeSnap,
  type NodeRotateSnap,
} from '@appulsauce/snap-guides/xyflow-react';
import {
  Background,
  Handle,
  NodeResizer,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  createContext,
  createElement,
  Fragment,
  useContext,
  useMemo,
  useRef,
  type CSSProperties,
  type PointerEvent,
  type ReactElement,
} from 'react';

import {demoBoxes} from './layout.ts';
import {startRotate} from './rotate-handle.ts';

/** React Flow keeps no rotation: each node's angle is in its data, in radians. */
type DemoNode = Node<{label: string; angle?: number}, 'resizable'>;

const angleOf = (node: DemoNode): number | undefined => node.data.angle;

/** The resize and rotate snapping, handed to the nodes through context so they keep one identity. */
type NodeHandlers = Pick<
  NodeResizeSnap,
  'onResizeStart' | 'onResize' | 'onResizeEnd'
> &
  NodeRotateSnap;

const HandlerContext = createContext<NodeHandlers | null>(null);

/**
 * A node whose card is turned by its angle, with resize handles and a rotate
 * knob shown while it is selected. A turned node has no resizer, since its
 * resize is not snapped.
 */
function ResizableNode({
  id,
  data,
  selected,
}: NodeProps<DemoNode>): ReactElement {
  const handlers = useContext(HandlerContext);
  if (!handlers) throw new Error('ResizableNode needs the HandlerContext');
  const {updateNodeData} = useReactFlow<DemoNode>();
  const card = useRef<HTMLDivElement>(null);
  const angle = data.angle ?? 0;
  const {target} = handlers;
  const isMatched = target.kind === 'references' && target.ids.includes(id);
  const onKnobDown = (e: PointerEvent<HTMLButtonElement>): void => {
    if (!card.current) return;
    startRotate(e.nativeEvent, {
      element: card.current,
      angle,
      onTurn: (raw, event) => {
        updateNodeData(id, {angle: handlers.snap(event, id, raw)});
      },
      onEnd: handlers.end,
    });
  };
  return createElement(
    Fragment,
    null,
    createElement(
      'div',
      {
        ref: card,
        className: 'flow-card',
        'data-selected': selected,
        'data-matched': isMatched,
        style: {'--card-angle': `${String(angle)}rad`} as CSSProperties,
      },
      data.label,
      selected &&
        createElement('button', {
          type: 'button',
          className: 'flow-knob nodrag',
          'aria-label': `Rotate ${data.label}`,
          onPointerDown: onKnobDown,
        })
    ),
    // After the card, so the resizer's hit areas are not under it; the
    // connection handles last, so they stay above the resizer.
    createElement(NodeResizer, {
      isVisible: selected && angle === 0,
      minWidth: 60,
      minHeight: 30,
      onResizeStart: handlers.onResizeStart,
      onResize: handlers.onResize,
      onResizeEnd: handlers.onResizeEnd,
    }),
    createElement(Handle, {type: 'target', position: Position.Left}),
    createElement(Handle, {type: 'source', position: Position.Right})
  );
}

// Defined once: a new nodeTypes object on each render would remount the nodes.
const NODE_TYPES = {resizable: ResizableNode};

const INITIAL_NODES: DemoNode[] = demoBoxes(640, 360).map((box) => ({
  id: box.id,
  type: 'resizable',
  position: {x: box.x, y: box.y},
  data: {
    label: box.id.toUpperCase(),
    ...(box.id === 'c' && {angle: Math.PI / 12}),
  },
  sourcePosition: Position.Right,
  targetPosition: Position.Left,
  width: box.width,
  height: box.height,
}));

const EDGES: Edge[] = [
  {id: 'a-b', source: 'a', target: 'b'},
  {id: 'b-c', source: 'b', target: 'c'},
  {id: 'a-d', source: 'a', target: 'd'},
  {id: 'd-e', source: 'd', target: 'e'},
];

function Canvas({dark}: {dark: boolean}): ReactElement {
  const [nodes, , onNodesChange] = useNodesState(INITIAL_NODES);
  const snap = useNodeSnap({angleOf});
  const resize = useNodeResizeSnap({angleOf});
  const rotate = useNodeRotateSnap({angleOf});
  const {onResizeStart, onResize, onResizeEnd} = resize;
  const handlers = useMemo(
    () => ({onResizeStart, onResize, onResizeEnd, ...rotate}),
    [onResizeStart, onResize, onResizeEnd, rotate]
  );
  return createElement(
    HandlerContext,
    {value: handlers},
    createElement(
      ReactFlow<DemoNode>,
      {
        nodes,
        edges: EDGES,
        nodeTypes: NODE_TYPES,
        onNodesChange,
        onNodeDrag: snap.onNodeDrag,
        onNodeDragStop: snap.onNodeDragStop,
        fitView: true,
        forceColorMode: dark ? 'dark' : 'light',
      },
      createElement(Background),
      createElement(SnapGuides, {
        guides: [...snap.guides, ...resize.guides],
        gaps: [...snap.gaps, ...resize.gaps],
      })
    )
  );
}

/** The demo canvas, with the provider the snapping hooks need. */
export function ReactFlowCanvas({dark}: {dark: boolean}): ReactElement {
  return createElement(ReactFlowProvider, null, createElement(Canvas, {dark}));
}
