<div align="center">

# Trickle Tabs

Keeps Brave fast when you open many tabs: background tabs show their title and icon, but load only when you open them.

[![License](https://img.shields.io/badge/license-MIT-0a66c8?style=flat&labelColor=30363d)](LICENSE)

[![Validate](https://github.com/martonpaulo/trickle-tabs/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/martonpaulo/trickle-tabs/actions/workflows/validate.yml)
[![Brave 1.96 or later on macOS, Windows and Linux](https://img.shields.io/badge/Brave-1.96%2B%20on%20macOS%2C%20Windows%20and%20Linux-0a66c8?style=flat&labelColor=30363d)](https://brave.com/latest/)

</div>

## Why Trickle Tabs

When you open many links at once, every background tab loads at the same time, and a slow computer
freezes. **Trickle Tabs makes each new background tab wait in a queue without loading. In its turn, two
tabs at a time, a tab loads only until its title and icon appear, and then waits again.** The page
loads for real when you open the tab, also when you open it before its turn.

**Tabs you stop using go to sleep.** A tab nobody looked at for 10 minutes is discarded, and for
3 minutes when the computer is low on memory. It loads again when you open it. Trickle Tabs reads
the free memory itself, so it adapts to the computer without settings. Also, at most 8 tabs that
may sleep stay awake: when you open one more, the tab you used least recently sleeps at once.

**Some tabs never sleep:** the tab you are looking at, tabs playing sound, pinned tabs, tabs with
text you typed and did not send, sites you allowed to send notifications, and chat and mail sites
such as WhatsApp, Telegram, Messenger, Discord, Slack, Teams, Google Meet, Gmail, Google Calendar,
Outlook and Zoom. Brave's Memory Saver also leaves these sites awake.

The toolbar icon shows how many tabs sleep.

A waiting or sleeping tab is a normal browser tab, discarded by the browser itself. If you remove
Trickle Tabs, your tabs keep working.

## Requirements

Brave 1.96 or later on macOS, Windows or Linux. Other browsers are not supported. The extension is tested in Brave on macOS and on Linux (Fedora 45 with GNOME). Windows should work, because it uses only cross-platform extension APIs, but nobody has checked it yet. [Open an issue](https://github.com/martonpaulo/trickle-tabs/issues/new/choose) to tell us how it went.

## Install

1. Download `trickle-tabs-<version>.zip` from the [latest release](https://github.com/martonpaulo/trickle-tabs/releases/latest) and extract it. Keep the extracted folder: Brave reads the extension from it.
2. Open `brave://extensions` and turn on **Developer mode**.
3. Select **Load unpacked** and choose the extracted folder.

To update, extract the newer zip over the same folder (or into a new one), then select the reload
button of Trickle Tabs in `brave://extensions`. The extension is not in an extension store, so
Brave does not update it by itself.

To run the code from the repository instead, clone it and choose its `src` folder in step 3.

## Use it

Open links in the background as usual: <kbd>Cmd</kbd>+click (<kbd>Ctrl</kbd>+click on Windows
and Linux), a middle click, or **Open all bookmarks**. The tabs appear with their title and icon. Open a tab to load its page.

Select the Trickle Tabs icon in the toolbar to see how many tabs sleep and how much memory is free.
From there:

| Control | What it does |
| :--- | :--- |
| On / Off | Turns Trickle Tabs off: new tabs load normally and no tab sleeps. The icon shows **off**. Brave remembers the choice. |
| Keep *site* awake | Adds the current site to the keep-awake list, or removes it. |
| Put this tab to sleep | Asks for a second click, then puts the current tab to sleep and goes back to the tab you used before. |
| Put other tabs to sleep now | Puts every tab that may sleep to sleep at once, when the computer is slow. |
| Copy tabs as a Markdown list | Copies every web tab of the window as `- [Title](address)` lines. |
| Find duplicate tabs | Lists the tabs that repeat a page already open, ignoring tracking parameters such as `utm_source`, and closes the ones you check. |
| Save tabs to bookmarks | Saves the tabs you check as bookmarks in the folder you choose. |
| Settings | Opens the settings page. |

None of these tools wakes a sleeping tab.

### Settings

The settings page has three sections: **Sleep**, **Sound and video** and **Always awake**. Choose one
in the navigation on the left.

| Setting | Default |
| :--- | :--- |
| Put a tab to sleep after | 10 minutes |
| When memory is low, after | 3 minutes; memory is low below 10% free |
| Keep at most this many unused tabs awake | 8 tabs |
| Sites that stay awake | chat and mail sites; add or remove any site |

## Check that it works

Open 10 links with <kbd>Cmd</kbd>+click. The tabs show their titles and icons, and the computer
stays responsive. A tab whose page is not loaded yet loads when you open it.

## When something does not work

| Symptom | Fix |
| :--- | :--- |
| Background tabs still load at the same time | Open `brave://extensions` and check that Trickle Tabs is on and shows no error. |
| A tab shows no title for a while | It is waiting in the queue; with many tabs, the last ones wait about a minute. Open it to load it now. |
| A tab shows its address instead of its title | The page did not send a title within 6 seconds. Open the tab once; it keeps the title after that. |
| The extension disappeared after you moved the folder | Select **Load unpacked** again and choose the new folder. |

## Privacy

Trickle Tabs needs these permissions:

| Permission | Why |
| :--- | :--- |
| Read your browsing history | To see the address of each tab, to load a waiting tab later and to check the keep-awake sites. |
| Read and change data on all websites | To know that a page has text you typed and did not send, and keep its tab awake: it checks only whether the field is empty, and never keeps, copies or sends the text. Also to pause the other players of a site when you start one, and to put a moon before the title of a tab that goes to sleep. |
| Change the settings of websites | To read which sites you allowed to send notifications. It changes no setting. |
| Read and change your bookmarks | To save the tabs you check as bookmarks. It reads only the folder names, to let you choose one. |
| Block content on any page | While a waiting tab loads its title and icon, to block that tab's video, sound, fonts, frames and scripts. |

While a waiting tab loads its title and icon, Trickle Tabs blocks that tab's video, sound, fonts,
frames and scripts. Only when the page then has no title, it loads it once more with the site's own
scripts. This is why it asks for the permission to block content. It
blocks nothing in any other tab.

Trickle Tabs makes no network request of its own and sends nothing anywhere. It reads the address
of each tab only to load it later and to check the keep-awake sites. It reads how much memory is
free. It stores its on or off state and its settings, and, until Brave closes, the queue of waiting
tabs.

## Limitations

- A waiting tab loads its page twice in total: once for its title and icon, and once when you open it. A single-use link, such as a password reset link, can expire in between. Open such a link in the current tab.
- Tabs that you opened and stopped using are not paused yet. Brave's Memory Saver does this.
- A sleeping tab loads again when you open it. Typed text is protected only in tabs opened or
  reloaded after Trickle Tabs was installed or updated.
- Only Brave is supported. It is tested on macOS and Linux, not on Windows.

## Uninstall

Open `brave://extensions` and select **Remove** under Trickle Tabs. Your tabs stay as they are.

## For developers

Commands and the browser test are in [`CONTRIBUTING.md`](CONTRIBUTING.md). The product definition is
in [`docs/product.md`](docs/product.md). To report a security problem, read [`SECURITY.md`](SECURITY.md).
Version history is in [`CHANGELOG.md`](CHANGELOG.md).

## License and credits

[MIT](LICENSE) © 2026 Marton Paulo.

The interface uses Brave's Leo design tokens, under the Mozilla Public License 2.0.

[`NOTICE.md`](NOTICE.md) lists the third-party material.
