/*
 * The framework-free part of the node-editor adapters (src/flow): reading
 * boxes and resize handles, and the drag and resize gesture state.
 */
import { describe, expect, it } from "vitest";
import type { Box } from "../src/core/index.js";
import { createDragGesture, createResizeGesture, handleOfClasses, xyflowReferences, type GuideState, type XyInternalNode } from "../src/flow/index.js";

describe("handleOfClasses", () => {
  it.each([
    [["top", "left"], { x: "low", y: "low" }],
    [["bottom", "right"], { x: "high", y: "high" }],
    [["top", "right"], { x: "high", y: "low" }],
    [["bottom", "left"], { x: "low", y: "high" }],
    [["left"], { x: "low" }],
    [["right"], { x: "high" }],
    [["top"], { y: "low" }],
    [["bottom"], { y: "high" }],
  ])("%j drags %j", (classes, handle) => {
    expect(handleOfClasses(["svelte-flow__resize-control", "nodrag", ...classes, "handle"])).toEqual(handle);
  });

  it("is null for a control that names no edge", () => {
    expect(handleOfClasses(["svelte-flow__resize-control", "handle"])).toBeNull();
  });
});

const lookupNode = (id: string, x: number, extra: Partial<XyInternalNode<{ id: string; tag?: string }>> = {}): XyInternalNode<{ id: string; tag?: string }> => ({
  id,
  measured: { width: 20, height: 20 },
  internals: { positionAbsolute: { x, y: 0 }, userNode: { id } },
  ...extra,
});

describe("xyflowReferences", () => {
  it("keeps measured, visible nodes that are not excluded and that snapTo accepts", () => {
    const lookup = new Map([
      ["a", lookupNode("a", 0)],
      ["b", lookupNode("b", 30, { hidden: true })],
      ["c", lookupNode("c", 60, { measured: {} })],
      ["d", lookupNode("d", 90, { measured: {}, width: 10, height: 5 })],
      ["e", lookupNode("e", 120)],
      ["f", lookupNode("f", 150, { internals: { positionAbsolute: { x: 150, y: 0 }, userNode: { id: "f", tag: "skip" } } })],
    ]);
    const boxes = xyflowReferences(lookup, ["e"], (node) => node.tag !== "skip");
    expect(boxes).toEqual([
      { x: 0, y: 0, width: 20, height: 20, id: "a" },
      { x: 90, y: 0, width: 10, height: 5, id: "d" },
    ]);
  });
});

const recorder = () => {
  const states: GuideState[] = [];
  return {
    states,
    onGuides: (state: GuideState): void => {
      states.push(state);
    },
  };
};
const ignore = (): void => {};
const plain = { altKey: false };
const alt = { altKey: true };
const reference: Box = { x: 0, y: 0, width: 100, height: 20, id: "r" };

describe("drag gesture", () => {
  it("returns the snap offset each frame and once more at the end, then clears the guides", () => {
    const { states, onGuides } = recorder();
    const drag = createDragGesture({}, onGuides);
    expect(drag.move(plain, [{ x: 83, y: 40, width: 20, height: 20 }], () => [reference], 1)).toEqual({ x: -3, y: 0 });
    expect(states.at(-1)?.guides.length).toBeGreaterThan(0);
    expect(drag.end()).toEqual({ x: -3, y: 0 });
    expect(states.at(-1)).toEqual({ guides: [], gaps: [] });
    expect(drag.end()).toBeNull();
  });

  it("writes nothing while suspended, and does not ask for references", () => {
    const drag = createDragGesture({}, ignore);
    let asked = false;
    expect(drag.move(alt, [{ x: 83, y: 40, width: 20, height: 20 }], () => ((asked = true), [reference]), 1)).toBeNull();
    expect(asked).toBe(false);
    expect(drag.end()).toBeNull();
  });
});

describe("resize gesture", () => {
  const target = { id: "m", handle: { x: "high" as const } };

  it("does nothing before a start that names a target", () => {
    const resize = createResizeGesture({}, ignore);
    resize.start(null);
    expect(resize.move(plain, { x: 10, y: 40, width: 87, height: 20, id: "m" }, () => [reference], 1)).toBeNull();
  });

  it("returns the snapped box, and the node and box again at the end", () => {
    const resize = createResizeGesture({}, ignore);
    resize.start(target);
    const snapped = { x: 10, y: 40, width: 90, height: 20, id: "m" };
    expect(resize.move(plain, { x: 10, y: 40, width: 87, height: 20, id: "m" }, () => [reference], 1)).toEqual(snapped);
    expect(resize.end()).toEqual({ id: "m", box: snapped });
    expect(resize.target).toBeNull();
  });

  it("keeps the target but forgets the snap while suspended", () => {
    const resize = createResizeGesture({}, ignore);
    resize.start(target);
    resize.move(plain, { x: 10, y: 40, width: 87, height: 20, id: "m" }, () => [reference], 1);
    expect(resize.move(alt, { x: 10, y: 40, width: 87, height: 20, id: "m" }, () => [reference], 1)).toBeNull();
    expect(resize.target).toEqual(target);
    expect(resize.end()).toBeNull();
  });
});
