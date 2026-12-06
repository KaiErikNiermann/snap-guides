/*
 * Generators and helpers for the property tests of the pure core
 * (`properties.test.ts`). `SNAP_PROPERTY_RUNS` raises the run count (default
 * 200) and `SNAP_PROPERTY_SEED` sets the seed (default 42, so the default
 * suite is deterministic).
 */
import fc from "fast-check";
import { expect } from "vitest";
import { snapBoxes, type Box, type Guide, type SnapOptions, type SnapResult, type Vec } from "../src/core/index.js";

const NUM_RUNS = Number(process.env["SNAP_PROPERTY_RUNS"] ?? "200");
const SEED_ENV = process.env["SNAP_PROPERTY_SEED"];
const SEED = SEED_ENV === undefined ? 42 : Number(SEED_ENV);

/** Runs a property with the shared run count and seed, printing the seed so a failure can be replayed. */
export const check = <Ts extends [unknown, ...unknown[]]>(property: fc.IProperty<Ts>, runs = NUM_RUNS): void => {
  const details = fc.check(property, { numRuns: runs, seed: SEED });
  if (details.failed) {
    throw new Error(`seed ${String(SEED)}:\n${fc.defaultReportMessage(details) ?? "failed"}`);
  }
};

// --- Generators ---

/** Coordinates as callers produce them: integers, halves, thirds, 1/64 px DOM values, arbitrary doubles. */
export const coordinate = (span: number): fc.Arbitrary<number> =>
  fc.oneof(
    fc.integer({ min: -span, max: span }),
    fc.integer({ min: -2 * span, max: 2 * span }).map((n) => n / 2),
    fc.integer({ min: -3 * span, max: 3 * span }).map((n) => n / 3),
    fc.integer({ min: -64 * span, max: 64 * span }).map((n) => n / 64),
    fc.double({ min: -span, max: span, noNaN: true, noDefaultInfinity: true }),
  );

/** Dyadic coordinates only (integers, halves, 1/64), on which translation by an integer is exact. */
export const dyadic = (span: number): fc.Arbitrary<number> =>
  fc.oneof(
    fc.integer({ min: -span, max: span }),
    fc.integer({ min: -2 * span, max: 2 * span }).map((n) => n / 2),
    fc.integer({ min: -64 * span, max: 64 * span }).map((n) => n / 64),
  );

/** Non-negative sizes, zero included (lines and points). */
const size = (coord: (span: number) => fc.Arbitrary<number>): fc.Arbitrary<number> =>
  fc.oneof({ arbitrary: fc.constant(0), weight: 1 }, { arbitrary: coord(150).map(Math.abs), weight: 6 });

const ids = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

const boxArb = (coord: (span: number) => fc.Arbitrary<number>, id: fc.Arbitrary<string | undefined>): fc.Arbitrary<Box> =>
  fc
    .record({ x: coord(300), y: coord(300), width: size(coord), height: size(coord), id })
    .map(({ id: name, ...rest }) => (name === undefined ? rest : { ...rest, id: name }));

/** Reference boxes with distinct ids (or none): a shared id would make two boxes one in the guides. */
export const referencesArb = (coord: (span: number) => fc.Arbitrary<number>): fc.Arbitrary<Box[]> =>
  fc
    .array(boxArb(coord, fc.constant(undefined)), { maxLength: 8 })
    .chain((boxes) =>
      fc
        .array(fc.boolean(), { minLength: boxes.length, maxLength: boxes.length })
        .map((named) => boxes.map((b, i) => (named[i] === true ? { ...b, id: ids[i] ?? `r${String(i)}` } : b))),
    );

export const optionsArb: fc.Arbitrary<SnapOptions> = fc.record(
  {
    threshold: fc.constantFrom(1, 4, 8, 12, 20),
    centers: fc.boolean(),
    roles: fc.constantFrom("any" as const, "same" as const),
    clusterBreak: fc.constantFrom(10, 50, 200, Infinity),
    release: fc.constantFrom(1, 1.5, 2),
    switchAdvantage: fc.constantFrom(0, 2, 5),
    gaps: fc.boolean(),
  },
  { requiredKeys: [] },
);

export const zoomArb = fc.constantFrom(0.25, 0.5, 0.75, 1, 1.5, 2, 4);

export interface Scene {
  readonly moving: Box;
  readonly references: readonly Box[];
  readonly zoom: number;
  readonly options: SnapOptions;
}

export const sceneArb = (coord: (span: number) => fc.Arbitrary<number> = coordinate): fc.Arbitrary<Scene> =>
  fc.record({ moving: boxArb(coord, fc.constant("m")), references: referencesArb(coord), zoom: zoomArb, options: optionsArb });

/**
 * A scene built to reach the gap rules: a row of two to four boxes along one
 * axis that overlap a shared band across it (spaced evenly or not), the
 * moving box near where a rule would put it (beyond either end of the row, or
 * between two of its boxes) give or take twice the threshold, and up to three
 * unrelated boxes. Gaps are on.
 */
export const gapSceneArb = (coord: (span: number) => fc.Arbitrary<number> = dyadic): fc.Arbitrary<Scene> => {
  /** A positive length up to about `span`, at least `min`. */
  const length = (span: number, min: number): fc.Arbitrary<number> => coord(span).map((n) => Math.abs(n) + min);
  const band = fc.record({ low: coord(30).map(Math.abs), size: length(60, 10) });
  const extra = fc.array(boxArb(coord, fc.constant(undefined)), { maxLength: 3 });
  return fc
    .record({
      axis: fc.constantFrom("x" as const, "y" as const),
      sizes: fc.array(length(80, 1), { minLength: 2, maxLength: 4 }),
      even: fc.boolean(),
      gap: length(60, 1),
      gaps: fc.array(length(60, 1), { minLength: 3, maxLength: 3 }),
      across: fc.array(band, { minLength: 4, maxLength: 5 }),
      size: length(60, 1),
      place: fc.nat(),
      jitter: fc.double({ min: -2, max: 2, noNaN: true }),
      extra,
      zoom: zoomArb,
      options: optionsArb.map((o) => ({ ...o, gaps: true })),
    })
    .map(({ axis, sizes, even, gap, gaps, across, size, place, jitter, extra, zoom, options }) => {
      const cross = axis === "x" ? "y" : "x";
      const lowAlong: number[] = [];
      let at = 0;
      for (const [i, s] of sizes.entries()) {
        lowAlong.push(at);
        at += s + (even ? gap : (gaps[i] ?? gap));
      }
      const row = sizes.map((s, i) => {
        const band = across[i] ?? { low: 0, size: 20 };
        const box = { [axis]: lowAlong[i] ?? 0, [cross]: band.low, [axis === "x" ? "width" : "height"]: s, [axis === "x" ? "height" : "width"]: band.size };
        return { ...(box as unknown as Box), id: ids[i] ?? `r${String(i)}` };
      });
      // Candidate spots for the moving box's low edge: beyond either end, or centred in a gap.
      const last = row.at(-1);
      const first = row[0];
      const along = (b: Box): [number, number] => (axis === "x" ? [b.x, b.x + b.width] : [b.y, b.y + b.height]);
      const spots = [
        last ? along(last)[1] + gap : 0,
        first ? along(first)[0] - gap - size : 0,
        ...row.slice(1).map((b, i) => {
          const prev = row[i];
          return prev ? (along(prev)[1] + along(b)[0] - size) / 2 : 0;
        }),
      ];
      const spot = (spots[place % spots.length] ?? 0) + (jitter * (options.threshold ?? DEFAULT_THRESHOLD)) / zoom;
      const band = across[4] ?? across[0] ?? { low: 0, size: 20 };
      const moving = { [axis]: spot, [cross]: band.low, [axis === "x" ? "width" : "height"]: size, [axis === "x" ? "height" : "width"]: band.size, id: "m" } as unknown as Box;
      return { moving, references: [...row, ...extra], zoom, options };
    });
};

/** Angles as editors produce them: none, right angles, 15 degree steps and arbitrary turns either way. */
export const angleArb: fc.Arbitrary<number> = fc.oneof(
  { arbitrary: fc.constant(0), weight: 2 },
  { arbitrary: fc.integer({ min: -4, max: 4 }).map((n) => (n * Math.PI) / 2), weight: 1 },
  { arbitrary: fc.integer({ min: -24, max: 24 }).map((n) => (n * Math.PI) / 12), weight: 2 },
  { arbitrary: fc.double({ min: -2 * Math.PI, max: 2 * Math.PI, noNaN: true }), weight: 3 },
);

/** `box` turned by `angle` (an angle of 0 left off, so unrotated boxes stay as callers write them). */
const turned = (box: Box, angle: number): Box => (angle === 0 ? box : { ...box, angle });

/** A scene whose moving box and references may be rotated. */
export const rotatedSceneArb = (coord: (span: number) => fc.Arbitrary<number> = coordinate): fc.Arbitrary<Scene> =>
  sceneArb(coord).chain((scene) =>
    fc
      .record({ moving: angleArb, references: fc.array(angleArb, { minLength: scene.references.length, maxLength: scene.references.length }) })
      .map((angles) => ({
        ...scene,
        moving: turned(scene.moving, angles.moving),
        references: scene.references.map((r, i) => turned(r, angles.references[i] ?? 0)),
      })),
  );

/** A box with no id, for moving sets and unions. */
export const plainBox = boxArb(coordinate, fc.constant(undefined));

export const run = (scene: Scene): SnapResult => snapBoxes(scene.moving, scene.references, { ...scene.options, zoom: scene.zoom });

// --- Helpers ---

export const AXES = ["x", "y"] as const;
export const DEFAULT_THRESHOLD = 8;

export const corners = (b: Box, centers: boolean): Vec[] => {
  const all = [
    { x: b.x, y: b.y },
    { x: b.x + b.width, y: b.y },
    { x: b.x, y: b.y + b.height },
    { x: b.x + b.width, y: b.y + b.height },
  ];
  return centers ? [...all, { x: b.x + b.width / 2, y: b.y + b.height / 2 }] : all;
};

export const shift = (b: Box, by: Vec): Box => ({ ...b, x: b.x + by.x, y: b.y + by.y });

export const isFiniteResult = (r: SnapResult): boolean =>
  Number.isFinite(r.offset.x) &&
  Number.isFinite(r.offset.y) &&
  r.guides.every((g) => Number.isFinite(g.at) && g.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));

export const near = (a: number, b: number, tol = 1e-6): boolean => Math.abs(a - b) <= tol;

export interface GuideSummary {
  readonly key: string;
  readonly at: number;
}

/** Guides as (axis, role, boxes) keys with their line, sorted, for comparing two results. */
export const summarise = (guides: readonly Guide[], at: (g: Guide) => number = (g) => g.at): GuideSummary[] =>
  guides
    .map((g) => ({ key: `${g.axis}|${g.role}|${g.ids.toSorted((a, b) => a.localeCompare(b)).join(",")}`, at: at(g) }))
    .toSorted((a, b) => a.key.localeCompare(b.key) || a.at - b.at);

/**
 * Expects the same guides up to `tol` on their lines. Guide lines are rounded
 * to 1e-6 (`roundCoordinate`), so a transformed scene's lines can differ from
 * the transformed lines by that much.
 */
export const expectSameGuides = (actual: readonly GuideSummary[], expected: readonly GuideSummary[], tol = 2e-6): void => {
  expect(actual.map((g) => g.key)).toEqual(expected.map((g) => g.key));
  for (const [i, g] of actual.entries()) expect(near(g.at, expected[i]?.at ?? NaN, tol)).toBe(true);
};


export interface Drag {
  readonly start: Box;
  readonly steps: readonly Vec[];
  readonly references: readonly Box[];
  readonly zoom: number;
  readonly options: SnapOptions;
}

const stepArb = fc.record({ x: dyadic(6), y: dyadic(6) });

export const dragArb: fc.Arbitrary<Drag> = fc.record({
  start: boxArb(dyadic, fc.constant("m")),
  steps: fc.array(stepArb, { minLength: 1, maxLength: 30 }),
  references: referencesArb(dyadic),
  zoom: zoomArb,
  options: optionsArb,
});

/** The unsnapped positions of a drag: the start box moved by each running sum of the steps. */
export const positions = (drag: Drag): Box[] => {
  let at = drag.start;
  return drag.steps.map((step) => {
    at = shift(at, step);
    return at;
  });
};


/** One step of a drag whose scene changes: which references are present, and the zoom. */
export interface SceneStep {
  readonly present: readonly boolean[];
  readonly zoom: number;
}

const presentArb = fc.oneof({ arbitrary: fc.constant(true), weight: 5 }, { arbitrary: fc.constant(false), weight: 1 });

/** A drag where references come and go (each gets an id `ref<i>`) and the zoom sometimes changes. */
export const changingDragArb: fc.Arbitrary<{ drag: Drag; scene: SceneStep[] }> = dragArb.chain((drag) => {
  const step = fc.record({
    present: fc.array(presentArb, { minLength: drag.references.length, maxLength: drag.references.length }),
    zoom: fc.oneof({ arbitrary: fc.constant(drag.zoom), weight: 4 }, { arbitrary: zoomArb, weight: 1 }),
  });
  return fc.array(step, { minLength: drag.steps.length, maxLength: drag.steps.length }).map((scene) => ({ drag, scene }));
});

/** The references present at one step, each named `ref<i>` after its index. */
export const presentAt = (references: readonly Box[], step: SceneStep | undefined): Box[] =>
  references.map((r, j) => ({ ...r, id: `ref${String(j)}` })).filter((_, j) => step?.present[j] !== false);
