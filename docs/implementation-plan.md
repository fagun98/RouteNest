# Implementation plan

1. Securely bootstrap the npm/Python workspace and copy only the old Supabase configuration.
2. Preflight and migrate the dedicated PostGIS schema plus bounded public read RPCs.
3. Normalize and idempotently synchronize route 356, then the full bus inventory.
4. Render search, selected routes, directions, lines, stops, persistence, and diagnostics.
5. Run offline checks, remote database verification, live demo verification, and desktop/mobile smoke tests.

No phase may modify the sibling apartment project or unrelated database objects. Live completion is contingent on regenerated TfL keys being supplied locally.
