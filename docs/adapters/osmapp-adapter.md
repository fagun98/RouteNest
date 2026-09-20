# OsmAPP adapter

`OsmappAdapter` is the reference hosted adapter. It matches both OsmAPP host variants and the local `/adapters/osmapp` fixture, selects the largest visible MapLibre container, parses only the public hash, and mounts the shared non-interactive overlay. It never reads POIs or host map objects.

The fixture contract and E2E tests cover route 356 and stops, pan/zoom events, sidebar resize, container replacement, visibility/removal, multi-tab state, and cleanup. Hosted permission and live alignment remain manual and uncleared for release.
