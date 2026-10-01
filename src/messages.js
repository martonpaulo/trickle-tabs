// Message names shared by the popup, the content script and the service worker, defined once.
// It is a classic script so the content script can load it too; modules import it for its effect.
globalThis.MESSAGES = Object.freeze({
  sleepNow: 'sleep-now',
  sleepThisTab: 'sleep-this-tab',
  unsavedText: 'unsaved-text',
});
