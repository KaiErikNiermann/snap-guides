// TypeDoc reads the library's TypeScript API (functions, interfaces, types)
// into JSON for the API reference page: the core and the Svelte Flow adapter,
// the two entry points of the package.
/** @type {Partial<import('typedoc').TypeDocOptions>} */
export default {
  entryPoints: ['../src/core/index.ts', '../src/xyflow-svelte/index.ts'],
  tsconfig: '../tsconfig.json',
  outputs: [{name: 'json', path: 'src/lib/api/typedoc.json'}],
  readme: 'none',
  excludePrivate: true,
  excludeProtected: true,
  excludeInternal: true,
  excludeExternals: true,
  // Links to the source on GitHub, at the default branch: set explicitly so
  // the build does not depend on which remote the checkout has.
  disableGit: true,
  basePath: '..',
  gitRevision: 'main',
  sourceLinkTemplate:
    'https://github.com/KaiErikNiermann/snap-guides/blob/{gitRevision}/src/{path}#L{line}',
  // The adapter's `NodeSnap` mentions its own handler-event alias, which the
  // package does not export; the signature text spells the alias out anyway.
  validation: {notExported: false},
  treatWarningsAsErrors: true,
};
