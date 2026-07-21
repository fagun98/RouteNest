# TfL synchronization

The client inventories `/Line/Mode/bus`, reads route metadata, then requests `/Line/{id}/Route/Sequence/all` for each advertised Regular or Night service type using `app_key` only.

The implementation follows the [TfL API portal](https://api-portal.tfl.gov.uk/) and [official v1 Swagger contract](https://api.tfl.gov.uk/swagger/docs/v1). Although the documented product allowance is currently 500 requests per minute, RouteNest defaults to the older project’s conservative 40 requests per minute. Use remains subject to [TfL open-data terms](https://tfl.gov.uk/info-for/open-data-users/our-open-data).

Responses are cached by endpoint and non-secret parameters. Transient responses use bounded exponential backoff and jitter. HTTP 429 honors `Retry-After` with the same key. Only 401/403 may trigger one secondary-key attempt.

Each route commits atomically. Missing variants are deactivated only after that route succeeds; missing routes are deactivated only after a complete successful full sync. `--resume` records safe line IDs locally. Cache and state files are ignored.

TfL line strings are validated and matched by route endpoints. Ambiguous or absent geometry falls back to ordered stops and is labeled `constructed_from_stop_sequence`.
