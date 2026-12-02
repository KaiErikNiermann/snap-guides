---
title: Installation
description: Adding the package and its optional peers.
---

# Installation

```sh
pnpm add @appulsauce/snap-guides
```

The package has two entry points:

| import                                  | what it is                                                        | needs                                   |
| --------------------------------------- | ----------------------------------------------------------------- | --------------------------------------- |
| `@appulsauce/snap-guides`               | the core: snapping over plain boxes, and the geometry for guides | nothing                                 |
| `@appulsauce/snap-guides/xyflow-svelte` | the Svelte Flow adapter: `useNodeSnap` and `<SnapGuides>`         | `svelte` 5.15 or later, `@xyflow/svelte` 2 |

Both peers are optional, so a project that only uses the core installs nothing else. The core has no dependencies and touches no DOM, so it runs in a browser, a worker or Node alike.

The package is ESM only and ships its own types.

Next: the [Quickstart](/docs/quickstart) snaps a box in a few lines.
