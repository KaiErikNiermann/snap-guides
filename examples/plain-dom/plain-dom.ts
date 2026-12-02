/**
 * Alignment snapping for plain DOM boxes, with no framework and no adapter:
 * absolutely positioned elements dragged with pointer events, snapped by the
 * core's `createSnapper`, and guides drawn into an SVG overlay.
 *
 * `mountPlainDom(container)` fills `container` and returns a function that
 * removes everything it added. Styling is left to the page: it sets classes
 * (`snap-demo`, `snap-demo-box`, `snap-demo-guides`) and only the positions
 * and sizes inline. Hold Alt while dragging to move without snapping; arrow
 * keys nudge the focused box (Shift for 10 px).
 */
import {
  createSnapper,
  crossPath,
  GUIDE_MARKS,
  guideDash,
  guideEnds,
  type Box,
  type Guide,
  type SnapOptions,
  type Vec,
} from "@appulsauce/snap-guides";

export interface PlainDomOptions extends SnapOptions {
  /** The boxes to show, in container pixels. Each needs an `id`. */
  readonly boxes?: readonly (Box & { readonly id: string })[];
}

const DEFAULT_BOXES = [
  { id: "a", x: 40, y: 40, width: 160, height: 90 },
  { id: "b", x: 280, y: 70, width: 120, height: 120 },
  { id: "c", x: 470, y: 30, width: 180, height: 70 },
  { id: "d", x: 90, y: 230, width: 140, height: 60 },
  { id: "e", x: 360, y: 260, width: 200, height: 100 },
] as const;

const SVG = "http://www.w3.org/2000/svg";
const NUDGE: Readonly<Record<string, Vec>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** A drag in progress: which box, where the pointer and the box started. */
interface Drag {
  readonly id: string;
  readonly pointer: number;
  readonly start: Vec;
  readonly origin: Vec;
}

const svgElement = (name: string, attributes: Readonly<Record<string, string | undefined>>): SVGElement => {
  const el = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) if (value !== undefined) el.setAttribute(key, value);
  return el;
};

/** The SVG marks for `guides` at zoom 1: a line per guide, a cross per aligned point. */
const guideMarks = (guides: readonly Guide[]): SVGElement[] =>
  guides.flatMap((guide) => {
    const ends = guideEnds(guide);
    const line = ends
      ? [
          svgElement("line", {
            x1: String(ends[0].x),
            y1: String(ends[0].y),
            x2: String(ends[1].x),
            y2: String(ends[1].y),
            "stroke-dasharray": guideDash(guide, 1),
          }),
        ]
      : [];
    return [...line, ...guide.points.map((p) => svgElement("path", { d: crossPath(p, GUIDE_MARKS.cross) }))];
  });

export const mountPlainDom = (container: HTMLElement, options: PlainDomOptions = {}): (() => void) => {
  const { boxes: initial = DEFAULT_BOXES, ...snapOptions } = options;
  const snapper = createSnapper(snapOptions);
  const boxes = new Map(initial.map((b) => [b.id, b]));
  const elements = new Map<string, HTMLElement>();
  let drag: Drag | null = null;

  container.classList.add("snap-demo");
  const overlay = svgElement("svg", { class: "snap-demo-guides", "aria-hidden": "true" });

  const place = (id: string, at: Vec): void => {
    const box = boxes.get(id);
    const el = elements.get(id);
    if (!box || !el) return;
    boxes.set(id, { ...box, x: at.x, y: at.y });
    el.style.transform = `translate(${String(at.x)}px, ${String(at.y)}px)`;
  };

  for (const box of boxes.values()) {
    const el = document.createElement("div");
    el.className = "snap-demo-box";
    el.dataset.id = box.id;
    el.tabIndex = 0;
    el.textContent = box.id.toUpperCase();
    el.setAttribute("aria-label", `Box ${box.id.toUpperCase()}, draggable; arrow keys move it`);
    el.style.inlineSize = `${String(box.width)}px`;
    el.style.blockSize = `${String(box.height)}px`;
    elements.set(box.id, el);
    container.append(el);
    place(box.id, box);
  }
  container.append(overlay);

  const showGuides = (guides: readonly Guide[]): void => {
    overlay.replaceChildren(...guideMarks(guides));
  };

  const end = (): void => {
    if (drag) elements.get(drag.id)?.removeAttribute("data-dragging");
    drag = null;
    snapper.reset();
    showGuides([]);
  };

  const onDown = (event: PointerEvent): void => {
    const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>(".snap-demo-box") : null;
    const box = target?.dataset.id === undefined ? undefined : boxes.get(target.dataset.id);
    if (!target || !box || event.button !== 0) return;
    event.preventDefault();
    target.focus();
    target.setPointerCapture(event.pointerId);
    target.dataset.dragging = "";
    drag = { id: box.id, pointer: event.pointerId, start: { x: event.clientX, y: event.clientY }, origin: box };
  };

  const onMove = (event: PointerEvent): void => {
    const box = drag && event.pointerId === drag.pointer ? boxes.get(drag.id) : undefined;
    if (!drag || !box) return;
    // The unsnapped position follows the pointer exactly; snapping only adds an offset to it.
    const free = { x: drag.origin.x + event.clientX - drag.start.x, y: drag.origin.y + event.clientY - drag.start.y };
    if (event.altKey) {
      snapper.reset();
      showGuides([]);
      place(drag.id, free);
      return;
    }
    const others = [...boxes.values()].filter((b) => b.id !== drag?.id);
    const { offset, guides } = snapper.snap({ ...box, ...free }, others);
    place(drag.id, { x: free.x + offset.x, y: free.y + offset.y });
    showGuides(guides);
  };

  const onKey = (event: KeyboardEvent): void => {
    const step = NUDGE[event.key];
    const id = event.target instanceof HTMLElement ? event.target.dataset.id : undefined;
    const box = id === undefined ? undefined : boxes.get(id);
    if (!step || !box) return;
    event.preventDefault();
    const scale = event.shiftKey ? 10 : 1;
    place(box.id, { x: box.x + step.x * scale, y: box.y + step.y * scale });
  };

  container.addEventListener("pointerdown", onDown);
  container.addEventListener("pointermove", onMove);
  container.addEventListener("pointerup", end);
  container.addEventListener("pointercancel", end);
  container.addEventListener("keydown", onKey);

  return () => {
    container.removeEventListener("pointerdown", onDown);
    container.removeEventListener("pointermove", onMove);
    container.removeEventListener("pointerup", end);
    container.removeEventListener("pointercancel", end);
    container.removeEventListener("keydown", onKey);
    for (const el of elements.values()) el.remove();
    overlay.remove();
    container.classList.remove("snap-demo");
  };
};
