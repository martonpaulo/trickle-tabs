// Starts a headless Chromium browser with the extension loaded and a separate temporary profile,
// and drives it through the Chrome DevTools Protocol. The user's own browser profile is never used.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const CANDIDATES = [
  process.env.BROWSER_PATH,
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/brave-browser',
].filter(Boolean);

export const browserPath = CANDIDATES.find((path) => existsSync(path));

export async function launch({ extensionDir, startUrl, port = 9333, extraArgs = [], profile: reuseProfile }) {
  const profile = reuseProfile ?? mkdtempSync(join(tmpdir(), 'trickle-tabs-profile-'));
  const child = spawn(browserPath, [
    '--headless=new',
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${port}`,
    '--no-first-run',
    '--no-default-browser-check',
    ...(extensionDir ? [
      `--load-extension=${extensionDir}`,
      // Chromium 137+ ignores --load-extension unless this feature is disabled.
      '--disable-features=DisableLoadExtensionCommandLineSwitch',
    ] : []),
    ...extraArgs,
    ...(startUrl ? [startUrl] : []),
  ], { stdio: 'ignore' });

  let info;
  for (let i = 0; i < 40 && !info; i++) {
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

  async function attach(predicate) {
    for (let i = 0; i < 20; i++) {
      const { result } = await send('Target.getTargets');
      const target = result.targetInfos.find(predicate);
      if (target) {
        const { result: attached } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
        return attached.sessionId;
      }
      await sleep(250);  // timing-independent: the poll interval of a bounded wait for the target
    }
    throw new Error('Target not found.');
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
    await sleep(1000);  // timing-dependent (#20): gives the browser a moment to exit before the kill
    child.kill();
    if (!keepProfile && !reuseProfile) rmSync(profile, { recursive: true, force: true });
  }

  return { send, attach, evaluate, close, profile, pid: child.pid };
}
