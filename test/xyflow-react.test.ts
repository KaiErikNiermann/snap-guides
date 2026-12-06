/*
 * The pure part of the React Flow adapter: the elements `<SnapGuides>` draws.
 * The hooks and the component read a live xyflow store, so they are checked
 * in a browser (the docs example); the xyflow writes they make are tested in
 * flow-xyflow.test.ts.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { crossPath, GUIDE_MARKS, gapPath, type GapGuide, type Guide } from "../src/core/index.js";
import { snapGuideMarks } from "../src/xyflow-react/snap-guides.js";

describe("snapGuideMarks", () => {
  const edge: Guide = {
    axis: "x",
    at: 10,
    role: "edge",
    points: [
      { x: 10, y: 0 },
      { x: 10, y: 40 },
    ],
    ids: [],
  };
  const centre: Guide = { ...edge, at: 30, role: "center", points: [{ x: 30, y: 0 }, { x: 30, y: 8 }] };
  const gap: GapGuide = {
    axis: "x",
    kind: "continue",
    length: 10,
    segments: [[{ x: 0, y: 5 }, { x: 10, y: 5 }]],
    ids: [],
  };
  const draw = (guides: Guide[], gaps: GapGuide[], zoom: number): string => renderToStaticMarkup(createElement("svg", null, snapGuideMarks(guides, gaps, zoom)));

  it("draws a line between a guide's ends and a cross on each point", () => {
    const svg = draw([edge], [], 1);
    expect(svg).toContain('<line x1="10" y1="0" x2="10" y2="40" vector-effect="non-scaling-stroke"></line>');
    expect(svg.match(/<path /g)).toHaveLength(2);
    expect(svg).toContain(`d="${crossPath({ x: 10, y: 0 }, GUIDE_MARKS.cross)}"`);
    expect(svg).not.toContain("stroke-dasharray");
  });

  it("dashes a centre guide in flow units, so the dashes keep their screen size at any zoom", () => {
    expect(draw([centre], [], 2)).toContain('stroke-dasharray="2 1.5"');
  });

  it("draws a gap as one path of a line and two ticks", () => {
    expect(draw([], [gap], 1)).toContain(`d="${gapPath(gap, GUIDE_MARKS.tick)}"`);
  });

  it("draws nothing for nothing", () => {
    expect(snapGuideMarks([], [], 1)).toEqual([]);
  });
});
