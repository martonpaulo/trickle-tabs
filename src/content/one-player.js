// Tells Trickle Tabs when a player in this page starts to play with sound, and pauses the players
// here when a player of the same site starts somewhere else. Trickle Tabs decides whether the
// setting is on and which pages are of the same site.
(() => {
  // A random name for this frame, so the frame where the new player plays keeps that player.
  const frame = crypto.randomUUID();
  let playing = null;

  const isMedia = (element) => element instanceof HTMLMediaElement;
  // A muted player, such as a preview that starts when the pointer is over a thumbnail, pauses nothing.
  const audible = (media) => !media.paused && !media.muted && media.volume > 0;

  function started(event) {
    const media = event.target;
    if (!isMedia(media) || !audible(media) || media === playing) return;
    playing = media;
    chrome.runtime.sendMessage({ type: globalThis.MESSAGES.playerStarted, frame }).catch(() => {});
  }

  // Media events do not bubble, so they are caught on their way down.
  addEventListener('playing', started, true);
  // A player that played muted and is turned up counts as starting now.
  addEventListener('volumechange', started, true);
  addEventListener('pause', (event) => {
    if (event.target === playing) playing = null;
  }, true);

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type !== globalThis.MESSAGES.pauseMedia) return;
    for (const media of document.querySelectorAll('audio, video')) {
      if (message.frame === frame && media === playing) continue;
      if (audible(media)) media.pause();
    }
  });
})();
