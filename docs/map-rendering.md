# Map rendering

The map starts over Greater London at `[-0.1278, 51.5074]`, zoom 10.5. One MapLibre instance owns combined line and stop sources. Route features carry deterministic colors, line IDs, numbers, directions, and geometry-source metadata.

Lines use white casing for contrast; inbound/unknown lines are solid and outbound lines are dashed. Stops scale by zoom and open text-safe popups. The first visible route fits automatically. User movement disables subsequent auto-fit, while explicit fit and London-reset controls remain available.

OpenFreeMap Liberty is the development default; see the [quick start](https://openfreemap.org/quick_start/) and [terms](https://openfreemap.org/tos/). OpenFreeMap is an external service with no RouteNest availability guarantee. Custom styles must remain MapLibre compatible and supply required attribution, tiles, glyphs, sprites, and CSP origins. The UI always attributes TfL, OpenFreeMap, and OpenStreetMap.
