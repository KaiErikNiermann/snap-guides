/*
 * Resize snapping: worked examples, then laws over random scenes with a
 * random handle (`sceneArb`, `gapSceneArb`).
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createSnapper, snapResize, type Box, type ResizeHandle } from "../src/core/index.js";
import { AXES, check, gapSceneArb, sceneArb, type Scene } from "./arbitraries.js";

/** A 20 x 20 box at (x, 0). */
const box = (x: number, id?: string): Box => (id === undefined ? { x, y: 0, width: 20, height: 20 } : { x, y: 0, width: 20, height: 20, id });

describe("resize snapping", () => {
  it("snaps the dragged edge to a reference's edge and leaves the other where it is", () => {
    const wide: Box = { x: 0, y: 0, width: 100, height: 20, id: "a" };
    const { box: resized, offset, guides } = snapResize({ x: 10, y: 40, width: 87, height: 20 }, { x: "high" }, [wide]);
    expect(offset).toEqual({ x: 3, y: 0 });
    expect(resized).toEqual({ x: 10, y: 40, width: 90, height: 20 });
    // Only the dragged edge gets a guide; the left edge and y did not move.
    expect(guides.map((g) => [g.axis, g.at])).toEqual([["x", 100]]);
  });

  it("continues a gap from the dragged side", () => {
    // a 0-20 and b 30-50 are 10 apart: dragging the left edge from 63 stops at 60.
    const { box: resized, gaps } = snapResize({ x: 63, y: 0, width: 27, height: 20 }, { x: "low" }, [box(0, "a"), box(30, "b")]);
    expect(resized).toEqual({ x: 60, y: 0, width: 30, height: 20 });
    expect(gaps.map((g) => [g.axis, g.kind, g.length])).toEqual([["x", "continue", 10]]);
  });

  it("stretches the dragged edge to match the gap on the fixed side", () => {
    // 10 from a on the left; c starts at 100, so the right edge stops at 90.
    const { box: resized, gaps } = snapResize({ x: 30, y: 0, width: 57, height: 20 }, { x: "high" }, [box(0, "a"), box(100, "c")]);
    expect(resized).toEqual({ x: 30, y: 0, width: 60, height: 20 });
    expect(gaps.map((g) => [g.axis, g.kind, g.length])).toEqual([["x", "center", 10]]);
  });

  it("does not snap the dragged edge past the fixed one", () => {
    // The left edge at 50 is within reach of r's left edge at 56, but the
    // right edge is at 54: snapping would turn the box inside out.
    const { box: resized, offset } = snapResize({ x: 50, y: 40, width: 4, height: 20 }, { x: "low" }, [{ x: 56, y: 0, width: 20, height: 20 }]);
    expect(offset.x).toBe(0);
    expect(resized).toEqual({ x: 50, y: 40, width: 4, height: 20 });
  });

  it("snaps both edges of a corner handle", () => {
    const { box: resized } = snapResize({ x: 0, y: 0, width: 97, height: 58 }, { x: "high", y: "high" }, [{ x: 100, y: 60, width: 20, height: 20 }]);
    expect(resized).toEqual({ x: 0, y: 0, width: 100, height: 60 });
  });

  it("takes the handle on the box with its sizes made non-negative", () => {
    // x 100 with width -13 spans 87-100; its high edge is at 100.
    const { box: resized } = snapResize({ x: 97, y: 40, width: -13, height: 20 }, { x: "low" }, [{ x: 80, y: 0, width: 20, height: 20 }]);
    expect(resized).toEqual({ x: 80, y: 40, width: 17, height: 20 });
  });

  it("holds a snapped edge within the release distance", () => {
    const snapper = createSnapper();
    const references = [{ x: 0, y: 0, width: 100, height: 20 }];
    expect(snapper.resize({ x: 10, y: 40, width: 86, height: 20 }, { x: "high" }, references).box.width).toBe(90);
    // 11 px past the edge is beyond the threshold (8) but within 1.5 times it.
    expect(snapper.resize({ x: 10, y: 40, width: 101, height: 20 }, { x: "high" }, references).box.width).toBe(90);
    snapper.reset();
    expect(snapper.resize({ x: 10, y: 40, width: 101, height: 20 }, { x: "high" }, references).box.width).toBe(101);
  });

  it("rejects a handle that drags no edge or names something else", () => {
    const snapper = createSnapper();
    expect(() => snapper.resize(box(0), {}, [])).toThrow(RangeError);
    expect(() => snapper.resize(box(0), { x: "middle" } as unknown as ResizeHandle, [])).toThrow(/"middle"/);
    expect(() => snapper.resize({ x: NaN, y: 0, width: 1, height: 1 }, { x: "low" }, [])).toThrow(RangeError);
    expect(() => snapper.resize(box(0), { x: "low" }, [], 0)).toThrow(RangeError);
  });
});

const handleArb: fc.Arbitrary<ResizeHandle> = fc
  .record({ x: fc.constantFrom("low" as const, "high" as const, undefined), y: fc.constantFrom("low" as const, "high" as const, undefined) })
  .filter((h) => h.x !== undefined || h.y !== undefined)
  .map((h) => Object.fromEntries(Object.entries(h).filter(([, v]) => v !== undefined)));

const resizeOf = (scene: Scene, handle: ResizeHandle, moving: Box = scene.moving) => snapResize(moving, handle, scene.references, { ...scene.options, zoom: scene.zoom });

/** The low and high edge of `b` on `axis`. */
const edgesOf = (b: Box, axis: "x" | "y"): [number, number] => {
  const low = Math.min(b[axis], b[axis] + (axis === "x" ? b.width : b.height));
  const size = Math.abs(axis === "x" ? b.width : b.height);
  return [low, low + size];
};

/** Equal up to the rounding of a box's high edge, `x + width`, recomputed from a moved `x`. */
const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));

describe("resize snapping laws", () => {
  const scenes = fc.oneof(sceneArb(), gapSceneArb());

  it("moves only the dragged edges, and never past the fixed ones", async () => {
    await check(
      fc.property(scenes, handleArb, (scene, handle) => {
        const { box: resized, offset } = resizeOf(scene, handle);
        for (const axis of AXES) {
          const [low, high] = edgesOf(scene.moving, axis);
          const [newLow, newHigh] = edgesOf(resized, axis);
          const edge = handle[axis];
          if (edge === undefined) expect(offset[axis]).toBe(0);
          // The fixed edge is where it was, which also says the dragged edge
          // did not cross it (the result has non-negative sizes).
          if (edge !== "low") expect(close(newLow, low)).toBe(true);
          if (edge !== "high") expect(close(newHigh, high)).toBe(true);
          const reach = (scene.options.threshold ?? 8) / scene.zoom;
          expect(Math.abs(offset[axis])).toBeLessThanOrEqual(reach + 1e-6);
        }
      }),
    );
  });

  it("is idempotent: resizing the snapped box again moves no edge", async () => {
    await check(
      fc.property(scenes, handleArb, (scene, handle) => {
        const first = resizeOf(scene, handle);
        const again = resizeOf(scene, handle, first.box);
        expect(Math.abs(again.offset.x)).toBeLessThanOrEqual(1e-9);
        expect(Math.abs(again.offset.y)).toBeLessThanOrEqual(1e-9);
      }),
    );
  });
});
