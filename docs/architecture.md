# Architecture

The browser calls five read-only Supabase RPCs with the publishable key. Core tables remain in the non-exposed `routenest_bus_overlay` schema with RLS and no browser grants. Python tooling connects directly through the project-scoped PostgreSQL URL for migrations and synchronization.

TanStack Query owns server data; Zustand owns the small selected-route state. The URL uses readable TfL line IDs while deterministic UUIDv5 identifiers link database records. MapLibre receives combined line/stop feature collections and updates sources in place.

There is no application API service, queue, account system, or live-transport subsystem in Version 1.
