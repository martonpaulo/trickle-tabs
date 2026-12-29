# Changelog

Every release is a GitHub Release with `trickle-tabs-<version>.zip`. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Tab groups that stay awake: add a group by its name in **Settings**, **Always awake**, such as `Claude`
  for the tabs of the Claude extension. Its tabs load at once and never sleep. Brave asks for a
  new permission, to see your tab groups, only when you add the first one
  ([#42](https://github.com/martonpaulo/trickle-tabs/issues/42)).

## [0.3.1] - 2026-12-22

### Changed

- Brave on Linux is tested too, on Fedora 45 with GNOME
  ([#35](https://github.com/martonpaulo/trickle-tabs/issues/35)).

### Fixed

- A background tab whose site answers slowly, or a busy computer, no longer turns into a blank tab
  that lost its address: the tab keeps loading its preview until the page arrives, so it still
  opens its page and stays in the copied and bookmarked lists
  ([#30](https://github.com/martonpaulo/trickle-tabs/issues/30)).
- "Save tabs as bookmarks" shows the address of a tab that is still loading
  ([#36](https://github.com/martonpaulo/trickle-tabs/issues/36)).

## [0.3.0] - 2026-12-05

### Added

- "Report a bug", in the About section of the settings, opens a bug form already filled in with
  the extension's version and your browser.

### Fixed

- A player you started no longer pauses itself when it resumes after a stall while another tab
  of the same site has just stopped playing.
- A background tab no longer loads its page a second time when its title arrived before its
  preview started ([#29](https://github.com/martonpaulo/trickle-tabs/issues/29)).

## [0.2.0] - 2026-11-29

First release on GitHub Releases, after the repository became public.

### Added

- One player at a time on each site: when you start a player with sound, the other players of the
  same site pause. A setting turns it off, and "Keep this tab playing" exempts one tab.
- A crescent moon before the title of a tab Trickle Tabs put to sleep.
- Popup tools for the tabs of a window: copy them as a Markdown list, find and close duplicate
  tabs, and save the tabs you check as bookmarks.
- A redesigned popup and settings page, with a side navigation and an About section.
- A second click before putting the current tab to sleep.
- A privacy policy page, <https://trickletabs.martonpaulo.com/privacy/>.
- `make package`, which builds `dist/trickle-tabs-<version>.zip`.

### Changed

- Memory counts as low below 10% free, not 20%.
- The extension is documented for Brave on macOS, Windows and Linux. Only macOS is tested.

### Fixed

- A tab stays awake while its video plays through a quiet passage.
- Trickle Tabs stays out of call pages on Meet, Zoom, Teams and Discord, and never pauses their sound.
- The popup refreshes its memory row while it stays open.

## [0.1.0] - 2026-10-01

### Added

- Background tabs wait in a queue and load only their title and icon, two at a time.
- Tabs you stop using go to sleep, sooner when the computer is low on memory.
- Pinned tabs, tabs playing sound, tabs with unsent text, notifying sites, and chat and mail sites
  stay awake.

[0.3.1]: https://github.com/martonpaulo/trickle-tabs/releases/tag/v0.3.1
[0.3.0]: https://github.com/martonpaulo/trickle-tabs/releases/tag/v0.3.0
[0.2.0]: https://github.com/martonpaulo/trickle-tabs/releases/tag/v0.2.0
[0.1.0]: https://github.com/martonpaulo/trickle-tabs/releases/tag/v0.1.0
