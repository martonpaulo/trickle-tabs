.PHONY: validate check test

## validate: run every check (static checks, then the browser test)
validate: check test

## check: syntax, manifest, rule tests and the site checks; needs Node, Bash and Python 3
check:
	for file in src/*.js; do node --check "$$file" || exit 1; done
	node -e "JSON.parse(require('fs').readFileSync('src/manifest.json', 'utf8'))"
	node --test 'tests/unit/*.test.mjs'
	scripts/validate-site.sh
	python3 scripts/text_width_check.py site
	scripts/version-site-assets.sh --check

## test: browser test in a headless Brave; skipped when no Chromium browser is installed
test:
	node --test --test-concurrency=1 'tests/e2e/*.test.mjs'
