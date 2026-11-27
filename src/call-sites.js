// Sites where people talk in calls. One player of the site never pauses another there, and a call's
// sound is never paused by Trickle Tabs. Unlike the stay-awake list, the owner cannot remove these:
// a paused call is silent for the people on it. It is a classic script so the content script can load it too.
globalThis.CALL_SITES = Object.freeze([
  'meet.google.com',
  'zoom.us',
  'teams.microsoft.com',
  'teams.live.com',
  'discord.com',
]);
