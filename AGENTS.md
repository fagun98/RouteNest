# RouteNest bus-overlay contributor instructions

- Keep all bus data in `routenest_bus_overlay`; only `bus_overlay_*` read RPCs may be created in `public`.
- Never commit, print, log, snapshot, or send TfL keys, Supabase secret keys, passwords, or database URLs.
- Do not modify the sibling apartment project or unrelated Supabase schemas, auth, storage, or user data.
- Apply immutable ordered migrations and run the safe database preflight before remote changes.
- Keep TfL synchronization server-only and browser access read-only through validated RPCs.
- Route numbers and TfL line IDs are strings. Preserve variants, branches, directions, and ordered stops.
- Label stop-sequence fallback geometry honestly; do not claim it follows roads.
- Treat the Rightmove adapter as a local technical prototype. Keep it build- and runtime-gated, collect no property data, do not automate live Rightmove in CI, and use companion-map mode until written permission is supplied.
- Keep extension code local and Manifest V3 compliant. Do not add remote executable code, broad network interception, cookies, analytics, or private-site API access.
- Test host-map synchronization only against `sandbox/property-map-simulator`; live property-site smoke tests are manual and permission-gated.
- Run `make check`, `make verify-database`, `make verify-demo`, and `make e2e` before claiming completion.
- For Phase 2 changes also run `make extension-check` and `make extension-e2e`.
