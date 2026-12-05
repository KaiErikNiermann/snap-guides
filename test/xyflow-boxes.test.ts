/*
 * The pure part of the Svelte Flow adapter: reading a resize handle from the
 * class list xyflow gives a `NodeResizer` control.
 */
import { describe, expect, it } from "vitest";
import { handleOfClasses } from "../src/xyflow-svelte/boxes.js";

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
