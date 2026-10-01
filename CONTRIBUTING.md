# Contributing

The extension is the `src/` folder, with no build step. Load it in Brave with **Load unpacked**, and
select the reload button in `brave://extensions` after each change.

## Commands

| Command | What it does |
| :--- | :--- |
| `make validate` | Runs every check: the static checks, then the browser test. |
| `make check` | Checks the JavaScript syntax and the manifest; needs only Node. |
| `make test` | Opens a headless Brave with a temporary profile and tests background tabs on a local site. |

`make test` skips the browser test when no Chromium browser is installed. Set `BROWSER_PATH` to use
another Chromium browser.
