#!/bin/sh
set -eu

if command -v npm >/dev/null 2>&1; then
  exec npm "$@"
fi

CODEX_NODE_BIN="/Users/fagun/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin"
CODEX_PNPM_BIN="/Users/fagun/.cache/codex-runtimes/codex-primary-runtime/dependencies/bin/fallback/pnpm"
if [ -x "$CODEX_NODE_BIN/node" ] && [ -x "$CODEX_PNPM_BIN" ]; then
  SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
  PROJECT_ROOT=$(dirname "$SCRIPT_DIR")
  if [ "${1:-}" = "run" ] && [ -n "${2:-}" ]; then
    TASK_NAME=$2
    shift 2
    PATH="$PROJECT_ROOT/node_modules/.bin:$CODEX_NODE_BIN:/usr/bin:/bin"
    export PATH
    case "$TASK_NAME" in
      dev)
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/next/dist/bin/next" \
          dev "$PROJECT_ROOT/apps/web" -H 127.0.0.1 -p 3000 "$@"
        ;;
      build)
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/next/dist/bin/next" \
          build "$PROJECT_ROOT/apps/web" "$@"
        ;;
      start)
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/next/dist/bin/next" \
          start "$PROJECT_ROOT/apps/web" -H 127.0.0.1 -p 3000 "$@"
        ;;
      lint)
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/eslint/bin/eslint.js" \
          "$PROJECT_ROOT/apps" "$PROJECT_ROOT/packages" \
          "$PROJECT_ROOT/sandbox" "$PROJECT_ROOT/tests" \
          "$PROJECT_ROOT/playwright.config.ts" \
          "$PROJECT_ROOT/playwright.extension.config.ts" \
          "$PROJECT_ROOT/vitest.config.ts" \
          "$PROJECT_ROOT/vitest.extension.config.ts" \
          --max-warnings=0 "$@"
        ;;
      typecheck)
        "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/typescript/bin/tsc" \
          -p "$PROJECT_ROOT/packages/contracts/tsconfig.json" --noEmit --pretty false
        "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/typescript/bin/tsc" \
          -p "$PROJECT_ROOT/packages/route-rendering/tsconfig.json" --noEmit --pretty false
        "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/typescript/bin/tsc" \
          -p "$PROJECT_ROOT/packages/route-client/tsconfig.json" --noEmit --pretty false
        "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/typescript/bin/tsc" \
          -p "$PROJECT_ROOT/apps/web/tsconfig.json" --noEmit --pretty false
        "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/typescript/bin/tsc" \
          -p "$PROJECT_ROOT/apps/chrome-extension/tsconfig.json" --noEmit --pretty false
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/typescript/bin/tsc" \
          -p "$PROJECT_ROOT/sandbox/property-map-simulator/tsconfig.json" --noEmit --pretty false
        ;;
      test)
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/vitest/vitest.mjs" run "$@"
        ;;
      test:e2e)
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/@playwright/test/cli.js" \
          test "$@"
        ;;
      format)
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/prettier/bin/prettier.cjs" \
          --write "$PROJECT_ROOT" --ignore-path "$PROJECT_ROOT/.gitignore" "$@"
        ;;
      format:check)
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/prettier/bin/prettier.cjs" \
          --check "$PROJECT_ROOT" --ignore-path "$PROJECT_ROOT/.gitignore" "$@"
        ;;
      extension:dev)
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/vite/bin/vite.js" \
          --config "$PROJECT_ROOT/sandbox/property-map-simulator/vite.config.ts" \
          --host 127.0.0.1 --port 4173 "$@"
        ;;
      extension:build:dev)
        exec "$CODEX_NODE_BIN/node" \
          "$PROJECT_ROOT/apps/chrome-extension/scripts/build.mjs" \
          --mode development "$@"
        ;;
      extension:build)
        exec "$CODEX_NODE_BIN/node" \
          "$PROJECT_ROOT/apps/chrome-extension/scripts/build.mjs" \
          --mode production "$@"
        ;;
      extension:test)
        if [ "${1:-}" = "--" ]; then
          shift
        fi
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/vitest/vitest.mjs" \
          run --config "$PROJECT_ROOT/vitest.extension.config.ts" "$@"
        ;;
      extension:e2e)
        exec "$CODEX_NODE_BIN/node" "$PROJECT_ROOT/node_modules/@playwright/test/cli.js" \
          test --config "$PROJECT_ROOT/playwright.extension.config.ts" "$@"
        ;;
      extension:check)
        exec "$CODEX_NODE_BIN/node" \
          "$PROJECT_ROOT/apps/chrome-extension/scripts/validate-build.mjs" "$@"
        ;;
    esac
  fi
  for NPM_CLI in \
    /usr/local/lib/node_modules/npm/bin/npm-cli.js \
    /opt/homebrew/lib/node_modules/npm/bin/npm-cli.js
  do
    if [ -f "$NPM_CLI" ]; then
      exec "$CODEX_NODE_BIN/node" "$NPM_CLI" "$@"
    fi
  done
  TASK_CACHE_ROOT="${TMPDIR:-/tmp}/routenest-bus-overlay-tools"
  mkdir -p "$TASK_CACHE_ROOT"
  PATH="$CODEX_NODE_BIN:/usr/bin:/bin" XDG_CACHE_HOME="$TASK_CACHE_ROOT" \
    npm_config_cache="$TASK_CACHE_ROOT/npm" \
    npm_config_store_dir="$TASK_CACHE_ROOT/pnpm-store" \
    PNPM_HOME="$TASK_CACHE_ROOT/pnpm-home" \
    pnpm_config_store_dir="$TASK_CACHE_ROOT/pnpm-store" \
    exec "$CODEX_PNPM_BIN" --package=npm@11.4.2 dlx npm "$@"
fi

echo "npm was not found. Install Node.js 22.13 or newer with npm." >&2
exit 127
