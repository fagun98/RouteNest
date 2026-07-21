# Test results

Observed on July 21, 2026 in `/Users/fagun/Documents/RouteNest`.

## Passing commands

- `make check`: passed. This included Prettier, ESLint, Ruff, MyPy, 12 Vitest tests, 14 Pytest tests, immutable migration validation, the repository secret scan, and a Next.js 16.2.6 production build.
- `make verify-database`: passed against the configured Supabase project. Route search completed in 49.29 ms, browser-role writes were denied, all five RPCs were executable, all six transactional RPC fixture checks passed and rolled back, and zero invalid geometries were found.
- `make e2e`: five Playwright scenarios passed across desktop and iPhone projects; the desktop instance of the mobile-only collapse assertion was intentionally skipped.

## Browser and hydration smoke

- The reported hydration diff was caused by Grammarly injecting `data-new-gr-c-s-check-loaded` and `data-gr-ext-installed` on `<body>` before React hydrated. The root body now suppresses only that unavoidable one-level attribute mismatch.
- The live Supabase-backed URL `/?routes=356&directions=356:all` restored route 356, displayed it as visible with both directions selected, rendered the route legend and map controls, and reported the observed synchronization time.
- The browser console contained no warnings or errors after the hydration fix and live-route contract correction.
- Desktop fixture testing at 1280×720 retained the header, 370 px sidebar, map, controls, legend, and attribution with no horizontal overflow.
- Mobile at 390×844: the route panel rendered as a bottom sheet, retained route 356, collapsed successfully, and had no horizontal overflow.
- Development diagnostics reported `Connected`, 676 routes, 1,401 variants, 19,994 stops, 1,353 cached responses, and the safe geometry-source counts. No password/key labels, database URLs, or `app_key` query strings appeared.
- Live testing exposed and fixed an offset-aware timestamp contract issue: PostgreSQL returns `+00:00` timestamps with microseconds, while the original client schema accepted only `Z`. A regression test now covers both sync-status and route retrieval timestamps in the observed database format.

## Live synchronization and cache

- Route 356 was synchronized twice before the full run, and both verifications returned the same two variants and 105 ordered route-stop rows.
- The resumable full inventory completed with all 676 advertised line IDs checkpointed. The first 15 were safely checkpointed before a performance optimization; the completed resumed pass processed the remaining 661.
- The final database contains 676 active routes, 1,401 active variants, 19,994 unique stops, and 55,968 ordered route-stop rows, with no inactive routes or variants and no sync run left in `running` state.
- Geometry sources comprise 199 TfL shapes and 1,202 explicitly labeled stop-sequence fallbacks. No stored geometry is invalid.
- The credential-free TfL cache contains 1,353 JSON entries and occupies 165 MB under ignored `data/cache/tfl`.
- `make verify-demo` passed through the public search, single-route, and batch RPCs for live route 356.

## Isolation and secret handling

- The pre- and post-migration snapshots contain identical `public`-schema object arrays; the post snapshot adds only six dedicated-schema tables and the five named public RPCs.
- Root `.env` and `apps/web/.env.local` are both mode `0600`, ignored, and absent from Git status.
- The old apartment project’s Git state remains the same all-untracked state observed before implementation. No command wrote to that directory.
