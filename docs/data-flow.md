# Extension data flow

```mermaid
sequenceDiagram
  participant User
  participant Panel as Side panel
  participant Worker as Service worker
  participant API as Public bus_overlay RPCs
  participant Content as Content script
  participant Adapter as Site adapter
  User->>Panel: Search/select route
  Panel->>Worker: Versioned validated request
  Worker->>API: HTTPS public RPC call
  API-->>Worker: Route-only response
  Worker->>Worker: Zod validate and cache
  Worker-->>Panel: Search/route state
  Worker-->>Content: Selected route presentation data
  Content->>Adapter: Mount or update
  Adapter-->>User: Overlay or companion status
```

The only remote data flow is from the service worker to the configured public Supabase route API. Search sends a user-entered bus-route query; selection sends TfL line ID strings. Responses contain bus route metadata, geometries, variants, stops, and sync status. They are validated before cache or rendering.

The panel persists versioned presentation state and validated route cache in `chrome.storage.local`. The content script sees supported-page classification, adapter geometry, and selected bus-route data. It does not send host-page content back to the worker.

Property listings, prices, addresses, identifiers, markers, agent details, filters, cookies, accounts, tokens, browsing history, and private-site responses do not enter this flow. Tab URLs are checked in memory to determine supported pages but are not stored. Fixture mode replaces the API step with local bundled route fixtures.
