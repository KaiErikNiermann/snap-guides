/** Framework-free pieces of the node-editor adapters: reading boxes and resize handles, the drag, resize and rotate gesture state, and the xyflow reads and writes. */
export { drawnLength, handleOfClasses, referenceBoxes, resizeTarget, turnedBy, type AngleOf } from "./boxes.js";
export {
  createDragGesture,
  createResizeGesture,
  createRotateGesture,
  NO_GUIDES,
  NO_TARGET,
  type AdapterOptions,
  type AdapterRotateOptions,
  type GuideState,
  type RotateEvent,
} from "./gestures.js";
export {
  xyflowAngle,
  xyflowDraggedBox,
  xyflowDragItems,
  xyflowParentOrigin,
  xyflowReferences,
  xyflowResizeChanges,
  type XyInternalNode,
} from "./xyflow.js";
