/**
 * What every example starts from: the options they share and the five boxes
 * they show when given none.
 */
import type { Box, SnapOptions } from "@appulsauce/snap-guides";

/** A box an example draws: it needs an `id` to be found again. */
export type SceneBox = Box & { readonly id: string };

export interface SceneOptions extends SnapOptions {
  /** The boxes to show, in the example's own units. */
  readonly boxes?: readonly SceneBox[];
}

export const DEFAULT_BOXES: readonly SceneBox[] = [
  { id: "a", x: 40, y: 40, width: 160, height: 90 },
  { id: "b", x: 280, y: 70, width: 120, height: 120 },
  { id: "c", x: 470, y: 30, width: 180, height: 70 },
  { id: "d", x: 90, y: 230, width: 140, height: 60 },
  { id: "e", x: 360, y: 260, width: 200, height: 100 },
];
