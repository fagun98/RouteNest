-- Public, bounded, read-only wrappers for Supabase Data API clients.
create or replace function public.bus_overlay_search_routes(
  search_text text default null,
  limit_count integer default 25
)
returns table (
  id uuid,
  tfl_line_id text,
  route_number text,
  display_name text,
  is_night_route boolean,
  variant_count bigint,
  directions text[],
  endpoints jsonb
)
language sql
stable
security definer
set search_path = ''
as $$
  with parameters as (
    select lower(nullif(trim(search_text), '')) as query,
           greatest(1, least(coalesce(limit_count, 25), 50)) as row_limit
  ), aggregated as (
    select
      r.id,
      r.tfl_line_id,
      r.route_number,
      r.display_name,
      r.is_night_route,
      count(v.id) as variant_count,
      coalesce(
        array_agg(distinct v.direction order by v.direction)
          filter (where v.id is not null),
        '{}'::text[]
      ) as directions,
      coalesce(
        jsonb_agg(distinct jsonb_build_object(
          'direction', v.direction,
          'origin', v.origin_stop_name,
          'destination', v.destination_stop_name
        )) filter (where v.id is not null),
        '[]'::jsonb
      ) as endpoints,
      case
        when p.query is null then 4
        when lower(r.route_number) = p.query or lower(r.tfl_line_id) = p.query then 0
        when lower(r.route_number) like p.query || '%' or lower(r.tfl_line_id) like p.query || '%' then 1
        when lower(r.route_number) like '%' || p.query || '%' then 2
        else 3
      end as search_rank,
      p.row_limit
    from routenest_bus_overlay.bus_routes r
    cross join parameters p
    left join routenest_bus_overlay.bus_route_variants v
      on v.bus_route_id = r.id and v.is_active
    where r.is_active
      and (
        p.query is null
        or lower(r.route_number) like '%' || p.query || '%'
        or lower(r.tfl_line_id) like '%' || p.query || '%'
        or lower(r.display_name) like '%' || p.query || '%'
        or exists (
          select 1
          from routenest_bus_overlay.bus_route_variants matched
          where matched.bus_route_id = r.id
            and matched.is_active
            and (
              lower(coalesce(matched.origin_stop_name, '')) like '%' || p.query || '%'
              or lower(coalesce(matched.destination_stop_name, '')) like '%' || p.query || '%'
            )
        )
      )
    group by r.id, p.query, p.row_limit
  )
  select a.id, a.tfl_line_id, a.route_number, a.display_name, a.is_night_route,
         a.variant_count, a.directions, a.endpoints
  from aggregated a
  order by a.search_rank, lower(a.route_number), lower(a.display_name)
  limit (select row_limit from parameters);
$$;

create or replace function public.bus_overlay_get_route(
  route_id uuid,
  include_stops boolean default true
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'route', jsonb_build_object(
      'id', r.id,
      'tflLineId', r.tfl_line_id,
      'routeNumber', r.route_number,
      'displayName', r.display_name,
      'isNightRoute', r.is_night_route,
      'retrievedAt', r.retrieved_at
    ),
    'variants', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', v.id,
          'direction', v.direction,
          'origin', v.origin_stop_name,
          'destination', v.destination_stop_name,
          'serviceType', v.service_type,
          'geometrySource', v.geometry_source,
          'geometry', v.geometry_geojson,
          'stops', case when include_stops then coalesce((
            select jsonb_agg(
              jsonb_build_object(
                'id', s.id,
                'tflStopId', s.tfl_stop_id,
                'name', s.common_name,
                'stopLetter', s.stop_letter,
                'towards', s.towards,
                'sequence', rs.stop_sequence,
                'latitude', s.latitude,
                'longitude', s.longitude
              ) order by rs.stop_sequence
            )
            from routenest_bus_overlay.bus_route_variant_stops rs
            join routenest_bus_overlay.bus_stops s on s.id = rs.bus_stop_id
            where rs.route_variant_id = v.id
          ), '[]'::jsonb) else '[]'::jsonb end
        ) order by v.direction, v.variant_key
      )
      from routenest_bus_overlay.bus_route_variants v
      where v.bus_route_id = r.id and v.is_active
    ), '[]'::jsonb)
  )
  from routenest_bus_overlay.bus_routes r
  where r.id = route_id and r.is_active;
$$;

create or replace function public.bus_overlay_get_routes(route_ids uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(cardinality(route_ids), 0) > 10 then
    raise exception 'At most 10 route IDs are allowed' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(public.bus_overlay_get_route(requested.route_id, true) order by requested.position)
    from (
      select distinct on (route_id) route_id, position
      from unnest(coalesce(route_ids, '{}'::uuid[])) with ordinality as input(route_id, position)
      where route_id is not null
      order by route_id, position
    ) requested
    where public.bus_overlay_get_route(requested.route_id, false) is not null
  ), '[]'::jsonb);
end;
$$;

create or replace function public.bus_overlay_get_routes_by_line_ids(tfl_line_ids text[])
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if coalesce(cardinality(tfl_line_ids), 0) > 10 then
    raise exception 'At most 10 TfL line IDs are allowed' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(coalesce(tfl_line_ids, '{}'::text[])) value
    where value is null or length(trim(value)) = 0 or length(value) > 32
  ) then
    raise exception 'TfL line IDs must be non-empty and at most 32 characters' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(public.bus_overlay_get_route(r.id, true) order by requested.position)
    from (
      select distinct on (lower(line_id)) line_id, position
      from unnest(coalesce(tfl_line_ids, '{}'::text[])) with ordinality as input(line_id, position)
      order by lower(line_id), position
    ) requested
    join routenest_bus_overlay.bus_routes r
      on lower(r.tfl_line_id) = lower(requested.line_id) and r.is_active
  ), '[]'::jsonb);
end;
$$;

create or replace function public.bus_overlay_get_sync_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with last_sync as (
    select max(completed_at) as completed_at
    from routenest_bus_overlay.sync_runs
    where status = 'completed'
  ), sources as (
    select coalesce(jsonb_object_agg(geometry_source, source_count), '{}'::jsonb) as counts
    from (
      select geometry_source, count(*) as source_count
      from routenest_bus_overlay.bus_route_variants
      where is_active
      group by geometry_source
    ) grouped
  )
  select jsonb_build_object(
    'lastSuccessfulSync', last_sync.completed_at,
    'activeRouteCount', (select count(*) from routenest_bus_overlay.bus_routes where is_active),
    'activeVariantCount', (select count(*) from routenest_bus_overlay.bus_route_variants where is_active),
    'stopCount', (select count(*) from routenest_bus_overlay.bus_stops),
    'dataAgeSeconds', case when last_sync.completed_at is null then null
      else floor(extract(epoch from (pg_catalog.now() - last_sync.completed_at)))::integer end,
    'geometrySources', sources.counts,
    'routesMissingTflGeometry', (
      select count(distinct bus_route_id)
      from routenest_bus_overlay.bus_route_variants
      where is_active and geometry_source <> 'tfl'
    )
  )
  from last_sync cross join sources;
$$;

revoke all on function public.bus_overlay_search_routes(text, integer) from public;
revoke all on function public.bus_overlay_get_route(uuid, boolean) from public;
revoke all on function public.bus_overlay_get_routes(uuid[]) from public;
revoke all on function public.bus_overlay_get_routes_by_line_ids(text[]) from public;
revoke all on function public.bus_overlay_get_sync_status() from public;

grant execute on function public.bus_overlay_search_routes(text, integer) to anon, authenticated;
grant execute on function public.bus_overlay_get_route(uuid, boolean) to anon, authenticated;
grant execute on function public.bus_overlay_get_routes(uuid[]) to anon, authenticated;
grant execute on function public.bus_overlay_get_routes_by_line_ids(text[]) to anon, authenticated;
grant execute on function public.bus_overlay_get_sync_status() to anon, authenticated;

