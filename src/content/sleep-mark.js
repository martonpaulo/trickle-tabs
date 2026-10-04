// Puts a mark before the page title just before Trickle Tabs puts the tab to sleep, so the tab
// strip shows which tabs it put to sleep. The page sets its own title again when it loads.
(() => {
  let original = null;

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (message?.type !== globalThis.MESSAGES.sleepMark) return;
    if (message.mark) {
      original ??= document.title;
      document.title = message.mark + original;
    } else if (original !== null) {
      // The tab could not sleep, so it keeps its own title.
      document.title = original;
      original = null;
    }
    reply({});
  });
})();
