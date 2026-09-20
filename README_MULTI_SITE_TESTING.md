# Testing the multi-site adapters

## Automated local fixtures

Run `make adapters-test` for contracts, messages, release gates, allowlists, and the 25-cycle leak audit. Run `make adapters-e2e` for the five sanitized fixtures, route 356, stops, pan, zoom, resize, map replacement, visibility/removal, cross-tab state, and cleanup. Run one unit suite with `make adapter-test SITE=openstreetmap`. Live-site commands are intentionally not provided.

## Load unpacked in Chrome

1. Run `make adapters-build`.
2. Open `chrome://extensions`, enable **Developer mode**, and click **Load unpacked**.
3. Select `apps/chrome-extension/dist/chrome-mv3`.
4. Start the fixture server with `make adapters-dev` and open `http://127.0.0.1:4173/adapters/osmapp`.
5. After a rebuild, click **Reload** on the extension card and refresh the page. Rebuilding alone does not replace the running content script.
6. Use the extension card’s **Service worker** link to inspect background logs. Use the page DevTools **Sources** and **Elements** panels to inspect the content script and `#routenest-map-overlay-root`.

## Permission testing

Open a supported hosted domain manually, open RouteNest, and confirm the exact domain before clicking **Enable RouteNest on this site**. Denial must leave the page untouched. To revoke, click **Remove access** in RouteNest or use the extension card’s **Site access** controls, then refresh the page and confirm the overlay is gone.

## Troubleshooting

- **Connecting to map:** refresh once after reloading the extension; then inspect safe diagnostics.
- **Waiting for map:** verify the visible map is at least 240×240 and not inside an inaccessible frame.
- **Companion map mode:** expected for Wheelmap and OpenRailwayMap until a safe public viewport bridge is verified.
- **Old content script:** reload the extension, then refresh every test tab.
- **Permission button absent:** confirm the tab URL is one of the exact optional domains and no permission is already granted.
- **Service worker stopped:** opening the panel restarts it; state persists in `chrome.storage.local`.

Record live results in the matching `docs/manual-tests/*.md`; do not convert live checks into CI automation.
