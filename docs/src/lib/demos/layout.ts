/**
 * The boxes the live demos start with, laid out as fractions of the canvas so
 * they fit at any width.
 */
import type {SceneBox} from '../../../../examples/scene.ts';

/** Positions and sizes as fractions of the canvas width and height. */
const LAYOUT = [
  {id: 'a', x: 0.05, y: 0.08, w: 0.24, h: 0.22},
  {id: 'b', x: 0.38, y: 0.16, w: 0.17, h: 0.3},
  {id: 'c', x: 0.66, y: 0.06, w: 0.27, h: 0.17},
  {id: 'd', x: 0.12, y: 0.58, w: 0.2, h: 0.15},
  {id: 'e', x: 0.52, y: 0.64, w: 0.3, h: 0.24},
] as const;

/** The demo boxes for a canvas of `width` by `height`, in whole pixels. */
export const demoBoxes = (width: number, height: number): SceneBox[] =>
  LAYOUT.map((b) => ({
    id: b.id,
    x: Math.round(b.x * width),
    y: Math.round(b.y * height),
    width: Math.round(b.w * width),
    height: Math.round(b.h * height),
  }));
