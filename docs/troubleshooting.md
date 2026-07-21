# Troubleshooting

## Environment bootstrap fails

Confirm the old project path and Supabase variable names. Add regenerated TfL keys only to the new ignored `.env`. Errors list names, never values.

## Database preflight stops

Do not bypass an unexpected schema/table or PostGIS-location warning. Confirm ownership before changing the allowlist.

## TfL route fails

Use `--force-refresh` to bypass a stale cache. Review only the safe error type/status in the sync report. Existing route data remains active after partial failure.

## Map is blank

Check the diagnostics page in development, public Supabase configuration, synchronized data, map provider availability, and CSP origins. Fixture mode isolates frontend behavior from those services.
