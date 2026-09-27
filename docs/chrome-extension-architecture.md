# Chrome extension architecture

RouteNest Phase 2 is a Manifest V3 extension built with Vite, React, TypeScript, Zod, and Chrome's Side Panel API. All executable code is bundled locally.

```mermaid
flowchart LR
  Panel["Side Panel"] <--> Worker["MV3 Service Worker"]
  Worker <--> Content["Isolated Content Script"]
  Content <--> Bridge["Main-world map bridge"]
  Content <--> Adapter["Site and engine adapters"]
  Adapter <--> Overlay["Transparent Route Overlay"]
  Worker <--> RPC["Supabase public bus_overlay_* RPCs"]
  Adapter --> Companion["Companion map fallback"]
```

The service worker owns the network boundary, validated route cache, persistent selection state, tab status, user-triggered active-tab access, optional permission coordination, and content-script messaging. Critical state is stored in `chrome.storage.local`; in-memory maps only deduplicate work or cache replaceable tab status. Generic inspection injects the locally bundled bridge and content script into the active top-level document after the user invokes it from the panel.

The side panel owns accessible user controls and a MapLibre street-map companion. It never injects a large UI into a host page. The content script selects an adapter and owns overlay lifecycle. The main-world bridge has no extension API access; it reports validated telemetry and host-projected coordinates for supported public map instances. The content script draws those points in a pointer-transparent Shadow DOM canvas. Map recognition alone is not enough for overlay mode. The Rightmove adapter performs only safe page-kind and map-container detection and returns companion mode.

Shared code:

- `packages/contracts`: Phase 1 Zod route, geometry, stop, direction, and selection contracts.
- `packages/route-client`: public RPC client, fixture client, response validation, storage cache, and request deduplication.
- `packages/route-rendering`: deterministic colors and combined line/stop GeoJSON generation reused by the web app, extension overlay, and companion map.

The build emits the side panel, module service worker, isolated content bundle, and self-contained main-world bridge. All executable code and map-rendering dependencies remain local to the extension.
