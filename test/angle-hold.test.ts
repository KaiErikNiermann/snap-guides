/*
 * The angle hold: `snapAngle` with `held` and `release`, and the rotate
 * gesture that passes each result to the next move. A reference model,
 * written from the documented rule rather than from angle.ts, is compared
 * with the gesture over random turns; laws cover any `held`, even one that
 * no snap could have returned.
 *
 * The rule (AngleOptions.held): a fresh target within the threshold wins, and
 * `lock` snaps to a step whatever was held. Otherwise the held target is kept
 * while the angle is within `release` times the threshold of it and it is
 * still there: the same step (index times the step is its angle), or a
 * reference that still offers its angle up to quarter turns.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { snapAngle, type AngleOptions, type AngleResult, type AngleTarget } from "../src/core/index.js";
import { createRotateGesture } from "../src/flow/index.js";
import { check } from "./arbitraries.js";

const DEG = Math.PI / 180;
const QUARTER = Math.PI / 2;
/** Well above float error on these angles, well below any gap a test means. */
const SAME = 1e-9;

type Reference = { readonly angle?: number; readonly id?: string };

/** How far `x` is from the nearest multiple of `period`. */
const offGrid = (x: number, period: number): number => Math.abs(x - Math.round(x / period) * period);

/** The ids of the references that offer `angle`, sorted, or undefined when none does. */
const offeredBy = (angle: number, references: readonly Reference[]): string[] | undefined => {
  const offers = references.filter((r) => Number.isFinite(r.angle ?? 0) && offGrid(angle - (r.angle ?? 0), QUARTER) <= SAME);
  const ids = offers.map((r) => r.id).filter((id) => id !== undefined);
  return offers.length === 0 ? undefined : [...new Set(ids)].toSorted((a, b) => a.localeCompare(b));
};

const isStepOn = (step: number): boolean => step > 0 && Number.isFinite(step);

/** One move of the model: what `snapAngle` should return given the previous result. */
const modelMove = (held: AngleResult | undefined, angle: number, options: AngleOptions): AngleResult => {
  // The callers pass no `held` in `options`: the model holds it itself.
  const fresh = snapAngle(angle, options);
  const reach = (options.threshold ?? 2 * DEG) * (options.release ?? 1.5);
  if (!held || options.lock === true || fresh.target.kind !== "none" || Math.abs(held.angle - angle) > reach) return fresh;
  const step = options.step ?? Math.PI / 12;
  switch (held.target.kind) {
    case "none": {
      return fresh;
    }
    case "step": {
      return isStepOn(step) && Math.abs(held.target.index * step - held.angle) <= SAME ? held : fresh;
    }
    case "references": {
      const ids = offeredBy(held.angle, options.references ?? []);
      return ids ? { angle: held.angle, target: { kind: "references", ids } } : fresh;
    }
  }
};

const referenceArb: fc.Arbitrary<Reference> = fc.record(
  { angle: fc.oneof(fc.double({ min: -7, max: 7, noNaN: true }), fc.constantFrom(0, 20 * DEG, Math.PI / 6, NaN)), id: fc.constantFrom("a", "b", "c") },
  { requiredKeys: [] },
);
const gestureOptionsArb = fc.record({
  step: fc.constantFrom(0, Infinity, Math.PI / 12, Math.PI / 4, 0.3),
  threshold: fc.constantFrom(0, DEG, 2 * DEG, 5 * DEG),
  release: fc.constantFrom(1, 1.5, 2, 4),
});
/** A move: how far the pointer turned since the last one, the keys held, and which references are there. */
const moveArb = fc.record({
  by: fc.oneof(fc.double({ min: -4 * DEG, max: 4 * DEG, noNaN: true }), fc.constantFrom(0, DEG, -DEG, 0.5 * DEG)),
  shiftKey: fc.boolean(),
  altKey: fc.boolean(),
  scene: fc.nat(2),
  end: fc.boolean(),
});
const turnArb = fc.record({
  start: fc.double({ min: -7, max: 7, noNaN: true }),
  options: gestureOptionsArb,
  /** Up to three reference sets; each move sees one, so references come and go mid-turn. */
  scenes: fc.array(fc.array(referenceArb, { maxLength: 3 }), { minLength: 1, maxLength: 3 }),
  moves: fc.array(moveArb, { minLength: 1, maxLength: 40 }),
});

describe("rotate gesture hold, against the model", () => {
  it("returns what the model does on every move, with references changing and Alt, Shift and ends between", async () => {
    await check(
      fc.property(turnArb, ({ start, options, scenes, moves }) => {
        if (options.step === 0 || options.step === Infinity) moves = moves.map((m) => ({ ...m, shiftKey: false }));
        const targets: AngleTarget[] = [];
        const gesture = createRotateGesture(options, (t) => {
          targets.push(t);
        });
        let held: AngleResult | undefined;
        let raw = start;
        for (const move of moves) {
          raw += move.by;
          const references = scenes[move.scene % scenes.length] ?? [];
          const got = gesture.move(move, raw, () => references);
          // Suspended, the angle is left alone; the hold is forgotten then and at an end.
          const want = move.altKey ? undefined : modelMove(held, raw, { ...options, references, lock: move.shiftKey });
          expect(got).toBe(want?.angle ?? raw);
          if (want) expect(targets.at(-1)).toEqual(want.target);
          held = want;
          if (!move.end) continue;
          gesture.end();
          held = undefined;
        }
      }),
    );
  });
});

/** Any result, including ones no snap could return: a step whose angle is off its index, ids nobody has. */
const heldArb: fc.Arbitrary<AngleResult> = fc.record({
  angle: fc.double({ min: -7, max: 7, noNaN: true }),
  target: fc.oneof(
    fc.constant<AngleTarget>({ kind: "none" }),
    fc.integer({ min: -30, max: 30 }).map((index): AngleTarget => ({ kind: "step", index })),
    fc.subarray(["a", "b", "z"]).map((ids): AngleTarget => ({ kind: "references", ids })),
  ),
});
const optionsArb = fc.record({
  step: fc.constantFrom(0, Infinity, Math.PI / 12, Math.PI / 4, 0.3),
  threshold: fc.constantFrom(0, DEG, 2 * DEG, 5 * DEG),
  release: fc.constantFrom(1, 1.5, 2, 4),
  references: fc.array(referenceArb, { maxLength: 4 }),
});
const angleArb = fc.double({ min: -7, max: 7, noNaN: true });
/** A held result an earlier move could have returned: the snap of an angle near this one. */
const nearbyHeldArb = fc.tuple(angleArb, fc.double({ min: -10 * DEG, max: 10 * DEG, noNaN: true }), optionsArb);

describe("snapAngle hold laws", () => {
  it("moves the angle at most release times the threshold, and names a target the result really is", async () => {
    await check(
      fc.property(angleArb, optionsArb, heldArb, (angle, options, held) => {
        const result = snapAngle(angle, { ...options, held });
        expect(Math.abs(result.angle - angle)).toBeLessThanOrEqual(options.threshold * options.release + 1e-12 * (1 + Math.abs(angle)));
        switch (result.target.kind) {
          case "none": {
            expect(result.angle).toBe(angle);
            break;
          }
          case "step": {
            expect(result.angle).toBeCloseTo(result.target.index * options.step, 9);
            break;
          }
          case "references": {
            expect(result.target.ids).toEqual(offeredBy(result.angle, options.references));
            break;
          }
        }
      }),
    );
  });

  it("returns either the fresh snap or the held result, never anything else", async () => {
    await check(
      fc.property(angleArb, optionsArb, heldArb, (angle, options, held) => {
        const result = snapAngle(angle, { ...options, held });
        const fresh = snapAngle(angle, options);
        if (result.angle === fresh.angle) {
          expect(result).toEqual(fresh);
          return;
        }
        expect(fresh.target).toEqual({ kind: "none" });
        expect(result.angle).toBe(held.angle);
        expect(result.target.kind).toBe(held.target.kind);
      }),
    );
  });

  it("with release 1, holds nothing a fresh snap would not take", async () => {
    await check(
      fc.property(nearbyHeldArb, ([angle, by, options]) => {
        const held = snapAngle(angle - by, options);
        expect(snapAngle(angle, { ...options, release: 1, held })).toEqual(snapAngle(angle, { ...options, release: 1 }));
      }),
    );
  });

  it("is idempotent with its own result held: snapping the snapped angle again changes nothing", async () => {
    await check(
      fc.property(nearbyHeldArb, ([angle, by, options]) => {
        const held = snapAngle(angle - by, options);
        const first = snapAngle(angle, { ...options, held });
        expect(snapAngle(first.angle, { ...options, held: first })).toEqual(first);
      }),
    );
  });

  it("lets go once the angle is past release times the threshold, and does not take the target back until it is within the threshold", () => {
    // A slow turn away from a step and back: held to 3 degrees on the way out, taken again only within 2 on the way back.
    const gesture = createRotateGesture({}, () => {});
    const path = [30, 31.5, 32.5, 33.1, 32.5, 32.1, 31.9].map((d) => d * DEG);
    const got = path.map((a) => gesture.move({ altKey: false, shiftKey: false }, a, () => []) / DEG);
    const want = [30, 30, 30, 33.1, 32.5, 32.1, 30];
    for (const [i, w] of want.entries()) expect(got[i]).toBeCloseTo(w, 9);
  });
});
