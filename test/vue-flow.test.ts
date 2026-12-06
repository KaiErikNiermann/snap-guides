/*
 * The pure part of the Vue Flow adapter (src/vue-flow/nodes.ts): reading boxes
 * out of node shapes. The hooks, the resizer and the drawn guides need a
 * running Vue Flow and are checked in a browser.
 */
import { describe, expect, it } from "vitest";
import { parentOrigin, pointerEventOf, vueFlowBox, vueFlowLiveBox, vueFlowReferences, type PlacedNode } from "../src/vue-flow/nodes.js";

const node = (id: string, extra: Partial<PlacedNode> = {}): PlacedNode => ({
  id,
  position: { x: 10, y: 20 },
  computedPosition: { x: 10, y: 20 },
  dimensions: { width: 30, height: 40 },
  ...extra,
});

describe("vueFlowBox", () => {
  it("is the settled absolute box", () => {
    expect(vueFlowBox(node("a", { computedPosition: { x: 110, y: 120 } }))).toEqual({ x: 110, y: 120, width: 30, height: 40, id: "a" });
  });

  it.each([
    ["hidden", { hidden: true }],
    ["unmeasured in width", { dimensions: { width: 0, height: 40 } }],
    ["unmeasured in height", { dimensions: { width: 30, height: 0 } }],
  ])("is null for a node that is %s", (_name, extra) => {
    expect(vueFlowBox(node("a", extra))).toBeNull();
  });

  // Vue Flow measures with offsetWidth, rounding 160.5 x 99.5 to 161 x 100.
  const rounded = { dimensions: { width: 161, height: 100 } };
  it.each<[string, Partial<PlacedNode>, number, number]>([
    ["the node's numbers", { width: 160.5, height: 99.5 }, 160.5, 99.5],
    ["the node's pixel strings", { width: "160.5px", height: " .5e2px" }, 160.5, 100],
    ["what the node's functions give", { width: () => 160.5, height: () => "99.5px" }, 160.5, 99.5],
    ["the style's pixels, which win over the node's own", { width: 300, style: { width: "160.5px", height: "99.5px" } }, 160.5, 99.5],
    ["what a style function gives", { style: () => ({ width: "160.5px" }), height: 99.5 }, 160.5, 99.5],
    ["the measured size for a length in another unit", { width: "10rem", style: { height: "50%" } }, 161, 100],
    ["the measured size when CSS drew it at another size", { width: 150, height: 90 }, 161, 100],
    ["the measured size with nothing given", {}, 161, 100],
  ])("is drawn at %s", (_name, extra, width, height) => {
    expect(vueFlowBox(node("a", { ...rounded, ...extra }))).toMatchObject({ width, height });
  });
});

describe("vueFlowLiveBox", () => {
  it("reads the relative position, not the lagging computed one", () => {
    const moved = node("a", { position: { x: 15, y: 25 }, computedPosition: { x: 10, y: 20 } });
    expect(vueFlowLiveBox(moved, undefined)).toEqual({ x: 15, y: 25, width: 30, height: 40, id: "a" });
  });

  it("adds the parent's absolute position", () => {
    const parent = node("p", { computedPosition: { x: 100, y: 200 } });
    expect(vueFlowLiveBox(node("a"), parent)).toMatchObject({ x: 110, y: 220 });
  });

  it("is null while unmeasured", () => {
    expect(vueFlowLiveBox(node("a", { dimensions: { width: 0, height: 0 } }), undefined)).toBeNull();
  });
});

describe("parentOrigin", () => {
  it("is the flow origin without a parent", () => {
    expect(parentOrigin(undefined)).toEqual({ x: 0, y: 0 });
  });

  it("is the parent's absolute top-left", () => {
    expect(parentOrigin(node("p", { computedPosition: { x: 5, y: 6 } }))).toEqual({ x: 5, y: 6 });
  });
});

describe("vueFlowReferences", () => {
  const nodes = [node("a"), node("b", { hidden: true }), node("c", { dimensions: { width: 0, height: 0 } }), node("d"), node("e")];

  it("keeps measured, visible nodes that are not excluded and that snapTo accepts", () => {
    const boxes = vueFlowReferences(nodes, ["d"], (n) => n.id !== "e");
    expect(boxes.map((box) => box.id)).toEqual(["a"]);
  });

  it("turns each box by angleOf its node, the live box too", () => {
    const turned = [{ ...node("a"), data: { angle: 0.5 } }, { ...node("b"), data: { angle: 0 } }];
    expect(vueFlowReferences(turned, [], () => true, (n) => n.data.angle).map((box) => box.angle)).toEqual([0.5, undefined]);
    const [first] = turned;
    expect(first && vueFlowLiveBox(first, undefined, (n) => n.data.angle)?.angle).toBe(0.5);
  });

  it("lets snapTo see the whole node", () => {
    const tagged = [{ ...node("a"), data: { snap: true } }, { ...node("b"), data: { snap: false } }];
    expect(vueFlowReferences(tagged, [], (n) => n.data.snap).map((box) => box.id)).toEqual(["a"]);
  });
});

describe("pointerEventOf", () => {
  it("accepts anything shaped like a mouse or touch event", () => {
    const event = { altKey: true, target: null };
    expect(pointerEventOf(event)).toBe(event);
  });

  it.each([[undefined], [null], ["x"], [{}], [{ altKey: "yes" }]])("rejects %j", (value) => {
    expect(pointerEventOf(value)).toBeNull();
  });
});
