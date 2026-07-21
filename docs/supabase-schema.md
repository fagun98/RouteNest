# Supabase schema

Core objects are `sync_runs`, `bus_routes`, `bus_route_variants`, `bus_stops`, and `bus_route_variant_stops` inside `routenest_bus_overlay`. Geometry uses SRID 4326 PostGIS types in the existing `extensions` schema.

Variants preserve direction, branch, service type, ordered stops, geometry source, hashes, and active state. GiST indexes cover route geometry and stop geography; B-tree indexes cover route numbers, active rows, directions, and join keys.

Browser roles cannot read or write core tables. They execute only `public.bus_overlay_*` security-definer functions with empty search paths, fully qualified objects, and hard input limits.
