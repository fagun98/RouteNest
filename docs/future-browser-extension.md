# Future browser extension

```text
Property-site map
      +
RouteNest extension content script
      +
Stored RouteNest route geometry
      =
Route overlay
```

Future work must identify each third-party map library, synchronize projection and viewport, survive DOM changes and CSP restrictions, and maintain separate Chrome/Firefox manifests. An independent transparent WebGL overlay is preferable to modifying a site's internal layers.

TfL keys, database passwords, and Supabase secret keys must never enter extension code. The extension should consume the same bounded public route contracts created for this MVP.
