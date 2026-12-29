.PHONY: validate check test package

## validate: run every check (static checks, then the browser test)
validate: check test

## check: syntax, manifest, rule tests and the site checks; needs Node, Bash and Python 3
check:
	for file in src/*.js; do node --check "$$file" || exit 1; done
	node -e "JSON.parse(require('fs').readFileSync('src/manifest.json', 'utf8'))"
	node --test 'tests/unit/*.test.mjs'
	scripts/validate-site.sh
	scripts/release-notes.sh --json | python3 -c 'import json, os, sys; missing = [e["version"] for e in json.load(sys.stdin) if not os.path.isfile("site/release-notes/%s/index.html" % e["version"])]; sys.exit("release notes not built for " + ", ".join(missing) + ": rebuild the site with --releases (AGENTS.md)" if missing else 0)'
	python3 scripts/croqui_check.py site
	scripts/version-site-assets.sh --check
	python3 scripts/text_check.py .
	python3 scripts/header_check.py
	python3 scripts/issue_links.py . --repo martonpaulo/trickle-tabs
	python3 scripts/dry_check.py
	python3 scripts/sleep_guard.py .
	python3 scripts/upstream_check.py validate

## test: browser test in a headless Brave; skipped when no Chromium browser is installed
test:
	node --test --test-concurrency=1 'tests/e2e/*.test.mjs'

## package: zip only the files package-files.txt names, paths inside src/ (manifest at the archive root),
## into $(DIST)/trickle-tabs-<version>.zip; tests/unit/package.test.mjs compares the list and the archive
DIST ?= dist
package:
	version=$$(node -p "require('./src/manifest.json').version") && \
	mkdir -p "$(DIST)" && rm -f "$(DIST)/trickle-tabs-$$version.zip" && \
	archive="$$(cd "$(DIST)" && pwd)/trickle-tabs-$$version.zip" && \
	(cd src && zip -X -q "$$archive" -@ < ../package-files.txt) && \
	echo "$(DIST)/trickle-tabs-$$version.zip"
