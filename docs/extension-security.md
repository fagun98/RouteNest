# Chrome extension security

RouteNest uses Manifest V3, a strict extension-page CSP, locally bundled dependencies, an isolated content script, validated messages, and a server-worker-only public route network boundary.

## Controls

- No remote executable code, `eval`, `unsafe-eval`, dynamic remote import, or externally hosted script.
- No TfL key, Supabase secret/service-role key, password, database URL, cookie, or complete authorization header in source, logs, build, or package.
- Public route responses and every message crossing a Chrome boundary are validated with Zod/version checks before use.
- The service worker's route-data requests are restricted to the configured HTTPS Supabase origin; the companion map separately fetches style and tile data from the configured OpenFreeMap service. TfL synchronization remains server-only.
- MapLibre, its worker, and executable extension code are packaged locally; remote URLs provide map data/style resources only.
- Generic map inspection requires the user's action in the panel and temporary active-tab access. It targets the top-level document and a bounded set of public map-object handles; no arbitrary object crawling occurs.
- Rightmove is optional, user-granted, production-gated, and absent from static production content-script matches.
- No `cookies`, `history`, `webRequest`, debugger, downloads, or `<all_urls>` permission.
- No private-site API interception, token inspection, DOM content harvesting, analytics, or property-data collection.
- The main-world bridge has no Chrome APIs and exchanges only validated viewport and coordinate-projection messages with the isolated content script. Overlay CSS is isolated in Shadow DOM and input is pointer-transparent.
- Observer, listener, animation-frame, and DOM cleanup is explicit and idempotent.
- Production builds omit source maps; development builds include them for local debugging.

`apps/chrome-extension/scripts/validate-build.mjs` validates the manifest, permissions, CSP, source maps, forbidden code markers, network origins, file layout, and likely secret patterns. The repository secret scanner then checks the complete workspace. The deterministic package builder archives only the validated extension directory.

No security control makes an unapproved Rightmove integration permissible. The legal/product gate remains independent and is documented in `rightmove-legal-and-permission-gate.md`.
