/**
 * Alignment snapping for Konva shapes: draggable groups on a stage that pans
 * and zooms, snapped by the core's `createSnapper` in `dragmove`, with guides
 * and equal gaps drawn in a layer of their own.
 *
 * `mountKonva(container)` fills `container` with a stage and returns a
 * function that destroys it. Konva draws on a canvas and cannot read CSS, so
 * colours come in through `colors`. Hold Alt while dragging to move without
 * snapping; Ctrl (or Cmd) with the wheel zooms about the pointer, and
 * dragging the empty stage pans.
 */
import Konva from "konva";

import {
  createSnapper,
  crossPath,
  gapPath,
  GUIDE_MARKS,
  guideDashArray,
  guideEnds,
  type Box,
  type GapGuide,
  type Guide,
} from "@appulsauce/snap-guides";

import { DEFAULT_BOXES, type SceneOptions } from "../scene.js";

export interface KonvaColors {
  readonly fill: string;
  readonly stroke: string;
  readonly text: string;
  readonly guide: string;
}

export interface KonvaOptions extends SceneOptions {
  readonly colors?: Partial<KonvaColors>;
  /** The text font, as a CSS font family. */
  readonly fontFamily?: string;
}

const DEFAULT_COLORS: KonvaColors = { fill: "#ffffff", stroke: "#8a8a99", text: "#3a3a48", guide: "#d6246e" };

/** Zoom limits and the factor of one wheel step. */
const ZOOM = { min: 0.25, max: 4, step: 1.1 } as const;

/** The Konva marks for `guides` at `zoom`: a line per guide, a cross per aligned point. */
const guideShapes = (guides: readonly Guide[], zoom: number, color: string): Konva.Shape[] =>
  guides.flatMap((guide) => {
    const ends = guideEnds(guide);
    // One screen pixel wide and dashed in screen pixels whatever the zoom.
    const style = { stroke: color, strokeWidth: 1, strokeScaleEnabled: false, listening: false };
    const line = ends
      ? [
          new Konva.Line({
            ...style,
            points: [ends[0].x, ends[0].y, ends[1].x, ends[1].y],
            dash: [...(guideDashArray(guide, zoom) ?? [])],
          }),
        ]
      : [];
    return [...line, ...guide.points.map((p) => new Konva.Path({ ...style, data: crossPath(p, GUIDE_MARKS.cross / zoom) }))];
  });

/** An equal-gap guide as one Konva path: each gap a line with a tick across either end. */
const gapShape = (gap: GapGuide, zoom: number, color: string): Konva.Path =>
  new Konva.Path({ data: gapPath(gap, GUIDE_MARKS.tick / zoom), stroke: color, strokeWidth: 1, strokeScaleEnabled: false, listening: false });

export const mountKonva = (container: HTMLDivElement, options: KonvaOptions = {}): (() => void) => {
  const { boxes: initial = DEFAULT_BOXES, colors: colorOptions, fontFamily = "sans-serif", ...snapOptions } = options;
  const colors = { ...DEFAULT_COLORS, ...colorOptions };
  const snapper = createSnapper(snapOptions);
  const sizes = new Map(initial.map((b) => [b.id, { width: b.width, height: b.height }]));

  const stage = new Konva.Stage({ container, width: container.clientWidth, height: container.clientHeight, draggable: true });
  const shapes = new Konva.Layer();
  const overlay = new Konva.Layer({ listening: false });
  stage.add(shapes, overlay);

  for (const box of initial) {
    const group = new Konva.Group({ id: box.id, x: box.x, y: box.y, draggable: true });
    // Konva centres a stroke on the outline, so two aligned edges of equal
    // stroke draw on top of each other: the snapped rectangle is the outline.
    group.add(
      new Konva.Rect({ width: box.width, height: box.height, fill: colors.fill, stroke: colors.stroke, strokeWidth: 1, cornerRadius: 4 }),
      new Konva.Text({
        width: box.width,
        height: box.height,
        text: box.id.toUpperCase(),
        align: "center",
        verticalAlign: "middle",
        fontFamily,
        fontSize: 14,
        fill: colors.text,
        listening: false,
      }),
    );
    shapes.add(group);
  }

  const boxOf = (group: Konva.Node): Box | null => {
    const size = sizes.get(group.id());
    return size ? { x: group.x(), y: group.y(), ...size, id: group.id() } : null;
  };

  const showGuides = (guides: readonly Guide[], gaps: readonly GapGuide[] = []): void => {
    const zoom = stage.scaleX();
    overlay.destroyChildren();
    overlay.add(...guideShapes(guides, zoom, colors.guide), ...gaps.map((gap) => gapShape(gap, zoom, colors.guide)));
  };

  const end = (): void => {
    snapper.reset();
    showGuides([]);
  };

  shapes.on("dragmove", (event) => {
    const group = event.target;
    const moving = boxOf(group);
    if (!moving) return;
    // Konva has just put the group where the pointer alone takes it, so its
    // position is the unsnapped one; snapping only adds an offset to it.
    if ((event.evt as MouseEvent | TouchEvent).altKey) {
      end();
      return;
    }
    const others = shapes.getChildren((n) => n !== group).flatMap((n) => boxOf(n) ?? []);
    const { offset, guides, gaps } = snapper.snap(moving, others, stage.scaleX());
    group.position({ x: moving.x + offset.x, y: moving.y + offset.y });
    showGuides(guides, gaps);
  });
  shapes.on("dragend", end);

  const onWheel = (event: Konva.KonvaEventObject<WheelEvent>): void => {
    // A plain wheel scrolls the page the stage sits in; only Ctrl or Cmd zooms.
    if (!event.evt.ctrlKey && !event.evt.metaKey) return;
    event.evt.preventDefault();
    const pointer = stage.getPointerPosition();
    if (!pointer) return;
    const old = stage.scaleX();
    const scale = Math.min(ZOOM.max, Math.max(ZOOM.min, event.evt.deltaY < 0 ? old * ZOOM.step : old / ZOOM.step));
    // Keep the stage point under the pointer where it is.
    const anchor = { x: (pointer.x - stage.x()) / old, y: (pointer.y - stage.y()) / old };
    stage.scale({ x: scale, y: scale });
    stage.position({ x: pointer.x - anchor.x * scale, y: pointer.y - anchor.y * scale });
  };
  stage.on("wheel", onWheel);

  const resize = new ResizeObserver(() => {
    stage.size({ width: container.clientWidth, height: container.clientHeight });
  });
  resize.observe(container);

  return () => {
    resize.disconnect();
    stage.destroy();
  };
};
