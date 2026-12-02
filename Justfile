set shell := ["bash", "-eu", "-o", "pipefail", "-c"]

# List recipes
default:
    @just --list

# --- Development setup ---

# Install dependencies (frozen lockfile) and the docs lint venv (semgrep)
install:
    pnpm install --frozen-lockfile
    cd docs/.lint && poetry install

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

# Project semgrep rules (.semgrep/) over the code; uses the docs' lint venv (just install)
semgrep:
    cd docs/.lint && EIO_BACKEND=posix poetry run semgrep --metrics=off --config ../../.semgrep --error --quiet ../../src ../../examples ../../fuzz ../../test ../../docs/src

# The project semgrep rules against their planted cases
semgrep-test:
    cd docs/.lint && EIO_BACKEND=posix poetry run semgrep --metrics=off --test --config ../../.semgrep/snap-guides.yml ../../.semgrep/snap-guides.ts

# Unused files, exports and dependencies (knip.config.ts)
unused:
    # The docs' tsconfig extends SvelteKit's generated one, absent in a fresh clone.
    pnpm --dir docs exec svelte-kit sync
    pnpm exec knip --no-progress

# Copy-paste check with jscpd (.jscpd.json: fails past 2% duplicated)
dup:
    pnpm exec jscpd

# --- Backlog board ---
#
# Tasks live in backlog/ (gitignored: local planning, not shared). The board is a fork of Backlog.md
# that adds a Graph view; it serves this project on port 6430 so it can run beside other projects'
# boards on the default 6420.

# Checkout of the Backlog.md fork that adds a Graph view to the web board (override: BACKLOG_BOARD_DIR)
board_dir := env("BACKLOG_BOARD_DIR", home_directory() / "Projects/ext-projects/Backlog.md")

# Build the board fork (needs bun 1.4.4); run again after pulling or editing the fork
board-build:
    cd {{ board_dir }} && bun install --frozen-lockfile --ignore-scripts && bun scripts/build.ts

# Open this project's Backlog board (LAN host + printed ?token= URL; `just board 6430 127.0.0.1` stays local)
board port="6430" host=env("BACKLOG_BOARD_HOST", ""):
    #!/usr/bin/env bash
    set -euo pipefail
    # On a non-loopback address the server refuses every request without a session token: open the
    # `?token=` URL it prints once per browser (it sets a cookie), or send `Authorization: Bearer
    # <token>`. The token is random per start; BACKLOG_BROWSER_TOKEN (16+ characters) keeps it across
    # restarts. Anyone who holds it can edit tasks, so treat the URL as a password.
    test -x {{ board_dir }}/dist/backlog || { echo "no build in {{ board_dir }}: run just board-build (or set BACKLOG_BOARD_DIR)" >&2; exit 1; }
    test -f backlog/config.yml || { echo "no backlog/ here: run {{ board_dir }}/dist/backlog init" >&2; exit 1; }
    host={{ quote(host) }}
    if [ -z "$host" ]; then
        # The source address of the default route, i.e. this machine's LAN address.
        host=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") { print $(i + 1); exit }}' || true)
        host=${host:-127.0.0.1}
    fi
    echo "board on http://$host:{{ port }} (open the ?token= URL printed below unless the host is 127.0.0.1)" >&2
    exec {{ board_dir }}/dist/backlog browser --port {{ port }} --host "$host" --no-open

# --- Docs ---

# Serve the docs site with live reload (builds the library and the API data first)
docs-dev:
    pnpm --dir docs run dev

# Build the docs site into docs/build
docs-build:
    pnpm --dir docs run build

# Preview the built docs site
docs-preview:
    pnpm --dir docs run preview

# Lint, type-check and build the docs site
docs-check:
    pnpm --dir docs run lint
    pnpm --dir docs run check
    pnpm --dir docs run build

# --- Fuzzing ---

# Fuzz the plain DOM example with Bombadil: random drags, Alt and nudges against LTL properties (e.g. `just fuzz-dom 10m`)
fuzz-dom limit="5m" query="sizing=border&border=1&frac=1":
    #!/usr/bin/env bash
    set -euo pipefail
    mkdir -p .scratch/fuzz
    node_modules/.bin/vite fuzz/plain-dom --config fuzz/plain-dom/vite.config.ts > .scratch/fuzz/vite.log 2>&1 &
    server=$!
    trap 'kill "$server" 2>/dev/null || true' EXIT
    for _ in $(seq 1 30); do curl -fs -o /dev/null http://localhost:5199/ && break; sleep 1; done
    pnpm exec bombadil browser test "http://localhost:5199/?{{ query }}" fuzz/plain-dom/spec.ts \
        --headless --no-sandbox --exit-on-violation --time-limit {{ limit }} --width 900 --height 600 \
        --output-path .scratch/fuzz/trace.bin --output-path-overwrite

# --- Combined ---

# Everything the pre-push hook and CI run: lint, rules, duplication, unused code, types, tests, build, docs
check: lint semgrep semgrep-test dup unused typecheck test build docs-check
