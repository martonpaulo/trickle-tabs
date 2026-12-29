<!-- header:start: written by readme_header.py from product.json; never edit by hand -->

<div align="center">

<a href="https://trickletabs.martonpaulo.com/"><img src="site/social-card.jpg" width="100%" alt="Trickle Tabs: many tabs, and Brave stays fast. One lit tab under a crescent moon, in front of dimmed tabs that wait."></a>

# Trickle Tabs

Keeps Brave fast when you open many tabs: background tabs show their title and icon, but load only when you open them.

<a href="https://chromewebstore.google.com/detail/trickle-tabs/aphndoefahloioaaeamfjocojdpamnpg"><img src="docs/readme/header/chrome-web-store.png" height="66" align="middle" alt="Available in the Chrome Web Store"></a> &nbsp; <a href="https://trickletabs.martonpaulo.com/"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/readme/header/website-dark.svg"><img src="docs/readme/header/website-light.svg" height="56" align="middle" alt="Visit the Website"></picture></a>

<a href="https://github.com/martonpaulo/trickle-tabs/releases"><picture><source media="(prefers-color-scheme: dark)" srcset="https://trickletabs.martonpaulo.com/readme/downloads-dark.svg"><img src="https://trickletabs.martonpaulo.com/readme/downloads-light.svg" height="36" align="middle" alt="The number of downloads from every channel"></picture></a> &nbsp; <a href="https://github.com/martonpaulo/trickle-tabs"><picture><source media="(prefers-color-scheme: dark)" srcset="https://trickletabs.martonpaulo.com/readme/stars-dark.svg"><img src="https://trickletabs.martonpaulo.com/readme/stars-light.svg" height="36" align="middle" alt="The number of stars on GitHub"></picture></a>

<a href="https://github.com/martonpaulo/trickle-tabs/releases"><img src="https://img.shields.io/github/v/release/martonpaulo/trickle-tabs?label=version&amp;style=flat&amp;labelColor=30363d&amp;color=8f5200" height="20" alt="version"></a>
<a href="https://github.com/martonpaulo/trickle-tabs/releases"><img src="https://img.shields.io/github/release-date/martonpaulo/trickle-tabs?label=released&amp;style=flat&amp;labelColor=30363d&amp;color=8f5200" height="20" alt="released"></a>
<a href="https://github.com/martonpaulo/trickle-tabs/releases"><img src="https://img.shields.io/badge/Brave-1.96%2B-8f5200?style=flat&amp;labelColor=30363d" height="20" alt="Brave 1.96+"></a>

<a href="https://github.com/martonpaulo/trickle-tabs/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/martonpaulo/trickle-tabs/validate.yml?branch=main&amp;style=flat&amp;labelColor=30363d&amp;label=validate" height="20" alt="validate"></a>
<a href="https://github.com/martonpaulo/trickle-tabs/actions/workflows/deploy.yml"><img src="https://img.shields.io/github/actions/workflow/status/martonpaulo/trickle-tabs/deploy.yml?branch=main&amp;style=flat&amp;labelColor=30363d&amp;label=deploy" height="20" alt="deploy"></a>

</div>

<!-- header:end -->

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

**You can also choose tab groups that stay awake.** Their tabs load at once, also in the background,
and never sleep. Add the group `Claude` to keep the tabs of the Claude extension loaded while it works.

The toolbar icon shows how many tabs sleep.

A waiting or sleeping tab is a normal browser tab, discarded by the browser itself. If you remove
Trickle Tabs, your tabs keep working.

## Requirements

Brave 1.96 or later on macOS, Windows or Linux. Other browsers are not supported. The extension is tested in Brave on macOS and on Linux (Fedora 45 with GNOME). Windows should work, because it uses only cross-platform extension APIs, but nobody has checked it yet. [Open an issue](https://github.com/martonpaulo/trickle-tabs/issues/new/choose) to tell us how it went.

## Install

Open [Trickle Tabs in the Chrome Web Store](https://chromewebstore.google.com/detail/trickle-tabs/aphndoefahloioaaeamfjocojdpamnpg) in Brave, select **Add to Brave**, then
**Add extension**. Brave updates it by itself.

Without the store:

1. Download `trickle-tabs-<version>.zip` from the [latest release](https://github.com/martonpaulo/trickle-tabs/releases/latest) and extract it. Keep the extracted folder: Brave reads the extension from it.
2. Open `brave://extensions` and turn on **Developer mode**.
3. Select **Load unpacked** and choose the extracted folder.

To update a copy loaded this way, extract the newer zip over the same folder (or into a new one),
then select the reload button of Trickle Tabs in `brave://extensions`. Brave does not update it by
itself.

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
| Keep group *name* awake | Adds the current tab's group to the keep-awake list, or removes it. It shows after you add a first group in the settings. |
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
| Tab groups that stay awake | none; add a group by its name |
| Sites that stay awake | chat and mail sites; add or remove any site |

A group's name also fits longer names that begin with it, and ignores a mark before it: `Claude` keeps
**⌛Claude** and **Claude (MCP)** awake. A new group that starts with a name in the list stays awake until Brave
closes, also when it is renamed, as Claude does with the name of its session.

## Check that it works

Open 10 links with <kbd>Cmd</kbd>+click. The tabs show their titles and icons, and the computer
stays responsive. A tab whose page is not loaded yet loads when you open it.

## When something does not work

| Symptom | Fix |
| :--- | :--- |
| Background tabs still load at the same time | Open `brave://extensions` and check that Trickle Tabs is on and shows no error. |
| A tab shows no title for a while | It is waiting in the queue; with many tabs, the last ones wait about a minute. Open it to load it now. |
| A tab shows its address instead of its title | The page did not send a title within 6 seconds. Open the tab once; it keeps the title after that. |
| The extension disappeared after you moved the folder | Select **Load unpacked** again and choose the new folder, or add it from the Chrome Web Store. |

## Privacy

Trickle Tabs needs these permissions:

| Permission | Why |
| :--- | :--- |
| Read your browsing history | To see the address of each tab, to load a waiting tab later and to check the keep-awake sites. |
| Read and change data on all websites | To know that a page has text you typed and did not send, and keep its tab awake: it checks only whether the field is empty, and never keeps, copies or sends the text. Also to pause the other players of a site when you start one, and to put a moon before the title of a tab that goes to sleep. |
| Change the settings of websites | To read which sites you allowed to send notifications. It changes no setting. |
| Read and change your bookmarks | To save the tabs you check as bookmarks. It reads only the folder names, to let you choose one. |
| View and manage your tab groups | Optional: Brave asks only when you add the first group. To read the names of your groups and keep the ones you chose awake. It changes no group. |
| Block content on any page | While a waiting tab loads its title and icon, to block that tab's video, sound, fonts, frames and scripts. |

While a waiting tab loads its title and icon, Trickle Tabs blocks that tab's video, sound, fonts,
frames and scripts. Only when the page then has no title, it loads it once more with the site's own
scripts. This is why it asks for the permission to block content. It
blocks nothing in any other tab.

Trickle Tabs makes no network request of its own and sends nothing anywhere. It reads the address
of each tab only to load it later and to check the keep-awake sites, and the names of tab groups only
after you add one. It reads how much memory is free. It stores its on or off state and its settings, and, until Brave closes, the queue of waiting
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
