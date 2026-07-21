# Testing the RouteNest Chrome extension locally

These instructions install and exercise the local prototype. They do not authorize live Rightmove use or publication.

## Prerequisites

- Node.js 22.13 or newer and npm 11.4.2.
- Python 3.11 or newer.
- Chrome 114 or newer, which supports the Side Panel API used by the extension.
- For live Phase 1 route data: the existing RouteNest Supabase project with synchronized bus data and only its public HTTPS URL plus publishable browser key.
- For deterministic local work: no remote data is required; fixture routes include `356`, `24`, and `N68`.

Never put a TfL key, Supabase secret/service-role key, database URL, or password in extension files.

## Install

From the repository root:

```bash
make extension-setup
cp apps/chrome-extension/.env.example apps/chrome-extension/.env.local
```

The copy step is optional because safe local defaults exist. If used, configure only public values:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_ROUTE_DATA_SOURCE=fixture
VITE_ENABLE_SANDBOX_ADAPTER=true
VITE_ENABLE_RIGHTMOVE_ADAPTER=false
VITE_RIGHTMOVE_PERMISSION_CLEARED=false
```

## Build and load the unpacked extension

```bash
make extension-build
```

The generated extension directory is:

```text
apps/chrome-extension/dist/chrome-mv3/
```

In a development Chrome profile:

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select the absolute `apps/chrome-extension/dist/chrome-mv3` directory.
5. Pin RouteNest from Chrome's Extensions menu.
6. Click the RouteNest icon.
7. Confirm the RouteNest side panel opens.

The production manifest name is `RouteNest Bus Overlay`. `make extension-e2e` temporarily creates a development build named `RouteNest Bus Overlay — Dev`.

## Sandbox test

Start the owned simulator in a separate terminal:

```bash
make extension-dev
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173), then:

1. Open RouteNest and confirm the page status says the sandbox adapter is ready.
2. Search for `356`, select it, and verify a named route line appears.
3. Enable stops and verify stop symbols appear.
4. Pan, zoom, and resize the simulated map; verify the overlay remains aligned.
5. Hide route `356`, re-enable it, and verify it reappears without losing its selection.
6. Add route `24`; verify deterministic colors and both route names remain distinguishable.
7. Change a route's direction control.
8. Remove one route, then use **Clear all**.
9. Re-add `356`, click **Replace map**, and confirm the overlay reattaches.
10. Use the SPA and delayed-mount controls and confirm cleanup/remount.
11. Test full-screen and narrow layout; host controls must remain clickable.
12. Refresh and verify selected route state is restored.

Automate the same flow with:

```bash
make extension-test
make extension-e2e
make extension-check
```

## Optional Rightmove manual smoke test — permission required

**Do not perform this test without retained written Rightmove permission and appropriate legal approval. Do not automate it.** No permission was supplied for the current prototype, so this checklist remains blocked.

After approval only:

1. Set `VITE_ENABLE_RIGHTMOVE_ADAPTER=true` and retain the legal evidence required before setting `VITE_RIGHTMOVE_PERMISSION_CLEARED=true` for production.
2. Rebuild with `make extension-build`.
3. Reload RouteNest at `chrome://extensions`.
4. Manually open a supported Rightmove rental Map view.
5. Open RouteNest and use the explicit permission button.
6. Grant the narrow `https://www.rightmove.co.uk/*` host permission.
7. Confirm safe map detection without inspecting property content.
8. Select route `356`.
9. Confirm the host remains fully interactive.
10. Pan and zoom manually and confirm the documented companion-map fallback.
11. Disable the route and confirm RouteNest presentation cleanup.
12. Revoke the Rightmove site permission and verify the adapter stops.

The current adapter must not mount a live synchronized Rightmove overlay; its selected mode is companion map.

## Reloading after changes

- Side-panel React, background, content, adapter, manifest, or configuration change: rebuild, click **Reload** for RouteNest at `chrome://extensions`, refresh the target page, and reopen the panel.
- Simulator-only change: the Vite dev server updates the page; refresh if state is ambiguous.
- Service-worker state issue: use the RouteNest **service worker** link at `chrome://extensions`, then reload the extension. Persistent selections should recover from `chrome.storage.local`.
- Content-script issue: refresh the host page after extension reload because an already-injected script is not replaced in place.

## Debugging

- Background: open the RouteNest service-worker inspector from `chrome://extensions`.
- Side panel: right-click inside the panel and choose **Inspect**.
- Content script: use the page DevTools Console execution-context picker and select the RouteNest isolated world.
- DOM: search for the `routenest-overlay-root` host and inspect its open Shadow DOM in the sandbox.
- Diagnostics: read the panel page status and adapter diagnostics; the sandbox map also exposes its documented state.
- Storage: inspect Extension DevTools **Application → Storage → Extension storage**.
- Permissions: inspect RouteNest details at `chrome://extensions` and revoke site access there.
- Network allowlist: extension requests may target only the configured public Supabase origin; fixture mode performs no route-data network request.

Expected log prefixes are `[RouteNest:background]`, `[RouteNest:panel]`, `[RouteNest:content]`, and `[RouteNest:rightmove]`. Never log credentials, secret configuration, database URLs, cookies, property content, or complete authorization headers.

For known symptoms and recovery steps, see `docs/troubleshooting-extension.md`.
