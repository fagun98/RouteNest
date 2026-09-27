# Extension permissions

The extension follows least privilege. Opening the RouteNest panel for the active tab starts a user-triggered scan. The service worker injects the already-bundled page bridge and content script using `activeTab` plus `scripting`. This temporary access applies to that tab and does not add every website to static host permissions. Existing named site prototypes still require their build flag and exact optional host permission. The RouteNest-owned simulator remains the only statically matched content-script target.

| Permission or origin         | Why it is required                                                                          | Stored information                          |
| ---------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `storage`                    | Restore selected routes, presentation state, and validated cache after the MV3 worker stops | Route-only versioned state                  |
| `sidePanel`                  | Provide the accessible RouteNest interface                                                  | None by itself                              |
| `scripting`                  | Inject the packaged bridge and content bundle after a user action                           | None by itself                              |
| `activeTab`                  | Grant temporary access to the active tab after the user invokes inspection                  | The extension does not persist the page URL |
| `tabs`                       | Identify the active tab and coordinate panel/content status                                 | URLs are not persisted                      |
| `http://127.0.0.1:4173/*`    | Test the owned simulator                                                                    | No host content collected                   |
| Configured Supabase origin   | Call validated public route RPCs over HTTPS                                                 | Bus search and selection data only          |
| Optional, exact site origins | Enable the corresponding prototype site adapter after explicit user action                  | No unrelated page content                   |

The extension does not request cookies, history, geolocation, webRequest, debugger, downloads, clipboard, notifications, or all-sites access. It does not load remote executable code, intercept broad network traffic, or access private site APIs. The main-world bridge has no extension API access and accepts only narrowly validated discovery/projection messages.

Rightmove remains a special local prototype. It is absent from static host permissions and content-script matches, stays disabled by default, and continues in companion-map mode until written permission is supplied. It collects no property data. Permission denial or revocation leaves the integration off and triggers cleanup. Future site support still requires a narrow origin, legal/privacy/security review, sanitized simulator fixtures, and simulator-first synchronization tests.
