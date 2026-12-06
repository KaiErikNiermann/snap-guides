/** The live guides of a gesture as refs, shared by the drag and resize composables. */
import { computed, shallowRef, type ComputedRef } from "vue";
import type { GapGuide, Guide } from "../core/index.js";
import type { GuideState } from "../flow/index.js";

export interface GuideRefs {
  /** The guides to draw now; empty between gestures. */
  readonly guides: ComputedRef<readonly Guide[]>;
  /** The equal gaps to draw now; empty between gestures. */
  readonly gaps: ComputedRef<readonly GapGuide[]>;
}

/** Refs for the guides, and the setter to give a gesture as its `onGuides`. */
export const createGuideRefs = (): GuideRefs & { readonly set: (state: GuideState) => void } => {
  // Shallow: the guide objects are replaced as a whole on every frame.
  const guides = shallowRef<readonly Guide[]>([]);
  const gaps = shallowRef<readonly GapGuide[]>([]);
  return {
    guides: computed(() => guides.value),
    gaps: computed(() => gaps.value),
    set: (state) => {
      guides.value = state.guides;
      gaps.value = state.gaps;
    },
  };
};
