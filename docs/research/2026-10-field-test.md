# Field test, edge cases and the owner's memory pressure

Measurements for Trickle Tabs, 2026-10-01, on a Mac with 8 GB of memory, Brave 1.96.60 (Chromium 154). Test browsers run headless with a temporary profile
(`tests/support/browser.mjs`), never with the owner's profile.

## The owner's memory pressure

On a Mac with 8 GB of memory and many tabs open, low-memory events and heavy swap use were common. The
exact counts are not recorded here.

Conclusion: the main cost is not the moment tabs open but tabs that stay loaded. A video page left in
the background keeps its renderer, and Brave's Memory Saver, set to Maximum, does not free enough.

## Field test: 20 real sites opened in the background at once

`scripts/field-test.mjs`, 20 sites (news, code, video, chat, mail, documents, a PDF), opened with
`Target.createTarget({ background: true })`. Memory and CPU are summed over the browser process
and every process it started.

| Measure | Without the extension | With the extension |
| :--- | :--- | :--- |
| Peak memory | 4,705 MB | 3,124 MB |
| Memory after 45 s | 4,525 MB | 1,333 MB |
| Peak processes | 35 | 27 |
| CPU time in the first 45 s | 45.8 s | 13.6 s |
| Time until every tab had its title and was discarded | — | 50 s |

With the extension, all 20 tabs loaded when opened, and all kept their URL.

Problems seen:

- **Icons.** 12 of 20 tabs had no icon. Chromium fetches a favicon only after the page's `onload`
  event, and heavy pages do not reach it within the 6 s preview limit. A real profile has most icons
  in its favicon cache, which shows them at commit, so this test is the worst case.
- **Bot checks.** One site showed "Just a moment..." and two showed their host name as the title:
  the preview met a bot check or an anti-bot redirect. A headless browser makes this more likely.
- **The opening burst.** Peak memory still reached 3.1 GB, because every new tab starts its first
  load before the extension discards it.

### On Linux, 2026-12-22

The same 20 sites, with the extension, on a laptop with Fedora 45 and Brave 1.101.67 (Chromium 159)
([#35](https://github.com/martonpaulo/trickle-tabs/issues/35)): all 20 loaded when opened, 19 had their icon, and 16 slept. The other 4
(WhatsApp, Gmail, Slack and Discord) stayed awake, because they are on the list of sites that stay awake. Peak memory was 2,670 MB,
and CPU time in the first 45 s was 10 s.

## Edge cases, tested

`.scratch/prototypes/edge-probes.mjs` (local site, headless Brave).

| Case | Result |
| :--- | :--- |
| Requests per URL | A tab that waited in the queue is requested twice (first load, then preview). Single-use links (password reset, magic login) can expire. |
| Download link opened in the background | Works: 4 links, 4 files, no duplicate, with or without the extension. |
| History of a tab that waited | `history.length` is 2 instead of 1: Back goes to the same page. Bug. |
| Service worker stopped during the queue | 2 tabs stayed loaded and 1 kept no title: the queue lives only in memory. Bug. |
| `onCreated` reads the on/off state asynchronously | A navigation can start before the tab is recorded. Race, not yet seen in tests. |
| Brave restores 10 tabs at startup | 0 page requests in 60 s, with or without the extension: Brave 1.96.60 restores background tabs without loading them. |

## Native features in Brave 1.96.60

Read in the browser's own pages.

- **No flag** in `brave://flags` (759 flags) defers, limits or freezes background tab loads.
- **Settings, System, Memory:** "Always keep these sites active", a native exception list, and
  Memory Saver levels Moderate, Balanced and Maximum, without a time setting.
- **`brave://discards`:** per tab, "Freeze", "Urgent Discard", "Proactive Discard" and an
  "Auto Discardable" toggle. Manual only; extensions cannot freeze a tab.
- **Session restore** already leaves background tabs unloaded (see above).

## Field test after the fixes (2026-10-01, evening)

Same 20 sites, with the extension only. "Hold at creation" discards a new background tab before it
makes any request; "light preview" blocks video, sound, fonts, frames and scripts of other sites
while a tab loads its title and icon.

| Measure | No extension | First version | Hold at creation | Hold + light preview |
| :--- | :--- | :--- | :--- | :--- |
| Peak memory | 4,705 MB | 3,124 MB | 1,521 MB | 1,406 MB |
| Peak processes | 35 | 27 | 12 | 11 |
| CPU time | 45.8 s | 13.6 s | 12.3 s | 10.2 s |
| Tabs with their icon | — | 8 of 20 | 8 of 20 | 13 of 20 |
| Time until every tab was ready | — | — | 56 s | 48 s |

Every version kept every URL, and every tab loaded when opened. The test also showed that a
keep-awake site (WhatsApp) opened in the background went through the queue; it now loads at once.
