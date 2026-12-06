/**
 * A React Flow canvas whose nodes snap to each other and to their resized
 * edges. Written with createElement so it stays a plain module the Svelte
 * demo mounts; the five boxes come from the same layout as the other demos.
 * `useNodeSnap` and `useNodeResizeSnap` read the flow's store, so they run in
 * a component under the provider, not in the one that renders `ReactFlow`.
 */
import {
  SnapGuides,
  useNodeResizeSnap,
  useNodeSnap,
  type NodeResizeSnap,
} from '@appulsauce/snap-guides/xyflow-react';
import {
  Background,
  Handle,
  NodeResizer,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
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
  type ReactElement,
} from 'react';

import {demoBoxes} from './layout.ts';

type DemoNode = Node<{label: string}, 'resizable'>;

/** The resize handlers, handed to the nodes through context so they keep one identity. */
type ResizeHandlers = Pick<
  NodeResizeSnap,
  'onResizeStart' | 'onResize' | 'onResizeEnd'
>;

const ResizeContext = createContext<ResizeHandlers | null>(null);

/** A node with resize handles that snap, shown while the node is selected. */
function ResizableNode({data, selected}: NodeProps<DemoNode>): ReactElement {
  const resize = useContext(ResizeContext);
  if (!resize) throw new Error('ResizableNode needs the ResizeContext');
  return createElement(
    Fragment,
    null,
    createElement(NodeResizer, {
      isVisible: selected,
      minWidth: 60,
      minHeight: 30,
      onResizeStart: resize.onResizeStart,
      onResize: resize.onResize,
      onResizeEnd: resize.onResizeEnd,
    }),
    createElement(Handle, {type: 'target', position: Position.Left}),
    createElement('div', {className: 'label'}, data.label),
    createElement(Handle, {type: 'source', position: Position.Right})
  );
}

// Defined once: a new nodeTypes object on each render would remount the nodes.
const NODE_TYPES = {resizable: ResizableNode};

const INITIAL_NODES: DemoNode[] = demoBoxes(640, 360).map((box) => ({
  id: box.id,
  type: 'resizable',
  className: 'box',
  position: {x: box.x, y: box.y},
  data: {label: box.id.toUpperCase()},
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
  const snap = useNodeSnap();
  const resize = useNodeResizeSnap();
  const {onResizeStart, onResize, onResizeEnd} = resize;
  const handlers = useMemo(
    () => ({onResizeStart, onResize, onResizeEnd}),
    [onResizeStart, onResize, onResizeEnd]
  );
  return createElement(
    ResizeContext,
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
