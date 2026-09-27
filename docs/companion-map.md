# Companion map

The side panel uses a locally bundled MapLibre GL JS renderer with the OpenFreeMap Positron style for a real street map. RouteNest draws selected route geometry and stops on top of the basemap. Route geometry based only on ordered stops is schematic and must be labelled as such; it does not claim to follow roads.

The companion map has three states:

- **Overlay active:** route geometry is drawn over the host map using that map's own coordinate projection.
- **Following website:** a reliable host viewport is available, but the extension cannot safely place an overlay. The companion map follows the host's geographic centre and ground scale.
- **Independent map:** host viewport information is missing, stale, or unusable. The companion map remains available and can fit and display selected routes independently.

Following is one-way from the host map to the companion map. Panning the companion map or choosing **Fit routes** pauses following; **Follow website** resumes it. When tracking is lost, the last view remains visible and is labelled independent. Transition animation is short and respects reduced-motion settings.

The extension never infers that a map is synchronized just because it recognizes a library or container. The host map must expose a supported public map object and usable viewport/projection methods. Ambiguous or inaccessible instances, closed shadow roots, cross-origin frames, unsupported projections, globe or perspective views, and stale telemetry use companion mode. The Rightmove prototype always remains companion-only until written permission is supplied.

The base map depends on OpenFreeMap's hosted style and tiles. MapLibre's executable code and worker stay bundled locally in the extension; only map data and style resources are fetched remotely. The public tile service has no RouteNest uptime guarantee, so tile outages may leave the basemap blank while RouteNest's route controls and retry message remain usable.
