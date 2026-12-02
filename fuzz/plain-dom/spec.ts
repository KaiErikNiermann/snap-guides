/**
 * Bombadil spec for the plain DOM example (examples/plain-dom/plain-dom.ts),
 * served by the scratch harness. Properties are checked in every captured
 * state; drags are custom actions that dispatch pointer events in the page,
 * since Bombadil has no drag action.
 */
import { always } from "@antithesishq/bombadil";
import { actions, extract, registerCustomAction, weighted } from "@antithesishq/bombadil/browser";

export * from "@antithesishq/bombadil/browser/defaults/properties";

type Rect = {
  readonly id: string;
  readonly l: number;
  readonly r: number;
  readonly t: number;
  readonly b: number;
  readonly cx: number;
  readonly cy: number;
  readonly model: { x: number; y: number; w: number; h: number } | null;
  readonly dragging: boolean;
};
type Line = {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
};

const TOL = 0.01;

const rects = extract((s): Rect[] => {
  const stage = s.document.querySelector("#stage");
  if (!stage) return [];
  const o = stage.getBoundingClientRect();
  return [...s.document.querySelectorAll<HTMLElement>(".snap-demo-box")].map((el) => {
    const r = el.getBoundingClientRect();
    const m = /translate\(([-\d.e]+)px, ([-\d.e]+)px\)/.exec(el.style.transform);
    const model = m
      ? { x: Number(m[1]), y: Number(m[2]), w: Number(el.style.inlineSize.replace("px", "")), h: Number(el.style.blockSize.replace("px", "")) }
      : null;
    const l = r.left - o.left;
    const t = r.top - o.top;
    return { id: el.dataset["id"] ?? "", l, r: l + r.width, t, b: t + r.height, cx: l + r.width / 2, cy: t + r.height / 2, model, dragging: el.dataset["dragging"] !== undefined };
  });
});
const lines = extract((s): Line[] =>
  [...(s.document.querySelector(".snap-demo-guides")?.querySelectorAll(":scope > line") ?? [])].map((l) => ({
    x1: Number(l.getAttribute("x1")),
    y1: Number(l.getAttribute("y1")),
    x2: Number(l.getAttribute("x2")),
    y2: Number(l.getAttribute("y2")),
  })),
);
const stageSize = extract((s) => {
  const r = s.document.querySelector("#stage")?.getBoundingClientRect();
  return r ? { w: r.width, h: r.height } : { w: 0, h: 0 };
});

const stageScroll = extract((s) => {
  const el = s.document.querySelector("#stage");
  return el ? el.scrollLeft + el.scrollTop : 0;
});
export const stageNotScrolled = always(() => stageScroll.current === 0);

const near = (a: number, b: number): boolean => Math.abs(a - b) <= TOL;
/** A vertical guide (x1 = x2) passes through a box when x1 is its left, centre or right; likewise horizontal. */
const touches = (line: Line, r: Rect): boolean =>
  near(line.x1, line.x2) ? [r.l, r.cx, r.r].some((v) => near(v, line.x1)) : [r.t, r.cy, r.b].some((v) => near(v, line.y1));

export const guidesOnlyWhileDragging = always(() => lines.current.length === 0 || rects.current.some((r) => r.dragging));
export const guidesTouchDraggedBox = always(() => {
  const dragged = rects.current.find((r) => r.dragging);
  return lines.current.every((line) => dragged !== undefined && touches(line, dragged));
});
export const guidesTouchAnotherBox = always(() =>
  lines.current.every((line) => rects.current.some((r) => !r.dragging && touches(line, r))),
);
export const renderMatchesModel = always(() =>
  rects.current.every((r) => r.model !== null && near(r.l, r.model.x) && near(r.t, r.model.y) && near(r.r - r.l, r.model.w) && near(r.b - r.t, r.model.h)),
);
export const finitePositions = always(() =>
  rects.current.every((r) => r.model !== null && [r.model.x, r.model.y].every((v) => Number.isFinite(v))),
);
export const boxesStayReachable = always(() =>
  rects.current.every((r) => r.r > 0 && r.b > 0 && r.l < stageSize.current.w && r.t < stageSize.current.h),
);

/**
 * A drag of box `index` by (dx, dy) in `steps` moves, Alt held or not, with the
 * pointer released at the end or left down (the next drag then starts mid-drag).
 */
const drag = registerCustomAction(
  "drag",
  async (document, window, index: number, dx: number, dy: number, steps: number, alt: boolean, release: boolean) => {
    const boxes = document.querySelectorAll<HTMLElement>(".snap-demo-box");
    const el = boxes[index % boxes.length];
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x0 = r.left + Math.min(10, r.width / 2);
    const y0 = r.top + Math.min(10, r.height / 2);
    // The page's own constructor: Bombadil types `window` as a bare Window.
    const page = window as Window & typeof globalThis;
    const fire = (type: string, x: number, y: number): void => {
      el.dispatchEvent(
        new page.PointerEvent(type, { pointerId: 1, isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y, altKey: alt, bubbles: true, cancelable: true }),
      );
    };
    fire("pointerdown", x0, y0);
    for (let i = 1; i <= steps; i++) {
      fire("pointermove", x0 + (dx * i) / steps, y0 + (dy * i) / steps);
      await new Promise((resolve) => window.setTimeout(resolve, 5));
    }
    if (release) fire("pointerup", x0 + dx, y0 + dy);
  },
);

/** An arrow key (Shift for 10 px) at box `index`. */
const nudge = registerCustomAction("nudge", async (document, window, index: number, key: string, shift: boolean) => {
  const el = document.querySelectorAll<HTMLElement>(".snap-demo-box")[index % 5];
  if (!el) return;
  el.focus();
  el.dispatchEvent(new (window as Window & typeof globalThis).KeyboardEvent("keydown", { key, shiftKey: shift, bubbles: true, cancelable: true }));
  await Promise.resolve();
});

const DELTAS = [-300, -60, -23.5, -9, -7.25, -3, 0, 3, 7.25, 9, 23.5, 60, 300];
const drags = actions(() =>
  [0, 1, 2, 3, 4].flatMap((i) =>
    DELTAS.flatMap((dx) => DELTAS.map((dy) => drag(i, dx, dy, 1 + Math.floor((Math.abs(dx) + Math.abs(dy)) % 7), Math.abs(dx - dy) % 11 === 0, (i + DELTAS.indexOf(dx) + DELTAS.indexOf(dy)) % 3 !== 0))),
  ),
);
const nudges = actions(() =>
  [0, 1, 2, 3, 4].flatMap((i) => ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].flatMap((k) => [nudge(i, k, false), nudge(i, k, true)])),
);

export const uiActions = weighted([
  [12, drags],
  [3, nudges],
  [1, actions(() => ["Wait"])],
]);
