/*
 * Edge cases found by property-based fuzzing (fast-check) that the core
 * failed before the fixes in the same commit; each is now a law it keeps.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createSnapper, snapBoxes, unionBox, type Box } from "../src/core/index.js";
import {
  AXES,
  check,
  corners,
  dragArb,
  dyadic,
  expectSameGuides,
  near,
  positions,
  run,
  sceneArb,
  shift,
  summarise,
} from "./arbitraries.js";

describe("laws found by fuzzing", () => {
  it("idempotence: snapping the snapped box again moves it no further", async () => {
    await check(
      fc.property(sceneArb(), (scene) => {
        const first = run(scene);
        const again = run({ ...scene, moving: shift(scene.moving, first.offset) });
        expect(Math.abs(again.offset.x)).toBeLessThanOrEqual(1e-9);
        expect(Math.abs(again.offset.y)).toBeLessThanOrEqual(1e-9);
      }),
    );
  });

  /** A scene and the same references in a random order. */
  const permutedScene = sceneArb(dyadic).chain((scene) =>
    fc
      .shuffledSubarray([...scene.references], { minLength: scene.references.length, maxLength: scene.references.length })
      .map((perm) => ({ scene, perm })),
  );

  it("reference order does not change the offset", async () => {
    await check(
      fc.property(
        permutedScene,
        ({ scene, perm }) => {
          expect(run({ ...scene, references: perm }).offset).toEqual(run(scene).offset);
        },
      ),
    );
  });

  it("reference order does not change the guides", async () => {
    await check(
      fc.property(
        permutedScene,
        ({ scene, perm }) => {
          expectSameGuides(summarise(run({ ...scene, references: perm }).guides), summarise(run(scene).guides));
        },
      ),
    );
  });


  it("no two guides on one line (same axis and at)", async () => {
    await check(
      fc.property(sceneArb(dyadic), (scene) => {
        const lines = run(scene).guides.map((g) => `${g.axis}:${String(g.at)}`);
        expect(new Set(lines).size).toBe(lines.length);
      }),
    );
  });

  it("a guide's line is exactly a reference point's coordinate (no 1e-6 rounding)", async () => {
    await check(
      fc.property(sceneArb(), (scene) => {
        const centers = scene.options.centers ?? true;
        const targets = scene.references.flatMap((r) => corners(r, centers));
        for (const g of run(scene).guides) expect(targets.some((p) => near(p[g.axis], g.at, 1e-12))).toBe(true);
      }),
    );
  });

  it("translation by a non-integer leaves offsets unchanged (to 1e-9)", async () => {
    await check(
      fc.property(sceneArb(), fc.double({ min: -1e4, max: 1e4, noNaN: true }), fc.double({ min: -1e4, max: 1e4, noNaN: true }), (scene, dx, dy) => {
        const by = { x: dx, y: dy };
        const base = run(scene).offset;
        const moved = run({ ...scene, moving: shift(scene.moving, by), references: scene.references.map((r) => shift(r, by)) }).offset;
        expect(near(moved.x, base.x, 1e-9)).toBe(true);
        expect(near(moved.y, base.y, 1e-9)).toBe(true);
      }),
    );
  });

  for (const base of [1e9, 1e12]) {
    it(`translation to ${String(base)} keeps offsets and guides (dyadic coordinates)`, async () => {
      await check(
        fc.property(sceneArb(dyadic), (scene) => {
          const by = { x: base, y: base };
          const at0 = run(scene);
          const far = run({ ...scene, moving: shift(scene.moving, by), references: scene.references.map((r) => shift(r, by)) });
          expect(far.offset).toEqual(at0.offset);
          expectSameGuides(summarise(far.guides), summarise(at0.guides, (g) => g.at + base), 1e-3);
        }),
      );
    });
  }

  it("a world in units of 1e-6 at zoom 1e6 snaps exactly as the same world in units of 1 at zoom 1", async () => {
    const s = 2 ** -20; // ~1e-6, a power of two so scaling is exact
    await check(
      fc.property(sceneArb(dyadic), (scene) => {
        const scale = (b: Box): Box => ({ ...b, x: b.x * s, y: b.y * s, width: b.width * s, height: b.height * s });
        const base = run(scene);
        const small = run({ ...scene, moving: scale(scene.moving), references: scene.references.map((b) => scale(b)), zoom: scene.zoom / s });
        expect(small.offset).toEqual({ x: base.offset.x * s, y: base.offset.y * s });
        expectSameGuides(summarise(small.guides), summarise(base.guides, (g) => g.at * s), 1e-12);
      }),
    );
  });

  it("unionBox holds every corner, negative sizes included", async () => {
    const signed = fc.record({ x: dyadic(300), y: dyadic(300), width: dyadic(150), height: dyadic(150) });
    await check(
      fc.property(fc.array(signed, { minLength: 1, maxLength: 4 }), (boxes) => {
        const u = unionBox(boxes);
        const [lo, hi] = [Math.min(u.x, u.x + u.width), Math.max(u.x, u.x + u.width)];
        const points = boxes.flatMap((b) => corners(b, false));
        for (const p of points) expect(p.x >= lo && p.x <= hi).toBe(true);
      }),
    );
  });
});

const atDefaults = (coord: typeof dyadic) => sceneArb(coord).map((scene) => ({ ...scene, options: {}, zoom: 1 }));

describe("the same laws at default options", () => {
  it("idempotence at default options and zoom 1", async () => {
    await check(
      fc.property(atDefaults(dyadic), (scene) => {
        const first = run(scene);
        const again = run({ ...scene, moving: shift(scene.moving, first.offset) });
        expect(again.offset).toEqual({ x: 0, y: 0 });
      }),
    );
  });
  it("no two guides on one line, boxes at least 1 wide and high", async () => {
    await check(
      fc.property(sceneArb(dyadic).filter((s) => [s.moving, ...s.references].every((b) => b.width >= 1 && b.height >= 1)), (scene) => {
        const lines = run(scene).guides.map((g) => `${g.axis}:${String(g.at)}`);
        expect(new Set(lines).size).toBe(lines.length);
      }),
    );
  });
});

describe("hysteresis laws found by fuzzing", () => {
  it("draws a guide or a gap on every axis it snapped, at every step of a drag", async () => {
    await check(
      fc.property(dragArb, (drag) => {
        const snapper = createSnapper(drag.options);
        for (const box of positions(drag)) {
          const { offset, guides, gaps } = snapper.snap(box, drag.references, drag.zoom);
          for (const axis of AXES)
            if (offset[axis] !== 0) expect(guides.some((g) => g.axis === axis) || gaps.some((g) => g.axis === axis)).toBe(true);
        }
      }),
    );
  });


});

describe("fixed counterexamples", () => {
  it("breaks an equal-distance tie the same whatever the reference order", () => {
    const moving = { x: 0, y: 0, width: 0, height: 0 };
    const left = { x: -3, y: 10, width: 0, height: 0 };
    const right = { x: 3, y: 10, width: 0, height: 0 };
    expect(snapBoxes(moving, [left, right], { threshold: 12 }).offset).toEqual(snapBoxes(moving, [right, left], { threshold: 12 }).offset);
  });

  it("ignores a reference that shares an id with the moving box", () => {
    const moving = { x: 203, y: 300, width: 100, height: 50, id: "m" };
    expect(snapBoxes(moving, [moving, { x: 200, y: 0, width: 100, height: 50, id: "a" }]).offset.x).toBe(-3);
  });

  it("a centre guide bracketed by other boxes' edge guides keeps its box", () => {
    const { guides } = snapBoxes({ x: 100, y: 300, width: 100, height: 40 }, [
      { x: 100, y: 0, width: 10, height: 10, id: "a" },
      { x: 190, y: 600, width: 10, height: 10, id: "b" },
      { x: 130, y: 400, width: 40, height: 10, id: "c" },
    ]);
    expect(guides.flatMap((g) => g.ids)).toContain("c");
  });

  it("handles thousands of references in reach without overflowing the stack", () => {
    const refs = Array.from({ length: 6000 }, (_, i) => ({ x: (i % 100) * 3, y: Math.floor(i / 100) * 3, width: 2, height: 2 }));
    expect(() => snapBoxes({ x: 1, y: 1, width: 5, height: 5 }, refs, { zoom: 0.01 })).not.toThrow();
  });
});
