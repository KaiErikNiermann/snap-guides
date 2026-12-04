/**
 * The API reference, generated from the library itself: TypeDoc's JSON
 * (`pnpm run api`, over the two entry points in `typedoc.config.mjs`) for
 * functions, interfaces and type aliases, plus the `<SnapGuides>` component,
 * which TypeDoc cannot read (it is a `.svelte` file) and which is documented
 * from its own source.
 *
 * Both are read at build time; pages get plain data with HTML already
 * rendered.
 */

import {readFile} from 'node:fs/promises';
import path from 'node:path';

import {marked} from 'marked';
import type {JSONOutput} from 'typedoc';

import typedocJson from '../api/typedoc.json';
import {highlight} from '../../../highlight.ts';
import {signatureText, typeText} from './types.ts';
import {anchorFor} from '../anchors.ts';
import type {ApiEntry, ApiMember, ApiModule, ApiReference} from '../api.ts';

const project = typedocJson as unknown as JSONOutput.ProjectReflection;

if (!project.schemaVersion) {
  throw new Error('typedoc.json is not what it seems');
}

/** TypeDoc reflection kinds this page reads (typedoc's ReflectionKind). */
const Kind = {
  Variable: 32,
  Function: 64,
  Interface: 256,
  TypeAlias: 2_097_152,
} as const;

const markdown = (text: string | undefined): string =>
  text ? marked.parse(text, {async: false, gfm: true}) : '';

const commentText = (comment: JSONOutput.Comment | undefined): string =>
  (comment?.summary ?? []).map((part) => part.text).join('');

/** Markdown as both fields an entry carries: rendered and as written. */
const prose = (source: string) => ({
  description: markdown(source),
  descriptionSource: source,
});

/** A TypeDoc comment's summary, then any `@example` blocks, as prose. */
function commentProse(comment: JSONOutput.Comment | undefined) {
  const examples = (comment?.blockTags ?? [])
    .filter((tag) => tag.tag === '@example')
    .map((tag) => tag.content.map((part) => part.text).join(''));
  return prose([commentText(comment), ...examples].join('\n\n'));
}

/** A signature as both fields an entry carries: highlighted and plain. */
const code = async (source: string) => ({
  signature: await highlight(source, 'ts', {meta: 'notwoslash', copy: false}),
  signatureSource: source,
});

/** The import specifier a TypeDoc module is published under. */
const SPECIFIERS: Readonly<Record<string, string>> = {
  'src/core': '@appulsauce/snap-guides',
  'src/xyflow-svelte': '@appulsauce/snap-guides/xyflow-svelte',
};

// Vite and svelte-kit run from the docs directory, whose parent is the
// library; the bundled server code has no useful `import.meta.url`.
const COMPONENT_SOURCE = path.resolve('../src/xyflow-svelte/SnapGuides.svelte');

async function interfaceMembers(
  declaration: JSONOutput.DeclarationReflection
): Promise<ApiMember[]> {
  return Promise.all(
    (declaration.children ?? []).map(async (child) => {
      const optional = child.flags.isOptional ? '?' : '';
      const readonly = child.flags.isReadonly ? 'readonly ' : '';
      const type = child.type ? typeText(child.type) : 'unknown';
      return {
        name: child.name,
        anchor: anchorFor(`${declaration.name}-`, child.name),
        ...(await code(`${readonly}${child.name}${optional}: ${type}`)),
        ...commentProse(child.comment),
      };
    })
  );
}

async function entry(
  declaration: JSONOutput.DeclarationReflection
): Promise<ApiEntry | undefined> {
  const {name} = declaration;
  const source = declaration.sources?.[0]?.url;
  // The symbol's own name, case and all: `/api#createSnapper`.
  const base = {name, anchor: name, source: source ?? ''};

  switch (declaration.kind) {
    case Kind.Function: {
      const [signature] = declaration.signatures ?? [];
      if (!signature) return undefined;
      return {
        ...base,
        kind: 'function',
        ...(await code(`function ${name}${signatureText(signature, ': ')}`)),
        ...commentProse(signature.comment),
        members: [],
      };
    }
    case Kind.Variable: {
      const type = declaration.type ? typeText(declaration.type) : 'unknown';
      return {
        ...base,
        kind: 'const',
        ...(await code(`const ${name}: ${type}`)),
        ...commentProse(declaration.comment),
        members: [],
      };
    }
    case Kind.Interface: {
      const generics = declaration.typeParameters?.length
        ? `<${declaration.typeParameters
            .map((p) => p.name + (p.type ? ` extends ${typeText(p.type)}` : ''))
            .join(', ')}>`
        : '';
      return {
        ...base,
        kind: 'interface',
        ...(await code(`interface ${name}${generics}`)),
        ...commentProse(declaration.comment),
        members: await interfaceMembers(declaration),
      };
    }
    case Kind.TypeAlias: {
      const type = declaration.type ? typeText(declaration.type) : 'unknown';
      return {
        ...base,
        kind: 'type',
        ...(await code(`type ${name} = ${type}`)),
        ...commentProse(declaration.comment),
        members: [],
      };
    }
    default: {
      return undefined;
    }
  }
}

/**
 * `<SnapGuides>`, from its source: the leading HTML comment is the
 * description and the `interface Props` block is the signature.
 */
async function componentEntry(): Promise<ApiEntry> {
  const text = await readFile(COMPONENT_SOURCE, 'utf8');
  const description = /^<!--([\s\S]*?)-->/.exec(text)?.[1];
  const props = /interface Props \{([\s\S]*?)\n {2}\}/.exec(text)?.[1];
  if (description === undefined || props === undefined) {
    throw new Error('SnapGuides.svelte has no leading comment or Props');
  }
  const body = props
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n  ');
  return {
    name: 'SnapGuides',
    anchor: 'SnapGuides',
    kind: 'component',
    source:
      'https://github.com/KaiErikNiermann/snap-guides/blob/main/src/xyflow-svelte/SnapGuides.svelte',
    ...(await code(`<SnapGuides\n  ${body}\n/>`)),
    ...prose(
      description
        .split('\n')
        .map((line) => line.trim())
        .join('\n')
    ),
    members: [],
  };
}

async function modules(): Promise<ApiModule[]> {
  return Promise.all(
    (project.children ?? []).map(async (module) => {
      const specifier = SPECIFIERS[module.name];
      if (!specifier) {
        throw new Error(
          `no import specifier for TypeDoc module ${module.name}`
        );
      }
      const entries = await Promise.all(
        (module.children ?? []).map((child) => entry(child))
      );
      const found = entries.filter((e): e is ApiEntry => e !== undefined);
      return {
        specifier,
        entries:
          module.name === 'src/xyflow-svelte'
            ? [await componentEntry(), ...found]
            : found,
      };
    })
  );
}

async function build(): Promise<ApiReference> {
  const all = await modules();
  // The core first, as the adapter builds on it.
  all.sort((a, b) => a.specifier.length - b.specifier.length);
  return {modules: all};
}

/** The whole reference, built once per build. */
export const apiReference = (() => {
  let built: Promise<ApiReference> | undefined;
  return () => (built ??= build());
})();
