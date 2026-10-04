.PHONY: validate check test

## validate: run every check (static checks, then the browser test)
validate: check test

## check: syntax, manifest and rule tests; needs only Node
check:
	for file in src/*.js; do node --check "$$file" || exit 1; done
	node -e "JSON.parse(require('fs').readFileSync('src/manifest.json', 'utf8'))"
	node --test 'tests/unit/*.test.mjs'

## test: browser test in a headless Brave; skipped when no Chromium browser is installed
test:
	node --test --test-concurrency=1 'tests/e2e/*.test.mjs'
