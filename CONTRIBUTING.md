# Contributing

The extension is the `src/` folder, with no build step. Load it in Brave with **Load unpacked**, and
select the reload button in `brave://extensions` after each change.

## Commands

| Command | What it does |
| :--- | :--- |
| `make validate` | Runs every check: the static checks, then the browser test. |
| `make check` | Checks the JavaScript syntax, the manifest and the site in `site/`; needs Node, Bash and Python 3. |
| `make test` | Opens a headless Brave with a temporary profile and tests background tabs on a local site. |

`make test` skips the browser test when no Chromium browser is installed. Set `BROWSER_PATH` to use
another Chromium browser.

The icons in `src/icons/` are rendered from `design/icon.svg` and `design/icon-16.svg` with
`scripts/render-icons.sh`, which needs `rsvg-convert` (`brew install librsvg`). Run it after you
change an icon source, and commit the PNG files.

## Website

The public page, <https://trickletabs.martonpaulo.com/>, is the static `site/` folder. The `Deploy`
workflow publishes it after `Validate` passes on `main`. Preview it with
`python3 -m http.server 8080 --directory site`. `make check` runs `scripts/validate-site.sh`,
`scripts/text_width_check.py site` and `scripts/version-site-assets.sh --check`; these, with `scripts/lib/cli.sh` and
`scripts/live_build_check.py`, are unchanged copies of Workbench's canonical scripts, so change them
there and copy them again. `site/styles/main.css` and `site/scripts/main.js` are unchanged copies of
Workbench's shared site library.
