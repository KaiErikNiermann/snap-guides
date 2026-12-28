/**
 * knip: unused files, exports and dependencies. The docs import demos from
 * Markdown pages and fonts from CSS, which knip does not read by itself.
 */
import type { KnipConfig } from "knip";

import manifest from "./package.json" with { type: "json" };

/**
 * The source of each package export. knip cannot map svelte-package's `dist/src/*.js` back to
 * `src/*.ts` by itself, so without these the public API reads as unused.
 */
const exportSources = Object.values(manifest.exports)
  .filter((target) => typeof target !== "string")
  .map((target) => target.default.replace("./dist/src/", "src/").replace(/\.js$/, ".ts"));

/** The script blocks of a Markdown (mdsvex) page: where its imports are. */
const mdScripts = (text: string): string =>
  [...text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)].map((m) => m[1] ?? "").join("\n");

/** CSS `@import`s and `@plugin`s as JS imports, so their packages count as used. */
const cssImports = (text: string): string =>
  [...text.matchAll(/@(?:import|plugin)\s+['"]([^'"]+)['"]/g)].map((m) => `import "${m[1] ?? ""}";`).join("\n");

const config: KnipConfig = {
  workspaces: {
    ".": {
      entry: [...exportSources, "examples/**/*.ts", "fuzz/**/*.ts"],
      project: ["src/**/*.{ts,svelte}", "examples/**/*.ts", "fuzz/**/*.ts", "test/**/*.ts"],
      // Run as binaries through pnpm exec, never imported.
      ignoreDependencies: ["jscpd"],
      // CI installs its browser with `pnpm --dir docs exec playwright`: a docs dependency.
      ignoreBinaries: ["playwright"],
    },
    docs: {
      // mdsvex loads src/lib/markdown.ts by name (its `components` option).
      entry: ["src/routes/**/*.{svelte,ts,md}", "highlight.ts", "src/lib/markdown.ts", "scripts/**/*.ts"],
      project: ["src/**/*.{ts,svelte,css,md}", "*.ts", "scripts/**/*.ts"],
      // The docs' semgrep runs from a Poetry venv (docs/.lint).
      ignoreBinaries: ["poetry"],
    },
  },
  compilers: { md: mdScripts, css: cssImports },
  // docs/tsconfig.json extends SvelteKit's generated base ($app/tsconfig), not a package.
  ignoreIssues: { "docs/tsconfig.json": ["unlisted"] },
};

export default config;
