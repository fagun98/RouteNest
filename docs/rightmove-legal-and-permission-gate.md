# Rightmove legal and permission gate

Status: local technical prototype only. No written permission has been supplied.

Rightmove's current [Website Terms of Use](https://www.rightmove.co.uk/c/terms-of-use/) were reviewed on July 21, 2026; the page says it was last updated in February 2026. The terms restrict automated interaction and scraping, technical access outside ordinary human use, modifying or overlaying platform material, and including Rightmove links or assets in extensions without prior written consent from Rightmove's Legal team.

Consequences for RouteNest:

- Do not publish, distribute, market, submit, or claim approval for a Rightmove-enabled build.
- Do not collect, read, store, or transmit property listings, prices, addresses, property IDs, agent details, markers, filters, account data, cookies, searches, or browsing history.
- Do not intercept requests, call private APIs, inspect tokens, patch host JavaScript, bypass security, or load Rightmove assets into RouteNest pages.
- Do not suggest affiliation. Development UI says `Local prototype — not affiliated with Rightmove.`
- Live Rightmove is never automated in CI. The local simulator is the automated target.
- Rightmove uses companion-map mode until both legal clearance and a technically safe viewport source exist.

## Engineering gates

Three flags exist:

```text
VITE_ENABLE_RIGHTMOVE_ADAPTER
VITE_RIGHTMOVE_PERMISSION_CLEARED
VITE_ENABLE_SANDBOX_ADAPTER
```

Production fails when the Rightmove adapter is enabled without `VITE_RIGHTMOVE_PERMISSION_CLEARED=true`. Production keeps `https://www.rightmove.co.uk/*` in `optional_host_permissions`, never static host permissions or static content-script matches. Runtime access is requested only by the explicit `Enable RouteNest on Rightmove` user action. Revoking permission disables runtime state and unmounts RouteNest UI.

The permission-cleared flag is only an engineering safeguard. It is not evidence of permission. Before setting it, retain written evidence, obtain appropriate legal review, repeat terms and technical reconnaissance, and update the capability report.

## Disable procedure

Keep these values in `apps/chrome-extension/.env.local`, or omit the file entirely:

```env
VITE_ENABLE_RIGHTMOVE_ADAPTER=false
VITE_RIGHTMOVE_PERMISSION_CLEARED=false
VITE_ENABLE_SANDBOX_ADAPTER=true
```

Then rebuild with `make extension-build`. The production validator fails if Rightmove becomes a pre-granted host or static injection target.
