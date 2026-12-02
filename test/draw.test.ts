import { describe, expect, it } from "vitest";
import { crossPath, guideDash, guideDashArray, guideEnds, guideKey, type Guide } from "../src/core/index.js";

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
});
