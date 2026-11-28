// Sites where people talk in calls. Trickle Tabs stays out of them: no content script runs there
// (the manifest's exclude_matches, checked by tests/unit/manifest.test.mjs), a call's sound is never
// paused, and a call tab never sleeps or loads as a preview. Unlike the stay-awake list, the owner
// cannot remove these: a call that breaks is broken for the people on it.
globalThis.CALL_SITES = Object.freeze([
  'meet.google.com',
  'zoom.us',
  'teams.microsoft.com',
  'teams.live.com',
  'discord.com',
]);
