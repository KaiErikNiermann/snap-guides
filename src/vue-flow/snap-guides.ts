/*
 * Draws the guides from `useNodeSnap` and `useNodeResizeSnap` on a Vue Flow
 * canvas, in flow coordinates, so they pan and zoom with the nodes. Lines stay
 * one screen pixel wide at any zoom; each aligned point gets a small cross, as
 * in Excalidraw; centre guides are dashed. Equal gaps (`gaps`) are drawn as
 * lines with a tick across each end.
 *
 * Vue Flow has no portal into its viewport, so this draws its own SVG and
 * applies the viewport transform to it, the same `translate(x, y) scale(zoom)`
 * the transformation pane gets (vue-flow-core.mjs:8397-8412). Put it in the
 * default slot of `<VueFlow>`, like `<MiniMap>`: it then sits above the
 * viewport (z-index 4 in Vue Flow's stylesheet) and ignores the pointer. Plain
 * `h()` instead of an SFC, because the package is built without a Vue
 * compiler.
 *
 * Colour: set `--snap-guide-color` on any ancestor (default a magenta that
 * reads on light and dark canvases). Stacking: `--snap-guide-z` (default 5,
 * the level of Vue Flow's panels).
 */
import { useVueFlow } from "@vue-flow/core";
import { defineComponent, h, type CSSProperties, type PropType } from "vue";
import { guideMarks, type GapGuide, type Guide } from "../core/index.js";

const SVG_STYLE: CSSProperties = {
  position: "absolute",
  insetBlockStart: 0,
  insetInlineStart: 0,
  inlineSize: "1px",
  blockSize: "1px",
  overflow: "visible",
  pointerEvents: "none",
  fill: "none",
  stroke: "var(--snap-guide-color, #e0447c)",
  strokeWidth: "1px",
  transformOrigin: "0 0",
  zIndex: "var(--snap-guide-z, 5)",
};

const STROKE: CSSProperties = { vectorEffect: "non-scaling-stroke" };

export const SnapGuides = defineComponent({
  name: "SnapGuides",
  props: {
    guides: { type: Array as PropType<readonly Guide[]>, required: true },
    gaps: { type: Array as PropType<readonly GapGuide[]>, default: () => [] },
  },
  setup(props) {
    // Injected from the enclosing <VueFlow>.
    const { viewport } = useVueFlow();
    return () => {
      const { x, y, zoom } = viewport.value;
      return h(
        "svg",
        { class: "snap-guides", "aria-hidden": "true", style: { ...SVG_STYLE, transform: `translate(${String(x)}px, ${String(y)}px) scale(${String(zoom)})` } },
        guideMarks(props.guides, props.gaps, zoom).map((mark) =>
          mark.kind === "line"
            ? h("line", { key: mark.key, x1: mark.from.x, y1: mark.from.y, x2: mark.to.x, y2: mark.to.y, "stroke-dasharray": mark.dash?.join(" "), style: STROKE })
            : h("path", { key: mark.key, d: mark.d, style: STROKE }),
        ),
      );
    };
  },
});
