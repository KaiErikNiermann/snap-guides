/**
 * The llms.txt files (https://llmstxt.org): `/llms.txt`, an index of the
 * pages with one line each, and `/llms-full.txt`, every page's text and the
 * API reference in one Markdown file. Built at build time from the nav, the
 * pages' Markdown and the same API data the reference page renders.
 *
 * A page's Markdown is the mdsvex source made readable without the site:
 * its `<script>` goes, each `<Demo>` becomes the source files it shows,
 * twoslash setup above `// ---cut---` is cut, and site links become
 * absolute URLs.
 */

import {readFile} from 'node:fs/promises';
import path from 'node:path';

import {Lexer, type Token, type Tokens} from 'marked';

import library from '../../../../package.json';
import type {ApiEntry, ApiReference} from '../api/model.ts';
import {apiReference} from '../api/reference.server.ts';
import {NAV, type NavPage} from '../nav.ts';
import {sourceFile, sourceFor} from './sources.ts';

/** Where the site is published; links in the files point there. */
const SITE = library.homepage;

/** An absolute URL for a route of the site, `/` included. */
const siteUrl = (route: string): string =>
  new URL(route.replace(/^\//, ''), SITE).href;

const HIGHLIGHT_IMPORT = /import (\w+) from '([^']+)\?highlight';/g;
const DEMO_SOURCE = /\{file: '([^']+)', html: (\w+)\}/g;
const SITE_LINK = /\]\((\/[^)\s]*)\)/g;
const CUT = '// ---cut---\n';

/** Fence languages by file extension, for the sources a demo shows. */
const LANGUAGES: Readonly<Record<string, string>> = {
  '.ts': 'ts',
  '.svelte': 'svelte',
};

/**
 * The files a page's `?highlight` imports name, read as text: import name
 * to contents. Paths resolve as Vite resolves them (`#lib/` is src/lib).
 */
async function highlightedFiles(
  file: string,
  markdown: string
): Promise<Map<string, string>> {
  const pageDir = path.dirname(`.${file}`);
  const files = await Promise.all(
    markdown.matchAll(HIGHLIGHT_IMPORT).map(async ([, name, spec]) => {
      if (!name || !spec) throw new Error(`bad ?highlight import in ${file}`);
      const resolved = spec.startsWith('#lib/')
        ? path.resolve('src/lib', spec.slice('#lib/'.length))
        : path.resolve(pageDir, spec);
      // The path comes from an import in one of the site's own pages, at
      // build time; the same import already made Vite read this file.
      // eslint-disable-next-line security/detect-non-literal-fs-filename
      return [name, await readFile(resolved, 'utf8')] as const;
    })
  );
  return new Map(files);
}

/** A `<Demo sources=...>` block as the source files it shows. */
function demoSources(raw: string, files: Map<string, string>): string {
  return raw
    .matchAll(DEMO_SOURCE)
    .map(([, file = '', name = '']) => {
      const text = files.get(name);
      if (text === undefined) throw new Error(`no ?highlight import ${name}`);
      const language = LANGUAGES[path.extname(file)] ?? '';
      return `\`${file}\`:\n\n\`\`\`${language}\n${text.trimEnd()}\n\`\`\``;
    })
    .toArray()
    .join('\n\n');
}

/** A code fence without its twoslash setup, as plain Markdown. */
function codeBlock(token: Tokens.Code): string {
  const cut = token.text.indexOf(CUT);
  const text = cut === -1 ? token.text : token.text.slice(cut + CUT.length);
  return `\`\`\`${token.lang ?? ''}\n${text}\n\`\`\``;
}

/** The whitespace a token ends with, kept so blocks stay apart. */
const trailing = (raw: string): string => raw.slice(raw.trimEnd().length);

/** One top-level token of a page as the text the files carry. */
function tokenText(
  token: Token,
  file: string,
  files: Map<string, string>
): string {
  const raw = token.raw.trimStart();
  // marked lexes `<Demo sources={[...]}>` as a paragraph, not HTML: its
  // attribute is not valid HTML. So components are told apart by their text.
  if (token.type !== 'code' && raw.startsWith('<Demo')) {
    return demoSources(raw, files) + trailing(token.raw);
  }
  // A Concepts figure is a picture to drag; the prose beside it says the
  // same in words, so the text form leaves it out.
  if (token.type !== 'code' && raw.startsWith('<Figure ')) return '';
  if (token.type !== 'code' && /^<[A-Z]/.test(raw)) {
    throw new Error(`${file}: no plain-text form for ${raw.slice(0, 40)}`);
  }
  switch (token.type) {
    case 'code': {
      return codeBlock(token as Tokens.Code) + trailing(token.raw);
    }
    case 'html': {
      if (raw.startsWith('<script')) return '';
      throw new Error(`${file}: no plain-text form for ${raw.slice(0, 40)}`);
    }
    default: {
      return token.raw.replaceAll(
        SITE_LINK,
        (_, route: string) => `](${siteUrl(route)})`
      );
    }
  }
}

/** A Markdown page as the llms files carry it. */
async function pageText(page: NavPage): Promise<string> {
  const file = sourceFile(page.path);
  const source = sourceFor(page.path);
  if (source === undefined) throw new Error(`no Markdown for ${page.path}`);
  const files = await highlightedFiles(file, source);
  const text = new Lexer()
    .lex(source)
    .map((token) => tokenText(token, file, files))
    .join('')
    .trim();
  if (text.includes('---cut---')) {
    throw new Error(`${file}: a twoslash cut is left in a nested block`);
  }
  return text;
}

/** One API entry: its signature, description and members. */
function entryText(entry: ApiEntry): string {
  const language = entry.kind === 'component' ? 'svelte' : 'ts';
  const members = entry.members.map((member) =>
    [
      `#### \`${entry.name}.${member.name}\``,
      `\`\`\`ts\n${member.signatureSource}\n\`\`\``,
      member.descriptionSource,
    ]
      .filter(Boolean)
      .join('\n\n')
  );
  return [
    `### \`${entry.name}\` (${entry.kind})`,
    `\`\`\`${language}\n${entry.signatureSource}\n\`\`\``,
    entry.descriptionSource,
    entry.source ? `Source: ${entry.source}` : '',
    ...members,
  ]
    .filter(Boolean)
    .join('\n\n');
}

function apiText({modules}: ApiReference): string {
  return [
    '# API reference',
    ...modules.flatMap(({specifier, entries}) => [
      `## \`${specifier}\``,
      ...entries.map((entry) => entryText(entry)),
    ]),
  ].join('\n\n');
}

const TITLE = '# snap-guides';
const SUMMARY = `> ${library.description}`;
const INSTALL =
  'Install it with `pnpm add @appulsauce/snap-guides` (or npm, yarn). ' +
  'The core, `@appulsauce/snap-guides`, has no dependencies; the adapter, ' +
  '`@appulsauce/snap-guides/xyflow-svelte`, takes `svelte` 5.15 or later ' +
  'and `@xyflow/svelte` 2 as optional peers.';

/** `/llms.txt`: what the package is, then every page with its summary. */
export function llmsIndex(): string {
  const sections = NAV.map((section) =>
    [
      `## ${section.title}`,
      section.pages
        .map(
          (page) => `- [${page.title}](${siteUrl(page.path)}): ${page.summary}`
        )
        .join('\n'),
    ].join('\n\n')
  );
  return (
    [
      TITLE,
      SUMMARY,
      INSTALL,
      `Every page below, with the API reference, is also in one file: ${siteUrl('/llms-full.txt')}`,
      ...sections,
    ].join('\n\n') + '\n'
  );
}

/**
 * `/llms-full.txt`: every page in reading order, each after a line with its
 * URL. The introduction is a Svelte page, so it is the summary here; the
 * API reference page is rendered from the API data.
 */
export async function llmsFull(): Promise<string> {
  const api = await apiReference();
  const pages = await Promise.all(
    NAV.flatMap((section) => section.pages).map(async (page) => {
      let body: string;
      if (page.path === '/') body = [TITLE, SUMMARY, INSTALL].join('\n\n');
      else if (page.path === '/api') body = apiText(api);
      else body = await pageText(page);
      return `URL: ${siteUrl(page.path)}\n\n${body}`;
    })
  );
  return pages.join('\n\n---\n\n') + '\n';
}
