import { describe, expect, it } from "vitest";
import { createSnapper, snapBoxes, unionBox, type Box } from "../src/core/index.js";

const box = (x: number, y: number, width = 100, height = 50, id?: string): Box => ({
  x,
  y,
  width,
  height,
  ...(id !== undefined && { id }),
});

describe("snapBoxes", () => {
  it("snaps a left edge onto a reference's left edge within the threshold", () => {
    const { offset } = snapBoxes(box(205, 300), [box(200, 0, 100, 50, "a")]);
    expect(offset).toEqual({ x: -5, y: 0 });
  });

  it("does not snap past the threshold", () => {
    const { offset, guides } = snapBoxes(box(209, 300), [box(200, 0, 100, 50, "a")]);
    expect(offset).toEqual({ x: 0, y: 0 });
    expect(guides).toEqual([]);
  });

  it("scales the threshold by the zoom: 8 screen px is 16 world units at zoom 0.5", () => {
    expect(snapBoxes(box(212, 300), [box(200, 0)], { zoom: 0.5 }).offset.x).toBe(-12);
    expect(snapBoxes(box(212, 300), [box(200, 0)], { zoom: 2 }).offset.x).toBe(0);
  });

  it("snaps both axes at once", () => {
    // Right edge 303 -> 300; top 47 -> 50 (the reference's bottom).
    const { offset } = snapBoxes(box(203, 47, 100, 50), [box(400, 0, 100, 50), box(200, 200, 100, 30)]);
    expect(offset.x).toBe(-3);
    expect(offset.y).toBe(3);
  });

  it("snaps centre to centre", () => {
    // A 60-wide box centred at 252 against a 100-wide one centred at 250.
    const { offset, guides } = snapBoxes(box(222, 300, 60, 40), [box(200, 0, 100, 50, "a")]);
    expect(offset.x).toBe(-2);
    expect(guides).toContainEqual(expect.objectContaining({ axis: "x", at: 250, role: "center", ids: ["a"] }));
  });

  it("matches a centre to an edge by default, as Excalidraw does", () => {
    // A box's middle (y 25) lines up with another's top (y 28), 3 away.
    const { offset, guides } = snapBoxes(box(200, 0, 100, 50, "a"), [box(400, 28, 100, 200, "b")]);
    expect(offset.y).toBe(3);
    expect(guides).toContainEqual(expect.objectContaining({ axis: "y", at: 28, role: "edge", ids: ["b"] }));
  });

  it('matches only like with like with roles: "same"', () => {
    const same = { roles: "same" } as const;
    expect(snapBoxes(box(200, 0, 100, 50), [box(400, 28, 100, 200)], same).offset.y).toBe(0);
    // The moving box's left edge (247) is 3 from the reference's centre (250).
    expect(snapBoxes(box(247, 300, 30, 30), [box(200, 0, 100, 50)], same).offset.x).toBe(0);
  });

  it("ignores centres with centers: false", () => {
    const { offset } = snapBoxes(box(222, 300, 60, 40), [box(200, 0, 100, 50)], { centers: false });
    // (Its left edge 222 and right edge 282 are not within reach of 200 or 300.)
    expect(offset.x).toBe(0);
  });

  it("prefers the nearest cluster over a far box that is a hair closer on the axis", () => {
    const near = box(200, 100, 100, 50, "near"); // left edge 200, close by
    const far = box(201, 5000, 100, 50, "far"); // left edge 201, far below
    const { offset } = snapBoxes(box(203, 200), [near, far]);
    expect(offset.x).toBe(-3); // onto 200, not the 2-away 201
    const off = snapBoxes(box(203, 200), [near, far], { clusterBreak: Infinity });
    expect(off.offset.x).toBe(-2);
  });

  it("moves several boxes as their union", () => {
    expect(unionBox([box(0, 0, 10, 10), box(20, 30, 10, 10)])).toEqual({ x: 0, y: 0, width: 30, height: 40 });
    // The union's right edge (306) snaps to 300.
    const { offset } = snapBoxes([box(206, 300, 50, 50), box(256, 300, 50, 50)], [box(200, 0, 100, 50)]);
    expect(offset.x).toBe(-6);
  });

  it("throws on no moving boxes", () => {
    expect(() => snapBoxes([], [box(0, 0)])).toThrow(RangeError);
  });
});

describe("guides", () => {
  it("runs one guide across every box sharing the coordinate, sorted along it", () => {
    const refs = [box(200, 0, 100, 50, "a"), box(200, 600, 80, 50, "b")];
    const { guides } = snapBoxes(box(202, 300, 120, 50), refs);
    const left = guides.find((g) => g.axis === "x" && g.at === 200 && g.role === "edge");
    expect(left?.ids.toSorted((a, b) => a.localeCompare(b))).toEqual(["a", "b"]);
    const ys = left?.points.map((p) => p.y) ?? [];
    expect(ys).toEqual(ys.toSorted((a, b) => a - b));
    expect(ys[0]).toBe(0);
    expect(ys.at(-1)).toBe(650);
    // Every point on the guide lies on it.
    expect(left?.points.every((p) => p.x === 200)).toBe(true);
  });

  it("spans the whole of the boxes it aligns, not only their nearest corners", () => {
    // Side by side, tops aligned: the guide runs from the left box's left
    // edge to the right box's right edge.
    const { guides } = snapBoxes(box(1032, 232, 560, 440), [box(440, 230, 560, 440, "a")], { zoom: 1 });
    const top = guides.find((g) => g.axis === "y" && g.at === 230);
    expect(top?.points[0]?.x).toBe(440);
    expect(top?.points.at(-1)?.x).toBe(1592);
  });

  it("drops a centre guide that edge guides on both sides explain", () => {
    // Same width, aligned left: left, centre and right all line up.
    const { guides } = snapBoxes(box(203, 300, 100, 50), [box(200, 0, 100, 50)]);
    const onX = guides.filter((g) => g.axis === "x");
    expect(onX.map((g) => [g.at, g.role])).toEqual(
      expect.arrayContaining([
        [200, "edge"],
        [300, "edge"],
      ]),
    );
    expect(onX.some((g) => g.role === "center")).toBe(false);
  });

  it("deduplicates points two corners share", () => {
    const { guides } = snapBoxes(box(200, 50, 100, 50), [box(200, 0, 100, 50)]);
    for (const g of guides) {
      const keys = g.points.map((p) => `${String(p.x)},${String(p.y)}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });
});

describe("createSnapper (hysteresis)", () => {
  const refs = [box(200, 0, 100, 50, "a")];

  it("holds a snap past the threshold until 1.5x the threshold", () => {
    const snapper = createSnapper();
    expect(snapper.snap(box(206, 300), refs).offset.x).toBe(-6); // caught at 6
    expect(snapper.snap(box(210, 300), refs).offset.x).toBe(-10); // 10 > 8, still held
    expect(snapper.snap(box(213, 300), refs).offset.x).toBe(0); // 13 > 12, let go
  });

  it("does not hold without a previous snap (a fresh snapper does not catch at 10)", () => {
    expect(createSnapper().snap(box(210, 300), refs).offset.x).toBe(0);
  });

  it("switches to a new target only when it is clearly nearer", () => {
    const two = [box(200, 0, 100, 50, "a"), box(207, 100, 100, 50, "b")];
    const snapper = createSnapper({ clusterBreak: Infinity });
    expect(snapper.snap(box(201, 300), two).offset.x).toBe(-1); // onto a (200)
    // At 205: a is 5 away, b is 2 away: 3 nearer, past the 2 px advantage.
    expect(snapper.snap(box(205, 300), two).offset.x).toBe(2);
    // At 203 after holding b: a is 3 away, b 4: a is only 1 nearer, so b stays.
    expect(snapper.snap(box(203, 300), two).offset.x).toBe(4);
  });

  it("lets go of a target that has gone", () => {
    const snapper = createSnapper();
    snapper.snap(box(206, 300), refs);
    expect(snapper.snap(box(210, 300), [box(500, 0)]).offset.x).toBe(0);
  });

  it("forgets on reset", () => {
    const snapper = createSnapper();
    snapper.snap(box(206, 300), refs);
    snapper.reset();
    expect(snapper.snap(box(210, 300), refs).offset.x).toBe(0);
  });
});
