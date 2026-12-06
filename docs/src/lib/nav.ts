/**
 * Every page of the site, in reading order. The sidebar, the page titles,
 * the previous/next links and the search palette all read this list.
 */

export interface NavPage {
  readonly title: string;
  /** Route without the base path, as `resolve()` takes it. */
  readonly path: string;
  /** One line for the palette and the overview cards. */
  readonly summary: string;
}

export interface NavSection {
  readonly title: string;
  readonly pages: readonly NavPage[];
}

export const NAV: readonly NavSection[] = [
  {
    title: 'Getting started',
    pages: [
      {
        title: 'Introduction',
        path: '/',
        summary: 'What snap-guides is and what it does',
      },
      {
        title: 'Installation',
        path: '/docs/installation',
        summary: 'Adding the package and its optional peers',
      },
      {
        title: 'Quickstart',
        path: '/docs/quickstart',
        summary: 'Snapping a dragged box in a few lines',
      },
    ],
  },
  {
    title: 'Guide',
    pages: [
      {
        title: 'Concepts',
        path: '/docs/guide/concepts',
        summary: 'Boxes, the snapper, guides and zoom',
      },
      {
        title: 'Options',
        path: '/docs/guide/options',
        summary:
          'Tuning: threshold, centers, roles, clusterBreak, release, switchAdvantage',
      },
      {
        title: 'Drawing guides',
        path: '/docs/guide/drawing-guides',
        summary: 'Rendering the guides yourself',
      },
      {
        title: 'Svelte Flow',
        path: '/docs/guide/svelte-flow',
        summary: 'The xyflow adapter',
      },
      {
        title: 'React Flow',
        path: '/docs/guide/react-flow',
        summary: 'The React Flow (@xyflow/react) adapter',
      },
      {
        title: 'Vue Flow',
        path: '/docs/guide/vue-flow',
        summary: 'The Vue Flow adapter',
      },
      {
        title: 'Plain DOM',
        path: '/docs/guide/plain-dom',
        summary: 'The core with no adapter',
      },
      {
        title: 'How it works',
        path: '/docs/guide/how-it-works',
        summary: 'The algorithm and its credits',
      },
      {
        title: 'Contributing',
        path: '/docs/guide/contributing',
        summary: 'Building, testing and documenting the library',
      },
    ],
  },
  {
    title: 'Examples',
    pages: [
      {
        title: 'Svelte Flow example',
        path: '/examples/svelte-flow',
        summary: 'Snapping nodes on a Svelte Flow canvas',
      },
      {
        title: 'React Flow example',
        path: '/examples/react-flow',
        summary: 'Snapping and resizing nodes on a React Flow canvas',
      },
      {
        title: 'Vue Flow example',
        path: '/examples/vue-flow',
        summary: 'Snapping and resizing nodes on a Vue Flow canvas',
      },
      {
        title: 'Plain DOM example',
        path: '/examples/plain-dom',
        summary: 'Snapping boxes with pointer events, no framework',
      },
      {
        title: 'Konva example',
        path: '/examples/konva',
        summary: 'Snapping Konva shapes on a stage that pans and zooms',
      },
    ],
  },
  {
    title: 'Reference',
    pages: [
      {
        title: 'API reference',
        path: '/api',
        summary:
          'Every export of the core and the Svelte, React and Vue Flow adapters',
      },
    ],
  },
];

export const PAGES: readonly (NavPage & {readonly section: string})[] =
  NAV.flatMap((section) =>
    section.pages.map((page) => ({...page, section: section.title}))
  );

/** The page at `path`, ignoring a trailing slash. */
export function pageAt(path: string) {
  const bare = path.length > 1 ? path.replace(/\/$/, '') : path;
  return PAGES.find((page) => page.path === bare);
}
