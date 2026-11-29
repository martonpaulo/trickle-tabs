// Tells Trickle Tabs when a player in this page starts to play with sound, and pauses the players
// here when the person starts a player of the same site somewhere else. A player that starts on its
// own pauses itself when another player of the site already plays. Trickle Tabs decides whether the
// setting is on and which pages are of the same site. It never runs in a call page: the manifest
// leaves call sites out.
(() => {
  // A random name for this frame, so the frame where the new player plays keeps that player.
  const frame = crypto.randomUUID();
  let playing = null;
  // Players heard last time one of their events arrived, so a volume change reports only a player
  // that just became audible, not every step of the volume slider.
  const heard = new WeakSet();
  // Players the person started that have played on since: a stall that resumes ("waiting", then
  // "playing" again) comes after the click has expired, and is still the person's start. A pause
  // or a new source ("emptied", as YouTube's next video) ends it.
  const startedByPerson = new WeakSet();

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
    started(media);
  }

  // A click or a key press in the last seconds means the person started the player; otherwise it
  // started on its own, as a video that plays when the page opens or the next video in a list.
  function started(media) {
    const byUser = (navigator.userActivation?.isActive ?? true) || startedByPerson.has(media);
    if (byUser) startedByPerson.add(media);
    else startedByPerson.delete(media);
    if (!byUser && [...document.querySelectorAll('audio, video')].some((other) => other !== media && audible(other))) {
      media.pause();
      return;
    }
    playing = media;
    report(media, byUser);
  }

  async function report(media, byUser) {
    // After the extension is reloaded, this script stays in pages opened before, cut off from it.
    if (!chrome.runtime?.id) return;
    try {
      const answer = await chrome.runtime.sendMessage({ type: globalThis.MESSAGES.playerStarted, frame, byUser });
      if (answer?.pauseSelf && audible(media)) media.pause();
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
  const forget = (event) => startedByPerson.delete(event.target);
  addEventListener('pause', forget, true);
  addEventListener('emptied', forget, true);

  // A player already playing when the script arrives, as in a page open before the extension loaded.
  addEventListener('DOMContentLoaded', () => {
    const audibleNow = [...document.querySelectorAll('audio, video')].find(audible);
    if (!audibleNow || playing) return;
    heard.add(audibleNow);
    started(audibleNow);
  });

  // Trickle Tabs asks before a tab sleeps, because the browser hears nothing during a quiet passage.
  // Only a frame with a player playing with sound answers, so a playing frame answers for its tab.
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type !== globalThis.MESSAGES.playsSound) return;
    const media = [...document.querySelectorAll('audio, video')];
    if (playing) media.push(playing);
    if (media.some(audible)) reply({ playing: true });
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message?.type !== globalThis.MESSAGES.pauseMedia) return;
    for (const media of document.querySelectorAll('audio, video')) {
      if (message.frame === frame && media === playing) continue;
      if (audible(media)) media.pause();
    }
  });
})();
