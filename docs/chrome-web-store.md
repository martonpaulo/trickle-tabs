# Chrome Web Store submission

Everything the owner needs to publish Trickle Tabs on the Chrome Web Store
([#36](https://github.com/martonpaulo/trickle-tabs/issues/36)). The owner submitted 0.3.1 on 2026-12-23,
and the listing is public: <https://chromewebstore.google.com/detail/trickle-tabs/aphndoefahloioaaeamfjocojdpamnpg>. Only the
owner registers, pays, uploads and submits. The store's rules were read on 2026-12-22.

## Contents

- [Before you start](#before-you-start)
- [Your steps](#your-steps)
- [Store listing texts](#store-listing-texts)
- [Privacy answers](#privacy-answers)
- [Test instructions](#test-instructions)
- [What the store states](#what-the-store-states)
- [Review risks](#review-risks)
- [Images](#images)
- [When the listing is public](#when-the-listing-is-public)

## Before you start

- **The package.** Upload
  [`trickle-tabs-0.3.1.zip`](https://github.com/martonpaulo/trickle-tabs/releases/tag/v0.3.1), the
  release of 2026-12-22. Each later upload needs a higher `version` than the one before.
- **The account.** Its email address cannot be changed later. The store shows the contact address, not
  the address that signs in. Write the sign-in address in no file, issue or commit. The contact address
  is not in this file either, because the repository's check refuses email addresses.

## Your steps

Each step takes less than two minutes.

1. Turn on [2-Step Verification](https://myaccount.google.com/signinoptions/twosv) for the Google account you will use, if it is off.
2. Open the [developer dashboard](https://chrome.google.com/webstore/devconsole) with that account and accept the agreement.
3. Pay the registration fee. The page shows the amount before you pay.
4. In **Account**, type the publisher name: `Marton Paulo`.
5. In **Account**, add the public contact email you chose for the store on 2026-12-22 and select **Verify email**.
6. Open the message that arrives there and select its link.
7. In **Account**, choose trader or non-trader. Read [what each one makes public](#what-the-store-states) first.
8. Download the zip of the release, select **Add new item** and upload it.
9. In **Store listing**, paste the [description](#description), and choose the category **Tools** and the language **English**.
10. In **Store listing**, add the icon and the [images](#images).
11. In **Store listing**, paste the [links](#links).
12. In **Privacy**, paste the [single purpose](#single-purpose) and the [permission texts](#permissions).
13. In **Privacy**, give the [data answers](#data-use) and paste the privacy policy address.
14. In **Distribution**, choose **Free**, **Public** and **All regions**.
15. In **Test instructions**, paste the [text for the reviewer](#test-instructions).
16. Select **Submit for review**. Clear the option to publish automatically if you want to choose the day; you then have 30 days.

## Store listing texts

### Name and summary

The store takes both from `src/manifest.json`. There is nothing to paste.

```text
Trickle Tabs
```

```text
Background tabs wait to load, and tabs you stop using go to sleep, so Brave stays fast.
```

### Description

```text
Trickle Tabs keeps Brave fast when you open many tabs. New background tabs show their title and icon, and load only when you open them. Tabs you stop using go to sleep and load again when you come back.

It is made for Brave and tested in Brave on macOS and Linux. Other browsers are not supported.

WHAT IT DOES
- Background tabs wait in a queue. Two at a time, they load only until their title and icon appear.
- A tab you did not look at for 10 minutes goes to sleep, or for 3 minutes when memory is low. You can change both times.
- Tabs that play sound, pinned tabs, tabs with text you did not send, and the sites you choose stay awake.
- Tab groups you choose by name load at once and stay awake, such as the group of an assistant that works in your tabs.
- When you start a video or a song, the other players of the same site pause. You can turn this off.
- From its menu you can copy the tabs of a window as a Markdown list, close duplicate tabs, and save tabs as bookmarks.

A sleeping tab is a normal browser tab. If you remove Trickle Tabs, your tabs keep working.

YOUR DATA
Everything stays on your computer. Trickle Tabs has no account, no analytics and no server, and it makes no network request of its own.
To work, it uses:
- the address and title of your tabs, to load a waiting tab later and to know which sites stay awake;
- whether a text field in a page is empty, so that a tab with unsent text does not sleep. The text is never kept, copied or sent;
- whether a page plays sound, so that one player of a site plays at a time;
- the names of your tab groups, only after you add a group to the list of groups that stay awake;
- your list of bookmark folders, only when you choose to save tabs as bookmarks.

GOOD TO KNOW
A waiting tab loads its page twice: once for the title and icon, and once when you open it. Open a single-use link, such as a password reset, in the current tab.

Trickle Tabs is free and open source, under the MIT license.
```

### Links

| Field | Value |
| :--- | :--- |
| Homepage URL | `https://trickletabs.martonpaulo.com/` |
| Support URL | `https://github.com/martonpaulo/trickle-tabs/issues/new/choose` |
| Official URL | Leave it empty. It needs the site verified in Google Search Console. |
| Mature content | No |

## Privacy answers

### Single purpose

```text
Tab management: Trickle Tabs reduces the memory and processor use of open tabs. New background tabs wait before they load, and unused tabs go to sleep. Its tools (copy, find duplicates, save as bookmarks, one player at a time) act only on the open tabs.
```

### Permissions

The dashboard shows one field for each permission of `src/manifest.json`, and one for the sites that
the content scripts match.

`alarms`

```text
A check runs once a minute to put unused tabs to sleep and to finish work that was left when the browser stopped the service worker.
```

`bookmarks`

```text
Used only when the person selects "Save tabs as bookmarks": it lists the bookmark folders so that the person can choose one, and creates a bookmark for each tab the person checked. It changes and deletes no existing bookmark.
```

`contentSettings`

```text
Reads whether a site is allowed to send notifications, because such a site is usually a chat or mail client whose tab must stay awake. It only calls contentSettings.notifications.get and changes no setting.
```

`declarativeNetRequest`

```text
While a waiting background tab loads only for its title and icon, session rules block that tab's media, fonts, frames, plugins, WebSockets, pings and scripts, so that it costs little. The rules are limited to the IDs of those tabs and are removed when the title and icon arrive. No other tab is affected.
```

`storage`

```text
Keeps the on or off state, the settings, the list of sites that stay awake and the number of tabs put to sleep today in local storage. The queue of waiting tabs is in session storage until the browser closes. Nothing is synced.
```

`system.memory`

```text
Reads how much memory is free, to put unused tabs to sleep sooner when memory is low and to show the number in the popup.
```

`tabs`

```text
Reads the address and title of tabs, to load a waiting tab later, to know which sites stay awake, and for the tools that copy, compare and bookmark the open tabs. The addresses stay on the computer.
```

`tabGroups` (optional)

```text
Requested only when the person adds a tab group to the list of groups that stay awake. It reads the names of the open tab groups, to know which tabs must stay loaded. It changes no group. The names stay on the computer.
```

Host permission (the content scripts match `http://*/*` and `https://*/*`)

```text
Any page can be in a tab that may sleep, so the content scripts run on all sites except known call sites. They do three things: report yes or no for "this page holds text that was typed and not sent", so that the tab does not sleep and lose it; report that a player with sound started and pause the other players of the same site; and put a moon before the title of a tab before it sleeps. They never keep, copy or send page content.
```

Remote code: choose **No, I am not using remote code**. Every script is in the package.

### Data use

The store wants a disclosure also when the data never leaves the computer
([user data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), question 3).
These answers follow that rule:

| Data type | Answer | Why |
| :--- | :--- | :--- |
| Web history | **Yes** | It reads the address and title of open tabs. |
| Website content | **Yes** | It looks at whether a text field is empty and at whether a player plays. |
| Personally identifiable information, health, financial, authentication, personal communications, location, user activity | No | The code reads none of them and records no click or key. |

Check the three statements. All are true: the data is not sold or given to third parties, not used
for anything outside the single purpose, and not used for credit or loans.

Privacy policy address:

```text
https://trickletabs.martonpaulo.com/privacy/
```

## Test instructions

```text
No account is needed. The extension is made for Brave (Chromium); the browser name appears in some texts.
1. Open any page with many links. Open 10 links in the background with Ctrl+click or Cmd+click.
2. The new tabs show their title and icon, two at a time, and stay unloaded. Open one: it loads.
3. Select the toolbar icon. Select "Put other tabs to sleep": the number of sleeping tabs goes up.
4. In the same menu, try "Copy tabs as Markdown", "Close duplicate tabs" and "Save tabs as bookmarks".
5. Type in a text field of a page, open another tab, and select "Put other tabs to sleep": the tab with the text stays awake.
6. Put a tab in a tab group and name the group Work. Select the toolbar icon, then Settings, Always awake, Add group. Type Work and select Add: the browser asks for the optional permission to view tab groups. Select Allow.
7. Open another tab and select "Put other tabs to sleep": the tab in the group Work stays awake.
```

## What the store states

| Subject | What it says | Source |
| :--- | :--- | :--- |
| Fee | One payment at registration, before anything can be published. Google sets the amount and these pages do not give it; news reports say 5 US dollars. | [Register](https://developer.chrome.com/docs/webstore/register), [agreement](https://developer.chrome.com/docs/webstore/program-policies/terms) |
| Countries | Developers can register from a list of countries, and Spain is in it. | [Register](https://developer.chrome.com/docs/webstore/register) |
| 2-Step Verification | Required before an extension is published or updated. | [2-Step Verification](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification) |
| Trader or non-trader | Every developer must declare it, and Google does not decide for you. A trader acts for a trade, business, craft or profession. | [Trader FAQ](https://developer.chrome.com/docs/webstore/program-policies/trader-verification-faq) |
| Public for a trader | Legal name, address and phone number, at the bottom of the listing. | [Trader FAQ](https://developer.chrome.com/docs/webstore/program-policies/trader-verification-faq) |
| Public for a non-trader | The publisher name and the contact email. The listing also says that consumer rights do not apply. An address is required only for items that sell something. | [Set up the account](https://developer.chrome.com/docs/webstore/set-up-account), [trader disclosure](https://developer.chrome.com/docs/webstore/program-policies/trader-disclosure) |
| Review time | A few days for most, up to a few weeks. After three weeks, write to support. | [Review process](https://developer.chrome.com/docs/webstore/review-process) |

Trickle Tabs is free, with no advertising and no sale, which fits the store's description of a
non-trader. It is a legal statement, so it is the owner's to make.

## Review risks

1. **All sites and `tabs`.** Google names broad site access and the `tabs` permission as reasons for a
   longer review, and new developers and new extensions too. The texts above say why each is needed.
   Every permission in the manifest is used by the code.
2. **Consent.** Google's pages disagree. The
   [user data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
   (question 10) wants a disclosure and a consent inside the product. The
   [troubleshooting page](https://developer.chrome.com/docs/webstore/troubleshooting) (Purple Nickel)
   says that a prominent disclosure in the listing is sufficient. The description has that disclosure,
   and the extension has no consent page. If the review refuses for this, a first-run page is the fix.
3. **Single purpose.** One player at a time and saving bookmarks could look like other purposes. The
   store accepts "tab management" as one purpose, and the text ties each tool to the open tabs.
4. **Made for Brave.** The reviewer probably uses Chrome, and the interface says "Brave". On 2026-12-22
   the browser tests ran in Chrome for Testing 153. Two of 52 failed: one showed no address for a tab
   still loading, which is fixed, and one passed when it ran again. Chrome is still not supported.

## Images

`node scripts/store-images.mjs` makes them again from the real popup and settings, with invented
sites. Run it when the interface changes. The sizes are those of
[Supplying images](https://developer.chrome.com/docs/webstore/images).

| Field | File | Size |
| :--- | :--- | :--- |
| Store icon | `src/icons/icon-128.png` | 128x128 |
| Screenshots, in this order | `design/chrome-web-store/screenshot-1-popup.png` to `screenshot-5-always-awake.png` | 1280x800 |
| Small promo tile | `design/chrome-web-store/tile-440x280.png` | 440x280 |
| Marquee promo tile | `design/chrome-web-store/tile-1400x560.png` | 1400x560 |

## When the listing is public

The place of the store button on the website is the home page's main piece, the
`Download for Brave` button that `site-source/site.json` draws today from `product.downloadUrl`
([#39](https://github.com/martonpaulo/trickle-tabs/issues/39)).

The store page is public. The install section's note and steps, the help page and the README now
lead with the store and keep the direct download as the second way. The official "Available in the
Chrome Web Store" button takes the main piece's place, unchanged, once the shared site library draws a
store button ([martonpaulo/workbench#3127](https://github.com/martonpaulo/workbench/issues/3127)); until
then the main piece stays the direct download. `product.json` records the listing as `published`, the
README header shows the store's badge, the social card names the store, and the daily deploy adds its
number of users (`scripts/store_counts.py`) to the one download total.
