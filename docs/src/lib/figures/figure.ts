/**
 * The model behind the Concepts page's figures: a scene of boxes in world
 * units, one of which moves, snapped by the real core. The component keeps
 * the unsnapped box (`raw`, where the pointer has dragged it) and draws the
 * snapped one; both are recomputed from `raw` whenever anything changes, so
 * the figure is always what the snapper says for that input.
 */
import {
  boxPoints,
  createSnapper,
  snapAngle,
  type AngleOptions,
  type AngleResult,
  type Box,
  type ResizeHandle,
  type SnapOptions,
  type SnapResult,
  type Snapper,
  type Vec,
} from '@appulsauce/snap-guides';

/** A box in a figure; exactly one has `moving` set. */
export interface FigureBox extends Box {
  readonly id: string;
  readonly label?: string;
  readonly moving?: boolean;
}

/** What the figure does when its moving box is dragged. */
export type FigureMode = 'move' | 'resize' | 'rotate' | 'none';

/** One frame of a figure: the snapped box and what the snapper said. */
export interface Frame {
  readonly box: Box;
  readonly result: SnapResult;
  /** In a rotate figure, what `snapAngle` said. */
  readonly turn?: AngleResult;
}

const NOTHING: SnapResult = {offset: {x: 0, y: 0}, guides: [], gaps: []};

/** The moving box and the references of a scene. */
export const split = (
  boxes: readonly FigureBox[]
): {moving: FigureBox; references: FigureBox[]} => {
  const moving = boxes.find((b) => b.moving);
  if (!moving) throw new Error('a figure needs one box with `moving`');
  return {moving, references: boxes.filter((b) => !b.moving)};
};

/** `box` moved by `d`, with the axis `lock` names held still. */
export const moved = (box: Box, d: Vec, lock?: 'x' | 'y'): Box => ({
  ...box,
  x: box.x + (lock === 'x' ? 0 : d.x),
  y: box.y + (lock === 'y' ? 0 : d.y),
});

/** `box` with the edges `handle` names moved by `d`, sizes kept non-negative by the caller's snapper. */
export const stretched = (box: Box, handle: ResizeHandle, d: Vec): Box => {
  const x0 = box.x + (handle.x === 'low' ? d.x : 0);
  const x1 = box.x + box.width + (handle.x === 'high' ? d.x : 0);
  const y0 = box.y + (handle.y === 'low' ? d.y : 0);
  const y1 = box.y + box.height + (handle.y === 'high' ? d.y : 0);
  return {
    ...box,
    x: Math.min(x0, x1),
    y: Math.min(y0, y1),
    width: Math.abs(x1 - x0),
    height: Math.abs(y1 - y0),
  };
};

/**
 * The resize handle under `p` on `box`, within `reach` world units of an
 * edge: a corner when it is near two edges, a side when near one.
 */
export const handleAt = (
  box: Box,
  p: Vec,
  reach: number
): ResizeHandle | null => {
  const isInside =
    p.x > box.x - reach &&
    p.x < box.x + box.width + reach &&
    p.y > box.y - reach &&
    p.y < box.y + box.height + reach;
  if (!isInside) return null;
  const side = (
    v: number,
    low: number,
    high: number
  ): 'low' | 'high' | undefined => {
    if (Math.abs(v - low) <= reach) return 'low';
    if (Math.abs(v - high) <= reach) return 'high';
    return undefined;
  };
  const x = side(p.x, box.x, box.x + box.width);
  const y = side(p.y, box.y, box.y + box.height);
  return x === undefined && y === undefined
    ? null
    : {...(x && {x}), ...(y && {y})};
};

/** The CSS cursor for a resize handle. */
export const handleCursor = (handle: ResizeHandle): string => {
  if (handle.x && handle.y)
    return handle.x === handle.y ? 'nwse-resize' : 'nesw-resize';
  return handle.x ? 'ew-resize' : 'ns-resize';
};

/** Whether `p` is on `box` as drawn, rotated or not. */
export const isOn = (box: Box, p: Vec): boolean => {
  const angle = box.angle ?? 0;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  // Turn the point back by the box's angle, then test the unrotated box.
  const dx = p.x - cx;
  const dy = p.y - cy;
  const u = dx * Math.cos(angle) + dy * Math.sin(angle);
  const v = -dx * Math.sin(angle) + dy * Math.cos(angle);
  return (
    Math.abs(u) <= Math.abs(box.width) / 2 &&
    Math.abs(v) <= Math.abs(box.height) / 2
  );
};

/** The angle of `p` seen from the centre of `box`, in radians. */
export const bearing = (box: Box, p: Vec): number =>
  Math.atan2(p.y - (box.y + box.height / 2), p.x - (box.x + box.width / 2));

/** `angle` brought into (-pi, pi], for a turn measured between two bearings. */
export const wrapped = (angle: number): number =>
  angle - 2 * Math.PI * Math.ceil((angle - Math.PI) / (2 * Math.PI));

/** Degrees, for an angle in radians. */
export const degrees = (angle: number): number => (angle * 180) / Math.PI;

/** The rotate handle of `box`: `reach` world units above its top centre, turned with it. */
export const rotateHandle = (box: Box, reach: number): Vec => {
  const angle = box.angle ?? 0;
  const d = Math.abs(box.height) / 2 + reach;
  return {
    x: box.x + box.width / 2 + d * Math.sin(angle),
    y: box.y + box.height / 2 - d * Math.cos(angle),
  };
};

/**
 * A snapper for one figure, with the gesture it is in. `frame` snaps `raw`;
 * `mode: 'none'` draws it as it is.
 */
export class FigureSnapper {
  #snapper: Snapper;
  /** What the rotate gesture last snapped to, which `snapAngle` holds past the threshold. */
  #held: AngleResult | undefined;

  constructor(options: SnapOptions) {
    this.#snapper = createSnapper(options);
  }

  /** Forget the held snap: a new gesture starts. */
  reset(): void {
    this.#snapper.reset();
    this.#held = undefined;
  }

  frame(
    mode: FigureMode,
    raw: Box,
    references: readonly Box[],
    zoom: number,
    handle: ResizeHandle | null,
    angle: AngleOptions = {}
  ): Frame {
    if (mode === 'none') return {box: raw, result: NOTHING};
    if (mode === 'rotate') {
      const held = this.#held;
      const turn = snapAngle(raw.angle ?? 0, {
        ...angle,
        references,
        ...(held && {held}),
      });
      this.#held = turn;
      return {box: {...raw, angle: turn.angle}, result: NOTHING, turn};
    }
    if (mode === 'resize' && handle) {
      const result = this.#snapper.resize(raw, handle, references, zoom);
      return {box: result.box, result};
    }
    if (mode === 'resize') return {box: raw, result: NOTHING};
    const result = this.#snapper.snap(raw, references, zoom);
    return {
      box: {...raw, x: raw.x + result.offset.x, y: raw.y + result.offset.y},
      result,
    };
  }
}

/** The five snap points of a box as the core takes them (corners as drawn, then the centre). */
export const snapPoints = (
  box: Box
): readonly {readonly p: Vec; readonly centre: boolean}[] =>
  boxPoints(box).map((point) => ({
    p: {x: point.x, y: point.y},
    centre: point.role === 'center',
  }));

/** The x (or y) coordinates of a box's edge and centre lines on `axis`. */
export const linesOn = (
  box: Box,
  axis: 'x' | 'y',
  hasCentres: boolean
): number[] => {
  const start = axis === 'x' ? box.x : box.y;
  const size = axis === 'x' ? box.width : box.height;
  return hasCentres
    ? [start, start + size / 2, start + size]
    : [start, start + size];
};

/** A setting the reader can change: a choice of values, or a range. */
type Setting =
  | {
      readonly key: keyof SnapOptions | keyof AngleOptions | 'zoom';
      readonly label: string;
      readonly choices: readonly {
        readonly label: string;
        readonly value: SnapOptions[keyof SnapOptions] | AngleOptions['step'];
      }[];
    }
  | {
      readonly key: keyof SnapOptions | keyof AngleOptions | 'zoom';
      readonly label: string;
      readonly range: {
        readonly min: number;
        readonly max: number;
        readonly step: number;
      };
      readonly unit?: string;
      /** Shown as the value times this: 180 / pi shows radians in degrees. */
      readonly factor?: number;
    };

/** What a figure's caption is written from. */
interface FigureView {
  readonly frame: Frame;
  readonly raw: Box;
  readonly values: Readonly<Record<string, unknown>>;
  /** Screen px per world unit. */
  readonly scale: number;
}

/** What the page gives a figure. */
export interface FigureProps {
  /** The scene, in world units; one box has `moving`. */
  boxes: readonly FigureBox[];
  /** The world units the figure spans across and down at zoom 1. */
  width?: number;
  height?: number;
  mode?: FigureMode;
  /** Options for the snapper, or for `snapAngle` in a rotate figure; settings change them live. */
  options?: SnapOptions & AngleOptions;
  /** Hold the moving box still on this axis while it is dragged. */
  lock?: 'x' | 'y';
  /** Draw every box's snap points. */
  points?: boolean;
  /** Shade how far the snapper reaches on this axis. */
  reach?: 'x' | 'y';
  /** Also outline how far a held snap lets go, around the line it holds to. */
  release?: boolean;
  /** What the reader can change. */
  settings?: readonly Setting[];
  /** A one-line account of the current frame, under the figure. */
  describe?: (view: FigureView) => string;
  /** The handle a resize figure opens with, already snapped. */
  handle?: ResizeHandle;
  /** The point a zoomed figure stays centred on; the middle by default. */
  focus?: Vec;
  /** Draw only this axis's guides and gaps: the other one is not the subject. */
  only?: 'x' | 'y';
  /** The figure's accessible name. */
  label: string;
}
