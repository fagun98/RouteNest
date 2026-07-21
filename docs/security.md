# Security

- TfL keys, Supabase secret keys, passwords, and database URLs are server-only.
- Secret files are ignored and mode 0600; known values and secret patterns are scanned from tracked inputs.
- Database URLs are rejected unless the host or pooler username matches `SUPABASE_PROJECT_REF`.
- Migrations are additive, checksummed, advisory locked, and namespaced.
- Public functions use fixed SQL, empty search paths, fully qualified names, and bounded arrays/text.
- TfL content is treated as data, validated at ingestion, and never rendered as raw HTML.
- Diagnostics expose booleans and aggregate counts only.
