/*
 * Angle snapping for a box being rotated: its angle locks to fixed steps
 * (15 degrees by default, Excalidraw's SHIFT_LOCKING_ANGLE) or to another
 * box's angle, and the result says which, so an editor can show it.
 */
import type { Box } from "./types.js";

/** 15 degrees, as Excalidraw locks rotation with Shift held. */
const DEFAULT_STEP = Math.PI / 12;
/** 2 degrees. */
const DEFAULT_THRESHOLD = Math.PI / 90;
/** As `SnapOptions.release`: a held target lets go at 1.5 times the threshold. */
const DEFAULT_RELEASE = 1.5;
/** A rectangle looks the same every quarter turn, so a reference's angle repeats every pi/2. */
const QUARTER = Math.PI / 2;
/** Targets closer than this many radians are one target: a reference then wins over a step. */
const TIE = 1e-9;

export interface AngleOptions {
  /**
   * Snap to every multiple of this many radians. Default pi/12 (15 degrees).
   * 0 or `Infinity` turns steps off.
   */
  readonly step?: number;
  /** How close, in radians, the angle must come to a target to snap. Default pi/90 (2 degrees). */
  readonly threshold?: number;
  /**
   * Boxes whose angle the rotated box may take: each offers its `angle` (0
   * when absent) plus every multiple of pi/2.
   */
  readonly references?: readonly Pick<Box, "angle" | "id">[];
  /**
   * Snap to the nearest step whatever the threshold, ignoring references, as
   * an editor does while Shift is held. Needs steps.
   */
  readonly lock?: boolean;
  /**
   * What the previous move of the same gesture snapped to. Its target is kept
   * past the threshold, up to `release` times it, while no other target is
   * within the threshold and the target is still there (the same step, or a
   * reference that still offers the angle), so the angle does not flicker at
   * the edge of its reach. Pass each move's result to the next; leave it out
   * at the start of a gesture.
   */
  readonly held?: AngleResult;
  /** How far past the threshold a held target is kept, as a multiple of it. Default 1.5; 1 keeps nothing extra. */
  readonly release?: number;
}

/** What an angle snapped to. */
export type AngleTarget =
  | { readonly kind: "none" }
  /** The angle is `index` times the step (`index` counts whole turns too, and may be negative). */
  | { readonly kind: "step"; readonly index: number }
  /** The angle is that of these references, up to quarter turns (`ids` of those that have one, sorted). */
  | { readonly kind: "references"; readonly ids: readonly string[] };

export interface AngleResult {
  /** The snapped angle: the input plus a correction within the threshold (half a step with `lock`). */
  readonly angle: number;
  readonly target: AngleTarget;
}

/** Drops the sign of a zero, so equal targets compare and print equal (`-0 + 0` is `0`). */
const unsigned = (value: number): number => value + 0;

/** The value `base + n * period` nearest `angle`. */
const nearestOn = (angle: number, base: number, period: number): number => unsigned(base + Math.round((angle - base) / period) * period);

const check = (angle: number, step: number, threshold: number, release: number): void => {
  if (!(Number.isFinite(release) && release >= 1)) throw new RangeError(`snap-guides: release must be a finite number, 1 or more, got ${String(release)}`);
  if (!Number.isFinite(angle)) throw new RangeError(`snap-guides: the angle must be finite, got ${String(angle)}`);
  if (Number.isNaN(step) || step < 0) throw new RangeError(`snap-guides: step must be 0 or more (Infinity for none), got ${String(step)}`);
  if (!(Number.isFinite(threshold) && threshold >= 0)) throw new RangeError(`snap-guides: threshold must be a finite number of radians, 0 or more, got ${String(threshold)}`);
};

/** The nearest reference target within `threshold`, with the ids of every reference that offers it. */
const nearestReference = (angle: number, references: AngleOptions["references"], threshold: number): { at: number; ids: string[] } | undefined => {
  const targets = (references ?? [])
    .map((r) => ({ at: nearestOn(angle, r.angle ?? 0, QUARTER), id: r.id }))
    .filter((t) => Number.isFinite(t.at) && Math.abs(t.at - angle) <= threshold)
    // Nearest first, then the lower angle, so the order of the references does not matter.
    .toSorted((a, b) => Math.abs(a.at - angle) - Math.abs(b.at - angle) || a.at - b.at);
  const [first] = targets;
  if (!first) return undefined;
  const ids = new Set<string>();
  for (const t of targets) if (t.id !== undefined && Math.abs(t.at - first.at) <= TIE) ids.add(t.id);
  return { at: first.at, ids: [...ids].toSorted((a, b) => a.localeCompare(b)) };
};

/** The held result again, when its target is still there and within `reach` of `angle`. */
const keptHeld = (angle: number, held: AngleResult | undefined, step: number, references: AngleOptions["references"], reach: number): AngleResult | undefined => {
  if (!held || Math.abs(held.angle - angle) > reach) return undefined;
  switch (held.target.kind) {
    case "none": {
      return undefined;
    }
    case "step": {
      return step > 0 && Number.isFinite(step) && Math.abs(held.target.index * step - held.angle) <= TIE ? held : undefined;
    }
    case "references": {
      // Still offered by some reference: the nearest reference target with no reach at all.
      const still = nearestReference(held.angle, references, TIE);
      return still ? { angle: held.angle, target: { kind: "references", ids: still.ids } } : undefined;
    }
  }
};

/**
 * Snaps `angle` (radians, clockwise on screen, as `Box.angle`) to the nearest
 * step or reference angle within the threshold, a reference winning a tie.
 * Call it on every move of a rotate gesture with the unsnapped angle, and
 * the previous move's result as `held`.
 *
 * Throws a RangeError for a non-finite angle, a negative or non-finite
 * threshold, a negative or NaN step, a release under 1 or not finite, or
 * `lock` with steps off. References
 * with a non-finite angle are ignored.
 */
export const snapAngle = (angle: number, options: AngleOptions = {}): AngleResult => {
  const { step = DEFAULT_STEP, threshold = DEFAULT_THRESHOLD, references, lock = false, held, release = DEFAULT_RELEASE } = options;
  check(angle, step, threshold, release);
  const hasSteps = step > 0 && Number.isFinite(step);
  if (lock && !hasSteps) throw new RangeError("snap-guides: lock snaps to steps, but steps are off (step 0 or Infinity)");
  const index = hasSteps ? unsigned(Math.round(angle / step)) : undefined;
  const stepped = index === undefined ? undefined : { angle: unsigned(index * step), target: { kind: "step", index } as const };
  if (lock && stepped) return stepped;

  const reference = nearestReference(angle, references, threshold);
  const stepDistance = stepped && Math.abs(stepped.angle - angle) <= threshold ? Math.abs(stepped.angle - angle) : Infinity;
  if (reference && Math.abs(reference.at - angle) <= stepDistance + TIE) return { angle: reference.at, target: { kind: "references", ids: reference.ids } };
  if (stepped && stepDistance !== Infinity) return stepped;
  return keptHeld(angle, held, step, references, threshold * release) ?? { angle, target: { kind: "none" } };
};
