// Names shared by the popup, the content script, the service worker and manifest.json, defined once.
// It is a classic script so the content script can load it too; modules import it for its effect.
globalThis.MESSAGES = Object.freeze({
  sleepNow: 'sleep-now',
  sleepThisTab: 'sleep-this-tab',
  unsavedText: 'unsaved-text',
});

// Keyboard command names; manifest.json declares the same names under "commands".
globalThis.COMMANDS = Object.freeze({
  sleepThisTab: 'sleep-this-tab',
});
