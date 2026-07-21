# Chrome extension architecture

RouteNest Phase 2 is a Manifest V3 extension built with Vite, React, TypeScript, Zod, and Chrome's Side Panel API. All executable code is bundled locally.

```mermaid
flowchart LR
  Panel["Side Panel"] <--> Worker["MV3 Service Worker"]
  Worker <--> Content["Isolated Content Script"]
  Content <--> Adapter["Site Adapter"]
  Adapter <--> Overlay["Transparent Route Overlay"]
  Worker <--> RPC["Supabase public bus_overlay_* RPCs"]
  Adapter --> Companion["Companion map fallback"]
```

The service worker owns the network boundary, validated route cache, persistent selection state, tab status, optional permission coordination, and content-script messaging. Critical state is stored in `chrome.storage.local`; in-memory maps only deduplicate work or cache replaceable tab status.

The side panel owns accessible user controls and an independent companion map. It never injects a large UI into a host page. The content script selects one adapter and owns overlay lifecycle. The sandbox adapter mounts a pointer-transparent Shadow DOM SVG. The Rightmove adapter performs only safe page-kind and map-container detection and returns companion mode.

Shared code:

- `packages/contracts`: Phase 1 Zod route, geometry, stop, direction, and selection contracts.
- `packages/route-client`: public RPC client, fixture client, response validation, storage cache, and request deduplication.
- `packages/route-rendering`: deterministic colors and combined line/stop GeoJSON generation reused by the web app, extension overlay, and companion map.

The build runs three Vite targets so the side panel and module service worker can use ES modules while `content.js` is emitted as a self-contained IIFE suitable for static or programmatic injection.
