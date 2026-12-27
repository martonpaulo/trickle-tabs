# Contributing

Thank you for helping. Open an [issue](https://github.com/martonpaulo/trickle-tabs/issues/new/choose)
before a large change, and read [`docs/product.md`](docs/product.md) first: it lists what Trickle Tabs
will never do. Send a pull request from a fork; the `Validate` workflow runs `make check` on it.
Run `make validate` before you push. Report a security problem as [`SECURITY.md`](SECURITY.md) says,
not in an issue.

The extension is the `src/` folder, with no build step. Load it in Brave with **Load unpacked**, and
select the reload button in `brave://extensions` after each change.

## Commands

| Command | What it does |
| :--- | :--- |
| `make validate` | Runs every check: the static checks, then the browser test. |
| `make check` | Checks the JavaScript syntax, the manifest and the site in `site/`; needs Node, Bash and Python 3. |
| `make test` | Opens a headless Brave with a temporary profile and tests background tabs on a local site. |
| `make package` | Zips the files `package-files.txt` names, paths inside `src/`, into `dist/trickle-tabs-<version>.zip`, the file a release carries. |

`make test` skips the browser test when no Chromium browser is installed. Set `BROWSER_PATH` to use
another Chromium browser.

The icons in `src/icons/` are rendered from `design/icon.svg` and `design/icon-16.svg` with
`scripts/render-icons.sh`, which needs `rsvg-convert` (`brew install librsvg`). Run it after you
change an icon source, and commit the PNG files.

The Chrome Web Store images in `design/chrome-web-store/` are made by `node scripts/store-images.mjs`, from the
real popup and settings. The submission is in [`docs/chrome-web-store.md`](docs/chrome-web-store.md).

## Website

The public page, <https://trickletabs.martonpaulo.com/>, is the static `site/` folder. The `Deploy`
workflow publishes it after `Validate` passes on `main`. Preview it with
`python3 -m http.server 8080 --directory site`. `make check` runs `scripts/validate-site.sh`,
`scripts/croqui_check.py site` and `scripts/version-site-assets.sh --check`; these, with `scripts/lib/cli.sh` and
`scripts/live_build_check.py`, are unchanged copies of Workbench's canonical scripts, so change them
there and copy them again. The pages come from `site-source/`: edit `site-source/site.json` and its
fragments, then run `node ~/.claude/skills/bench-setup/scripts/site.mjs build` from the repository root and
commit `site-source/` and `site/` together. The build writes every page, `styles/main.css`, `styles/look.css`,
`styles/accent.css`, `scripts/main.js`, `robots.txt`, `sitemap.xml` and `.site-library.json`; never edit
those by hand, as `scripts/validate-site.sh` checks their hashes. The site's own files are
`styles/site.css`, `scripts/home.js` (the demonstration, tested in `tests/unit/site-demo.test.mjs`) and
`fonts/`.

## Release

Only the owner publishes a release. Raise `version` in `src/manifest.json`, and `version` and
`downloadUrl` in `site-source/site.json`, rebuild the site, add its section to `CHANGELOG.md`, run
`make validate` and `make package`, commit, then tag and publish:

```sh
git tag -a v<version> -m "Trickle Tabs <version>"
git push origin main v<version>
gh release create v<version> dist/trickle-tabs-<version>.zip --title "Trickle Tabs <version>" --notes-file <notes>
```

The notes are the version's section of `CHANGELOG.md`, with the install steps of the README.
