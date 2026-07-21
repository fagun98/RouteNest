# RouteNest Bus Overlay Demo

The automated demo uses deterministic route 356 and route 24 fixtures. Live Supabase examples must be populated from the generated `reports/demo-verification.json` after synchronization; no live success is claimed before that report passes.

The tested fixture for route 356 contains inbound Shirley → Upper Sydenham and outbound Upper Sydenham → Shirley variants, five ordered stop rows, one TfL geometry, and one stop-sequence fallback geometry. These values exercise the UI and are not presented as current live TfL metadata.

## Start the deterministic demo

```bash
NEXT_PUBLIC_ROUTE_DATA_SOURCE=fixture make dev
```

1. Search `356`, select it, and confirm its variants and stops appear.
2. Add route `24`, hide only route 356, and confirm route 24 remains.
3. Change route 356 between all, inbound, and outbound.
4. Remove route 356 and confirm route 24 remains selected.
5. Reload and confirm local persistence.
6. Open `/?routes=356,24&directions=356:all,24:outbound` and confirm URL restoration.
7. Collapse and expand the route panel at the mobile breakpoint.

## Live demo verification

```bash
make sync-route ROUTE=356
make verify-database
make verify-demo
make dev
```

The live verification completed successfully on July 21, 2026. Route 356 was retrieved at `2026-07-21T20:48:16.20048+00:00` and contains two regular variants with 105 ordered route-stop rows:

- Inbound: Wickham Road / Monks Orchard → Sydenham Hill / Kirkdale, 54 stops.
- Outbound: Sydenham Hill / Kirkdale → Wickham Road, 51 stops.

Both route 356 variants use the explicitly labeled stop-sequence fallback geometry because TfL line geometry could not be assigned unambiguously. `reports/demo-verification.json` is the machine-readable source for these observed values. Data provided by Transport for London.
