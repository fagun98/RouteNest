# Extension permissions

The generated manifest follows least privilege for the current prototype.

| Permission                               | Why it is required                                                                          | Stored information             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------ |
| `storage`                                | Recover selected routes, presentation state, and validated cache after the MV3 worker stops | Route-only versioned state     |
| `sidePanel`                              | Provide the primary, accessible RouteNest UI                                                | None by itself                 |
| `scripting`                              | Inject the already-packaged content bundle after a user grants an optional site permission  | None by itself                 |
| `tabs`                                   | Check supported tab URLs and coordinate tab-specific panel/content status                   | URLs are not persisted         |
| `http://127.0.0.1:4173/*`                | Test the owned sandbox adapter                                                              | No host content collected      |
| Configured Supabase origin               | Call three validated public route RPCs over HTTPS                                           | Bus search/selection data only |
| Optional `https://www.rightmove.co.uk/*` | Run the disabled prototype only after an explicit user action and legal gate                | No property data               |

The production manifest never lists Rightmove in static host permissions or static content-script matches. Calling `chrome.permissions.request` occurs only from the panel's `Enable RouteNest on Rightmove` user gesture. Denial leaves the adapter off. Revocation clears runtime enablement and triggers cleanup.

The extension requests no cookie, history, geolocation, webRequest, debugger, downloads, clipboard, notifications, or all-sites access. Any future adapter must justify a narrower host pattern and undergo a new legal/privacy/security review.
