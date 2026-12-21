/*
 * Angle snapping (`snapAngle`): worked examples, then its laws over any
 * angle, options and references.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { snapAngle, type AngleOptions } from "../src/core/index.js";
import { check } from "./arbitraries.js";

const DEG = Math.PI / 180;

describe("snapAngle", () => {
  it("snaps to the nearest 15 degree step within 2 degrees", () => {
    expect(snapAngle(31 * DEG)).toEqual({ angle: 2 * (Math.PI / 12), target: { kind: "step", index: 2 } });
    expect(snapAngle(-44 * DEG)).toEqual({ angle: -3 * (Math.PI / 12), target: { kind: "step", index: -3 } });
  });

  it("leaves an angle more than the threshold from every target alone", () => {
    expect(snapAngle(37 * DEG)).toEqual({ angle: 37 * DEG, target: { kind: "none" } });
  });

  it("counts steps past a whole turn, never jumping back by one", () => {
    const { angle, target } = snapAngle(361 * DEG);
    expect(target).toEqual({ kind: "step", index: 24 });
    expect(angle).toBeCloseTo(2 * Math.PI, 12);
  });

  it("takes a reference's angle, or that angle plus a quarter turn", () => {
    const references = [{ angle: 10 * DEG, id: "a" }];
    expect(snapAngle(11 * DEG, { references })).toEqual({ angle: 10 * DEG, target: { kind: "references", ids: ["a"] } });
    const turned = snapAngle(99 * DEG, { references });
    expect(turned.target).toEqual({ kind: "references", ids: ["a"] });
    expect(turned.angle).toBeCloseTo(100 * DEG, 12);
  });

  it("prefers the nearer target, and a reference on a tie", () => {
    // 29.5 degrees: the step at 30 is 0.5 away, the reference at 28.5 1 away.
    expect(snapAngle(29.5 * DEG, { references: [{ angle: 28.5 * DEG, id: "a" }] }).target).toEqual({ kind: "step", index: 2 });
    // A reference at exactly 30 degrees ties the step: the reference wins.
    expect(snapAngle(31 * DEG, { references: [{ angle: Math.PI / 6, id: "a" }] }).target).toEqual({ kind: "references", ids: ["a"] });
  });

  it("names every reference that offers the target, sorted, and treats a box with no angle as 0", () => {
    const references = [{ id: "c" }, { angle: Math.PI / 2, id: "b" }, { angle: 0 }, { angle: 5 * DEG, id: "z" }];
    expect(snapAngle(1 * DEG, { references, step: 0 })).toEqual({ angle: 0, target: { kind: "references", ids: ["b", "c"] } });
  });

  it("locks to the nearest step whatever the threshold, ignoring references", () => {
    expect(snapAngle(38 * DEG, { lock: true, references: [{ angle: 38 * DEG }] })).toEqual({ angle: 3 * (Math.PI / 12), target: { kind: "step", index: 3 } });
  });

  it("turns steps off with a step of 0 or Infinity", () => {
    for (const step of [0, Infinity]) expect(snapAngle(30.5 * DEG, { step }).target).toEqual({ kind: "none" });
  });

  it("ignores references with a non-finite angle", () => {
    expect(snapAngle(1 * DEG, { step: 0, references: [{ angle: NaN }, { angle: Infinity, id: "x" }] }).target).toEqual({ kind: "none" });
  });

  it("keeps a held target past the threshold, up to release times it, while nothing else is in reach", () => {
    const held = snapAngle(31 * DEG);
    expect(held.target).toEqual({ kind: "step", index: 2 });
    // 32.5 degrees is past the 2 degree threshold but within 1.5 times it.
    expect(snapAngle(32.5 * DEG, { held })).toEqual(held);
    expect(snapAngle(33.5 * DEG, { held }).target).toEqual({ kind: "none" });
    expect(snapAngle(32.5 * DEG, { held, release: 1 }).target).toEqual({ kind: "none" });
  });

  it("lets a held target go for a target within the threshold, or once it is gone", () => {
    const references = [{ angle: 20 * DEG, id: "a" }];
    const held = snapAngle(20 * DEG, { references, step: 0, threshold: 5 * DEG });
    // 26 degrees: the held 20 is 6 away (within 7.5), but the step at 30 is 4 away, within the threshold.
    expect(snapAngle(26 * DEG, { references, threshold: 5 * DEG, held }).target).toEqual({ kind: "step", index: 2 });
    expect(snapAngle(26 * DEG, { references, step: 0, threshold: 5 * DEG, held }).target).toEqual({ kind: "references", ids: ["a"] });
    // The reference turned away: nothing offers 20 degrees any more.
    expect(snapAngle(26 * DEG, { references: [{ angle: 40 * DEG, id: "a" }], step: 0, threshold: 5 * DEG, held }).target).toEqual({ kind: "none" });
    // A different step: 30 degrees is no longer a whole number of 45 degree steps.
    const step = snapAngle(31 * DEG);
    expect(snapAngle(32.5 * DEG, { step: Math.PI / 4, held: step }).target).toEqual({ kind: "none" });
  });

  it("throws a RangeError for values that cannot be meant", () => {
    const bad: [number, AngleOptions][] = [
      [NaN, {}],
      [Infinity, {}],
      [0, { threshold: -1 }],
      [0, { threshold: NaN }],
      [0, { threshold: Infinity }],
      [0, { step: -1 }],
      [0, { step: NaN }],
      [0, { lock: true, step: 0 }],
      [0, { lock: true, step: Infinity }],
      [0, { release: 0.5 }],
      [0, { release: NaN }],
      [0, { release: Infinity }],
    ];
    for (const [angle, options] of bad) expect(() => snapAngle(angle, options)).toThrow(RangeError);
  });
});

const angleArb = fc.double({ min: -20, max: 20, noNaN: true });
/** A reference: any angle, a common one or a non-finite one, with or without an id (ids may repeat). */
const referenceArb = fc.record({ angle: fc.oneof(angleArb, fc.constantFrom(0, Math.PI / 6, NaN)), id: fc.constantFrom("a", "b", "c") }, { requiredKeys: [] });
const optionsArb: fc.Arbitrary<AngleOptions> = fc.record(
  {
    step: fc.constantFrom(0, Infinity, Math.PI / 12, Math.PI / 4, Math.PI / 2, 0.3),
    threshold: fc.constantFrom(0, DEG, 2 * DEG, 5 * DEG, 0.5),
    references: fc.array(referenceArb, { maxLength: 4 }),
    lock: fc.boolean(),
  },
  { requiredKeys: [] },
).filter((o) => !(o.lock === true && (o.step === 0 || o.step === Infinity)));

/** The correction may exceed its bound by float rounding of index * step. */
const slack = (angle: number): number => 1e-12 * (1 + Math.abs(angle));

describe("snapAngle laws", () => {
  it("corrects by at most the threshold, or half a step with lock", async () => {
    await check(
      fc.property(angleArb, optionsArb, (angle, options) => {
        const { angle: snapped } = snapAngle(angle, options);
        const bound = options.lock === true ? (options.step ?? Math.PI / 12) / 2 : (options.threshold ?? 2 * DEG);
        expect(Math.abs(snapped - angle)).toBeLessThanOrEqual(bound + slack(angle));
      }),
    );
  });

  it("is idempotent: snapping the snapped angle again changes nothing", async () => {
    await check(
      fc.property(angleArb, optionsArb, (angle, options) => {
        const first = snapAngle(angle, options);
        expect(snapAngle(first.angle, options)).toEqual(first);
      }),
    );
  });

  it("reports a target whose angle equals the result up to its period", async () => {
    await check(
      fc.property(angleArb, optionsArb, (angle, options) => {
        const { angle: snapped, target } = snapAngle(angle, options);
        const step = options.step ?? Math.PI / 12;
        switch (target.kind) {
          case "none": {
            expect(snapped).toBe(angle);
            break;
          }
          case "step": {
            expect(snapped).toBe(target.index * step);
            break;
          }
          case "references": {
            // Every id named belongs to a reference (ids may repeat) whose angle the result is, up to quarter turns.
            const offers = (r: { angle?: number }): boolean => {
              const turns = (snapped - (r.angle ?? 0)) / (Math.PI / 2);
              return Math.abs(turns - Math.round(turns)) <= 1e-6;
            };
            for (const id of target.ids) expect((options.references ?? []).some((r) => r.id === id && offers(r))).toBe(true);
            break;
          }
        }
      }),
    );
  });

  it("with a held result, still names a target whose angle the result is, within release times the threshold", async () => {
    await check(
      fc.property(angleArb, angleArb, optionsArb, fc.constantFrom(1, 1.5, 3), (first, angle, options, release) => {
        const held = snapAngle(first, { ...options, release });
        const result = snapAngle(angle, { ...options, release, held });
        const threshold = options.threshold ?? 2 * DEG;
        const bound = options.lock === true ? (options.step ?? Math.PI / 12) / 2 : threshold * release;
        expect(Math.abs(result.angle - angle)).toBeLessThanOrEqual(bound + slack(angle) + slack(first));
        // Without a held target in play the result is what it is without one.
        if (result.target.kind === "none" || Math.abs(result.angle - angle) <= threshold) expect(result).toEqual(snapAngle(angle, options));
      }),
    );
  });

  it("does not depend on the order of the references", async () => {
    const withPermutation = optionsArb.chain((options) => {
      const references = options.references ?? [];
      const shuffled = fc.shuffledSubarray([...references], { minLength: references.length, maxLength: references.length });
      return shuffled.map((perm) => ({ options, perm }));
    });
    await check(
      fc.property(angleArb, withPermutation, (angle, { options, perm }) => {
        expect(snapAngle(angle, { ...options, references: perm })).toEqual(snapAngle(angle, options));
      }),
    );
  });
});
