# Environment setup

`scripts/bootstrap_env.py` reads variables without sourcing shell code. Resolution order is process environment, the new `.env`, then the old project for Supabase fields only. TfL keys are accepted only from the process or new project.

Run `make setup`, add regenerated `TFL_PRIMARY_KEY` and `TFL_SECONDARY_KEY` to the ignored root `.env`, then run `make env`. `TFL_APP_KEY` is generated from the primary. The secondary is fallback-only.

Never paste keys into chat, logs, screenshots, reports, tests, tracked files, or terminal commands. Use `make secret-scan` before every build handoff.
