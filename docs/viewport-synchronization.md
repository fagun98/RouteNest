# Viewport synchronization

The synchronized overlay is enabled only when an adapter exposes a trustworthy geographic viewport and container rectangle. The local simulator publishes that state through documented RouteNest-owned data attributes and a `routenest:viewport-change` event. The sandbox adapter listens to that event and also watches resize and container replacement.

The renderer converts the viewport's west, south, east, and north bounds plus container width/height into Web Mercator pixel positions. It then applies the current container offset so the fixed overlay follows the map during page scroll or layout changes. Updates are animation-frame throttled.

The controller covers:

- maps present at initial load;
- delayed mount;
- container replacement;
- SPA URL changes;
- sidebar and window resize;
- pan and zoom;
- document visibility changes;
- full-screen and narrow simulator layouts;
- page unload and permission revocation.

Rightmove reconnaissance found safe container detection but no documented public geographic viewport event/state. Canvas dimensions or DOM transforms alone cannot establish the longitude/latitude bounds reliably. Live Rightmove therefore uses a companion map. RouteNest does not inject a main-world bridge, inspect private map objects, intercept requests, or infer alignment from tokens.
