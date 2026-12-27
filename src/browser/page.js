// The browser edge of the content scripts (#41). Content scripts are classic scripts and cannot
// import a module, so the manifest loads this one first and it gives them the few browser calls
// they make, as globalThis.MESSAGES gives them the message names.
globalThis.PAGE_BROWSER = Object.freeze({
  // After the extension is reloaded, a script stays in pages opened before, cut off from it.
  connected: () => Boolean(chrome.runtime?.id),
  send: (message) => chrome.runtime.sendMessage(message),
  onMessage: (listener) => chrome.runtime.onMessage.addListener(listener),
});
