SHELL := /bin/sh
PYTHON ?= python3
NPM ?= ./scripts/npm-command.sh
VENV := .venv
PY := $(VENV)/bin/python

.PHONY: setup env db-check db-migrate sync-bus-routes sync-route verify-database verify-demo lint typecheck test e2e build check dev secret-scan

setup:
	$(NPM) install --ignore-scripts --no-audit --no-fund
	$(PYTHON) -m venv $(VENV)
	$(PY) -m pip install --upgrade pip
	$(PY) -m pip install -e ".[dev]"
	$(PY) scripts/bootstrap_env.py --allow-missing

env:
	$(PY) scripts/bootstrap_env.py

db-check:
	$(PY) scripts/db_check.py --snapshot reports/pre-migration-schema-snapshot.json

db-migrate:
	$(PY) scripts/validate_migrations.py
	$(PY) scripts/db_migrate.py

sync-route:
	@test -n "$(ROUTE)" || (echo "ROUTE is required, for example: make sync-route ROUTE=356" >&2; exit 2)
	$(PY) scripts/sync_tfl_bus_routes.py --route "$(ROUTE)"

sync-bus-routes:
	$(PY) scripts/sync_tfl_bus_routes.py --all --resume

verify-database:
	$(PY) scripts/verify_database.py

verify-demo:
	$(PY) scripts/verify_demo.py

secret-scan:
	$(PY) scripts/secret_scan.py

lint:
	$(NPM) run lint
	$(PY) -m ruff format --check scripts tests/python
	$(PY) -m ruff check scripts tests/python

typecheck:
	$(NPM) run typecheck
	$(PY) -m mypy scripts

test:
	$(NPM) run test
	$(PY) -m pytest

e2e:
	$(NPM) run test:e2e

build:
	$(NPM) run build

check:
	$(NPM) run format:check
	$(MAKE) lint
	$(MAKE) typecheck
	$(MAKE) test
	$(PY) scripts/validate_migrations.py
	$(MAKE) secret-scan
	$(MAKE) build

dev:
	$(NPM) run dev
