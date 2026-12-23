// The home page's demonstration (#39, #40): a browser window whose seven tabs load their
// page only when the visitor opens one. The first state is written in the page, so the demonstration reads with scripts off; this
// script only runs it. The rules are the product's own (docs/product.md, What it does).
(function () {
  "use strict";

  /**
   * At most this many tabs stay awake; one more puts the least recently used to sleep. The extension
   * starts at 8 and its settings change it; seven tabs need a smaller limit to show the rule (#40).
   */
  var AWAKE_LIMIT = 4;
  /** Tabs that load their title and icon at the same time. */
  var LOAD_AT_ONCE = 2;
  /** The time each pair of waiting tabs takes to show its title and icon, in the demonstration. */
  var STEP_MS = 420;

  var AWAKE = "awake";
  var ASLEEP = "asleep";
  var WAITING = "waiting";

  /** The state of the first screen: one tab open and awake, every other one asleep. */
  function start(count, current) {
    var tabs = [];
    for (var i = 0; i < count; i += 1) tabs.push(i === current ? AWAKE : ASLEEP);
    return { tabs: tabs, current: current, recent: [current] };
  }

  /** The visitor opens a tab: it loads, and the tab used least recently sleeps past the limit. */
  function open(state, index) {
    var tabs = state.tabs.slice();
    var recent = state.recent.filter(function (i) { return i !== index; }).concat(index);
    tabs[index] = AWAKE;
    while (recent.length > AWAKE_LIMIT) tabs[recent.shift()] = ASLEEP;
    return { tabs: tabs, current: index, recent: recent };
  }

  /** The links open again in the background: every tab but the current one waits in the queue. */
  function reopen(state) {
    var tabs = state.tabs.map(function (_, i) { return i === state.current ? AWAKE : WAITING; });
    return { tabs: tabs, current: state.current, recent: [state.current] };
  }

  /** The next tabs of the queue show their title and icon, and sleep; an empty list when none waits. */
  function nextInQueue(state) {
    var queue = [];
    state.tabs.forEach(function (tab, i) { if (tab === WAITING) queue.push(i); });
    return queue.slice(0, LOAD_AT_ONCE);
  }

  function settle(state, indexes) {
    var tabs = state.tabs.slice();
    indexes.forEach(function (i) { if (tabs[i] === WAITING) tabs[i] = ASLEEP; });
    return { tabs: tabs, current: state.current, recent: state.recent };
  }

  function count(state, kind) {
    return state.tabs.filter(function (tab) { return tab === kind; }).length;
  }

  /** The counter's words, such as «1 page loaded, 6 asleep». */
  function summary(state) {
    var loaded = count(state, AWAKE);
    return loaded + (loaded === 1 ? " page" : " pages") + " loaded, " + count(state, ASLEEP) + " asleep";
  }

  var demo = { AWAKE_LIMIT: AWAKE_LIMIT, LOAD_AT_ONCE: LOAD_AT_ONCE, start: start, open: open, reopen: reopen,
    nextInQueue: nextInQueue, settle: settle, summary: summary };
  globalThis.TrickleDemo = demo;

  if (typeof document === "undefined") return;
  var row = document.getElementById("demo-tabs");
  var counter = document.getElementById("demo-count");
  var again = document.getElementById("demo-again");
  var page = document.getElementById("demo-page");
  var address = document.getElementById("demo-address");
  if (!row || !counter || !again || !page || !address) return;

  var buttons = Array.prototype.slice.call(row.querySelectorAll(".demo-tab"));
  var names = buttons.map(function (button) { return button.querySelector("span").textContent; });
  var first = buttons.findIndex(function (button) { return button.classList.contains("is-current"); });
  var state = start(buttons.length, first < 0 ? 0 : first);
  var run = 0;
  var stillness = window.matchMedia("(prefers-reduced-motion: reduce)");

  function draw() {
    buttons.forEach(function (button, i) {
      var tab = state.tabs[i];
      button.classList.toggle("is-awake", tab === AWAKE);
      button.classList.toggle("is-waiting", tab === WAITING);
      button.classList.toggle("is-current", i === state.current);
      button.setAttribute("aria-label", names[i] + ", " + tab);
      if (i === state.current) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    });
    var words = summary(state);
    if (counter.textContent !== words) counter.textContent = words;
    var name = names[state.current];
    page.style.setProperty("--tab", buttons[state.current].style.getPropertyValue("--tab"));
    page.querySelector(".demo-picture").textContent = name.charAt(0);
    page.querySelector(".demo-title").textContent = name;
    address.textContent = name.toLowerCase() + ".example";
  }

  row.addEventListener("click", function (event) {
    var button = event.target.closest(".demo-tab");
    if (!button) return;
    state = open(state, buttons.indexOf(button));
    draw();
  });

  again.addEventListener("click", function () {
    var id = (run += 1);
    state = reopen(state);
    // With reduced motion the queue ends at once: nothing changes on the screen by itself.
    if (stillness.matches) {
      for (var next = nextInQueue(state); next.length; next = nextInQueue(state)) state = settle(state, next);
      draw();
      return;
    }
    draw();
    (function step() {
      setTimeout(function () {
        if (id !== run) return;
        var next = nextInQueue(state);
        if (!next.length) return;
        state = settle(state, next);
        draw();
        step();
      }, STEP_MS);
    })();
  });
})();
