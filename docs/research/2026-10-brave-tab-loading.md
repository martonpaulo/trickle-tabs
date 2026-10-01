# Brave and Chromium tab loading: what the platform offers

Research for Trickle Tabs, 2026-10-01. Target: Brave 1.96.60 on Chromium 154.0.8037.93 (branch
`refs/branch-heads/8037`, from `brave-core` `package.json` at tag `v1.96.60`), macOS, Manifest V3.

"Source" means the behavior was read in the code at that branch; the official documentation says
nothing about it.

Abbreviations: `CR` = `https://chromium.googlesource.com/chromium/src/+/refs/branch-heads/8037/`,
`BC` = `https://github.com/brave/brave-core/blob/v1.96.60/`,
`BB` = `https://github.com/brave/brave-browser/issues/`.

## Findings

| Question | Answer | Status | Evidence |
| :--- | :--- | :--- | :--- |
| Does `tabs.discard` change the tab ID? | Yes on desktop. Discard replaces the page container with a new, empty one, and the returned tab has the new ID. In-place discard (same ID) is on by default only on Android. Discard also fires `tabs.onReplaced(newId, oldId)`. | Source | `CR/content/public/common/content_features.cc` (`kWebContentsDiscard`); `CR/chrome/browser/resource_coordinator/tab_lifecycle_unit.cc` (`Discard`, `FinishDiscard`); `CR/chrome/browser/extensions/api/tabs/tabs_api.cc`; `CR/chrome/browser/ui/tabs/tab_strip_model.cc` (`DiscardWebContents`) |
| Can a tab be discarded while its first page loads? | Discard copies only committed history entries. A navigation that has not committed is lost, and the tab can become blank. Discard after the commit: `webNavigation.onCommitted` with `frameId === 0`, or `tabs.onUpdated` when `tab.url` is set and `tab.pendingUrl` is undefined. `status: 'loading'` alone can come before the commit. | Source | `CR/content/browser/renderer_host/navigation_controller_impl.cc` (`CopyStateFrom`, `InsertEntriesFrom`); `tabs.json` (`Tab.url`, `Tab.pendingUrl`) |
| Does a discarded tab keep its title and icon? | Yes. The code copies history "to continue to display the correct title/favicon". | Source | `tab_lifecycle_unit.cc` (`FinishDiscard`) |
| Can an extension freeze (pause) a tab? | No. `tabs` has `discard`, no `freeze`. `Tab.frozen` exists since Chrome 132 and is read-only. A frozen tab stays in memory and stops running tasks; a discarded tab is unloaded from memory. The only other route is `chrome.debugger` with `Page.setWebLifecycleState`, which needs the `debugger` permission and shows a debugging banner. | Verified | [tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs); [Page Lifecycle API](https://developer.chrome.com/docs/web-platform/page-lifecycle-api); `CR/third_party/blink/public/devtools_protocol/domains/Page.pdl` |
| Can requests be blocked for one tab only? | Yes. `declarativeNetRequest` session rules accept `condition.tabIds` (Chrome 92+), with resource types such as `media`, `font`, `script` and `sub_frame`, up to 5,000 session rules. | Verified | [declarativeNetRequest](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest) |
| Does blocking `image` also block the favicon? | Yes. The page fetches the favicon as an image request, and rules can see it. | Source | `CR/third_party/blink/renderer/modules/image_downloader/multi_resolution_image_resource_fetcher.cc`; `CR/extensions/browser/api/web_request/web_request_permissions.cc` |
| When does the favicon arrive? | At commit, from the local favicon cache, for a site visited before. Otherwise only after the page's `onload` event. | Source | `CR/components/favicon/content/content_favicon_driver.cc`; `CR/components/favicon/core/favicon_handler.cc` |
| Can an extension read a title and icon without loading the tab, or set them on a discarded tab? | It can read the icon from the local cache with the `favicon` permission (`_favicon/?pageUrl=`), and titles of known URLs from history. It cannot set the title or icon of a discarded tab: `tabs.update` has no such field. | Verified | [Favicons](https://developer.chrome.com/docs/extensions/how-to/ui/favicons); `CR/chrome/browser/ui/webui/favicon_source.cc`; `tabs.json` (`update`) |
| What does Brave's Memory Saver do? | Settings, System, Performance. It unloads inactive tabs: Balanced mode at 85% or more memory use, Aggressive at 70% or more. It supports per-site exceptions. | Verified from a search snippet; the page was behind a bot check | [Brave Help Center](https://support.brave.app/hc/en-us/articles/13383683902733) |
| Does Brave defer or limit background tab loads natively? | No. The request is open upstream. | Verified | `BB/23252`, `BB/23819` |
| Why do some tab extensions fail in Brave? | Brave removed `navigator.connection` in 1.35. The flag `brave://flags/#navigator-connection-attribute` is off by default. | Verified | `BC/browser/about_flags.cc`; `BB/20122` |
| Do unpacked extensions persist in Brave on macOS? | No official limit found. The "disable developer mode extensions" warning was closed as wontfix (`BB/1432`). | Unknown | `BB/1432`, `BB/45911` |

## Consequences for Trickle Tabs

1. Discard a new tab after its commit, not on the first `status: 'loading'`. This changes the
   recorded pattern "Discard only after navigation starts".
2. Keep the ID returned by `discard()`, and also handle `tabs.onReplaced`.
3. A lighter preview can block `media`, `font` and `sub_frame` for the previewing tab. Never block
   `image`, or the favicon does not load.
4. Treat a preview as done when the icon arrives and a title is present, with a hard timeout. Pages
   visited before can show their icon right after commit.
5. Discard is the only pause the platform gives an extension. Two tabs at a time stays the
   extension's own logic, because Brave has no native equivalent.
