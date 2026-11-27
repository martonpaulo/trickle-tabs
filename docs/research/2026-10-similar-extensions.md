# Similar open-source extensions

Research for Trickle Tabs, 2026-10-01. Scope: extensions and browser features that defer, limit or
undo the loading of tabs (lazy background tabs, limits on concurrent loads, discarding, suspending,
session restore on demand), studied for what they do and for what goes wrong for their users.
Method: `gh` reads of repositories, issue trackers and source at a fixed commit, the Chromium and
Firefox source on their GitHub mirrors, and store pages. "Verified" means read in code, an issue or
a store page. "Inferred" means a conclusion drawn from that evidence and not tested. Issue reports
are user claims unless a maintainer confirmed them.

Abbreviations: ATD = Auto Tab Discard, TMS = The Marvellous Suspender, TGS = The Great Suspender,
`CR154` = [Chromium mirror at tag 154.0.8037.93](https://github.com/chromium/chromium/tree/154.0.8037.93).

## Comparison

| Extension | Approach | Exceptions | Session restore | Status/maintenance | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Load Background Tabs Lazily (kgersen) | Queue: lets a set number of new http(s) background tabs load and blocks the rest until one finishes. No discard by default. An option turns blocked tabs into "placeholder tabs". Chrome permissions: `declarativeNetRequest`, `webNavigation`, `tabs`, `storage`, `contextMenus`. | Only http(s) tabs. Option to also queue tabs created from the active tab. | Not described. | Chrome 6.6 (2026-02-05), Firefox 1.71 (2025-08-18). Broken in Brave: the developer replied on 2026-09-25 that Brave disabled `navigator.connection` and promised an update. | [AMO](https://addons.mozilla.org/en-US/firefox/addon/load-background-tabs-lazily/) (MPL-2.0); [CWS](https://chromewebstore.google.com/detail/load-background-tabs-lazi/jomliinifiaagjbbjncdncgoolfiakjj); [reviews](https://chromewebstore.google.com/detail/load-background-tabs-lazi/jomliinifiaagjbbjncdncgoolfiakjj/reviews). No public repository found under [github.com/kgersen](https://github.com/kgersen). |
| Auto Tab Discard (rNeomy) | `tabs.discard`. The "create" plugin injects a script into each new inactive tab and discards it at `DOMContentLoaded`, which is the closest match to Trickle Tabs. A queue caps simultaneous discards (`simultaneous-jobs`: 10). Optional: rewrites the title and favicon before discarding. | Audible, paused media, picture-in-picture, pinned, unsaved form input, notification permission granted, hostname/regexp list, session-only list, split view, `autoDiscardable: false`. | Startup plugin discards loaded tabs at once and watches unloaded ones for 10 s (`startup-discarding-period`). | Active. MV3 0.7.3, last push 2026-09-05. MPL-2.0. | [repo](https://github.com/rNeomy/auto-tab-discard); [create/core.mjs](https://github.com/rNeomy/auto-tab-discard/blob/81b7d05c83f1fec6e38dc7b3dba145b9c5d5dc59/v3/worker/plugins/create/core.mjs); [number.mjs](https://github.com/rNeomy/auto-tab-discard/blob/81b7d05c83f1fec6e38dc7b3dba145b9c5d5dc59/v3/worker/modes/number.mjs); [startup/core.mjs](https://github.com/rNeomy/auto-tab-discard/blob/81b7d05c83f1fec6e38dc7b3dba145b9c5d5dc59/v3/worker/plugins/startup/core.mjs) |
| The Marvellous Suspender (gioxx) | Placeholder page (extension `suspended.html`), with an option to discard after suspending. Broad permissions: `history`, `scripting`, `favicon`, `offscreen`, http(s) hosts. | Whitelist, pinned, audio, forms and others. | Own session manager. Startup checks were reworked to run three at a time with a time limit ([PR #540](https://github.com/gioxx/MarvellousSuspender/pull/540), merged 2026-10-01). | Very active. MV3 9.0.3. GPL-2.0. | [repo](https://github.com/gioxx/MarvellousSuspender); [manifest](https://github.com/gioxx/MarvellousSuspender/blob/f6623296a21843acd01e7e35ad21801c56a6a23e/src/manifest.json); [PR #540](https://github.com/gioxx/MarvellousSuspender/pull/540) |
| The Great Suspender | Placeholder page. | Whitelist, pinned, audio, forms. | Own recovery of "lost" tabs. | Dead. Sold in 2020, malware in 7.1.8, removed from the stores in February 2021. | [repo](https://github.com/greatsuspender/thegreatsuspender); [#1175](https://github.com/greatsuspender/thegreatsuspender/issues/1175); [#1263](https://github.com/greatsuspender/thegreatsuspender/issues/1263) |
| Tab Suspender (sergey-drpa) | Placeholder `park.html` with screenshots, optional discard. Option `openUnfocusedTabDiscarded` marks new background tabs for discard. | Whitelist, ignore grouped tabs (added for [#4](https://github.com/sergey-drpa/Tab-Suspender/issues/4)). | Not specific. | Active but unstable (crash and timing bugs in 2025–2026). MV3 2.0.12. GPL-3.0. | [repo](https://github.com/sergey-drpa/Tab-Suspender); [TabManager.ts](https://github.com/sergey-drpa/Tab-Suspender/blob/ba2ea0a2392513d51932ec74ca7e2852876e90e8/modules/TabManager.ts) |
| Tiny Suspender (arifwn) | Placeholder page or native discard (option). | Audible, pinned, regexp whitelist, form changes (skipped when native discard is on). | None. | MV3 2.2.0, last push 2026-05-24. ISC. | [repo](https://github.com/arifwn/TinySuspender); [core.js](https://github.com/arifwn/TinySuspender/blob/e979b2ce5652a7aa716bf5ec946a9244a03aeda3/src/tiny-suspender/js/core.js) |
| Lazy Tabs (Jman) | `tabs.discard` of every inactive, unpinned tab at `runtime.onStartup`, on icon click, and when 5 or more `tabs.onCreated` events arrive within 60 ms. No permissions. | Pinned and the active tab of a non-minimized window only. | The burst detector catches a crash-restore that `onStartup` misses ([#19](https://github.com/Jman/lazy_tab/issues/19)). | MIT, last push 2026-07-08. About 50 lines. | [background.js](https://github.com/Jman/lazy_tab/blob/f1bfd23bba30378a7509f5d508285f13866452c2/source/background.js); [README](https://github.com/Jman/lazy_tab/blob/f1bfd23bba30378a7509f5d508285f13866452c2/README.md) |
| Sloth (hrj) | `tabs.discard` of all tabs at `onStartup`, after creating and activating a new tab in each window. Permissions: `tabs`, `storage`. | Option to keep pinned tabs. `chrome://` tabs skipped. | That is its whole job. A window reopened later from History is not handled ([#10](https://github.com/hrj/sloth/issues/10)). | MV3 0.6. GPL-3.0. Low activity. | [eventPage.js](https://github.com/hrj/sloth/blob/1b3d6a4c0806a885cda10a656f2c7682c90d7396/js/eventPage.js) |
| ZeroRAM Suspender (yhchiu) | Native discard, placeholder optional. | Whitelist. | Migrates TMS tabs. | GPL-3.0, 5 stars. | [repo](https://github.com/yhchiu/ZeroRAM-Suspender) |
| Enhanced Lazy Tabs Loader (SessionPaw) | Store text: discards new background tabs. | Unknown. | Unknown. | 1.0.0 from 2023-10-24. No source found. The [SessionPaw repository](https://github.com/Nikitamce/SessionPaw) holds minified build output of another product. | [CWS](https://chromewebstore.google.com/detail/enhanced-lazy-tabs-loader/jaagfklmileailanfcdfmdjlholhaepd) |
| "TabNap", "Sleepy Tabs" repos | None worth studying. A search returns dozens of 0-star `tabnap` repositories created in 2026-08/09 with identical "tracks reading time per tab" descriptions (inferred: template or spam). [deaspo/sleepy-tabs](https://github.com/deaspo/sleepy-tabs) has 0 stars. | n/a | n/a | n/a | [search](https://github.com/search?q=tabnap&type=repositories) |
| Firefox (native) | Session restore loads only selected tabs (`restore_on_demand` true). Pinned tabs load at startup unless `restore_pinned_tabs_on_demand` is set. With on-demand off, `MAX_CONCURRENT_TAB_RESTORES = 3`. | Pinned and selected tabs. | Native. | Current `main`. | [firefox.js](https://github.com/mozilla-firefox/firefox/blob/1756a6ab15916c9f17ab5c59fd35c9ee925bc644/browser/app/profile/firefox.js#L1615-L1626); [SessionStore.sys.mjs](https://github.com/mozilla-firefox/firefox/blob/1756a6ab15916c9f17ab5c59fd35c9ee925bc644/browser/components/sessionstore/SessionStore.sys.mjs#L168) |
| Chromium 154 (native) | `BackgroundTabLoadingPolicy` for restored tabs. It loads at least 4 and at most 20 tabs, `cores / 2` at a time (between 1 and 4). It stops below 150 MB of free memory or under moderate memory pressure, and skips tabs unused for 30 days. It fetches cached favicons for deferred tabs. | Highest priority to tabs with notification permission or that update their title/favicon in the background, then to recently used tabs. | Native. Brave 1.96.60 patches `session_restore.cc` only for containers and does not touch this policy. | `CR154` | [policy .h](https://github.com/chromium/chromium/blob/154.0.8037.93/chrome/browser/performance_manager/policies/background_tab_loading_policy.h#L254-L276); [policy .cc](https://github.com/chromium/chromium/blob/154.0.8037.93/chrome/browser/performance_manager/policies/background_tab_loading_policy.cc#L101-L149); [Brave patch](https://github.com/brave/brave-core/blob/v1.96.60/patches/chrome-browser-sessions-session_restore.cc.patch) |

## Recurring problems and their fixes

### 1. Tabs lost when the extension is updated, reloaded or removed (placeholder pages)

- Evidence: TGS explains that suspended tabs belong to the extension, so an update or removal closes
  them ([#526](https://github.com/greatsuspender/thegreatsuspender/issues/526),
  [#40](https://github.com/greatsuspender/thegreatsuspender/issues/40)). Allowing incognito restarts
  the extension and closes all suspended tabs
  ([TinySuspender #17](https://github.com/arifwn/TinySuspender/issues/17)). Suspended tabs in tab
  groups came back as New Tab after restart in Chrome 149
  ([TMS #369](https://github.com/gioxx/MarvellousSuspender/issues/369), fixed upstream in Chrome
  150; [TMS #374](https://github.com/gioxx/MarvellousSuspender/issues/374) on Edge;
  [Tab Suspender #4](https://github.com/sergey-drpa/Tab-Suspender/issues/4) on Brave 1.91;
  [TinySuspender #41](https://github.com/arifwn/TinySuspender/issues/41)).
- Proposed fixes: a server-hosted placeholder page
  ([TGS #688](https://github.com/greatsuspender/thegreatsuspender/issues/688)), a "Repair grouped
  tabs" button ([TMS #374](https://github.com/gioxx/MarvellousSuspender/issues/374)), and native discard (the TinySuspender maintainer in [TinySuspender #17](https://github.com/arifwn/TinySuspender/issues/17)).
- For Trickle Tabs: the non-goal "no placeholder pages" avoids this whole class. Inferred, not
  tested: removing Trickle Tabs leaves discarded tabs as ordinary browser tabs. Worth one field test.

### 2. Discarding too early loses the URL or the tab history

- Evidence: discarding a tab before Chromium's own loading step leaves `about:blank` and wipes the
  history ([Sloth #6](https://github.com/hrj/sloth/issues/6), user analysis). ATD's "discard newly
  opened inactive tabs" option dropped the URL path in Chrome 114–118
  ([ATD #351](https://github.com/rNeomy/auto-tab-discard/issues/351), not reproduced by the
  maintainer). Firefox reports of discarded tabs reopening the wrong or a blank page
  ([ATD #147](https://github.com/rNeomy/auto-tab-discard/issues/147),
  [#171](https://github.com/rNeomy/auto-tab-discard/issues/171)) were fixed by an extension release.
- For Trickle Tabs: this confirms the rule in `2026-10-brave-tab-loading.md`, which is to discard
  only after the main-frame commit. ATD waits for `DOMContentLoaded`, which comes even later.

### 3. Title or favicon lost or wrong

- Evidence: favicons were lost after restart in Firefox
  ([ATD #29](https://github.com/rNeomy/auto-tab-discard/issues/29),
  [#86](https://github.com/rNeomy/auto-tab-discard/issues/86)). ATD 0.7.x shows the URL in place of
  the title after discard ([#463](https://github.com/rNeomy/auto-tab-discard/issues/463), opened
  2026-10-01). Injecting a prefix into the title froze Firefox at startup with many tabs
  ([#362](https://github.com/rNeomy/auto-tab-discard/issues/362)) and added the symbol twice
  ([#262](https://github.com/rNeomy/auto-tab-discard/issues/262)). Favicons may not load at startup
  on Brave ([Sloth #17](https://github.com/hrj/sloth/issues/17)). Placeholder favicons stayed
  generic on Brave until each tab was clicked
  ([TMS #397](https://github.com/gioxx/MarvellousSuspender/issues/397), fixed with a retry on an
  alarm and on `onActivated`). In Brave, tabs discarded through the API no longer show the sleeping
  indicator ([brave-browser #55957](https://github.com/brave/brave-browser/issues/55957), open;
  [#36720](https://github.com/brave/brave-browser/issues/36720)).
- For Trickle Tabs: never rewrite the title or favicon. Let Chromium copy them at discard (see the
  platform research). Discarded tabs may look the same as loaded ones in Brave, so the toolbar badge
  is the only reliable signal (inferred from [brave-browser #55957](https://github.com/brave/brave-browser/issues/55957)).

### 4. Tab ID changes, concurrency and MV3 service-worker state

- Evidence: TMS clears its per-tab state on `tabs.onReplaced`
  ([background.js](https://github.com/gioxx/MarvellousSuspender/blob/f6623296a21843acd01e7e35ad21801c56a6a23e/src/js/background.js#L784-L795)).
  Its queue could run the same tab twice or leave a follow-up job stuck
  ([TMS #485](https://github.com/gioxx/MarvellousSuspender/issues/485)). With many tabs at a cold
  start, per-tab checks with up to about 60 s each kept the service worker busy until Brave killed it
  ([TMS #523](https://github.com/gioxx/MarvellousSuspender/issues/523), fixed by [PR #540](https://github.com/gioxx/MarvellousSuspender/pull/540)). ATD keeps
  a 2 s "in progress" set because discarding tabs quickly one after another locked Firefox
  ([discard.mjs](https://github.com/rNeomy/auto-tab-discard/blob/81b7d05c83f1fec6e38dc7b3dba145b9c5d5dc59/v3/worker/core/discard.mjs),
  [#248](https://github.com/rNeomy/auto-tab-discard/issues/248)).
- Conflict: a Tab Suspender test comment says discard "keeps the same tab ID on most Chrome versions"
  ([test](https://github.com/sergey-drpa/Tab-Suspender/blob/ba2ea0a2392513d51932ec74ca7e2852876e90e8/test/puppeteer/discard-tab-id-change.test.ts)).
  The Chromium source read for `2026-10-brave-tab-loading.md` says the ID changes on desktop. Trust
  the source and the test on Brave over that comment.
- For Trickle Tabs: key state by tab ID, move it on `onReplaced`, keep the queue in
  `chrome.storage.session`, and give each tab one hard timeout, so that a restarted worker can resume
  the work.

### 5. Session restore at startup

- Evidence: `onStartup` alone missed the restore after a crash
  ([Lazy Tabs #19](https://github.com/Jman/lazy_tab/issues/19)). The burst detector added for it
  then discarded every tab, including a live stream, when a tab was dragged out into a new window
  ([#22](https://github.com/Jman/lazy_tab/issues/22), fixed in 1.2.0). A window restored later from
  History is not handled ([Sloth #10](https://github.com/hrj/sloth/issues/10)). With hundreds of
  tabs, a few load before discard ([Sloth #1](https://github.com/hrj/sloth/issues/1)). CPU spiked at
  startup with many suspended tabs
  ([TMS #66](https://github.com/gioxx/MarvellousSuspender/issues/66)). Brave froze when an extension
  created about 400 discarded tabs in a row
  ([brave-browser #55403](https://github.com/brave/brave-browser/issues/55403)).
- Reference designs: Chromium 154 loads only 4 to 20 restored background tabs, 1 to 4 at a time,
  and leaves the rest unloaded (table above). Firefox loads only the selected tab and the pinned tabs.
- For Trickle Tabs: the "50 tabs at once" observation does not match the Chromium policy (inferred).
  Measure first: count loaded tabs in `brave://discards` after a normal restart and after a crash
  restore, because the crash path differs ([Lazy Tabs #19](https://github.com/Jman/lazy_tab/issues/19)). If only up to 20 load, the job is to
  discard those once they commit and to leave `unloaded` tabs alone.

### 6. Exceptions that fail and lose user work

- Evidence: a half-written comment was lost even with form protection on
  ([ATD #300](https://github.com/rNeomy/auto-tab-discard/issues/300)). Form detection got stuck after
  a comment was posted without a page reload
  ([#312](https://github.com/rNeomy/auto-tab-discard/issues/312); fixed by tracking edited fields and
  resetting on submit or when the field is empty,
  [watch.js](https://github.com/rNeomy/auto-tab-discard/blob/81b7d05c83f1fec6e38dc7b3dba145b9c5d5dc59/v3/data/inject/watch.js)).
  Gmail was discarded although it had notification permission
  ([#299](https://github.com/rNeomy/auto-tab-discard/issues/299); the maintainer could not
  reproduce it and pointed to the icon tooltip that names the reason). Discarding a paused player
  kept the screen saver blocked ([#401](https://github.com/rNeomy/auto-tab-discard/issues/401)).
  Gmail actions stopped persisting with TMS's injected scripts
  ([TMS #428](https://github.com/gioxx/MarvellousSuspender/issues/428), unconfirmed).
- For Trickle Tabs: first-load discard happens before the user has seen the tab, so it cannot lose
  typing. Idle pausing can, so it needs exceptions for audible tabs and for notification permission.
  It should avoid content scripts on chat sites if the domain list can cover them.

### 7. Side effects of loading a page twice

- Evidence: reloading a discarded Google search without cookies gives a CAPTCHA
  ([ATD #461](https://github.com/rNeomy/auto-tab-discard/issues/461)). Pages reached by POST cannot be
  restored and come back as a GET error
  ([TGS #367](https://github.com/greatsuspender/thegreatsuspender/issues/367)).
- For Trickle Tabs (inferred): the preview load and the load on activation are two requests for the
  same URL. A single-use link (sign-in link, password reset, one-time download) can be used up by the
  preview. Background tabs from Cmd+click are GET requests, so the POST case does not apply. Offer a
  domain skip-list and document the risk.

### 8. Conflicts with Brave and with browser Memory Saver

- Evidence: in Brave, ATD "discard other tabs" commands did nothing
  ([ATD #404](https://github.com/rNeomy/auto-tab-discard/issues/404); the reporter suspected Brave's
  own discarding, unconfirmed). One frozen tab in a collapsed group made ATD's bulk discard fail
  silently in Chrome ([#386](https://github.com/rNeomy/auto-tab-discard/issues/386)). A user reports
  that turning off Memory Saver stopped Tab Suspender crashes
  ([Tab Suspender #33](https://github.com/sergey-drpa/Tab-Suspender/issues/33), anecdotal). TMS logs
  show the discard succeeding in Brave while the hover card still shows memory
  ([TMS #421](https://github.com/gioxx/MarvellousSuspender/issues/421)). kgersen's extension
  depended on `navigator.connection`, which Brave removed (store reply above).
- For Trickle Tabs: catch and log each `discard()` rejection per tab, never batch discards with
  `Promise.all` without that, and use no web API that Brave removes or hides behind a flag.

### 9. Trust and ownership

- Evidence: TGS was sold and shipped remote code
  ([#1263](https://github.com/greatsuspender/thegreatsuspender/issues/1263)). A Tab Suspender user
  asks why tab URLs and titles are sent to an external domain every 20 s
  ([#63](https://github.com/sergey-drpa/Tab-Suspender/issues/63), open, unanswered).
- For Trickle Tabs: the non-goals (no data collection, no store) already cover this. Keep
  `host_permissions` empty unless a feature needs them.

## Ideas worth adopting

- Use a burst detector on `tabs.onCreated` as well as `runtime.onStartup` to catch restores that do
  not fire `onStartup`, but skip audible, pinned and active tabs
  ([Lazy Tabs #19, #22](https://github.com/Jman/lazy_tab/issues/22)).
- Treat notification permission as an exception: it covers WhatsApp Web, Slack, Discord and Gmail
  without a list, and Chromium itself gives these tabs top priority
  ([ATD meta.js](https://github.com/rNeomy/auto-tab-discard/blob/81b7d05c83f1fec6e38dc7b3dba145b9c5d5dc59/v3/data/inject/meta.js);
  [CR154 policy](https://github.com/chromium/chromium/blob/154.0.8037.93/chrome/browser/performance_manager/policies/background_tab_loading_policy.cc#L361-L365)).
- Respect `tab.autoDiscardable === false`, set by the user or by other tools
  ([ATD number.mjs](https://github.com/rNeomy/auto-tab-discard/blob/81b7d05c83f1fec6e38dc7b3dba145b9c5d5dc59/v3/worker/modes/number.mjs)).
- Give a short startup window that discards restored tabs as they finish loading, then stops
  ([ATD startup plugin](https://github.com/rNeomy/auto-tab-discard/blob/81b7d05c83f1fec6e38dc7b3dba145b9c5d5dc59/v3/worker/plugins/startup/core.mjs)).
- Show why a tab was kept in the icon title. That settled
  [ATD #299](https://github.com/rNeomy/auto-tab-discard/issues/299) without logs.
- Bound startup work: a few tabs at a time with a time limit per tab
  ([TMS #523](https://github.com/gioxx/MarvellousSuspender/issues/523),
  [PR #540](https://github.com/gioxx/MarvellousSuspender/pull/540)).
- Copy Chromium's limits as defaults: skip tabs unused for over 30 days, and stop under memory
  pressure (`CR154` policy).

## Mistakes to avoid

- Placeholder extension pages: they lose tabs on update, reload or removal
  ([TGS #526](https://github.com/greatsuspender/thegreatsuspender/issues/526),
  [TinySuspender #17](https://github.com/arifwn/TinySuspender/issues/17)).
- Discarding before the commit ([Sloth #6](https://github.com/hrj/sloth/issues/6)).
- Rewriting the title or favicon through injected scripts
  ([ATD #362](https://github.com/rNeomy/auto-tab-discard/issues/362),
  [#463](https://github.com/rNeomy/auto-tab-discard/issues/463)).
- Blocking or redirecting requests to stop loads: old Lazy Tabs redirected to `about:blank` and
  clashed with Avast ([Lazy Tabs #2](https://github.com/Jman/lazy_tab/issues/2)), and kgersen's
  extension broke on a Brave API change (store reply).
- Failing silently when one discard fails
  ([ATD #386](https://github.com/rNeomy/auto-tab-discard/issues/386)).
- Unbounded per-tab waits in the service worker at startup
  ([TMS #523](https://github.com/gioxx/MarvellousSuspender/issues/523)).
- Creating or touching hundreds of tabs back to back through the API
  ([brave-browser #55403](https://github.com/brave/brave-browser/issues/55403)).
