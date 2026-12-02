import {readFile, realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

import adapter from '@sveltejs/adapter-static';
import {sveltekit} from '@sveltejs/kit/vite';
import {vitePreprocess} from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import {escapeSvelte, mdsvex, type MdsvexOptions} from 'mdsvex';
import rehypeSlug from 'rehype-slug';
import type {PreprocessorGroup} from 'svelte/compiler';
import type {Root} from 'hast';
import {visit} from 'unist-util-visit';
import {defineConfig, type Plugin} from 'vite';

import {highlight} from './highlight.ts';

const root = path.dirname(fileURLToPath(import.meta.url));

// SvelteKit wants `paths.base` empty or root-relative. BASE_PATH comes from
// the Pages workflow; a malformed value fails here instead of shipping a site
// whose links all break.
function basePath(): '' | `/${string}` {
  if (process.argv.includes('dev')) return '';
  const base = process.env['BASE_PATH'] ?? '';
  if (base === '' || base.startsWith('/')) return base as '' | `/${string}`;
  throw new Error(
    `BASE_PATH must be empty or start with "/", got ${JSON.stringify(base)}`
  );
}

const BASE = basePath();

/**
 * Markdown links are written from the site root (`/docs/guide/search`);
 * this puts the base path in front, so they work when the site is served
 * from a subfolder. The prerender crawl fails the build on any that break.
 */
function prefixLinks(tree: Root): void {
  visit(tree, 'element', (node) => {
    const href = node.properties['href'];
    if (typeof href === 'string' && /^\/(?!\/)/.test(href)) {
      node.properties['href'] = `${BASE}${href}`;
    }
  });
}

const rehypeBaseLinks = () => prefixLinks;

/**
 * Puts each table in a box that scrolls sideways on its own, so a table
 * wider than a phone does not make the whole page scroll. The table keeps
 * `display: table` (and its semantics); only the wrapper scrolls.
 */
function wrapTables(tree: Root): void {
  visit(tree, 'element', (node, index, parent) => {
    if (!parent || index === undefined || node.tagName !== 'table') return;
    parent.children[index] = {
      type: 'element',
      tagName: 'div',
      properties: {className: ['table-scroll']},
      children: [node],
    };
    return 'skip';
  });
}

const rehypeScrollTables = () => wrapTables;

const mdsvexOptions: MdsvexOptions = {
  extensions: ['.md'],
  highlight: {
    highlighter: async (code, lang, meta) =>
      `{@html \`${escapeSvelte(await highlight(code, lang, meta ? {meta} : {}))}\`}`,
  },
  rehypePlugins: [rehypeSlug, rehypeBaseLinks, rehypeScrollTables],
};

/**
 * mdsvex 0.12 puts a document's frontmatter in `<script context="module">`,
 * which Svelte 5 deprecates and warns about for every page; mdsvex 1.x writes
 * `<script module>` but is a rewrite (see .upstream-issues). This rewrites the
 * one tag mdsvex adds, after it runs; drop it with the move to mdsvex 1.
 */
const moduleScript = (): PreprocessorGroup => ({
  name: 'mdsvex-module-script',
  markup: ({content, filename}) =>
    filename?.endsWith('.md')
      ? {code: content.replace('<script context="module">', '<script module>')}
      : undefined,
});

const QUERY = '?highlight';
const VIRTUAL = '\0highlight:';
// Ends the id in .js: an id ending in .css is CSS to Vite, virtual or not.
const SUFFIX = '.highlight.js';

/**
 * `import html from './file.ts?highlight'` gives the file as highlighted
 * HTML, so an example page shows the very module it runs. The import is
 * resolved to a virtual id, so no other plugin (Vite's CSS pipeline, for a
 * stylesheet) takes the file for its own.
 */
/** A file a listed source imports by relative path, and its text. */
interface Neighbour {
  readonly file: string;
  readonly source: string;
}

const RELATIVE_IMPORT = /\bfrom\s+['"](\.{1,2}\/[^'"]+)['"]/g;

/**
 * The files `source` imports by relative path, and theirs in turn: twoslash
 * checks one file at a time and cannot read them from disk.
 */
async function localImports(
  file: string,
  source: string,
  seen = new Set<string>([file])
): Promise<Neighbour[]> {
  const found: Neighbour[] = [];
  for (const [, specifier] of source.matchAll(RELATIVE_IMPORT)) {
    if (specifier === undefined) continue;
    const target = path
      .resolve(path.dirname(file), specifier)
      .replace(/\.js$/, '.ts');
    if (seen.has(target)) continue;
    seen.add(target);
    const text = await readFile(target, 'utf8');
    found.push(
      {file: target, source: text},
      ...(await localImports(target, text, seen))
    );
  }
  return found;
}

/** A file's name relative to the repository, as twoslash sees it. */
const repoName = (file: string): string =>
  path.relative(path.join(root, '..'), file);

/**
 * `source` preceded by its neighbours as twoslash files above a cut, so the
 * listing shows only `file` but type-checks against the real neighbours. The
 * names are relative to the repository, keeping relative imports intact.
 */
function withNeighbours(
  file: string,
  source: string,
  neighbours: readonly Neighbour[]
): string {
  if (neighbours.length === 0) return source;
  const before = neighbours.map(
    (n) => `// @filename: ${repoName(n.file)}\n${n.source}\n`
  );
  return `${before.join('')}// @filename: ${repoName(file)}\n// ---cut---\n${source}`;
}

function highlightImports(): Plugin {
  return {
    name: 'snap-guides-docs:highlight',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (!source.endsWith(QUERY)) return;
      const file = await this.resolve(source.slice(0, -QUERY.length), importer);
      return file ? `${VIRTUAL}${file.id}${SUFFIX}` : undefined;
    },
    async load(id) {
      if (!id.startsWith(VIRTUAL)) return;
      const file = id.slice(VIRTUAL.length, -SUFFIX.length);
      this.addWatchFile(file);
      const source = await readFile(file, 'utf8');
      const lang = path.extname(file).slice(1);
      const neighbours = lang === 'ts' ? await localImports(file, source) : [];
      for (const n of neighbours) this.addWatchFile(n.file);
      const html = await highlight(
        withNeighbours(file, source, neighbours),
        lang
      );
      return `export default ${JSON.stringify(html)};`;
    },
  };
}

// The library (a workspace link) and catsearch (in the workspace root's
// store) resolve outside this directory; the dev server only serves files
// under the roots it is told about.
const linked = await Promise.all(
  [
    'node_modules/@appulsauce/snap-guides',
    'node_modules/@appulsauce/ninja-keys',
    'node_modules/catsearch',
  ].map((dir) => realpath(path.join(root, dir)))
);

export default defineConfig({
  plugins: [
    highlightImports(),
    tailwindcss(),
    sveltekit({
      extensions: ['.svelte', '.md'],
      preprocess: [vitePreprocess(), mdsvex(mdsvexOptions), moduleScript()],
      // Runes for the site's own components; packages compile as they ship.
      dynamicCompileOptions: ({filename}) =>
        filename.startsWith(path.join(root, 'src') + path.sep)
          ? {runes: true}
          : undefined,
      adapter: adapter({
        pages: 'build',
        assets: 'build',
        fallback: '404.html',
        strict: true,
      }),
      paths: {base: BASE},
      prerender: {handleHttpError: 'fail', handleMissingId: 'fail'},
    }),
  ],
  server: {
    port: 5175,
    fs: {allow: [root, path.join(root, '..', 'examples'), ...linked]},
  },
});
