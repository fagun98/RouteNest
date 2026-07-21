# Extension security report

Date: July 21, 2026. Result: **all implemented local-prototype checks passed**.

| Control                                                        | Result |
| -------------------------------------------------------------- | ------ |
| Manifest V3 and Chrome 114+ minimum                            | Pass   |
| Locally bundled executable code; no remote scripts             | Pass   |
| Strict CSP; no `unsafe-eval`, `eval`, or `new Function`        | Pass   |
| Permission allowlist: storage, sidePanel, scripting, tabs      | Pass   |
| No cookies, history, webRequest, debugger, or all-sites access | Pass   |
| Rightmove optional-host permission and explicit user request   | Pass   |
| No static production Rightmove host/content-script access      | Pass   |
| Production Rightmove build gate                                | Pass   |
| Public Supabase origin/RPC boundary only                       | Pass   |
| Zod-validated route responses and versioned messages           | Pass   |
| No TfL key, Supabase secret, database credential, or password  | Pass   |
| No property-data collection or private API interception        | Pass   |
| Shadow DOM style isolation and pointer-transparent overlay     | Pass   |
| Idempotent observer/listener/frame/DOM cleanup                 | Pass   |
| Production source maps absent                                  | Pass   |
| Network requests match manifest allowlist in simulator E2E     | Pass   |
| Unpacked bundle marker scan                                    | Pass   |
| Production package validator and repository secret scan        | Pass   |

The archive includes a public Supabase URL/origin and publishable browser key only when configured; those are the intended browser credentials, not a Supabase secret. TfL synchronization remains server-only.

Residual risks and blockers are product/legal rather than bypassed: no written Rightmove permission exists, no live viewport source was found, live automation is prohibited, and Chrome Web Store policy/privacy/listing review is unfinished. The prototype therefore stays local, disabled for Rightmove by default, companion-only on Rightmove, and unpublished.
