import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import svelte from "eslint-plugin-svelte";
import sonarjs from "eslint-plugin-sonarjs";
import unicorn from "eslint-plugin-unicorn";
import security from "eslint-plugin-security";
import globals from "globals";

export default tseslint.config(
  { ignores: ["dist/", "node_modules/", "coverage/", ".scratch/",
      ".semgrep/", ".svelte-kit/", ".claude/", ".remember/", "docs/"] },
  eslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...svelte.configs.recommended,
  sonarjs.configs.recommended,
  unicorn.configs.recommended,
  security.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: [".svelte"],
        parser: tseslint.parser,
      },
    },
    rules: {
      // Svelte components are PascalCase by convention; *.svelte.ts runes modules keep their dots.
      "unicorn/filename-case": "off",
      // xyflow and the DOM use null widely.
      "unicorn/no-null": "off",
      "unicorn/prevent-abbreviations": "off",
      // Index access is bounds-checked by noUncheckedIndexedAccess instead.
      "security/detect-object-injection": "off",
      // These fight ordinary JSDoc: one-line /** … */ summaries and the usual
      // leading asterisks.
      "unicorn/single-line-block-comment-style": "off",
      "unicorn/no-asterisk-prefix-in-documentation-comments": "off",
      // Flags predicate-valued options (`snapTo`, `suspend`) as if they were booleans.
      "unicorn/consistent-boolean-name": "off",
      // Same family as prevent-abbreviations, off for the same reason.
      "unicorn/name-replacements": "off",
      // Iterator helpers (toArray) reached Safari only in 18.4 (2025); the
      // library keeps to what wider baselines have.
      "unicorn/prefer-iterator-to-array": "off",
    },
  },
  {
    files: ["**/*.js"],
    ...tseslint.configs.disableTypeChecked,
  },
);
