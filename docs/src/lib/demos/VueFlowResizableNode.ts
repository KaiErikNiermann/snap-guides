/*
 * A Vue Flow node with resize handles, for the demo. The resize handlers come
 * from useNodeResizeSnap; Vue Flow puts them on <NodeResizer> itself, not on
 * <VueFlow>, so the node is built around them.
 */
import type {NodeResizeSnap} from '@appulsauce/snap-guides/vue-flow';
import {Handle, Position, type NodeProps} from '@vue-flow/core';
import {NodeResizer} from '@vue-flow/node-resizer';
import {defineComponent, h, markRaw, type PropType} from 'vue';

type ResizeHandlers = Pick<
  NodeResizeSnap,
  'onResizeStart' | 'onResize' | 'onResizeEnd'
>;

/** The node component whose resizer reports to `resize`. */
export const createResizableNode = (resize: ResizeHandlers) =>
  markRaw(
    defineComponent({
      name: 'ResizableNode',
      // The node renders several roots, so Vue Flow's attributes are not passed on.
      inheritAttrs: false,
      props: {
        data: {type: Object as PropType<NodeProps['data']>, required: true},
        selected: {type: Boolean, default: false},
      },
      setup(props) {
        return () => [
          h(NodeResizer, {
            isVisible: props.selected,
            minWidth: 60,
            minHeight: 30,
            onResizeStart: resize.onResizeStart,
            onResize: resize.onResize,
            onResizeEnd: resize.onResizeEnd,
          }),
          h(Handle, {type: 'target', position: Position.Left}),
          h('div', {class: 'label'}, String(props.data['label'])),
          h(Handle, {type: 'source', position: Position.Right}),
        ];
      },
    })
  );
