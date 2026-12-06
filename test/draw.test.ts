import { describe, expect, it } from "vitest";
import { crossPath, gapKey, gapPath, guideDash, guideDashArray, guideEnds, guideKey, guideMarks, GUIDE_MARKS, type GapGuide, type Guide } from "../src/core/index.js";

const guide = (role: Guide["role"], points: Guide["points"]): Guide => ({ axis: "x", at: 10, role, points, ids: [] });

describe("guide drawing geometry", () => {
  it("runs a guide's line between its first and last points", () => {
    const g = guide("edge", [
      { x: 10, y: 0 },
      { x: 10, y: 40 },
      { x: 10, y: 90 },
    ]);
    expect(guideEnds(g)).toEqual([
      { x: 10, y: 0 },
      { x: 10, y: 90 },
    ]);
    expect(guideEnds(guide("edge", []))).toBeNull();
  });

  it("draws a cross as two diagonals through the point", () => {
    expect(crossPath({ x: 10, y: 20 }, 3)).toBe("M7 17L13 23M7 23L13 17");
  });

  it("dashes centre guides in world units and leaves edge guides solid", () => {
    expect(guideDash(guide("center", []), 2)).toBe("2 1.5");
    expect(guideDash(guide("edge", []), 2)).toBeUndefined();
    expect(guideDashArray(guide("center", []), 2)).toEqual([2, 1.5]);
    expect(guideDashArray(guide("edge", []), 2)).toBeUndefined();
  });

  it("keys guides by axis, coordinate and role", () => {
    expect(guideKey(guide("center", []))).toBe("x:10:center");
  });

  it("draws each gap as a line with a tick across either end", () => {
    const gap: GapGuide = {
      axis: "x",
      kind: "continue",
      length: 10,
      segments: [
        [
          { x: 20, y: 5 },
          { x: 30, y: 5 },
        ],
      ],
      ids: [],
    };
    expect(gapPath(gap, 2)).toBe("M20 5L30 5M20 3L20 7M30 3L30 7");
    expect(gapPath({ ...gap, axis: "y", segments: [[{ x: 5, y: 20 }, { x: 5, y: 30 }]] }, 2)).toBe("M5 20L5 30M3 20L7 20M3 30L7 30");
    expect(gapKey(gap)).not.toBe(gapKey({ ...gap, kind: "center" }));
  });
});

describe("guideMarks", () => {
  const edge: Guide = { axis: "x", at: 10, role: "edge", points: [{ x: 10, y: 0 }, { x: 10, y: 40 }], ids: [] };
  const centre: Guide = { ...edge, at: 30, role: "center", points: [{ x: 30, y: 8 }] };
  const gap: GapGuide = { axis: "x", kind: "continue", length: 10, segments: [[{ x: 0, y: 5 }, { x: 10, y: 5 }]], ids: [] };

  it("gives each guide a line and a cross per point, then each gap a path, at the zoom's sizes", () => {
    const marks = guideMarks([edge], [gap], 2);
    expect(marks.map((m) => m.kind)).toEqual(["line", "path", "path", "path"]);
    expect(marks[0]).toMatchObject({ from: { x: 10, y: 0 }, to: { x: 10, y: 40 }, dash: undefined });
    expect(marks[1]).toMatchObject({ d: crossPath({ x: 10, y: 0 }, GUIDE_MARKS.cross / 2) });
    expect(marks[3]).toMatchObject({ d: gapPath(gap, GUIDE_MARKS.tick / 2) });
  });

  it("dashes a centre guide in world units", () => {
    expect(guideMarks([centre], [], 2)[0]).toMatchObject({ kind: "line", dash: [2, 1.5] });
  });

  it("gives every mark a distinct key", () => {
    const keys = guideMarks([edge, centre], [gap], 1).map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
