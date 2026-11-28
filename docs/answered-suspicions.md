# Answered suspicions

A suspected defect that was measured and found not to be one gets one row here. A row's condition
reopens it; its status then becomes «reopened» with the issue link.

| Date | Suspicion | Measurement | Why it is not a defect | Reopens when |
| :--- | :--- | :--- | :--- | :--- |
| 2026-11-29 | The popup takes a long time to open after a click on the toolbar icon ([#22](https://github.com/martonpaulo/trickle-tabs/issues/22)). | Idle Mac (1-minute load 4.9), headless Brave with a temporary profile, 31 tabs open, `popup.html` opened as a page ten times: first contentful paint 24 to 56 ms (median 38 ms), DOMContentLoaded 24 to 34 ms. Cloud container, 40 tabs: first paint 44 to 76 ms. | The extension's own work, from page load to first paint, is under 60 ms on the Mac and in the cloud. A delay of seconds is the machine under load or Brave's popup host, not this extension. The toolbar popup itself was not timed: that needs the owner's Brave window. | A first paint over 150 ms in the same setup, or a slow popup on an idle Mac with the extension off. |
