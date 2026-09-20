# Adapter test results

Execution date: 2026-07-21.

- `make adapters-test`: 58 tests passed after adding five contract suites, manifest release-gate checks, messaging/state tests, and network allowlist checks.
- `make adapters-e2e`: 9 tests passed: five site fixtures, one cross-tab scenario, and three existing sandbox/security scenarios. Each site rendered route 356 and stops and exercised pan, zoom, resize, map replacement, SPA navigation, route visibility/removal, and cleanup.
- Leak audit: every adapter mounted/destroyed 25 times with zero retained overlay roots and zero retained MapLibre instances.
- `make adapters-build` and extension package validation passed.
- `make adapters-check`: production build, 58 tests, manifest/package validation, and secret scan passed.
- `make extension-package-local`: created `artifacts/routenest-bus-overlay-chrome-0.2.0.zip` (421,887 bytes), SHA-256 `ec90391677c84fe83148e4174b4507d4f04465fc35566c809408ccd6d6b89bea`.
- Required project checks: `make check` passed after rerunning outside the restricted sandbox so Turbopack could bind its worker port; `make verify-database` passed (route search 50.17 ms); `make verify-demo` passed (2 variants, 105 route-stop rows); `make e2e` passed 5 tests with 1 intentional skip.

The final full-repository commands and package checksum are appended after the final verification run. Live-site extension checklists were not executed; live compatibility is not claimed.
