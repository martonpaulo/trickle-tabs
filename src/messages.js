// Message names shared by the popup, the content script and the service worker, defined once.
// It is a classic script so the content script can load it too; modules import it for its effect.
globalThis.MESSAGES = Object.freeze({
  keepPlaying: 'keep-playing',
  pauseMedia: 'pause-media',
  playerStarted: 'player-started',
  playsSound: 'plays-sound',
  sleepMark: 'sleep-mark',
  sleepNow: 'sleep-now',
  sleepThisTab: 'sleep-this-tab',
  unsavedText: 'unsaved-text',
});
