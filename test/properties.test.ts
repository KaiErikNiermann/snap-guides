/*
 * Property tests for the pure core: laws that must hold for every scene the
 * generators make, checked with fast-check. `SNAP_PROPERTY_RUNS` raises the
 * run count (default 200) and `SNAP_PROPERTY_SEED` replays one seed; every
 * failure prints its seed and shrunk counterexample.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { EPSILON, createSnapper, snapBoxes, unionBox, type Box, type SnapOptions } from "../src/core/index.js";
import { HysteresisModel } from "./hysteresis-model.js";
import {
  AXES,
  changingDragArb,
  presentAt,
  DEFAULT_THRESHOLD,
  check,
  corners,
  dragArb,
  dyadic,
  expectSameGuides,
  isFiniteResult,
  near,
  coordinate,
  optionsArb,
  plainBox,
  positions,
  referencesArb,
  run,
  sceneArb,
  shift,
  summarise,
  zoomArb,
} from "./arbitraries.js";

/**
 * How far, in world units, a point may sit from its guide's line at `zoom`:
 * the core counts points within EPSILON screen pixels as aligned, and one
 * guide may gather points up to that far apart on either side of its line.
 */
const onLine = (zoom: number): number => (2 * EPSILON) / zoom;

const movingSet = fc.array(plainBox, { minLength: 1, maxLength: 4 });

// --- Properties ---

describe("snapBoxes laws", () => {
  it("returns finite offsets and guides for finite input and positive finite zoom", async () => {
    await check(
      fc.property(sceneArb(), (scene) => {
        expect(isFiniteResult(run(scene))).toBe(true);
      }),
    );
  });

  it("moves each axis by at most threshold / zoom", async () => {
    await check(
      fc.property(sceneArb(), (scene) => {
        const reach = (scene.options.threshold ?? DEFAULT_THRESHOLD) / scene.zoom;
        const { offset } = run(scene);
        expect(Math.abs(offset.x)).toBeLessThanOrEqual(reach + EPSILON / scene.zoom);
        expect(Math.abs(offset.y)).toBeLessThanOrEqual(reach + EPSILON / scene.zoom);
      }),
    );
  });

  it("explains every guide: it passes through a snapped moving point and a reference point, and its points lie on it", async () => {
    await check(
      fc.property(sceneArb(), (scene) => {
        const { offset, guides } = run(scene);
        const tolerance = onLine(scene.zoom);
        const centers = scene.options.centers ?? true;
        const moved = corners(shift(scene.moving, offset), centers);
        const targets = scene.references.flatMap((r) => corners(r, centers));
        for (const g of guides) {
          expect(moved.some((p) => near(p[g.axis], g.at, tolerance))).toBe(true);
          expect(targets.some((p) => near(p[g.axis], g.at, tolerance))).toBe(true);
          for (const p of g.points) expect(near(p[g.axis], g.at, tolerance)).toBe(true);
        }
      }),
    );
  });

  it("draws a guide or a gap on every axis it snapped", async () => {
    await check(
      fc.property(sceneArb(), (scene) => {
        const { offset, guides, gaps } = run(scene);
        for (const axis of AXES) {
          if (offset[axis] !== 0) expect(guides.some((g) => g.axis === axis) || gaps.some((g) => g.axis === axis)).toBe(true);
        }
      }),
    );
  });

  it("sorts guide points along the guide with no repeats", async () => {
    await check(
      fc.property(sceneArb(), (scene) => {
        for (const g of run(scene).guides) {
          const across = g.axis === "x" ? "y" : "x";
          const along = g.points.map((p) => p[across]);
          expect(along).toEqual(along.toSorted((a, b) => a - b));
          const keys = g.points.map((p) => `${String(p.x)},${String(p.y)}`);
          expect(new Set(keys).size).toBe(keys.length);
        }
      }),
    );
  });

  it("is unchanged by an integer translation of the whole scene (dyadic coordinates, exact)", async () => {
    await check(
      fc.property(sceneArb(dyadic), fc.integer({ min: -100_000, max: 100_000 }), fc.integer({ min: -100_000, max: 100_000 }), (scene, dx, dy) => {
        const by = { x: dx, y: dy };
        const base = run(scene);
        const moved = run({ ...scene, moving: shift(scene.moving, by), references: scene.references.map((r) => shift(r, by)) });
        expect(moved.offset).toEqual(base.offset);
        expectSameGuides(summarise(moved.guides), summarise(base.guides, (g) => g.at + by[g.axis]));
      }),
    );
  });

  it("scales offsets by s when the world is scaled by a power of two s and the zoom by 1/s", async () => {
    await check(
      fc.property(sceneArb(dyadic), fc.integer({ min: -8, max: 8 }), (scene, k) => {
        const s = 2 ** k;
        const scale = (b: Box): Box => ({ ...b, x: b.x * s, y: b.y * s, width: b.width * s, height: b.height * s });
        const base = run(scene);
        const scaled = run({ ...scene, moving: scale(scene.moving), references: scene.references.map((b) => scale(b)), zoom: scene.zoom / s });
        expect(scaled.offset).toEqual({ x: base.offset.x * s, y: base.offset.y * s });
        expectSameGuides(summarise(scaled.guides), summarise(base.guides, (g) => g.at * s), 2e-6 * Math.max(1, s));
      }),
    );
  });

  it("moves several boxes exactly as their union box", async () => {
    await check(
      fc.property(movingSet, referencesArb(coordinate), optionsArb, (moving, references, options) => {
        expect(snapBoxes(moving, references, options)).toEqual(snapBoxes(unionBox(moving), references, options));
      }),
    );
  });

  it("unionBox holds every corner of boxes with non-negative sizes", async () => {
    await check(
      fc.property(movingSet, (boxes) => {
        const u = unionBox(boxes);
        const points = boxes.flatMap((b) => corners(b, false));
        for (const p of points) {
          expect(p.x).toBeGreaterThanOrEqual(u.x);
          expect(p.y).toBeGreaterThanOrEqual(u.y);
          expect(p.x).toBeLessThanOrEqual(u.x + u.width + EPSILON);
          expect(p.y).toBeLessThanOrEqual(u.y + u.height + EPSILON);
        }
      }),
    );
  });

  it("returns no offset and no guides with no references", async () => {
    await check(
      fc.property(plainBox, optionsArb, zoomArb, (moving, options, zoom) => {
        expect(snapBoxes(moving, [], { ...options, zoom })).toEqual({ offset: { x: 0, y: 0 }, guides: [], gaps: [] });
      }),
    );
  });
});

describe("createSnapper hysteresis", () => {
  it("never moves an axis further than max(1, release) * threshold / zoom during a drag", async () => {
    await check(
      fc.property(dragArb, (drag) => {
        const snapper = createSnapper(drag.options);
        const reach = (Math.max(1, drag.options.release ?? 1.5) * (drag.options.threshold ?? DEFAULT_THRESHOLD)) / drag.zoom;
        for (const box of positions(drag)) {
          const { offset } = snapper.snap(box, drag.references, drag.zoom);
          expect(Math.abs(offset.x)).toBeLessThanOrEqual(reach + EPSILON);
          expect(Math.abs(offset.y)).toBeLessThanOrEqual(reach + EPSILON);
        }
      }),
    );
  });

  it("with release 1, no switch advantage and no cluster filter, moves as far as a fresh snap at every step", async () => {
    await check(
      fc.property(dragArb, (drag) => {
        const options = { ...drag.options, release: 1, switchAdvantage: 0, clusterBreak: Infinity };
        const snapper = createSnapper(options);
        for (const box of positions(drag)) {
          const held = snapper.snap(box, drag.references, drag.zoom).offset;
          const fresh = snapBoxes(box, drag.references, { ...options, zoom: drag.zoom }).offset;
          // A held target and a fresh one can be equally near on opposite sides; compare distances.
          expect(Math.abs(held.x)).toBeCloseTo(Math.abs(fresh.x), 9);
          expect(Math.abs(held.y)).toBeCloseTo(Math.abs(fresh.y), 9);
        }
      }),
    );
  });

  it("matches the reference model of the documented hysteresis while references come and go and the zoom changes", async () => {
    await check(
      fc.property(changingDragArb, ({ drag, scene }) => {
        // The model covers alignment only.
        const options = { ...drag.options, gaps: false };
        const snapper = createSnapper(options);
        const model = new HysteresisModel(options, "line");
        for (const [i, box] of positions(drag).entries()) {
          const present = presentAt(drag.references, scene[i]);
          const zoom = scene[i]?.zoom ?? drag.zoom;
          expect(snapper.snap(box, present, zoom).offset).toEqual(model.snap(box, present, zoom));
        }
      }),
    );
  });

  it("forgets everything on reset: the next snap equals a fresh one", async () => {
    await check(
      fc.property(dragArb, (drag) => {
        const snapper = createSnapper(drag.options);
        const boxes = positions(drag);
        for (const box of boxes) snapper.snap(box, drag.references, drag.zoom);
        snapper.reset();
        const last = boxes.at(-1) ?? drag.start;
        expect(snapper.snap(last, drag.references, drag.zoom)).toEqual(snapBoxes(last, drag.references, { ...drag.options, zoom: drag.zoom }));
      }),
    );
  });
});

const finite = (b: { x: number; y: number; width: number; height: number; angle?: number }): boolean =>
  [b.x, b.y, b.width, b.height, b.angle ?? 0].every((v) => Number.isFinite(v));

describe("degenerate input", () => {
  const wild = fc.oneof(
    coordinate(300),
    fc.constantFrom(0, -0, 1e-12, 1e6, 1e9, 1e12, -1e12, 1e300, Number.MAX_VALUE, Number.MIN_VALUE),
    fc.constantFrom(NaN, Infinity, -Infinity),
  );
  const wildBox = fc.record({ x: wild, y: wild, width: wild, height: wild, angle: wild }, { requiredKeys: ["x", "y", "width", "height"] });
  const wildOptions: fc.Arbitrary<SnapOptions> = fc.record(
    {
      threshold: fc.constantFrom(-5, 0, 1e-9, 8, 1e9, NaN, Infinity),
      centers: fc.boolean(),
      roles: fc.constantFrom("any" as const, "same" as const),
      clusterBreak: fc.constantFrom(0, -1, 200, Infinity, NaN),
      release: fc.constantFrom(0, 0.5, 1, 1.5, Infinity, NaN),
      switchAdvantage: fc.constantFrom(-10, 0, 2, Infinity, NaN),
    },
    { requiredKeys: [] },
  );
  const wildZoom = fc.constantFrom(0, -0, -1, 1e-9, 1, 1e9, NaN, Infinity, -Infinity);

  it("throws a RangeError exactly when the zoom or a moving box is not finite (or the zoom not positive), for any numbers at all", async () => {
    await check(
      fc.property(fc.array(wildBox, { minLength: 1, maxLength: 3 }), fc.array(wildBox, { maxLength: 6 }), wildOptions, fc.array(wildZoom, { minLength: 1, maxLength: 4 }), (moving, references, options, zooms) => {
        const snapper = createSnapper(options);
        for (const zoom of zooms) {
          const valid = Number.isFinite(zoom) && zoom > 0 && moving.every((b) => finite(b));
          for (const call of [() => snapBoxes(moving, references, { ...options, zoom }), () => snapper.snap(moving, references, zoom)]) {
            if (valid) expect(call).not.toThrow();
            else expect(call).toThrow(RangeError);
          }
        }
      }),
    );
  });

  it("throws RangeError on an empty moving list", () => {
    expect(() => snapBoxes([], [])).toThrow(RangeError);
    expect(() => createSnapper().snap([], [{ x: 0, y: 0, width: 1, height: 1 }])).toThrow(RangeError);
  });
});
