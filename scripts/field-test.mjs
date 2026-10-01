// Field test with real websites: opens many background tabs at once in a headless Brave with a
// temporary profile, without and then with the extension, and reports memory, CPU and, per site,
// whether the tab kept its title, icon and URL and loaded when opened. Needs a network connection.
// Usage: node scripts/field-test.mjs [both|with|without]; EXTENSION_DIR selects another extension folder.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserPath, launch } from '../tests/support/browser.mjs';

const SITES = [
  'https://en.wikipedia.org/wiki/Brave_(web_browser)',
  'https://github.com/brave/brave-browser',
  'https://www.youtube.com/watch?v=U596MwuT3vQ',
  'https://www.reddit.com/r/brave_browser/',
  'https://news.ycombinator.com/',
  'https://www.bbc.com/news',
  'https://www.nytimes.com/',
  'https://stackoverflow.com/questions',
  'https://developer.mozilla.org/en-US/docs/Web/JavaScript',
  'https://www.amazon.com/',
  'https://web.whatsapp.com/',
  'https://mail.google.com/',
  'https://app.slack.com/',
  'https://discord.com/app',
  'https://open.spotify.com/',
  'https://docs.google.com/document/',
  'https://x.com/',
  'https://www.figma.com/',
  'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
  'https://brave.com/',
];
const SETTLE_MS = 45000;
const extensionDir = process.env.EXTENSION_DIR ?? fileURLToPath(new URL('../src/', import.meta.url));
const mode = process.argv[2] ?? 'both';

// Sums memory (RSS) and CPU time of the browser process and every process it started.
// Helper processes (one per site) do not carry the profile path, so they are found by parent ID.
function usage(rootPid) {
  const out = execFileSync('ps', ['-axo', 'pid=,ppid=,rss=,time='], { encoding: 'utf8' });
  const rows = out.trim().split('\n').map((line) => {
    const [pid, ppid, rss, time] = line.trim().split(/\s+/);
    const seconds = time.split(':').map(Number).reduce((total, part) => total * 60 + part, 0);
    return { pid: Number(pid), ppid: Number(ppid), rssKb: Number(rss), seconds };
  });
  const tree = new Set([rootPid]);
  for (let grew = true; grew;) {
    grew = false;
    for (const row of rows) if (tree.has(row.ppid) && !tree.has(row.pid)) { tree.add(row.pid); grew = true; }
  }
  const mine = rows.filter((row) => tree.has(row.pid));
  return {
    rssMb: Math.round(mine.reduce((t, r) => t + r.rssKb, 0) / 1024),
    cpuSeconds: Math.round(mine.reduce((t, r) => t + r.seconds, 0) * 10) / 10,
    processes: mine.length,
  };
}

async function run(withExtension) {
  const browser = await launch({ extensionDir: withExtension ? extensionDir : null, startUrl: 'about:blank', port: 9340 });
  await sleep(2500);
  const before = usage(browser.pid);
  const started = Date.now();
  for (const url of SITES) await browser.send('Target.createTarget', { url, background: true });
  let peak = 0;
  let peakProcesses = 0;
  let cpuAtSettle = 0;
  while (Date.now() - started < SETTLE_MS) {
    const now = usage(browser.pid);
    peak = Math.max(peak, now.rssMb);
    peakProcesses = Math.max(peakProcesses, now.processes);
    await sleep(500);
  }
  const after = usage(browser.pid);
  let sites = [];
  let readyAfterSeconds = null;
  if (withExtension) {
    const worker = await browser.attach((t) => t.type === 'service_worker' && t.url.startsWith('chrome-extension://'));
    const query = 'chrome.tabs.query({}).then((ts) => ts.sort((a, b) => a.index - b.index).map((t) => ({ id: t.id, index: t.index, url: t.url, title: t.title, icon: Boolean(t.favIconUrl), discarded: t.discarded })))';
    // Wait until every background tab is discarded again, up to 3 minutes after opening.
    while (Date.now() - started < 180000) {
      const background = (await browser.evaluate(worker, query)).filter((t) => t.index > 0);
      if (background.length === SITES.length && background.every((t) => t.discarded)) {
        readyAfterSeconds = Math.round((Date.now() - started) / 1000);
        break;
      }
      await sleep(1000);
    }
    const snapshot = (await browser.evaluate(worker, query)).filter((t) => t.index > 0);
    for (const [i, site] of SITES.entries()) {
      const tab = snapshot[i];
      let loaded = false;
      if (tab) {
        // Tab IDs change when a tab is discarded, so find the tab again by its position.
        const current = (await browser.evaluate(worker, query)).find((t) => t.index === tab.index);
        await browser.evaluate(worker, `chrome.tabs.update(${current.id}, { active: true }).then(() => true)`);
        for (let k = 0; k < 60 && !loaded; k++) {
          await sleep(250);
          loaded = await browser.evaluate(worker, `chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => !t.discarded && t.status === 'complete')`);
        }
      }
      sites.push({ site, title: tab?.title ?? '', icon: tab?.icon ?? false, discarded: tab?.discarded ?? false, url: tab?.url ?? '', loaded });
    }
  }
  await browser.close();
  return { peakMb: peak, peakProcesses, settledMb: after.rssMb, cpuSeconds: Math.round((after.cpuSeconds - before.cpuSeconds) * 10) / 10, readyAfterSeconds, sites };
}

if (!browserPath) throw new Error('No Chromium browser found; set BROWSER_PATH.');
const without = mode === 'with' ? null : await run(false);
if (without) console.error(JSON.stringify({ without: { ...without, sites: undefined } }));
const withExt = mode === 'without' ? null : await run(true);
console.log(JSON.stringify({ without, withExt }, null, 2));
