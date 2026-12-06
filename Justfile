set shell := ["bash", "-eu", "-o", "pipefail", "-c"]

# The repository on GitHub, named so gh never has to guess it.
repo := "KaiErikNiermann/snap-guides"

# The package name on npm, for watch-release.
package := "@appulsauce/snap-guides"

import 'docs/docs.just'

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
#
# The site's own recipes (docs, docs-check, docs-preview, ...) are in
# docs/docs.just, rendered by the docs template; this adds what it lacks.

# Build the docs site into docs/build
docs-build:
    pnpm --dir docs run build

# Photograph the README's preview (a Svelte Flow board mid-snap) into .github/assets/preview.png
readme-preview:
    #!/usr/bin/env bash
    set -euo pipefail
    mkdir -p .scratch .github/assets
    [ -n "${SKIP_BUILD:-}" ] || pnpm --dir docs run build
    (cd docs && exec node_modules/.bin/vite preview --port 4318 --strictPort) > .scratch/readme-preview.log 2>&1 &
    server=$!
    trap 'kill "$server" 2>/dev/null || true' EXIT
    for _ in $(seq 1 30); do curl -fs -o /dev/null http://localhost:4318/preview && break; sleep 1; done
    node docs/scripts/readme-preview.ts http://localhost:4318 .github/assets/preview.png

# Browser regression checks on the built docs: resize bands in the flow examples, the angle figure (`just docs-e2e reuse` skips the build)
docs-e2e build="build":
    #!/usr/bin/env bash
    set -euo pipefail
    mkdir -p .scratch
    case "{{ build }}" in
      build) pnpm --dir docs run build ;;
      reuse) [ -f docs/build/index.html ] || { echo "docs-e2e: no docs build to reuse; run just docs-check or just docs-e2e" >&2; exit 2; } ;;
      *) echo "docs-e2e: build is 'build' or 'reuse', got '{{ build }}'" >&2; exit 2 ;;
    esac
    (cd docs && exec node_modules/.bin/vite preview --port 4319 --strictPort) > .scratch/docs-e2e.log 2>&1 &
    server=$!
    trap 'kill "$server" 2>/dev/null || true' EXIT
    url="http://localhost:4319${BASE_PATH:-}/"
    for _ in $(seq 1 30); do curl -fs -o /dev/null "$url" && break; sleep 1; done
    node docs/scripts/demo-checks.ts "$url"

# --- Fuzzing ---

# Fuzz the plain DOM example with Bombadil: random drags, Alt and nudges against LTL properties (e.g. `just fuzz-dom 10m`)
fuzz-dom limit="5m" query="sizing=border&border=1&frac=1":
    just _fuzz plain-dom 5199 "{{ query }}" {{ limit }}

# Fuzz a Svelte Flow board with Bombadil: node drags, resizes and turns, some nodes turned, against LTL properties
fuzz-flow limit="5m":
    just _fuzz svelte-flow 5198 "" {{ limit }}

# Internal: serve the harness in fuzz/<name> on `port` and run its spec headless, the trace in .scratch/fuzz/<name>
_fuzz name port query limit:
    #!/usr/bin/env bash
    set -euo pipefail
    out=.scratch/fuzz/{{ name }}
    mkdir -p "$out"
    node_modules/.bin/vite fuzz/{{ name }} --config fuzz/{{ name }}/vite.config.ts > "$out/vite.log" 2>&1 &
    server=$!
    trap 'kill "$server" 2>/dev/null || true' EXIT
    for _ in $(seq 1 30); do curl -fs -o /dev/null http://localhost:{{ port }}/ && break; sleep 1; done
    pnpm exec bombadil browser test "http://localhost:{{ port }}/?{{ query }}" fuzz/{{ name }}/spec.ts \
        --headless --no-sandbox --exit-on-violation --time-limit {{ limit }} --width 900 --height 600 \
        --output-path "$out/trace.bin" --output-path-overwrite

# --- Combined ---

# Everything the pre-push hook and CI run: lint, rules, duplication, unused code, types, tests, build, docs and their browser checks
check: lint semgrep semgrep-test dup unused typecheck test build docs-check (docs-e2e "reuse")

# --- Versioning ---

# Show the current version
version:
    @just _version

# Internal: print the version from its source of truth
_version:
    @node -p "require('./package.json').version"

# Internal: write the version everywhere it lives (only package.json today)
_sync-versions version:
    #!/usr/bin/env bash
    set -euo pipefail
    version="{{ version }}"
    npm version "$version" --no-git-tag-version --allow-same-version >/dev/null
    echo "Synced every version to $version"

# Internal: strip an optional leading 'v' and validate X.Y.Z[-pre] (prints it)
_normalize-version version:
    #!/usr/bin/env bash
    set -euo pipefail
    v="{{ version }}"
    v="${v#v}"
    if [[ ! "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]; then
      echo "error: invalid version '{{ version }}', expected X.Y.Z (a leading v is allowed)" >&2
      exit 1
    fi
    printf '%s' "$v"

# Internal: the next version for a bump kind (major | minor | patch)
_bumped kind:
    #!/usr/bin/env bash
    set -euo pipefail
    IFS='.' read -r major minor patch <<< "$(just _version | cut -d- -f1)"
    case "{{ kind }}" in
      major) echo "$((major + 1)).0.0" ;;
      minor) echo "$major.$((minor + 1)).0" ;;
      patch) echo "$major.$minor.$((patch + 1))" ;;
      *) echo "error: bump kind must be major, minor or patch, not '{{ kind }}'" >&2; exit 1 ;;
    esac

# --- Release ---

# Bump (major | minor | patch), check, commit, tag, push; then `just gh-release NOTES.md`
release kind="patch":
    #!/usr/bin/env bash
    set -euo pipefail
    just _clean-tree
    just _release "$(just _bumped {{ kind }})"

# Release an exact version (same steps as `release`)
release-version version:
    #!/usr/bin/env bash
    set -euo pipefail
    just _clean-tree
    just _release "$(just _normalize-version {{ version }})"

# Internal: sync, check, commit, tag and push. On a failed check the bump stays in
# place: fix it and re-run `just _release X.Y.Z`, or `git checkout -- .` to drop it.
_release version:
    #!/usr/bin/env bash
    set -euo pipefail
    version="{{ version }}"
    just _sync-versions "$version"
    just check
    # _clean-tree ran first, so the version sync is the only tracked change.
    git add -u
    git commit -m "chore(release): $version"
    git tag "v$version"
    git push
    git push origin "v$version"
    echo "Tagged and pushed v$version. Next: just gh-release NOTES.md, then just watch-release"

# Internal: refuse to release from a tree with uncommitted changes
_clean-tree:
    #!/usr/bin/env bash
    set -euo pipefail
    if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
      echo "error: commit or stash your changes first; a release commit holds only the version." >&2
      exit 1
    fi

# Create the GitHub release for the current version; notes from a file, else a draft
gh-release notes="":
    #!/usr/bin/env bash
    set -euo pipefail
    tag="v$(just _version)"
    if [ -n "{{ notes }}" ]; then
      gh release create "$tag" -R {{ repo }} --title "$tag" --notes-file "{{ notes }}"
    else
      gh release create "$tag" -R {{ repo }} --title "$tag" --notes "" --draft
      echo "Created $tag as a draft: write its notes on GitHub, then publish it."
    fi

# Watch a release go out: the publish run for the tag, then the registry serving it
watch-release tag="":
    #!/usr/bin/env bash
    set -euo pipefail
    tag="{{ tag }}"
    tag="${tag:-v$(just _version)}"
    version="${tag#v}"
    # The run is found by its tag, never as "the latest run": other pushes share the list.
    run=""
    for _ in $(seq 1 30); do
      run=$(gh run list -R {{ repo }} --workflow publish.yml --branch "$tag" -L 1 --json databaseId --jq '.[0].databaseId // empty')
      [ -n "$run" ] && break
      sleep 10
    done
    if [ -z "$run" ]; then echo "error: no publish run for $tag after 5 minutes" >&2; exit 1; fi
    gh run watch "$run" -R {{ repo }} --exit-status --interval 30
    for _ in $(seq 1 30); do
      if [ "$(npm view "{{ package }}@$version" version 2>/dev/null)" = "$version" ]; then
        echo "The registry serves {{ package }}@$version"
        exit 0
      fi
      sleep 10
    done
    echo "error: the publish run passed but the registry does not serve $version after 5 minutes" >&2
    exit 1

# --- Publishing ---

# Run the publish workflow at an existing tag (default: the current version)
publish tag="":
    #!/usr/bin/env bash
    set -euo pipefail
    tag="{{ tag }}"
    tag="${tag:-v$(just _version)}"
    gh workflow run publish.yml -R {{ repo }} -f tag="$tag"
    echo "Started the publish workflow at $tag: just watch-release $tag"

# Validate a new npm trusted publisher: the workflow logs in over OIDC for a published tag, npm rejects the duplicate
validate-publisher tag="":
    #!/usr/bin/env bash
    set -euo pipefail
    tag="{{ tag }}"
    tag="${tag:-v$(just _version)}"
    gh workflow run publish.yml -R {{ repo }} -f tag="$tag" -f validate=true
    echo "Started the validating publish run for $tag; then check the package's Settings tab on npmjs"

# Show what would be published (builds via prepublishOnly; uploads nothing)
publish-dry:
    pnpm publish --dry-run --no-git-checks

# Publish from this machine instead of CI (the first version, before trusted publishing exists)
publish-local:
    #!/usr/bin/env bash
    set -euo pipefail
    version=$(just _version)
    if [[ "$version" == *-* ]]; then
      pnpm publish --tag next
    else
      pnpm publish
    fi
