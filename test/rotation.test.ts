/*
 * Rotated boxes: worked examples, then the core's laws over scenes whose
 * boxes may be rotated (`rotatedSceneArb`).
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { EPSILON, boundingBox, createSnapper, snapBoxes, snapResize, unionBox, type Box, type Vec } from "../src/core/index.js";
import { AXES, DEFAULT_THRESHOLD, check, dyadic, expectSameGuides, isFiniteResult, near, rotatedSceneArb, run, shift, summarise } from "./arbitraries.js";

/**
 * The corners of `b` as drawn and, with `centers`, its centre: worked out here
 * apart from the core, by turning each corner about the centre clockwise on
 * screen, $(d_x, d_y) \mapsto (d_x\cos\theta - d_y\sin\theta,\ d_x\sin\theta + d_y\cos\theta)$.
 */
const drawn = (b: Box, centers: boolean): Vec[] => {
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const a = b.angle ?? 0;
  const hw = Math.abs(b.width) / 2;
  const hh = Math.abs(b.height) / 2;
  const corners = [
    [-hw, -hh],
    [hw, -hh],
    [-hw, hh],
    [hw, hh],
  ].map(([dx = 0, dy = 0]) => ({ x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) }));
  return centers ? [...corners, { x: cx, y: cy }] : corners;
};

/** A 100 x 100 square centred on (200, 200), turned 45 degrees: its right tip is at x = 200 + 50 * sqrt 2. */
const diamond: Box = { x: 150, y: 150, width: 100, height: 100, angle: Math.PI / 4, id: "m" };
const TIP = 200 + 50 * Math.SQRT2;

describe("rotated boxes", () => {
  it("snaps a rotated box by its tip, not by its unrotated corner", () => {
    // A wall whose left edge is 2 px right of the tip, far from the unrotated right edge (250).
    const wall: Box = { x: TIP + 2, y: 100, width: 40, height: 300, id: "w" };
    const { offset, guides } = snapBoxes(diamond, [wall], { gaps: false });
    expect(near(offset.x, 2)).toBe(true);
    expect(offset.y).toBe(0);
    const guide = guides.find((g) => g.axis === "x");
    expect(guide?.at).toBe(wall.x);
    // The guide runs through the tip (at y = 200) and the wall's corners.
    expect(guide?.points.some((p) => near(p.y, 200) && p.x === wall.x)).toBe(true);
  });

  it("offers a rotated reference's corners to a box being moved", () => {
    const reference = { ...diamond, id: "r" };
    // The moving box's top edge is 3 px below the diamond's bottom tip.
    const below: Box = { x: 400, y: TIP + 3, width: 40, height: 40, id: "m" };
    const { offset, guides } = snapBoxes(below, [reference], { gaps: false });
    expect(near(offset.y, -3)).toBe(true);
    expect(guides.find((g) => g.axis === "y")?.ids).toEqual(["r"]);
  });

  it("treats an angle of 0 exactly as no angle", () => {
    const plain: Box = { x: 10, y: 12, width: 30, height: 20, id: "m" };
    const references: Box[] = [
      { x: 0, y: 0, width: 20, height: 20, id: "a" },
      { x: 55, y: 3, width: 20, height: 20, id: "b" },
    ];
    expect(snapBoxes({ ...plain, angle: 0 }, references.map((r) => ({ ...r, angle: 0 })))).toEqual(snapBoxes(plain, references));
  });

  it("measures gaps between bounding boxes", () => {
    // a spans 0-20 and b 30-50 on x; the moving diamond's bounding box is
    // 100 * sqrt 2 wide, so the gap of 10 puts its left at 60.
    const row: Box[] = [
      { x: 0, y: 150, width: 20, height: 100, id: "a" },
      { x: 30, y: 150, width: 20, height: 100, id: "b" },
    ];
    const half = 50 * Math.SQRT2;
    const moving: Box = { ...diamond, x: 62 + half - 50 };
    const { offset, gaps } = snapBoxes(moving, row);
    expect(near(offset.x, -2)).toBe(true);
    expect(gaps.map((g) => g.kind)).toEqual(["continue"]);
  });

  it("moves several boxes as the box around their bounding boxes", () => {
    const pair = [diamond, { x: 300, y: 180, width: 20, height: 20 }];
    const around = unionBox(pair);
    expect(near(around.x, 200 - 50 * Math.SQRT2)).toBe(true);
    expect(near(around.y, 200 - 50 * Math.SQRT2)).toBe(true);
    expect(near(around.x + around.width, 320)).toBe(true);
    const references = [{ x: 330, y: 0, width: 10, height: 10 }];
    expect(snapBoxes(pair, references).offset).toEqual(snapBoxes(around, references).offset);
  });

  it("boundingBox holds every drawn corner and drops the angle", async () => {
    await check(
      fc.property(rotatedSceneArb(), (scene) => {
        const b = boundingBox(scene.moving);
        expect(b.angle).toBeUndefined();
        for (const p of drawn(scene.moving, false)) {
          const slack = 1e-9 * (1 + Math.abs(p.x) + Math.abs(p.y));
          expect(p.x >= b.x - slack && p.x <= b.x + b.width + slack).toBe(true);
          expect(p.y >= b.y - slack && p.y <= b.y + b.height + slack).toBe(true);
        }
      }),
    );
  });
});

describe("resizing with rotation", () => {
  it("returns a rotated box as it was, with no guides", () => {
    const references = [{ x: TIP + 2, y: 0, width: 10, height: 400 }];
    const result = createSnapper().resize(diamond, { x: "high" }, references);
    expect(result).toEqual({ box: diamond, offset: { x: 0, y: 0 }, guides: [], gaps: [] });
  });

  it("still checks the handle of a rotated box", () => {
    expect(() => snapResize(diamond, {}, [])).toThrow(RangeError);
  });

  it("snaps an unrotated box's dragged edge to a rotated reference's tip", () => {
    const reference = { ...diamond, id: "r" };
    // The right edge is dragged to 3 px left of the reference's right tip.
    const box: Box = { x: TIP - 100 - 3, y: 400, width: 100, height: 40 };
    const { box: resized } = snapResize(box, { x: "high" }, [reference], { gaps: false });
    expect(near(resized.x + resized.width, TIP)).toBe(true);
    expect(resized.x).toBe(box.x);
  });
});

describe("non-finite angles", () => {
  const references: Box[] = [{ x: 0, y: 0, width: 10, height: 10, angle: NaN }];

  it("ignores a reference with one", () => {
    expect(snapBoxes({ x: 2, y: 2, width: 10, height: 10 }, references)).toEqual({ offset: { x: 0, y: 0 }, guides: [], gaps: [] });
  });

  it("throws a RangeError for a moving or resized box with one", () => {
    for (const angle of [NaN, Infinity, -Infinity]) {
      const box = { x: 0, y: 0, width: 10, height: 10, angle };
      expect(() => snapBoxes(box, [])).toThrow(RangeError);
      expect(() => snapBoxes([box, { x: 0, y: 0, width: 1, height: 1 }], [])).toThrow(RangeError);
      expect(() => snapResize(box, { x: "high" }, [])).toThrow(RangeError);
    }
  });
});

describe("snapBoxes laws with rotated boxes", () => {
  it("returns finite offsets and guides", async () => {
    await check(
      fc.property(rotatedSceneArb(), (scene) => {
        expect(isFiniteResult(run(scene))).toBe(true);
      }),
    );
  });

  it("moves each axis by at most threshold / zoom", async () => {
    await check(
      fc.property(rotatedSceneArb(), (scene) => {
        const reach = (scene.options.threshold ?? DEFAULT_THRESHOLD) / scene.zoom + EPSILON / scene.zoom;
        const { offset } = run(scene);
        for (const axis of AXES) expect(Math.abs(offset[axis])).toBeLessThanOrEqual(reach);
      }),
    );
  });

  it("puts every guide through a drawn corner or centre of the moved box and of a reference", async () => {
    await check(
      fc.property(rotatedSceneArb(), (scene) => {
        const { offset, guides } = run(scene);
        // Rotating costs a few ulps more than the core's 1e-6 px tolerance allows for.
        const tolerance = (2 * EPSILON) / scene.zoom + 1e-9;
        const centers = scene.options.centers ?? true;
        const moved = drawn(shift(scene.moving, offset), centers);
        const targets = scene.references.flatMap((r) => drawn(r, centers));
        for (const g of guides) {
          expect(moved.some((p) => near(p[g.axis], g.at, tolerance))).toBe(true);
          expect(targets.some((p) => near(p[g.axis], g.at, tolerance))).toBe(true);
          for (const p of g.points) expect(near(p[g.axis], g.at, tolerance)).toBe(true);
        }
      }),
    );
  });

  it("is idempotent: snapping the snapped box again moves it no further", async () => {
    await check(
      fc.property(rotatedSceneArb(), (scene) => {
        const first = run(scene);
        const again = run({ ...scene, moving: shift(scene.moving, first.offset) });
        for (const axis of AXES) expect(Math.abs(again.offset[axis])).toBeLessThanOrEqual(1e-9);
      }),
    );
  });

  it("does not depend on the order of the references", async () => {
    const permuted = rotatedSceneArb(dyadic).chain((scene) =>
      fc.shuffledSubarray([...scene.references], { minLength: scene.references.length, maxLength: scene.references.length }).map((perm) => ({ scene, perm })),
    );
    await check(
      fc.property(permuted, ({ scene, perm }) => {
        const base = run(scene);
        const other = run({ ...scene, references: perm });
        expect(other.offset).toEqual(base.offset);
        expectSameGuides(summarise(other.guides), summarise(base.guides));
      }),
    );
  });
});
