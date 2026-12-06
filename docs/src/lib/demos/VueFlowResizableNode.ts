/*
 * A Vue Flow node for the demo, with resize handles and a rotate knob. The
 * resize and rotate snapping come from useNodeResizeSnap and
 * useNodeRotateSnap; Vue Flow puts the resize handlers on <NodeResizer>
 * itself, not on <VueFlow>, so the node is built around them. Vue Flow keeps
 * no rotation: the node's angle is in `data.angle` (radians) and drawn by
 * turning the card inside the upright node element. A turned node has no
 * resizer, since its resize is not snapped.
 */
import type {
  NodeResizeSnap,
  NodeRotateSnap,
} from '@appulsauce/snap-guides/vue-flow';
import {Handle, Position, useVueFlow, type NodeProps} from '@vue-flow/core';
import {NodeResizer} from '@vue-flow/node-resizer';
import {defineComponent, h, markRaw, ref, type PropType} from 'vue';

import {startRotate} from './rotate-handle.ts';

type ResizeHandlers = Pick<
  NodeResizeSnap,
  'onResizeStart' | 'onResize' | 'onResizeEnd'
>;

/** The node component whose resizer reports to `resize` and whose knob turns through `rotate`. */
export const createResizableNode = (
  resize: ResizeHandlers,
  rotate: NodeRotateSnap
) =>
  markRaw(
    defineComponent({
      name: 'ResizableNode',
      // The node renders several roots, so Vue Flow's attributes are not passed on.
      inheritAttrs: false,
      props: {
        id: {type: String, required: true},
        data: {type: Object as PropType<NodeProps['data']>, required: true},
        selected: {type: Boolean, default: false},
      },
      setup(props) {
        const {updateNodeData} = useVueFlow();
        const card = ref<HTMLElement | null>(null);
        const angleNow = (): number => Number(props.data['angle'] ?? 0);
        const onKnobDown = (e: PointerEvent): void => {
          if (!card.value) return;
          startRotate(e, {
            element: card.value,
            angle: angleNow(),
            onTurn: (raw, event) => {
              updateNodeData(props.id, {
                angle: rotate.snap(event, props.id, raw),
              });
            },
            onEnd: rotate.end,
          });
        };
        return () => {
          const angle = angleNow();
          const target = rotate.target.value;
          const label = String(props.data['label']);
          return [
            h(
              'div',
              {
                ref: card,
                class: 'flow-card',
                'data-selected': String(props.selected),
                'data-matched': String(
                  target.kind === 'references' && target.ids.includes(props.id)
                ),
                style: {'--card-angle': `${String(angle)}rad`},
              },
              [
                label,
                props.selected
                  ? h('button', {
                      type: 'button',
                      class: 'flow-knob nodrag',
                      'aria-label': `Rotate ${label}`,
                      onPointerdown: onKnobDown,
                    })
                  : null,
              ]
            ),
            // After the card, so the resizer's hit areas are not under it;
            // the connection handles last, so they stay above the resizer.
            h(NodeResizer, {
              isVisible: props.selected && angle === 0,
              minWidth: 60,
              minHeight: 30,
              onResizeStart: resize.onResizeStart,
              onResize: resize.onResize,
              onResizeEnd: resize.onResizeEnd,
            }),
            h(Handle, {type: 'target', position: Position.Left}),
            h(Handle, {type: 'source', position: Position.Right}),
          ];
        };
      },
    })
  );
