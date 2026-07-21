-- RouteNest bus overlay: private schema, tables, indexes, and privileges.
create schema if not exists extensions;
create extension if not exists postgis with schema extensions;

create schema if not exists routenest_bus_overlay;
revoke all on schema routenest_bus_overlay from public, anon, authenticated;

create table if not exists routenest_bus_overlay.schema_migrations (
  version text primary key,
  checksum text not null,
  applied_at timestamptz not null default now()
);

create or replace function routenest_bus_overlay.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create table if not exists routenest_bus_overlay.sync_runs (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'tfl',
  sync_type text not null,
  status text not null check (status in ('running', 'completed', 'partial', 'failed', 'dry_run')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  routes_seen integer not null default 0,
  routes_inserted integer not null default 0,
  routes_updated integer not null default 0,
  variants_seen integer not null default 0,
  variants_inserted integer not null default 0,
  variants_updated integer not null default 0,
  stops_seen integer not null default 0,
  stops_inserted integer not null default 0,
  stops_updated integer not null default 0,
  route_stop_rows_seen integer not null default 0,
  requests_made integer not null default 0,
  warnings jsonb not null default '[]'::jsonb,
  errors jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists routenest_bus_overlay.bus_routes (
  id uuid primary key,
  tfl_line_id text not null unique,
  route_number text not null,
  display_name text not null,
  mode text not null default 'bus' check (mode = 'bus'),
  operator_name text,
  is_night_route boolean not null default false,
  is_active boolean not null default true,
  route_sections jsonb not null default '[]'::jsonb,
  service_types jsonb not null default '[]'::jsonb,
  source_updated_at timestamptz,
  retrieved_at timestamptz not null,
  raw_hash text,
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (length(trim(tfl_line_id)) > 0),
  check (length(trim(route_number)) > 0)
);

create table if not exists routenest_bus_overlay.bus_route_variants (
  id uuid primary key,
  bus_route_id uuid not null references routenest_bus_overlay.bus_routes(id) on delete cascade,
  variant_key text not null,
  direction text not null check (direction in ('inbound', 'outbound', 'unknown')),
  origin_stop_name text,
  destination_stop_name text,
  branch_name text,
  service_type text not null,
  stop_count integer not null default 0 check (stop_count >= 0),
  geometry extensions.geometry(Geometry, 4326) not null,
  geometry_geojson jsonb not null,
  geometry_source text not null check (geometry_source in ('tfl', 'constructed_from_stop_sequence')),
  variant_hash text not null,
  is_active boolean not null default true,
  retrieved_at timestamptz not null,
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bus_route_id, variant_key),
  check (extensions.st_geometrytype(geometry) in ('ST_LineString', 'ST_MultiLineString')),
  check (not extensions.st_isempty(geometry)),
  check (extensions.st_srid(geometry) = 4326)
);

create table if not exists routenest_bus_overlay.bus_stops (
  id uuid primary key,
  tfl_stop_id text not null unique,
  naptan_id text,
  common_name text not null,
  indicator text,
  stop_letter text,
  towards text,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  location extensions.geography(Point, 4326) not null,
  stop_type text,
  status text,
  additional_properties jsonb not null default '{}'::jsonb,
  retrieved_at timestamptz not null,
  raw_hash text,
  raw_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (length(trim(tfl_stop_id)) > 0),
  check (length(trim(common_name)) > 0)
);

create table if not exists routenest_bus_overlay.bus_route_variant_stops (
  id uuid primary key,
  route_variant_id uuid not null references routenest_bus_overlay.bus_route_variants(id) on delete cascade,
  bus_stop_id uuid not null references routenest_bus_overlay.bus_stops(id),
  stop_sequence integer not null check (stop_sequence >= 0),
  is_timing_point boolean,
  created_at timestamptz not null default now(),
  unique (route_variant_id, stop_sequence),
  unique (route_variant_id, bus_stop_id, stop_sequence)
);

create index if not exists bus_routes_route_number_idx
  on routenest_bus_overlay.bus_routes (route_number);
create index if not exists bus_routes_route_number_lower_idx
  on routenest_bus_overlay.bus_routes (lower(route_number));
create index if not exists bus_routes_active_idx
  on routenest_bus_overlay.bus_routes (is_active);
create index if not exists bus_routes_active_number_idx
  on routenest_bus_overlay.bus_routes (route_number) where is_active;
create index if not exists bus_route_variants_route_idx
  on routenest_bus_overlay.bus_route_variants (bus_route_id);
create index if not exists bus_route_variants_direction_idx
  on routenest_bus_overlay.bus_route_variants (direction);
create index if not exists bus_route_variants_geometry_idx
  on routenest_bus_overlay.bus_route_variants using gist (geometry);
create index if not exists bus_stops_location_idx
  on routenest_bus_overlay.bus_stops using gist (location);
create index if not exists bus_route_variant_stops_variant_idx
  on routenest_bus_overlay.bus_route_variant_stops (route_variant_id);
create index if not exists bus_route_variant_stops_stop_idx
  on routenest_bus_overlay.bus_route_variant_stops (bus_stop_id);
create index if not exists bus_route_variant_stops_sequence_idx
  on routenest_bus_overlay.bus_route_variant_stops (stop_sequence);

drop trigger if exists sync_runs_set_updated_at on routenest_bus_overlay.sync_runs;
create trigger sync_runs_set_updated_at before update on routenest_bus_overlay.sync_runs
for each row execute function routenest_bus_overlay.set_updated_at();
drop trigger if exists bus_routes_set_updated_at on routenest_bus_overlay.bus_routes;
create trigger bus_routes_set_updated_at before update on routenest_bus_overlay.bus_routes
for each row execute function routenest_bus_overlay.set_updated_at();
drop trigger if exists bus_route_variants_set_updated_at on routenest_bus_overlay.bus_route_variants;
create trigger bus_route_variants_set_updated_at before update on routenest_bus_overlay.bus_route_variants
for each row execute function routenest_bus_overlay.set_updated_at();
drop trigger if exists bus_stops_set_updated_at on routenest_bus_overlay.bus_stops;
create trigger bus_stops_set_updated_at before update on routenest_bus_overlay.bus_stops
for each row execute function routenest_bus_overlay.set_updated_at();

alter table routenest_bus_overlay.schema_migrations enable row level security;
alter table routenest_bus_overlay.sync_runs enable row level security;
alter table routenest_bus_overlay.bus_routes enable row level security;
alter table routenest_bus_overlay.bus_route_variants enable row level security;
alter table routenest_bus_overlay.bus_stops enable row level security;
alter table routenest_bus_overlay.bus_route_variant_stops enable row level security;

revoke all on all tables in schema routenest_bus_overlay from public, anon, authenticated;
revoke all on all functions in schema routenest_bus_overlay from public, anon, authenticated;
alter default privileges in schema routenest_bus_overlay revoke all on tables from public, anon, authenticated;
alter default privileges in schema routenest_bus_overlay revoke all on functions from public, anon, authenticated;

