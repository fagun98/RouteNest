# RouteNest extension privacy statement

Status: local prototype, not published. Last updated July 21, 2026.

RouteNest helps a user search and compare static London bus routes. The extension does not collect, sell, profile, or transmit property information or personal information. It has no analytics, ads, accounts, cookies access, browsing-history access, or remote executable code.

## Data processed

The extension stores these items locally in the user's Chrome profile:

- selected TfL line IDs, direction, visibility, stop-display choice, and companion-map presentation state;
- a versioned cache of validated bus-route search/geometry responses;
- adapter status and whether optional Rightmove runtime access is enabled.

Route numbers and line IDs are strings. Storage can be removed by clearing extension data or uninstalling the local extension.

When public route data is configured, the service worker sends route search terms and selected TfL line IDs to the existing read-only `public.bus_overlay_*` Supabase RPCs over HTTPS. The public Supabase service may receive ordinary connection metadata such as IP address under its own service operation. The extension does not contact TfL directly.

## Data explicitly not collected

RouteNest does not read, store, log, or transmit property listings, prices, addresses, property IDs, map markers, search filters, estate-agent information, account information, cookies, authentication tokens, or private-site API responses. It does not persist tab URLs or browsing history. Page inspection is limited to supported URL classification and safe map-container geometry needed by an enabled adapter.

## Permissions

Chrome `storage`, `sidePanel`, `scripting`, and `tabs` permissions support local state, the side-panel UI, optional post-consent injection, and tab-specific supported-page coordination. Rightmove access is an optional host permission requested only through a user action and is disabled by default. Revocation disables runtime integration.

This privacy statement does not waive or replace third-party terms. No written Rightmove permission has been supplied, so the Rightmove integration remains a local, disabled, companion-map prototype and must not be published or automated live.

See `docs/data-flow.md`, `docs/extension-permissions.md`, and `docs/rightmove-legal-and-permission-gate.md` for the technical controls.
