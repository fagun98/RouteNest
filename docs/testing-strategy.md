# Testing strategy

Default checks are deterministic and offline: Python unit tests cover credentials, retries, caching, normalization, geometry, and migrations; Vitest covers contracts, URL/local state, and interactions; Playwright runs fixture routes at desktop and mobile breakpoints.

Remote verification is explicit. `make verify-database` inspects RLS, grants, indexes, geometry, RPCs, and search latency. `make verify-demo` requires synchronized route 356. Neither command deletes test or production data.
