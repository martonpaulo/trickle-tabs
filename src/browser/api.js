// The browser edge of the extension pages and the service worker: the only module they take the
// browser's API from (#41). Every file outside src/browser/ imports these names instead of calling
// the global `chrome`, so the rules and the pages can run with another edge, and
// tests/unit/browser-edge.test.mjs fails on a browser call anywhere else.
export const {
  action, alarms, bookmarks, contentSettings, declarativeNetRequest, runtime, storage, system, tabs,
} = chrome;
