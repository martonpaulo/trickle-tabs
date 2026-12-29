# Product definition

## Contents

- [What it is](#what-it-is)
- [Who it is for](#who-it-is-for)
- [The job](#the-job)
- [What it does](#what-it-does)
- [What it will never do](#what-it-will-never-do)
- [How you know it worked](#how-you-know-it-worked)
- [Constraints](#constraints)
- [Decision index](#decision-index)

## What it is

Trickle Tabs is a browser extension that keeps Brave fast when you open many tabs: background tabs
show their title and icon, but load their content only when you open them.

## Who it is for

Anyone using Brave on a slow or low-memory computer, such as a Mac with 8 GB of memory, who opens
dozens of links at once in background tabs, or who keeps many tabs open across browser restarts
(Decided on [#6](https://github.com/martonpaulo/trickle-tabs/issues/6)).

## The job

Open many tabs now and read them later, without the computer freezing. Today, every new background
tab loads at the same time, and when Brave restarts it reloads every tab it restores. Brave's
Memory Saver discards tabs only after they stay inactive for some time, so it does not help at the
moment the tabs open.

## What it does

- **Background tabs wait.** A tab opened in the background loads only until its title and icon
  appear, at most two tabs at a time, and then waits, discarded, until you open it.
- **Restored tabs wait.** Brave 1.96.60 already restores background tabs without loading them,
  so Trickle Tabs adds nothing there (measured in
  [`docs/research/2026-10-field-test.md`](research/2026-10-field-test.md)).
- **A limit of awake tabs.** At most 8 tabs that may sleep stay awake; opening one more puts the
  least recently used one to sleep at once.
- **Idle tabs pause.** A tab nobody looked at for 10 minutes is discarded, and for 3 minutes when
  free memory is below 10% (owner decision, 2026-10-01: 30 minutes was too long). The settings page
  changes both times. The line was 20% until 2026-10-02, when the owner had it corrected: Brave counts
  free memory as free pages plus the file cache, which sat near 19% on an 8 GB Mac with no memory
  pressure, so the popup read "Low" all day. Brave's Memory Saver stays on as a second line of protection.
- **Some tabs stay on.** Tabs that must stay active are never paused: the active tab, pinned tabs,
  tabs playing audio (even through a quiet passage, when Brave hears nothing for a moment), tabs
  with typed text not sent yet, sites allowed to send notifications, chat and mail sites, and every
  site in the keep-awake list. The same sites are also protected from Brave's Memory Saver.
- **Chosen tab groups stay loaded.** The person names tab groups; a tab in one loads at once, also in
  the background, when it enters the group or when Brave restores it, and never sleeps. The choice is a
  name, because the ID of a group changes: it fits a title that begins with it, without the marks
  before it, or the first title of a group seen to begin with none. The Claude extension makes each group
  as "Claude" and can then rename it. The `tabGroups` permission is optional, so Brave asks only the
  people who add a group ([#42](https://github.com/martonpaulo/trickle-tabs/issues/42)).
- **One player at a time on each site.** When the person starts a player with sound (a click or a
  key press in the last seconds), the other players of the same site pause, in the same page and in
  every other tab; one host and its subdomains are one site. A player that starts on its own, such as
  a video that plays when its page opens or the next video in a list, pauses itself when another
  player of the site already plays, and keeps playing when none does (owner decision, 2026-10-04).
  A muted player, such as a preview, pauses nothing, and neither does a tab loading in the background
  for its title and icon. A setting turns this off (on by default), and
  "Keep this tab playing" in the popup exempts one tab until it closes: it is never paused and
  pauses nothing (owner decision, 2026-10-04). Brave has no setting for this: its internal
  `AudioFocusEnforcement` feature pauses every other site too, and only from the command line.
- **Visible and direct.** The toolbar icon shows how many tabs sleep, and the popup how many went
  to sleep today. A tab Trickle Tabs puts to sleep shows "⏾ " before its title, like the crescent moon of its icon,
  because Brave's dotted circle marks only the tabs its own Memory Saver discards (owner decision,
  2026-10-04). A tab that never loaded, or a Brave page, gets no mark. One click puts the current tab to sleep (no keyboard shortcut: owner decision,
  2026-10-01).
- **Clear options.** The popup and one settings page hold every setting, with sensible defaults.
  The settings page shows one section at a time, chosen from a side navigation as in Brave's own
  settings, and the address names the section (Decided on [#3](https://github.com/martonpaulo/trickle-tabs/issues/3)).
- **Tools for the tabs of a window.** The popup copies the web tabs of the current window as a
  Markdown list (Decided on [#10](https://github.com/martonpaulo/trickle-tabs/issues/10)), finds tabs that repeat a page already open, ignoring tracking
  parameters such as `utm_source`, and closes the ones the person checks (Decided on [#11](https://github.com/martonpaulo/trickle-tabs/issues/11)), and saves
  the checked tabs as bookmarks in a chosen folder (Decided on [#12](https://github.com/martonpaulo/trickle-tabs/issues/12)). None of them wakes a sleeping
  tab: they read the title and address the tab already has.

## What it will never do

- **Replace a tab with an extension page.** Tabs that "sleep" on an extension page break when the
  extension is removed or updated. Trickle Tabs uses the browser's own discard, so a tab stays a
  normal tab.
- **Collect or send data.** It makes no network request of its own and stores only its settings.
  A tab-management extension sees every URL, so it must not be a privacy risk.
- **Duplicate a native Brave feature.** When Brave already does something well, Trickle Tabs uses
  it or works with it instead of rebuilding it. Brave's Memory Saver is the example. Saving tabs
  as bookmarks is an exception the owner chose: Brave saves all tabs of a window, or tabs selected
  in the tab strip, but cannot choose tabs from a list with their folder in one place (Decided on [#12](https://github.com/martonpaulo/trickle-tabs/issues/12)).
- **Support Firefox or Safari.** Their tab APIs are different, and Brave is the browser in use.

## How you know it worked

Open 20 links at once with Cmd+click: the computer stays responsive, every background tab shows its
title and icon, and each tab loads when you open it. The browser test in
`tests/e2e/background-tabs.test.mjs` checks this with 8 tabs on every run.

## Constraints

- **The stack is Brave on macOS, Windows and Linux**: Brave 1.96 (Chromium 154) or later. No other
  browser is a target. The extension uses only cross-platform extension APIs, but its behavior is
  verified only on macOS and on Linux: Brave 1.101.67 (Chromium 159) on Fedora 45 with GNOME
  ([#35](https://github.com/martonpaulo/trickle-tabs/issues/35)). Windows is untested, and a report from
  it is welcome (Decided on [#6](https://github.com/martonpaulo/trickle-tabs/issues/6), replacing
  the macOS-only rule of 2026-10-01).
- **Distribution is the Chrome Web Store and a GitHub Release.** The
  [store listing](https://chromewebstore.google.com/detail/trickle-tabs/aphndoefahloioaaeamfjocojdpamnpg), public since 2026-12, updates by itself. Each version also ships as
  `trickle-tabs-<version>.zip` on the repository's Releases page, loaded with **Load unpacked** from
  the extracted folder. The listing's texts and answers are in
  [`docs/chrome-web-store.md`](chrome-web-store.md) (Decided on
  [#36](https://github.com/martonpaulo/trickle-tabs/issues/36)). Brave stays the only supported browser there too.
- Uses native Brave features first, as the owner asked. What Brave 1.96.60 offers natively is in
  [`docs/research/2026-10-brave-tab-loading.md`](research/2026-10-brave-tab-loading.md).
- No dependencies to install, so the extension folder loads as it is.
- **Light on the computer.** The extension exists to keep the computer responsive, so it must never
  slow it down: scripts in pages only react to browser events (no timers, polling or DOM observers),
  and no heavy computation runs in pages or in the service worker (owner decision, 2026-10-04).

## Decision index

| Decision | Rule |
| :--- | :--- |
| Name Trickle Tabs, chosen from names checked as unused on GitHub and the web | `AGENTS.md`, Project identity (owner decision, 2026-10-01) |
| Trickle Tabs pauses idle tabs; Brave's Memory Saver stays on as a backup | [What it does](#what-it-does) (owner decision, 2026-10-01) |
| Discard and reload, never a placeholder page | [What it will never do](#what-it-will-never-do) (owner decision, 2026-10-01) |
| One player at a time on each site, on by default, with a per-tab exception | [What it does](#what-it-does) (owner decision, 2026-10-04) |
| Light on the computer: event-driven page scripts, no polling or heavy work | [Constraints](#constraints) (owner decision, 2026-10-04) |
| Settings page in sections with a side navigation | [What it does](#what-it-does) (Decided on [#3](https://github.com/martonpaulo/trickle-tabs/issues/3)) |
| Popup tools for the tabs of a window: copy as Markdown, close duplicates, save as bookmarks | [What it does](#what-it-does) (Decided on [#10](https://github.com/martonpaulo/trickle-tabs/issues/10), [#11](https://github.com/martonpaulo/trickle-tabs/issues/11), [#12](https://github.com/martonpaulo/trickle-tabs/issues/12)) |
| Tab groups are chosen by name, with an optional permission | [What it does](#what-it-does) (an agent assumption on [#42](https://github.com/martonpaulo/trickle-tabs/issues/42)) |
| Bookmarking chosen tabs is an exception to "Duplicate a native Brave feature" | [What it will never do](#what-it-will-never-do) (Decided on [#12](https://github.com/martonpaulo/trickle-tabs/issues/12)) |
| Public page at trickletabs.martonpaulo.com; it links to the latest GitHub Release for the download | `AGENTS.md`, Project identity (Decided on [#16](https://github.com/martonpaulo/trickle-tabs/issues/16), changed by [#6](https://github.com/martonpaulo/trickle-tabs/issues/6)) |
| Public repository, for anyone using Brave on a slow or low-memory computer | `AGENTS.md`, Project identity; [Who it is for](#who-it-is-for) (Decided on [#6](https://github.com/martonpaulo/trickle-tabs/issues/6)) |
| Brave on macOS, Windows and Linux; verified on macOS and Linux, and the gap is written down | [Constraints](#constraints) (Decided on [#6](https://github.com/martonpaulo/trickle-tabs/issues/6), replacing the macOS-only rule of 2026-10-01) |
| The Chrome Web Store listing, and a GitHub Release with a zip | [Constraints](#constraints) (Decided on [#36](https://github.com/martonpaulo/trickle-tabs/issues/36), replacing the GitHub-only choice of [#8](https://github.com/martonpaulo/trickle-tabs/issues/8)) |
| Home page with a demonstration, from the drawing the owner approved, built by the shared site library with Trickle Tabs's own look | `AGENTS.md`, Project identity (Decided on [martonpaulo/workbench#3127](https://github.com/martonpaulo/workbench/issues/3127), built in [#39](https://github.com/martonpaulo/trickle-tabs/issues/39)) |
| Browser calls only in `src/browser/`, one version for the stored data, and a package built from a list | [`docs/patterns.md`](patterns.md) (Decided on [#41](https://github.com/martonpaulo/trickle-tabs/issues/41), an agent assumption in a cloud run) |
