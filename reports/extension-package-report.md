# Extension package report

Date: July 21, 2026.

- Version: `0.2.0` (`0.2.0-local-prototype`).
- Unpacked directory: `apps/chrome-extension/dist/chrome-mv3/`.
- Archive: `artifacts/routenest-bus-overlay-chrome-0.2.0.zip`.
- Checksum file: `artifacts/routenest-bus-overlay-chrome-0.2.0.sha256`.
- SHA-256: `6d27243c75fd83021ba0ddea3bb691c07e4b9adb57ad9fe5730425ae711c624e`.
- Archive payload: 11 files, 500,727 uncompressed bytes.

`shasum -a 256 -c` passed. ZIP entries use a fixed July 21, 2026 timestamp and sorted relative paths. `manifest.json`, the worker/content bundles, side-panel page/assets, and icons are at the ZIP root with no extra parent directory. Production source maps are absent.

The production validator passed after packaging: Manifest V3, required files, permission allowlist, strict CSP, optional-only Rightmove access, no static production Rightmove injection, no remote script, no forbidden executable-code markers, and no secret markers. The repository secret scan also passed.

This package is for local unpacked testing only. It was not uploaded, submitted, signed for distribution, or published to the Chrome Web Store.
