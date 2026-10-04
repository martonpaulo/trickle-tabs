// Tells Trickle Tabs when a player in this page starts to play with sound, and pauses the players
// here when a player of the same site starts somewhere else. Trickle Tabs decides whether the
// setting is on and which pages are of the same site.
(() => {
  // A random name for this frame, so the frame where the new player plays keeps that player.
  const frame = crypto.randomUUID();
  let playing = null;
  // Players heard last time one of their events arrived, so a volume change reports only a player
  // that just became audible, not every step of the volume slider.
  const heard = new WeakSet();

  const isMedia = (element) => element instanceof HTMLMediaElement;
  // A muted player, such as a preview that starts when the pointer is over a thumbnail, pauses nothing.
  const audible = (media) => !media.paused && !media.muted && media.volume > 0;

  function changed(event) {
    const media = event.target;
    if (!isMedia(media)) return;
    const wasHeard = heard.has(media);
    if (!audible(media)) {
      heard.delete(media);
      return;
    }
    heard.add(media);
    // Every "playing" event counts, even for the same player: YouTube keeps one player for the
    // next video and after an ad, and changing its source stops it without a "pause" event.
    if (event.type === 'volumechange' && wasHeard) return;
    playing = media;
    report();
  }

  function report() {
    // After the extension is reloaded, this script stays in pages opened before, cut off from it.
    if (!chrome.runtime?.id) return;
    try {
      chrome.runtime.sendMessage({ type: globalThis.MESSAGES.playerStarted, frame }).catch(() => {});
    } catch {
      // The extension was reloaded while the message was being sent.
    }
  }

  // This script starts before the page, so it hears a video that starts on its own. Media events
  // do not bubble, so they are caught on their way down.
  addEventListener('playing', changed, true);
  // A player that played muted and is turned up counts as starting now.
  addEventListener('volumechange', changed, true);
  addEventListener('pause', changed, true);

  // A player already playing when the script arrives, as in a page open before the extension loaded.
  addEventListener('DOMContentLoaded', () => {
    const audibleNow = [...document.querySelectorAll('audio, video')].find(audible);
    if (!audibleNow || playing) return;
    heard.add(audibleNow);
    playing = audibleNow;
    report();
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type !== globalThis.MESSAGES.pauseMedia) return;
    for (const media of document.querySelectorAll('audio, video')) {
      if (message.frame === frame && media === playing) continue;
      if (audible(media)) media.pause();
    }
  });
})();
