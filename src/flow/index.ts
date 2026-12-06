/** Framework-free pieces of the node-editor adapters: reading boxes and resize handles, the drag and resize gesture state, and the xyflow reads and writes. */
export { handleOfClasses, referenceBoxes, resizeTarget } from "./boxes.js";
export { createDragGesture, createResizeGesture, NO_GUIDES, type AdapterOptions, type GuideState } from "./gestures.js";
export {
  xyflowDraggedBox,
  xyflowDragItems,
  xyflowParentOrigin,
  xyflowReferences,
  xyflowResizeChanges,
  type XyInternalNode,
} from "./xyflow.js";
