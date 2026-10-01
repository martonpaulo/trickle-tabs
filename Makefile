.PHONY: validate check test

## validate: run every check (static checks, then the browser test)
validate: check test

## check: syntax and manifest checks; needs only Node
check:
	node --check src/background.js
	node -e "JSON.parse(require('fs').readFileSync('src/manifest.json', 'utf8'))"

## test: browser test in a headless Brave; skipped when no Chromium browser is installed
test:
	node --test --test-concurrency=1 tests/e2e/
