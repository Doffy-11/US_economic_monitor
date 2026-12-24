PYTHON ?= $(if $(wildcard .venv/bin/python),.venv/bin/python,python3)
# REFRESH=1 downloads again even if today's copy exists (use it after a release).
REFRESH ?=

.PHONY: update outside test validate archive site preview

update:
	$(PYTHON) -m pipeline.run update $(if $(REFRESH),--refresh)

# Outside sources alone (Banks, the Board, Michigan, the Treasury), without a BLS or BEA download:
# make outside ONLY="michigan richmond"
outside:
	$(PYTHON) -m pipeline.run outside $(ONLY)

test:
	$(PYTHON) -m pytest -q

validate:
	$(PYTHON) -m pipeline.run validate

# Packs new raw downloads for a GitHub Release and updates data/raw_manifest.csv.
archive:
	$(PYTHON) -m pipeline.archive $(TAG)

site: site/node_modules
	cd site && npm test && npm run build && BUILT=1 node --test test/names.test.js test/calendar.test.js

# Builds the page and serves it at http://localhost:4321
preview: site
	cd site && npm run preview

site/node_modules: site/package-lock.json
	cd site && npm ci
	@touch $@
