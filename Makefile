PYTHON ?= $(if $(wildcard .venv/bin/python),.venv/bin/python,python3)
# REFRESH=1 downloads again even if today's copy exists (use it after a release).
REFRESH ?=

.PHONY: update test validate archive site

update:
	$(PYTHON) -m pipeline.run update $(if $(REFRESH),--refresh)

test:
	$(PYTHON) -m pytest -q

validate:
	$(PYTHON) -m pipeline.run validate

# Packs new raw downloads for a GitHub Release and updates data/raw_manifest.csv.
archive:
	$(PYTHON) -m pipeline.archive $(TAG)

site:
	@echo "The front end is not part of Phase 0; there is no site to build yet." >&2; exit 1
