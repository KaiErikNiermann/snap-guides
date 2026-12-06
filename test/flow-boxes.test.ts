/*
 * The framework-free part of the node-editor adapters (src/flow): reading
 * boxes and resize handles, and the drag and resize gesture state.
 */
import { describe, expect, it } from "vitest";
import type { Box } from "../src/core/index.js";
import type { AngleTarget } from "../src/core/index.js";
import {
  createDragGesture,
  createResizeGesture,
  createRotateGesture,
  handleOfClasses,
  turnedBy,
  xyflowAngle,
  xyflowReferences,
  type GuideState,
  type XyInternalNode,
} from "../src/flow/index.js";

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

type LookupUser = { id: string; tag?: string; angle?: number };
const lookupNode = (id: string, x: number, extra: Partial<XyInternalNode<LookupUser>> = {}): XyInternalNode<LookupUser> => ({
  id,
  measured: { width: 20, height: 20 },
  internals: { positionAbsolute: { x, y: 0 }, userNode: { id } },
  ...extra,
});

describe("xyflowReferences", () => {
  it("takes a node's given size over the measured one, which xyflow rounds to whole pixels", () => {
    // Found by the Svelte Flow fuzz harness: a node 160.5 wide measured 161,
    // and a dragged node snapped to the 161 edge, half a pixel off the drawn one.
    const lookup = new Map([["a", lookupNode("a", 40.25, { width: 160.5, height: 99.5, measured: { width: 161, height: 100 } })]]);
    expect(xyflowReferences(lookup, [], () => true)).toEqual([{ x: 40.25, y: 0, width: 160.5, height: 99.5, id: "a" }]);
  });

  it("keeps the measured size when CSS drew the node wider than rounding explains", () => {
    const lookup = new Map([["a", lookupNode("a", 0, { width: 100, height: 40, measured: { width: 102, height: 40 } })]]);
    expect(xyflowReferences(lookup, [], () => true)).toEqual([{ x: 0, y: 0, width: 102, height: 40, id: "a" }]);
  });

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

  it("turns each box by angleOf its user node, and leaves an upright one without an angle", () => {
    const turned = lookupNode("t", 0, { internals: { positionAbsolute: { x: 0, y: 0 }, userNode: { id: "t", angle: 0.5 } } });
    const lookup = new Map([
      ["t", turned],
      ["u", lookupNode("u", 40)],
    ]);
    expect(xyflowReferences(lookup, [], () => true, (node) => node.angle)).toEqual([
      { x: 0, y: 0, width: 20, height: 20, id: "t", angle: 0.5 },
      { x: 40, y: 0, width: 20, height: 20, id: "u" },
    ]);
    expect(xyflowAngle(lookup, "t", (node) => node.angle)).toBe(0.5);
    expect(xyflowAngle(lookup, "missing", (node) => node.angle)).toBeUndefined();
    expect(xyflowAngle(lookup, "t")).toBeUndefined();
  });
});

describe("turnedBy", () => {
  const box: Box = { x: 0, y: 0, width: 1, height: 1 };
  it("adds an angle other than 0, and nothing for 0 or none", () => {
    expect(turnedBy(box, 1)).toEqual({ ...box, angle: 1 });
    expect(turnedBy(box, 0)).toBe(box);
    expect(turnedBy(box, undefined)).toBe(box);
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

describe("drag and resize gestures with turned nodes", () => {
  it("snaps a turned node by its corner as drawn", () => {
    // A 20 x 20 square turned 45 degrees, centred on (110, 50): its top tip is at y = 50 - 10 * sqrt 2.
    const tip = 50 - 10 * Math.SQRT2;
    const drag = createDragGesture({ gaps: false }, ignore);
    // A tall reference, so its middle and bottom are out of reach of the square's points.
    const below = { x: 0, y: tip + 3, width: 80, height: 60, id: "r" };
    const offset = drag.move(plain, [{ x: 100, y: 40, width: 20, height: 20, angle: Math.PI / 4 }], () => [below], 1);
    expect(offset?.y).toBeCloseTo(3, 9);
  });

  it("does not snap a turned node's resize", () => {
    const resize = createResizeGesture({}, ignore);
    resize.start({ id: "m", handle: { x: "high" } });
    expect(resize.move(plain, { x: 10, y: 40, width: 87, height: 20, id: "m", angle: 0.3 }, () => [reference], 1)).toBeNull();
  });
});

const recordTargets = () => {
  const targets: AngleTarget[] = [];
  return {
    targets,
    onTarget: (t: AngleTarget): void => {
      targets.push(t);
    },
  };
};
const event = (keys: { altKey?: boolean; shiftKey?: boolean } = {}) => ({ altKey: false, shiftKey: false, ...keys });
const DEG = Math.PI / 180;

describe("rotate gesture", () => {
  it("snaps to a step, or to another node's angle, and reports the target", () => {
    const { targets, onTarget } = recordTargets();
    const rotate = createRotateGesture({}, onTarget);
    expect(rotate.move(event(), 31 * DEG, () => [])).toBeCloseTo(30 * DEG, 12);
    expect(targets.at(-1)).toEqual({ kind: "step", index: 2 });
    expect(rotate.move(event(), 11 * DEG, () => [{ id: "a", angle: 10 * DEG }])).toBe(10 * DEG);
    expect(targets.at(-1)).toEqual({ kind: "references", ids: ["a"] });
    rotate.end();
    expect(targets.at(-1)).toEqual({ kind: "none" });
  });

  it("locks to steps while Shift is held, and lets go while Alt is held without asking for references", () => {
    const { targets, onTarget } = recordTargets();
    const rotate = createRotateGesture({}, onTarget);
    expect(rotate.move(event({ shiftKey: true }), 38 * DEG, () => [])).toBeCloseTo(45 * DEG, 12);
    let asked = false;
    expect(rotate.move(event({ altKey: true }), 31 * DEG, () => ((asked = true), []))).toBe(31 * DEG);
    expect(asked).toBe(false);
    expect(targets.at(-1)).toEqual({ kind: "none" });
  });

  it("holds a step past the threshold within the gesture, and forgets it at the end", () => {
    const rotate = createRotateGesture({}, ignore);
    expect(rotate.move(event(), 31 * DEG, () => [])).toBeCloseTo(30 * DEG, 12);
    expect(rotate.move(event(), 32.5 * DEG, () => [])).toBeCloseTo(30 * DEG, 12);
    rotate.end();
    expect(rotate.move(event(), 32.5 * DEG, () => [])).toBe(32.5 * DEG);
    const once = createRotateGesture({ release: 1 }, ignore);
    once.move(event(), 31 * DEG, () => []);
    expect(once.move(event(), 32.5 * DEG, () => [])).toBe(32.5 * DEG);
    expect(() => createRotateGesture({ release: 0.5 }, ignore)).toThrow(RangeError);
  });

  it("takes its own suspend and lock, and checks step and threshold where they are given", () => {
    const rotate = createRotateGesture({ step: Math.PI / 4, lock: () => true, suspend: () => false }, ignore);
    expect(rotate.move(event(), 30 * DEG, () => [])).toBeCloseTo(45 * DEG, 12);
    expect(() => createRotateGesture({ threshold: -1 }, ignore)).toThrow(RangeError);
    expect(() => createRotateGesture({ step: NaN }, ignore)).toThrow(RangeError);
  });
});
