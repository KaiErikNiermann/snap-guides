/**
 * The scenes of the Concepts page, one per section. Each shows only the idea
 * of its section: the other axis is held still or left undrawn, gaps are off
 * unless they are the subject, and the settings are the options that section
 * names. Coordinates are world units; the figure is 640 wide at zoom 1.
 */
import type {Box} from '@appulsauce/snap-guides';
import {
  degrees,
  linesOn,
  wrapped,
  type FigureBox,
  type FigureProps,
} from './figure.ts';

const box = (
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  isMoving = false
): FigureBox => ({id, label: id, x, y, width, height, moving: isMoving});

const NAMES = {
  x: ['left edge', 'centre', 'right edge'],
  y: ['top', 'middle', 'bottom'],
} as const;

/** The name of the line of `b` at `at` on `axis`, if it has one there. */
const lineName = (b: Box, axis: 'x' | 'y', at: number): string | undefined => {
  const i = linesOn(b, axis, true).findIndex((v) => Math.abs(v - at) < 1e-6);
  return i === -1 ? undefined : NAMES[axis][i];
};

/** The closest pair of lines on x, one of `moving` and one of a reference, in screen px. */
const closest = (
  moving: Box,
  references: readonly FigureBox[],
  scale: number
): {px: number; mine: string; theirs: string; id: string} => {
  let best = {px: Infinity, mine: '', theirs: '', id: ''};
  const mine = linesOn(moving, 'x', true);
  for (const r of references)
    for (const [j, at] of linesOn(r, 'x', true).entries())
      for (const [i, v] of mine.entries()) {
        const px = Math.abs(v - at) * scale;
        if (px < best.px)
          best = {
            px,
            mine: NAMES.x[i] ?? '',
            theirs: NAMES.x[j] ?? '',
            id: r.id,
          };
      }
  return best;
};

const px = (n: number): string => `${n.toFixed(1)} px`;
const units = (n: number): string =>
  Number.isSafeInteger(n) ? String(n) : n.toFixed(1);

const reachScene = {
  boxes: [box('A', 80, 40, 160, 70), box('B', 244, 150, 120, 50, true)],
  references: [box('A', 80, 40, 160, 70)],
};

const boxes: FigureProps = {
  label: 'A box and its four numbers',
  mode: 'none',
  height: 200,
  boxes: [box('box', 200, 50, 240, 100, true)],
  describe: ({raw}) =>
    `x ${units(raw.x)}, y ${units(raw.y)}, width ${units(raw.width)}, height ${units(raw.height)}`,
};

const points: FigureProps = {
  label: 'The snap points of two boxes',
  points: true,
  options: {gaps: false, centers: true, roles: 'any'},
  boxes: [box('A', 80, 80, 180, 80), box('B', 400, 33, 140, 100, true)],
  settings: [
    {
      key: 'centers',
      label: 'centers',
      choices: [
        {label: 'on', value: true},
        {label: 'off', value: false},
      ],
    },
    {
      key: 'roles',
      label: 'roles',
      choices: [
        {label: 'any', value: 'any'},
        {label: 'same', value: 'same'},
      ],
    },
  ],
  describe: ({frame}) => {
    const guide = frame.result.guides[0];
    if (!guide)
      return 'No pair of points is within reach, so B stays where it is';
    const a = box('A', 80, 80, 180, 80);
    return `B's ${lineName(frame.box, guide.axis, guide.at) ?? 'point'} meets A's ${lineName(a, guide.axis, guide.at) ?? 'point'}`;
  },
};

const reach: FigureProps = {
  label: 'The threshold: how close a line must come to snap',
  height: 220,
  lock: 'y',
  reach: 'x',
  only: 'x',
  options: {gaps: false, threshold: 8},
  boxes: reachScene.boxes,
  settings: [
    {
      key: 'threshold',
      label: 'threshold',
      range: {min: 2, max: 32, step: 1},
      unit: ' px',
    },
  ],
  describe: ({raw, values, scale}) => {
    const c = closest(raw, reachScene.references, scale);
    const t = Number(values['threshold']);
    return c.px <= t + 1e-6
      ? `B's ${c.mine} is ${px(c.px)} from A's ${c.theirs}: within ${t} px, so it snaps`
      : `B's nearest line is ${px(c.px)} from A's: past ${t} px, so B stays where it is`;
  },
};

const near = box('N', 120, 105, 60, 60);
const far = box('F', 580, 98, 50, 60);
const cluster: FigureProps = {
  label: 'The nearest group wins over a far box',
  lock: 'x',
  only: 'y',
  options: {gaps: false, clusterBreak: 200},
  boxes: [box('B', 40, 100, 60, 60, true), near, far],
  settings: [
    {
      key: 'clusterBreak',
      label: 'clusterBreak',
      choices: [
        {label: '200', value: 200},
        {label: 'Infinity', value: Infinity},
      ],
    },
  ],
  describe: ({frame, values, scale}) => {
    const ids = new Set(frame.result.guides.flatMap((g) => g.ids));
    const by = px(Math.abs(frame.result.offset.y) * scale);
    if (ids.has('N'))
      return `B snaps to N, ${by} away: F is a hair closer, but far off`;
    if (ids.has('F'))
      return Number.isFinite(Number(values['clusterBreak']))
        ? `B snaps to F, ${by} away: at this width F is near enough to join N`
        : `B snaps to F, ${by} away: with no break, the smallest offset wins`;
    return 'Nothing within reach';
  },
};

const hysteresis: FigureProps = {
  label: 'A held snap lets go only past the release distance',
  height: 220,
  lock: 'y',
  reach: 'x',
  only: 'x',
  release: true,
  options: {gaps: false, threshold: 8, release: 1.5},
  boxes: reachScene.boxes,
  settings: [
    {
      key: 'release',
      label: 'release',
      range: {min: 1, max: 3, step: 0.25},
      unit: '×',
    },
  ],
  describe: ({frame, raw, values, scale}) => {
    if (frame.result.guides.length === 0)
      return 'Free: B follows the pointer until a line comes within the threshold again';
    const t = Number(values['threshold']);
    const r = Number(values['release']);
    const c = closest(raw, reachScene.references, scale);
    return c.px <= t + 1e-6
      ? `Snapped: ${px(c.px)} off, within the threshold of ${t} px`
      : `Held: ${px(c.px)} off, past the threshold but within ${units(r)} × ${t} = ${units(r * t)} px`;
  },
};

const guides: FigureProps = {
  label: 'One guide through every box on the line',
  only: 'y',
  options: {gaps: false},
  boxes: [
    box('A', 30, 60, 100, 50),
    box('B', 160, 60, 100, 80),
    box('C', 290, 60, 100, 110),
    box('M', 480, 63, 120, 120, true),
  ],
  describe: ({frame}) => {
    const [guide, ...rest] = frame.result.guides;
    if (!guide) return 'No guide: nothing lines up';
    const on = (g: typeof guide): string =>
      `y ${units(g.at)} through ${g.ids.join(', ')} and M`;
    return [guide, ...rest].map((g) => on(g)).join('; ');
  },
};

const gaps: FigureProps = {
  label: 'Equal spacing: continuing a gap, or sitting midway',
  lock: 'y',
  only: 'x',
  options: {gaps: true},
  boxes: [
    box('A', 40, 80, 80, 80),
    box('B', 160, 80, 80, 80),
    box('C', 520, 80, 80, 80),
    box('M', 283, 80, 80, 80, true),
  ],
  describe: ({frame}) => {
    const gap = frame.result.gaps[0];
    if (!gap) return 'No equal spacing within reach';
    return gap.kind === 'continue'
      ? `Continues the gap of ${units(gap.length)} units between A and B`
      : `Sits midway between B and C, ${units(gap.length)} units from each`;
  },
};

const resize: FigureProps = {
  label: 'Resizing snaps only the dragged edge',
  mode: 'resize',
  only: 'x',
  options: {gaps: false},
  handle: {x: 'high'},
  boxes: [box('A', 420, 140, 140, 70), box('B', 80, 40, 336, 80, true)],
  describe: ({frame}) => {
    const guide = frame.result.guides[0];
    if (!guide)
      return 'No dragged edge within reach: the box takes the size it is dragged to';
    const a = box('A', 420, 140, 140, 70);
    return `The dragged edge lines up with A's ${lineName(a, guide.axis, guide.at) ?? 'line'}; the other edges stay put`;
  },
};

const zoom: FigureProps = {
  label: 'The threshold stays the same on screen at any zoom',
  height: 220,
  focus: {x: 242, y: 130},
  lock: 'y',
  reach: 'x',
  only: 'x',
  options: {gaps: false, threshold: 8},
  boxes: reachScene.boxes,
  settings: [
    {
      key: 'zoom',
      label: 'zoom',
      range: {min: 0.5, max: 3, step: 0.25},
      unit: '×',
    },
  ],
  describe: ({values, scale}) =>
    `The threshold of ${Number(values['threshold'])} screen px is ${(Number(values['threshold']) / scale).toFixed(1)} units of the scene here`,
};

/** A square of 90 units turned 45 degrees: its corners are 45 * sqrt 2 from its centre. */
const diamond: FigureBox = {
  ...box('M', 355, 84, 90, 90, true),
  angle: Math.PI / 4,
};

const rotation: FigureProps = {
  label: 'A rotated box snaps by its corners as drawn',
  lock: 'x',
  only: 'y',
  points: true,
  options: {gaps: false},
  boxes: [box('A', 80, 60, 180, 110), diamond],
  describe: ({frame}) => {
    const guide = frame.result.guides[0];
    if (!guide) return "None of M's points is within reach of A's lines";
    const middle = frame.box.y + frame.box.height / 2;
    const a = box('A', 80, 60, 180, 110);
    const theirs = `A's ${lineName(a, 'y', guide.at) ?? 'line'}`;
    if (Math.abs(guide.at - middle) < 1e-6)
      return `M's centre lines up with ${theirs}`;
    return `M's ${guide.at < middle ? 'top' : 'bottom'} corner, as drawn, lines up with ${theirs}`;
  },
};

const DEGREE = Math.PI / 180;

/** An angle in degrees for a caption, in (-180, 180]. */
const deg = (angle: number): string => {
  const tenths = Math.round(degrees(wrapped(angle)) * 10);
  return `${units(tenths / 10)}°`;
};

const angles: FigureProps = {
  label: "A box being rotated locks to steps or to another box's angle",
  mode: 'rotate',
  height: 220,
  options: {step: Math.PI / 12, threshold: 5 * DEGREE},
  boxes: [
    {...box('A', 80, 70, 120, 80), angle: 20 * DEGREE},
    {...box('M', 270, 80, 100, 60, true), angle: 21.4 * DEGREE},
    box('B', 450, 70, 120, 80),
  ],
  settings: [
    {
      key: 'step',
      label: 'step',
      choices: [
        {label: '15°', value: Math.PI / 12},
        {label: '45°', value: Math.PI / 4},
        {label: 'off', value: 0},
      ],
    },
    {
      key: 'threshold',
      label: 'threshold',
      range: {min: 0, max: 10 * DEGREE, step: DEGREE},
      unit: '°',
      factor: 1 / DEGREE,
    },
  ],
  describe: ({frame, values}) => {
    const turn = frame.turn;
    if (!turn) return '';
    switch (turn.target.kind) {
      case 'references': {
        return `M takes the angle of ${turn.target.ids.join(' and ')}, up to quarter turns: ${deg(turn.angle)}`;
      }
      case 'step': {
        return `M locks to ${deg(turn.angle)}, a whole number of steps`;
      }
      case 'none': {
        return `M is at ${deg(turn.angle)}: no step or box angle within ${deg(Number(values['threshold']))}`;
      }
    }
  },
};

/** Every scene, by the section it illustrates. */
export const scenes = {
  boxes,
  points,
  reach,
  cluster,
  hysteresis,
  guides,
  gaps,
  resize,
  rotation,
  angles,
  zoom,
};
