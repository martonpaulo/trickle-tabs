// Starts a headless Chromium browser with the extension loaded and a separate temporary profile,
// and drives it through the Chrome DevTools Protocol. The user's own browser profile is never used.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { testBrowser } from './test-browser.mjs';

const CANDIDATES = [
  process.env.BROWSER_PATH,
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/brave-browser',
].filter(Boolean);

export const browserPath = CANDIDATES.find((path) => existsSync(path));

export async function launch({ extensionDir, startUrl, port = 9333, extraArgs = [], profile: reuseProfile, exitLimitMs = 5000 }) {
  const profile = reuseProfile ?? mkdtempSync(join(tmpdir(), 'trickle-tabs-profile-'));
  // Through Workbench's launcher where it is installed: its start limit covers the wait for a free place.
  const { executablePath, args, timeout: startLimitMs = 10_000 } = testBrowser(browserPath);
  const child = spawn(executablePath, [
    ...args,
    '--headless=new',
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${port}`,
    '--no-first-run',
    '--no-default-browser-check',
    ...(extensionDir ? [
      `--load-extension=${extensionDir}`,
      // A Linux package can add its own extension to every new profile, as Fedora's GNOME Shell integration
      // does seconds after the start, and a test would attach to that one's service worker (#35).
      `--disable-extensions-except=${extensionDir}`,
      // Chromium 137+ ignores both switches unless these features are disabled.
      '--disable-features=DisableLoadExtensionCommandLineSwitch,DisableDisableExtensionsExceptCommandLineSwitch',
      // Chromium starts its own component extensions (such as Gemini in Chrome) with service workers
      // a test would attach to first; Brave has none, so this changes nothing there (#20).
      '--disable-component-extensions-with-background-pages',
    ] : []),
    ...extraArgs,
    ...(startUrl ? [startUrl] : []),
  ], { stdio: 'ignore' });
  const exited = new Promise((resolve) => child.once('exit', resolve));

  let info;
  let ended = false;
  void exited.then(() => { ended = true; });
  for (const limit = Date.now() + startLimitMs; Date.now() < limit && !info && !ended;) {
    await sleep(250);  // timing-independent: the poll interval of a bounded wait for the DevTools port
    info = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json()).catch(() => null);
  }
  if (!info) throw new Error('The browser did not open its DevTools port.');

  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let nextId = 0;
  const waiting = new Map();
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && waiting.has(message.id)) {
      waiting.get(message.id)(message);
      waiting.delete(message.id);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve) => {
    const id = ++nextId;
    waiting.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  // timeoutMs bounds the wait for the target; a test on a busy machine passes its measured limit (#20).
  async function attach(predicate, { timeoutMs = 5000 } = {}) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const { result } = await send('Target.getTargets');
      const target = result.targetInfos.find(predicate);
      if (target) {
        const { result: attached } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
        return attached.sessionId;
      }
      if (Date.now() >= deadline) throw new Error('Target not found.');
      await sleep(250);  // timing-independent: the poll interval of a bounded wait for the target
    }
  }

  // userGesture runs the code as if the person had just clicked, as a real play button press does.
  async function evaluate(sessionId, expression, { userGesture = false } = {}) {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture }, sessionId);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'evaluation failed');
    return result.result.value;
  }

  // keepProfile leaves the profile on disk, so a test can start the browser again with it.
  async function close({ keepProfile = false } = {}) {
    await send('Browser.close').catch(() => {});
    ws.close();
    // The browser exits by itself after Browser.close; kill it only when it has not within the limit.
    await Promise.race([exited, sleep(exitLimitMs, undefined, { ref: false })]);  // timing-independent: the bound of a wait for the browser to exit
    child.kill();
    // Helper processes of a killed browser can still write to the profile for a moment, and rmSync
    // then fails with ENOTEMPTY, which left a test file's server open and hung the run (#23).
    if (!keepProfile && !reuseProfile) rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }

  return { send, attach, evaluate, close, profile, pid: child.pid };
}
