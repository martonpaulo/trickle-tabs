# Security policy

## Supported versions

Only the latest release receives fixes. See [`CHANGELOG.md`](CHANGELOG.md).

## Report a vulnerability

Report it privately, not in a public issue:

1. Open <https://github.com/martonpaulo/trickle-tabs/security/advisories/new>.
2. Describe what you found, the steps to reproduce it and the Brave version and system you used.

You get a first answer within 7 days. A confirmed problem is fixed in a new release, and the
advisory is published with credit to you, unless you prefer to stay anonymous.

## What counts

Trickle Tabs reads the address of every tab and runs a small script in web pages, so these matter
most:

- the extension sends data to any server, or reads page text it does not need;
- a web page can make the extension do something the page could not do alone;
- a release package differs from the source in the repository.
