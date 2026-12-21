/*
 * Equal-spacing (gap) snapping: worked examples, then the core's laws over
 * scenes built to reach the gap rules (`gapSceneArb`).
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { EPSILON, createSnapper, snapBoxes, type Box, type GapGuide } from "../src/core/index.js";
import { blocksAround, gapGuides, gapTargets } from "../src/core/gaps.js";
import { AXES, check, expectSameGuides, gapSceneArb, near, run, shift, summarise } from "./arbitraries.js";

/** A 20 x 20 box at (x, y). */
const box = (x: number, y: number, id?: string): Box => (id === undefined ? { x, y, width: 20, height: 20 } : { x, y, width: 20, height: 20, id });

/** a and b 10 apart on x: a spans 0-20, b 30-50. */
const row = [box(0, 0, "a"), box(30, 0, "b")];

describe("gap snapping", () => {
  it("continues the gap of the two boxes before it", () => {
    // b ends at 50; the gap is 10, so the moving box snaps to x = 60.
    const { offset, gaps } = snapBoxes(box(63, 0), row);
    expect(offset).toEqual({ x: -3, y: 0 });
    expect(gaps).toEqual([
      {
        axis: "x",
        kind: "continue",
        length: 10,
        segments: [
          [
            { x: 20, y: 10 },
            { x: 30, y: 10 },
          ],
          [
            { x: 50, y: 10 },
            { x: 60, y: 10 },
          ],
        ],
        ids: ["a", "b"],
      },
    ]);
  });

  it("continues the gap of the two boxes after it", () => {
    const { offset, gaps } = snapBoxes(box(-28, 0), row);
    expect(offset.x).toBe(-2);
    expect(gaps.map((g) => [g.kind, g.length])).toEqual([["continue", 10]]);
  });

  it("centres between its nearest neighbours", () => {
    // a ends at 20, c starts at 80: 60 of room for a 20 box, 20 on each side.
    const { offset, gaps } = snapBoxes(box(43, 0), [box(0, 0, "a"), box(80, 0, "c")]);
    expect(offset.x).toBe(-3);
    expect(gaps.map((g) => [g.kind, g.length, g.ids])).toEqual([["center", 20, ["a", "c"]]]);
  });

  it("snaps gaps on y as on x", () => {
    const column = [box(0, 0, "a"), box(0, 30, "b")];
    const { offset, gaps } = snapBoxes(box(0, 58), column);
    expect(offset.y).toBe(2);
    expect(gaps.map((g) => [g.axis, g.kind, g.length])).toEqual([["y", "continue", 10]]);
  });

  it("counts only boxes that overlap the moving box across the axis", () => {
    // The same row, but the moving box is below it: nothing beside it.
    expect(snapBoxes(box(63, 40), row).gaps).toEqual([]);
  });

  it("continues the nearest pair, not a gap past a box in between", () => {
    // a-b is 10 apart and b-c 40; beyond c only the b-c gap of 40 continues.
    const three = [box(0, 0, "a"), box(30, 0, "b"), box(90, 0, "c")];
    // Pairing every two boxes would continue a-b's 10 from c and snap 123 to 120.
    expect(snapBoxes(box(123, 0), three).offset.x).toBe(0);
    expect(snapBoxes(box(148, 0), three).offset.x).toBe(2);
  });

  it("lets alignment win a tie with equal spacing", () => {
    // At x = 60 the moving box both continues the gap and lines its left edge up with d's.
    const scene = [...row, box(60, 100, "d")];
    const { offset, guides, gaps } = snapBoxes(box(63, 0), scene);
    expect(offset.x).toBe(-3);
    expect(guides.some((g) => g.axis === "x" && g.at === 60)).toBe(true);
    expect(gaps).toHaveLength(1);
  });

  it("does nothing with gaps: false", () => {
    const { offset, gaps } = snapBoxes(box(63, 0), row, { gaps: false });
    expect(offset).toEqual({ x: 0, y: 0 });
    expect(gaps).toEqual([]);
  });

  it("holds a gap snap past the threshold until release times it, like an alignment", () => {
    const snapper = createSnapper();
    expect(snapper.snap(box(67, 0), row).offset.x).toBe(-7);
    // 11 past the target: beyond the threshold of 8, within 1.5 x 8.
    expect(snapper.snap(box(71, 0), row).offset.x).toBe(-11);
    expect(snapper.snap(box(73, 0), row).offset.x).toBe(0);
  });
});

/** The segments of a gap guide as [from, to] along its axis. */
const spans = (g: GapGuide): [number, number][] => g.segments.map(([from, to]) => [from[g.axis], to[g.axis]]);

describe("equal-gap chains", () => {
  it("draws the whole run of equal gaps the box continues", () => {
    // a, b and c 10 apart: the moving box continues the run past c.
    const { offset, gaps } = snapBoxes(box(93, 0), [box(0, 0, "a"), box(30, 0, "b"), box(60, 0, "c")]);
    expect(offset.x).toBe(-3);
    expect(gaps.map((g) => [g.kind, spans(g), g.ids])).toEqual([
      [
        "continue",
        [
          [20, 30],
          [50, 60],
          [80, 90],
        ],
        ["a", "b", "c"],
      ],
    ]);
  });

  it("runs on past the moving box when the box beyond it is the same gap away", () => {
    // Snapped to 60, the moving box ends at 80 and d starts at 90: a fourth gap of 10.
    const { gaps } = snapBoxes(box(63, 0), [...row, box(90, 0, "d")]);
    expect(gaps.map((g) => spans(g))).toEqual([
      [
        [20, 30],
        [50, 60],
        [80, 90],
      ],
    ]);
    expect(gaps[0]?.ids.toSorted((a, b) => a.localeCompare(b))).toEqual(["a", "b", "d"]);
  });

  it("extends a centred box's gaps on both sides", () => {
    // 20 between z and a, a and the box, the box and c, c and e.
    const scene = [box(-40, 0, "z"), box(0, 0, "a"), box(80, 0, "c"), box(120, 0, "e")];
    const { gaps } = snapBoxes(box(43, 0), scene);
    expect(gaps.map((g) => [g.kind, spans(g)])).toEqual([
      [
        "center",
        [
          [-20, 0],
          [20, 40],
          [60, 80],
          [100, 120],
        ],
      ],
    ]);
  });

  it("stops at the first gap of another length", () => {
    // z is 15 before a, not 10: the run is a, b and the moving box.
    const { gaps } = snapBoxes(box(63, 0), [box(-35, 0, "z"), ...row]);
    expect(gaps.map((g) => spans(g))).toEqual([
      [
        [20, 30],
        [50, 60],
      ],
    ]);
  });
});

describe("merged references", () => {
  it("measures gaps from the bounds of boxes that overlap", () => {
    // a (-10 to 40) overlaps b (30 to 50): one block, 10 after d (-40 to -20).
    // Apart, d would be b's neighbour 50 away, and no gap of 10 would show.
    const scene = [box(-40, 0, "d"), { x: -10, y: 0, width: 50, height: 20, id: "a" }, box(30, 0, "b")];
    const { offset, gaps } = snapBoxes(box(62, 0), scene);
    expect(offset.x).toBe(-2);
    expect(gaps.map((g) => [g.kind, g.length, spans(g), g.ids])).toEqual([
      [
        "continue",
        10,
        [
          [-20, -10],
          [50, 60],
        ],
        ["d", "a", "b"],
      ],
    ]);
  });

  it("keeps the cards of a frame the box is dragged inside apart", () => {
    // The frame holds the moving box, so it is no block: the cards inside space as before.
    const frame = { x: -50, y: -50, width: 200, height: 120, id: "frame" };
    const { offset, gaps } = snapBoxes(box(63, 0), [frame, ...row]);
    expect(offset.x).toBe(-3);
    expect(gaps.map((g) => g.ids)).toEqual([["a", "b"]]);
  });
});

/** Gap guides in a form that does not depend on the order they or their ids come in. */
const gapKeys = (gaps: readonly GapGuide[]): string[] =>
  gaps.map((g) => `${g.axis}|${g.kind}|${g.ids.toSorted((a, b) => a.localeCompare(b)).join(",")}`).toSorted((a, b) => a.localeCompare(b));

describe("gap snapping laws", () => {
  it("is idempotent: snapping the snapped box again moves it no further and keeps its gaps", async () => {
    await check(
      fc.property(gapSceneArb(), (scene) => {
        const first = run(scene);
        const again = run({ ...scene, moving: shift(scene.moving, first.offset) });
        expect(Math.abs(again.offset.x)).toBeLessThanOrEqual(1e-9);
        expect(Math.abs(again.offset.y)).toBeLessThanOrEqual(1e-9);
        expect(gapKeys(again.gaps)).toEqual(gapKeys(first.gaps));
      }),
    );
  });

  it("gives the same offset, guides and gaps whatever the order of the references", async () => {
    await check(
      fc.property(
        gapSceneArb().chain((scene) => fc.shuffledSubarray([...scene.references], { minLength: scene.references.length }).map((perm) => ({ scene, perm }))),
        ({ scene, perm }) => {
          const a = run(scene);
          const b = run({ ...scene, references: perm });
          expect(b.offset).toEqual(a.offset);
          expectSameGuides(summarise(b.guides), summarise(a.guides));
          expect(gapKeys(b.gaps)).toEqual(gapKeys(a.gaps));
        },
      ),
    );
  });

  it("moves each axis by at most threshold / zoom", async () => {
    await check(
      fc.property(gapSceneArb(), (scene) => {
        const { offset } = run(scene);
        const limit = (scene.options.threshold ?? 8) / scene.zoom + EPSILON / scene.zoom;
        for (const axis of AXES) expect(Math.abs(offset[axis])).toBeLessThanOrEqual(limit);
      }),
    );
  });

  it("draws a guide or a gap on every axis it snapped", async () => {
    await check(
      fc.property(gapSceneArb(), (scene) => {
        const { offset, guides, gaps } = run(scene);
        for (const axis of AXES) if (offset[axis] !== 0) expect(guides.some((g) => g.axis === axis) || gaps.some((g) => g.axis === axis)).toBe(true);
      }),
    );
  });

  it("draws every gap of a guide at its length, along its axis, low end first", async () => {
    await check(
      fc.property(gapSceneArb(), (scene) => {
        const tol = (4 * EPSILON) / scene.zoom;
        for (const g of run(scene).gaps) {
          expect(g.length).toBeGreaterThan(0);
          const across = g.axis === "x" ? "y" : "x";
          for (const [from, to] of g.segments) {
            expect(near(to[g.axis] - from[g.axis], g.length, tol)).toBe(true);
            expect(from[across]).toBe(to[across]);
          }
        }
      }),
    );
  });

  it("names only reference boxes in a gap", async () => {
    await check(
      fc.property(gapSceneArb(), (scene) => {
        const ids = new Set(scene.references.map((r) => r.id));
        for (const g of run(scene).gaps) for (const id of g.ids) expect(ids.has(id)).toBe(true);
      }),
    );
  });

  it("draws a run's gaps in order along its axis, none overlapping the next", async () => {
    await check(
      fc.property(gapSceneArb(), (scene) => {
        const tol = (4 * EPSILON) / scene.zoom;
        for (const g of run(scene).gaps) {
          const segments = spans(g);
          for (const [i, [, end]] of segments.entries()) {
            const next = segments[i + 1];
            if (next) expect(end).toBeLessThanOrEqual(next[0] + tol);
          }
        }
      }),
    );
  });

  it("draws each run of gaps once", async () => {
    await check(
      fc.property(gapSceneArb(), (scene) => {
        const keys = run(scene).gaps.map((g) => `${g.axis}|${JSON.stringify(g.segments)}`);
        expect(new Set(keys).size).toBe(keys.length);
      }),
    );
  });

  it("is unchanged on the gap layer by a box nested in a reference clear of the moving box", async () => {
    const fraction = fc.double({ min: 0.1, max: 0.9, noNaN: true });
    await check(
      fc.property(gapSceneArb(), fc.nat(), fraction, fraction, fraction, fraction, (scene, pick, fx, fy, fw, fh) => {
        const references = scene.references.filter((r) => r.width > 0 && r.height > 0);
        const outer = references[pick % Math.max(references.length, 1)];
        const reach = (scene.options.threshold ?? 8) / scene.zoom + 1;
        const m = scene.moving;
        fc.pre(outer !== undefined && (outer.x > m.x + m.width + reach || outer.x + outer.width < m.x - reach || outer.y > m.y + m.height + reach || outer.y + outer.height < m.y - reach));
        const x = outer.x + fx * outer.width * 0.5;
        const y = outer.y + fy * outer.height * 0.5;
        const nested: Box = { x, y, width: fw * (outer.x + outer.width - x), height: fh * (outer.y + outer.height - y), id: "n" };
        const tolerance = EPSILON / scene.zoom;
        const plain = blocksAround(m, scene.references, tolerance);
        const withNested = blocksAround(m, [...scene.references, nested], tolerance);
        for (const axis of AXES) expect(gapTargets(m, withNested, axis, tolerance)).toEqual(gapTargets(m, plain, axis, tolerance));
        const segments = (blocks: typeof plain) => gapGuides(m, blocks, tolerance).map((g) => [g.axis, g.kind, g.segments]);
        expect(segments(withNested)).toEqual(segments(plain));
      }),
    );
  });
});
