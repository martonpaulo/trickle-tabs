# The extension and its tests

Rules for `src/` and `tests/`, read with the root [`AGENTS.md`](../AGENTS.md). They live here, not in
`src/AGENTS.md`, because Brave loads `src/` as the extension.

## Product and commands

- The product definition is [`docs/product.md`](../docs/product.md). Read it before adding a capability.
- The extension is the `src/` folder; Brave loads it as an unpacked extension, so it must work with no build step.
- `make validate` runs every check: `make check` (syntax and manifest) and `make test` (the browser test in a headless Brave with a temporary profile). `BROWSER_PATH` selects another Chromium browser.
- After a change to `src/`, reload the extension in `brave://extensions` before observing it in the owner's browser.

## Recorded patterns

- **Native first.** Use a Brave or Chromium capability before building one (owner request, 2026-10-01).
- **Discard, never a placeholder page.** A waiting tab is discarded with `chrome.tabs.discard`. Discarding returns the tab with a new ID; track the returned ID, never the old one.
- **Hold a new tab at creation.** Discard a new background tab in `onCreated` when its `pendingUrl` is known, and keep the URL in the queue: the discarded tab has no history entry, so the extension loads it with `tabs.update` (preview, or activation before its turn). A tab without a known URL waits for its first `loading` update.
- **State survives the worker.** Queue state lives in `chrome.storage.session`; the `trickle-tabs.sweep` alarm repairs work a stopped service worker left.
- **Storage keys** start with `trickle-tabs.`.
- **One browser edge.** Only `src/browser/` calls the browser's `chrome` API: pages and the service worker import `src/browser/api.js`, content scripts use `globalThis.PAGE_BROWSER` from `src/browser/page.js`, which the manifest loads first. `tests/unit/browser-edge.test.mjs` fails on a call anywhere else ([#41](https://github.com/martonpaulo/trickle-tabs/issues/41)).
- **Stored data has one version**, `trickle-tabs.version` in the local storage area, owned by `src/stored-data.js`. A change of a stored value's format raises the version and adds its step to `upgradeStoredData`, which the service worker runs at its start ([#41](https://github.com/martonpaulo/trickle-tabs/issues/41)).
- **The package comes from a list.** `make package` zips only the files `package-files.txt` names; a new file the extension needs goes on the list, and `tests/unit/package.test.mjs` fails when the list and the files the manifest, pages and imports refer to differ ([#41](https://github.com/martonpaulo/trickle-tabs/issues/41)).
- **Browser tests** use `tests/support/browser.mjs`: headless, a temporary profile, the Chrome DevTools Protocol, and a local site from `tests/support/server.mjs`. Never the owner's profile.
