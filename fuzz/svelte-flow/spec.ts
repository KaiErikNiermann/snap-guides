/**
 * Bombadil spec for a Svelte Flow board (fuzz/svelte-flow/Board.svelte) whose
 * nodes drag, resize and turn through the xyflow-svelte adapter, some of them
 * turned from the start. Drags and resizes dispatch mouse events, as xyflow's
 * d3-drag listens for those; turns dispatch pointer events at a node's knob.
 */
import { always } from "@antithesishq/bombadil";
import { actions, extract, registerCustomAction, weighted } from "@antithesishq/bombadil/browser";

export * from "@antithesishq/bombadil/browser/defaults/properties";

type Model = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly angle: number;
};
type Card = {
  readonly id: string;
  /** The card's drawn bounding box, relative to the flow's origin. */
  readonly l: number;
  readonly t: number;
  readonly r: number;
  readonly b: number;
  readonly moving: boolean;
  readonly resizers: number;
};
type Line = { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number };
type Target = { readonly kind: "none" } | { readonly kind: "step"; readonly index: number } | { readonly kind: "references"; readonly ids: string[] };
type Turn = {
  readonly id: string;
  readonly raw: number;
  readonly angle: number;
  readonly target: Target;
  readonly shift: boolean;
  readonly alt: boolean;
  readonly refs: Record<string, number>;
  /** What the previous move of the same turn snapped to, null on a turn's first move. */
  readonly held: { readonly angle: number; readonly target: Target } | null;
};

/** Positions are compared to this many px, angles to this many radians. */
const TOL = 0.01;
const ANGLE_TOL = 1e-9;
/** The adapter's defaults: 15° steps, 2° reach, a held target kept to 1.5 times that, half a step with Shift. */
const STEP = Math.PI / 12;
const REACH = Math.PI / 90;
const RELEASE = 1.5;

const model = extract((s): Model[] => JSON.parse(s.document.querySelector<HTMLElement>(".fuzz-root")?.dataset["model"] ?? "[]") as Model[]);
const cards = extract((s): Card[] => {
  const origin = s.document.querySelector(".svelte-flow__viewport")?.getBoundingClientRect();
  if (!origin) return [];
  return [...s.document.querySelectorAll<HTMLElement>(".fuzz-card")].map((el) => {
    const r = el.getBoundingClientRect();
    const node = el.closest(".svelte-flow__node");
    return {
      id: el.dataset["id"] ?? "",
      l: r.left - origin.left,
      t: r.top - origin.top,
      r: r.right - origin.left,
      b: r.bottom - origin.top,
      moving: node?.classList.contains("dragging") === true || el.dataset["resizing"] === "true",
      resizers: node?.querySelectorAll(".svelte-flow__resize-control").length ?? 0,
    };
  });
});
const lines = extract((s): Line[] =>
  [...(s.document.querySelector(".snap-guides")?.querySelectorAll(":scope > line") ?? [])].map((l) => ({
    x1: Number(l.getAttribute("x1")),
    y1: Number(l.getAttribute("y1")),
    x2: Number(l.getAttribute("x2")),
    y2: Number(l.getAttribute("y2")),
  })),
);
const lastTurn = extract((s): Turn | null => {
  const raw = s.document.body.dataset["lastTurn"];
  return raw === undefined ? null : (JSON.parse(raw) as Turn);
});

const near = (a: number, b: number, tol = TOL): boolean => Math.abs(a - b) <= tol;
/** How far `a` is from the nearest multiple of `period`. */
const offGrid = (a: number, period: number): number => Math.abs(a - period * Math.round(a / period));

/** The points a node offers: its centre and its four corners, turned about the centre as CSS `rotate` draws them. */
const drawnPoints = (m: Model): { x: number; y: number }[] => {
  const cx = m.x + m.w / 2;
  const cy = m.y + m.h / 2;
  const cos = Math.cos(m.angle);
  const sin = Math.sin(m.angle);
  return [
    { x: cx, y: cy },
    ...[
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([sx = 0, sy = 0]) => {
      const dx = (sx * m.w) / 2;
      const dy = (sy * m.h) / 2;
      return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
    }),
  ];
};
/** A vertical guide (x1 = x2) passes through a node when one of its drawn points has that x; likewise horizontal. */
const touches = (line: Line, m: Model): boolean =>
  near(line.x1, line.x2) ? drawnPoints(m).some((p) => near(p.x, line.x1)) : drawnPoints(m).some((p) => near(p.y, line.y1));

const movingIds = (): Set<string> => new Set(cards.current.filter((c) => c.moving).map((c) => c.id));

export const finiteModel = always(() => model.current.every((m) => [m.x, m.y, m.w, m.h, m.angle].every((v) => Number.isFinite(v))));
export const guidesOnlyWhileMoving = always(() => lines.current.length === 0 || movingIds().size > 0);
export const guidesTouchMovingNode = always(() => {
  const moving = movingIds();
  return lines.current.every((line) => model.current.some((m) => moving.has(m.id) && touches(line, m)));
});
export const guidesTouchAnotherNode = always(() => {
  const moving = movingIds();
  return lines.current.every((line) => model.current.some((m) => !moving.has(m.id) && touches(line, m)));
});
/** The drawn card's bounding box is the model's box turned by its angle. */
export const renderMatchesModel = always(() =>
  model.current.every((m) => {
    const card = cards.current.find((c) => c.id === m.id);
    if (!card) return false;
    const pts = drawnPoints(m).slice(1);
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    const tol = 0.05;
    return near(card.l, Math.min(...xs), tol) && near(card.r, Math.max(...xs), tol) && near(card.t, Math.min(...ys), tol) && near(card.b, Math.max(...ys), tol);
  }),
);
/** A turned node's resize is not snapped, so the board hides its resizer. */
export const turnedNodesHaveNoResizer = always(() =>
  model.current.every((m) => m.angle === 0 || cards.current.find((c) => c.id === m.id)?.resizers === 0),
);
export const turnKeepsSnappedAngle = always(() => {
  const turn = lastTurn.current;
  return turn === null || near(model.current.find((m) => m.id === turn.id)?.angle ?? NaN, turn.angle, ANGLE_TOL);
});
/** Alt leaves the angle alone; otherwise it moves at most the reach (a held target's), or half a step with Shift. */
export const turnWithinReach = always(() => {
  const turn = lastTurn.current;
  if (turn === null) return true;
  if (turn.alt) return turn.angle === turn.raw && turn.target.kind === "none";
  return Math.abs(turn.angle - turn.raw) <= (turn.shift ? STEP / 2 : REACH * RELEASE) + ANGLE_TOL;
});
/** Past the reach, only a hold explains the snap: the turn keeps the angle and target its last move had. */
export const turnPastReachIsHeld = always(() => {
  const turn = lastTurn.current;
  const isWithinReach = turn === null || turn.alt || turn.shift || Math.abs(turn.angle - turn.raw) <= REACH + ANGLE_TOL;
  return isWithinReach || (turn.held !== null && turn.held.angle === turn.angle && turn.held.target.kind === turn.target.kind && turn.target.kind !== "none");
});
export const turnLandsOnTarget = always(() => {
  const turn = lastTurn.current;
  if (turn === null || turn.alt) return true;
  switch (turn.target.kind) {
    case "none": {
      return !turn.shift && turn.angle === turn.raw;
    }
    case "step": {
      return near(turn.angle, turn.target.index * STEP, ANGLE_TOL);
    }
    case "references": {
      return !turn.shift && turn.target.ids.length > 0 && turn.target.ids.every((id) => offGrid(turn.angle - (turn.refs[id] ?? NaN), Math.PI / 2) <= ANGLE_TOL);
    }
  }
});

type Page = Window & typeof globalThis;
const pause = (window: Window, ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms));

const mouseEvent = (window: Window, type: string, x: number, y: number, alt: boolean): MouseEvent => {
  const page = window as Page;
  return new page.MouseEvent(type, { view: page, button: 0, buttons: type === "mouseup" ? 0 : 1, clientX: x, clientY: y, altKey: alt, bubbles: true, cancelable: true });
};

/**
 * Release the mouse a held gesture left down, where it was left. Every action
 * calls this first: a mouse cannot start a second drag while one is held, and
 * a drag never released would leave xyflow's `dragging` class behind.
 */
const releaseHeld = (document: Document, window: Window): void => {
  const held = document.body.dataset["fuzzHeld"];
  if (held === undefined) return;
  delete document.body.dataset["fuzzHeld"];
  const { x, y, alt } = JSON.parse(held) as { x: number; y: number; alt: boolean };
  document.dispatchEvent(mouseEvent(window, "mouseup", x, y, alt));
};

/**
 * A mouse gesture on `el`, as d3-drag sees one: down on the element, moves and
 * up on the document. A held gesture stays down until the next action, so the
 * spec sees the board mid-drag, guides and all.
 */
const mouseGesture = async (el: Element, window: Window, x0: number, y0: number, dx: number, dy: number, steps: number, alt: boolean, hold: boolean): Promise<void> => {
  const document = el.ownerDocument;
  el.dispatchEvent(mouseEvent(window, "mousedown", x0, y0, alt));
  for (let i = 1; i <= steps; i++) {
    document.dispatchEvent(mouseEvent(window, "mousemove", x0 + (dx * i) / steps, y0 + (dy * i) / steps, alt));
    await pause(window, 5);
  }
  if (hold) document.body.dataset["fuzzHeld"] = JSON.stringify({ x: x0 + dx, y: y0 + dy, alt });
  else document.dispatchEvent(mouseEvent(window, "mouseup", x0 + dx, y0 + dy, alt));
};

const nodeAt = (document: Document, index: number): HTMLElement | undefined => {
  const nodes = document.querySelectorAll<HTMLElement>(".svelte-flow__node");
  return nodes[index % Math.max(1, nodes.length)];
};

/** Drag node `index` by (dx, dy) from inside its card, Alt held or not, released or held until the next action. */
const drag = registerCustomAction("drag", async (document, window, index: number, dx: number, dy: number, steps: number, alt: boolean, hold: boolean) => {
  releaseHeld(document, window);
  const card = nodeAt(document, index)?.querySelector(".fuzz-card");
  if (!card) return;
  const r = card.getBoundingClientRect();
  await mouseGesture(card, window, r.left + r.width / 2, r.top + r.height / 2 + 8, dx, dy, steps, alt, hold);
});

/** Select node `index` by a click, then drag one of its resize handles if it shows them. */
const resize = registerCustomAction("resize", async (document, window, index: number, handle: string, dx: number, dy: number, steps: number, alt: boolean, hold: boolean) => {
  releaseHeld(document, window);
  const node = nodeAt(document, index);
  if (!node) return;
  const page = window as Page;
  const r = node.getBoundingClientRect();
  node.dispatchEvent(new page.MouseEvent("click", { view: page, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }));
  await pause(window, 30);
  const control = node.querySelector(`.svelte-flow__resize-control.handle.${handle}`);
  if (!control) return;
  const c = control.getBoundingClientRect();
  await mouseGesture(control, window, c.left + c.width / 2, c.top + c.height / 2, dx, dy, steps, alt, hold);
});

/** Turn node `index` by `degrees` with its knob, the pointer circling the card's centre. */
const turn = registerCustomAction("turn", async (document, window, index: number, degrees: number, steps: number, shift: boolean, alt: boolean) => {
  releaseHeld(document, window);
  const card = nodeAt(document, index)?.querySelector(".fuzz-card");
  const knob = card?.querySelector(".fuzz-knob");
  if (!card || !knob) return;
  const page = window as Page;
  const r = card.getBoundingClientRect();
  const k = knob.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const x0 = k.left + k.width / 2;
  const y0 = k.top + k.height / 2;
  const radius = Math.hypot(x0 - cx, y0 - cy);
  const start = Math.atan2(y0 - cy, x0 - cx);
  const fire = (type: string, x: number, y: number): void => {
    knob.dispatchEvent(
      new page.PointerEvent(type, { pointerId: 1, isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: y, shiftKey: shift, altKey: alt, bubbles: true, cancelable: true }),
    );
  };
  fire("pointerdown", x0, y0);
  let at = { x: x0, y: y0 };
  for (let i = 1; i <= steps; i++) {
    const a = start + (degrees * Math.PI * i) / (180 * steps);
    at = { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
    fire("pointermove", at.x, at.y);
    await pause(window, 5);
  }
  fire("pointerup", at.x, at.y);
});

const NODES = [0, 1, 2, 3, 4, 5];
const DELTAS = [-250, -61, -23.5, -7.25, -2, 0, 2, 7.25, 23.5, 61, 250];
const HANDLES = ["top", "bottom", "left", "right"].flatMap((v) => [v, ...(v === "top" || v === "bottom" ? [`${v}.left`, `${v}.right`] : [])]);
const DEGREES = [-200, -95, -44, -16, -7.4, -1.5, 1.5, 7.4, 16, 44, 95, 200];

const drags = actions(() =>
  NODES.flatMap((i) =>
    DELTAS.flatMap((dx, xi) => DELTAS.map((dy, yi) => drag(i, dx, dy, 1 + ((xi + yi) % 6), (i + xi * yi) % 5 === 0, (i + xi + yi) % 3 === 0))),
  ),
);
const resizes = actions(() =>
  NODES.flatMap((i) => HANDLES.flatMap((h, hi) => DELTAS.filter((_, di) => di % 2 === 0).map((d, di) => resize(i, h, d, -d / 2 + di, 1 + ((hi + di) % 4), (hi + di) % 5 === 0, (i + hi + di) % 3 === 0)))),
);
const turns = actions(() => NODES.flatMap((i) => DEGREES.flatMap((deg, di) => [turn(i, deg, 2 + (di % 8), false, false), turn(i, deg, 3, di % 2 === 0, di % 2 === 1)])));
/**
 * One-move turns that land between the reach (2°) and a held target's reach
 * (3°), and just inside the reach: where a hold shows, and a hold that
 * outlived its turn would show on the next turn of the same node.
 */
const NUDGES = [-2.8, -2.5, -1, 1, 2.5, 2.8];
const nudges = actions(() => NODES.flatMap((i) => NUDGES.map((deg) => turn(i, deg, 1, false, false))));

export const uiActions = weighted([
  [10, drags],
  [5, resizes],
  [6, turns],
  [4, nudges],
  [1, actions(() => ["Wait"])],
]);
