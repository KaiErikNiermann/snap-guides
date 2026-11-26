set shell := ["bash", "-eu", "-o", "pipefail", "-c"]

# List recipes
default:
    @just --list

# --- Development setup ---

# Install dependencies (frozen lockfile)
install:
    pnpm install --frozen-lockfile

# --- Library ---

# Build dist/ with svelte-package and validate it with publint
build:
    pnpm build

# Type-check the core, the adapter and the tests
typecheck:
    pnpm check

# Lint with ESLint (typescript-eslint strict, svelte, sonarjs, unicorn, security)
lint:
    pnpm lint

# Fix what ESLint can fix
fmt:
    pnpm lint:fix

# Run the unit tests
test *args:
    pnpm exec vitest run {{ args }}

# Re-run the unit tests on change
test-watch:
    pnpm test:watch

# --- Combined ---

# Everything the pre-push hook runs: lint, types, tests, build
check: lint typecheck test build
