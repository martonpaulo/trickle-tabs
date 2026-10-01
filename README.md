<div align="center">

# Trickle Tabs

Keeps Brave fast when you open many tabs: background tabs show their title and icon, but load only when you open them.

[![License](https://img.shields.io/badge/license-MIT-0a66c8?style=flat&labelColor=30363d)](LICENSE)

[![Validate](https://github.com/martonpaulo/trickle-tabs/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/martonpaulo/trickle-tabs/actions/workflows/validate.yml)
[![Brave and Chromium](https://img.shields.io/badge/Brave%20%7C%20Chromium-Manifest%20V3-0a66c8?style=flat&labelColor=30363d)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)

</div>

## Why Trickle Tabs

When you open many links at once, every background tab loads at the same time, and a slow computer
freezes. **Trickle Tabs lets each background tab load only until its title and icon appear, two
tabs at a time, and then makes it wait.** The page loads for real when you open the tab.

A waiting tab is a normal browser tab, discarded by the browser itself. If you remove Trickle Tabs,
your tabs keep working.

## Requirements

Brave, or another Chromium browser, on a desktop computer.

## Install

1. Download this repository, or clone it with `git clone https://github.com/martonpaulo/trickle-tabs`.
2. Open `brave://extensions` and turn on **Developer mode**.
3. Select **Load unpacked** and choose the `src` folder of the repository.

## Use it

Open links in the background as usual: <kbd>Cmd</kbd>+click, a middle click, or **Open all
bookmarks**. The tabs appear with their title and icon. Open a tab to load its page.

Select the Trickle Tabs icon in the toolbar to turn it off. The icon shows **off**. Select it again
to turn it on. The browser turns it on again when it restarts.

## Check that it works

Open 10 links with <kbd>Cmd</kbd>+click. The tabs show their titles and icons, and the computer
stays responsive. A tab whose page is not loaded yet loads when you open it.

## When something does not work

| Symptom | Fix |
| :--- | :--- |
| Background tabs still load at the same time | Open `brave://extensions` and check that Trickle Tabs is on and shows no error. |
| A tab shows its address instead of its title | The page did not send a title within 6 seconds. Open the tab once; it keeps the title after that. |
| The extension disappeared after you moved the folder | Select **Load unpacked** again and choose the new `src` folder. |

## Privacy

Trickle Tabs makes no network request of its own and sends nothing anywhere. It reads the address
of each new tab only to load the tab again later, and it stores only its on or off state, in memory.

## Limitations

- Tabs that Brave restores at startup still load at the same time.
- Tabs that you opened and stopped using are not paused yet. Brave's Memory Saver does this.
- Firefox and Safari are not supported.

## Uninstall

Open `brave://extensions` and select **Remove** under Trickle Tabs. Your tabs stay as they are.

## For developers

Commands and the browser test are in [`CONTRIBUTING.md`](CONTRIBUTING.md). The product definition is
in [`docs/product.md`](docs/product.md).

## License

[MIT](LICENSE) © 2026 Marton Paulo.
