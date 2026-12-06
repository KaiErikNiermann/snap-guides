/**
 * @appulsauce/snap-guides: alignment snapping over plain boxes, with no
 * framework or DOM. Adapters (`@appulsauce/snap-guides/xyflow-svelte`) feed it
 * the boxes of a particular editor and draw its guides.
 */
export { EPSILON, boundingBox, boxPoints, createSnapper, roundCoordinate, snapBoxes, snapResize, unionBox, type Snapper } from "./snap.js";
export { snapAngle, type AngleOptions, type AngleResult, type AngleTarget } from "./angle.js";
export { GUIDE_MARKS, crossPath, gapKey, gapPath, guideDash, guideDashArray, guideEnds, guideKey, guideMarks, type GuideMark } from "./draw.js";
export type { Axis, Box, GapGuide, Guide, ResizeHandle, ResizeResult, Role, SnapOptions, SnapPoint, SnapResult, Vec } from "./types.js";
