/*
 * The xyflow reads and writes shared by the Svelte Flow and React Flow
 * adapters (src/flow/xyflow.ts): the dragged box, the drag items and the
 * resize changes they hand their stores.
 */
import { describe, expect, it } from "vitest";
import { xyflowDraggedBox, xyflowDragItems, xyflowResizeChanges, type XyInternalNode } from "../src/flow/index.js";

type TestNode = { id: string; position: { x: number; y: number }; data: Record<string, unknown> };

const node = (id: string, x: number, y: number): TestNode => ({ id, position: { x, y }, data: {} });
const internal = (n: TestNode, abs: { x: number; y: number }, extra: Partial<XyInternalNode<TestNode>> = {}): XyInternalNode<TestNode> => ({
  id: n.id,
  measured: { width: 40, height: 20 },
  internals: { positionAbsolute: abs, userNode: n },
  ...extra,
});

describe("xyflowDraggedBox", () => {
  it("is the node's new position plus its parent's origin, at its measured size", () => {
    const parent = node("p", 100, 50);
    const child = node("c", 7, 9);
    const lookup = new Map([
      ["p", internal(parent, { x: 100, y: 50 })],
      ["c", internal(child, { x: 105, y: 55 }, { parentId: "p" })],
    ]);
    expect(xyflowDraggedBox(lookup, child)).toEqual({ x: 107, y: 59, width: 40, height: 20, id: "c" });
  });

  it("is turned by angleOf the dragged node", () => {
    const a = node("a", 3, 4);
    const lookup = new Map([["a", internal(a, { x: 3, y: 4 })]]);
    expect(xyflowDraggedBox(lookup, a, () => 0.25)).toEqual({ x: 3, y: 4, width: 40, height: 20, id: "a", angle: 0.25 });
  });

  it("is null before the node is measured", () => {
    const a = node("a", 0, 0);
    const lookup = new Map([["a", internal(a, { x: 0, y: 0 }, { measured: {} })]]);
    expect(xyflowDraggedBox(lookup, a)).toBeNull();
  });
});

describe("xyflowDragItems", () => {
  it("moves each node by the offset and reports its absolute position", () => {
    const a = node("a", 10, 20);
    const lookup = new Map([["a", internal(a, { x: 10, y: 20 })]]);
    const items = xyflowDragItems(lookup, [a], { x: -3, y: 2 });
    expect([...items.keys()]).toEqual(["a"]);
    expect(items.get("a")).toMatchObject({ id: "a", position: { x: 7, y: 22 }, measured: { width: 40, height: 20 }, internals: { positionAbsolute: { x: 7, y: 22 } } });
  });

  it("adds the parent's origin to the absolute position of a child", () => {
    const parent = node("p", 100, 50);
    const child = node("c", 5, 5);
    const lookup = new Map([
      ["p", internal(parent, { x: 100, y: 50 })],
      ["c", internal(child, { x: 105, y: 55 }, { parentId: "p" })],
    ]);
    const item = xyflowDragItems(lookup, [child], { x: 1, y: 0 }).get("c");
    expect(item?.position).toEqual({ x: 6, y: 5 });
    expect(item?.internals.positionAbsolute).toEqual({ x: 106, y: 55 });
  });

  it("leaves out a node that is unmeasured or unknown", () => {
    const a = node("a", 0, 0);
    const b = node("b", 0, 0);
    const lookup = new Map([["a", internal(a, { x: 0, y: 0 }, { measured: {} })]]);
    expect(xyflowDragItems(lookup, [a, b], { x: 1, y: 1 }).size).toBe(0);
  });
});

describe("xyflowResizeChanges", () => {
  const box = { x: 130, y: 70, width: 60, height: 40, id: "a" };

  it("writes the box as a position and a size, setting width and height", () => {
    const lookup = new Map([["a", internal(node("a", 0, 0), { x: 0, y: 0 })]]);
    expect(xyflowResizeChanges(lookup, "a", box, true)).toEqual([
      { id: "a", type: "position", position: { x: 130, y: 70 } },
      { id: "a", type: "dimensions", resizing: true, setAttributes: true, dimensions: { width: 60, height: 40 } },
    ]);
  });

  it("makes the position relative to the parent and ends the resize on request", () => {
    const parent = node("p", 100, 50);
    const lookup = new Map([
      ["p", internal(parent, { x: 100, y: 50 })],
      ["a", internal(node("a", 0, 0), { x: 100, y: 50 }, { parentId: "p" })],
    ]);
    const [position, dimensions] = xyflowResizeChanges(lookup, "a", box, false);
    expect(position).toMatchObject({ position: { x: 30, y: 20 } });
    expect(dimensions).toMatchObject({ resizing: false });
  });
});
