// A local site with slow pages, so a test can observe how many tabs load at the same time.
import { createServer } from 'node:http';

function tone() {
  const rate = 8000;
  const samples = Buffer.alloc(rate * 2);
  for (let i = 0; i < rate; i++) samples.writeInt16LE(Math.round(Math.sin(i / 4) * 1000), i * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + samples.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(samples.length, 40);
  return Buffer.concat([header, samples]);
}

export function startServer({ pages, headerDelayMs = 0, heavy = false }) {
  const requests = [];
  const server = createServer(async (req, res) => {
    requests.push({ at: Date.now(), path: req.url });
    if (/^\/(first|third)\.js/.test(req.url)) {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      res.end('void 0;');
      return;
    }
    if (req.url.startsWith('/clip') || req.url.startsWith('/frame') || req.url.startsWith('/font')) {
      res.writeHead(200, { 'Content-Type': req.url.startsWith('/frame') ? 'text/html' : 'application/octet-stream' });
      res.end(req.url.startsWith('/frame') ? '<p>frame</p>' : 'x'.repeat(2048));
      return;
    }
    // A page whose title only a script of the site sets, as single-page apps do.
    if (req.url.startsWith('/scripted/')) {
      const n = req.url.split('/')[2];
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(`<html><head><title></title><link rel="icon" href="/icon/s${n}.svg"><script src="/title.js?${n}"></script></head><body>app</body></html>`);
      return;
    }
    if (req.url.startsWith('/title.js')) {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      res.end(`document.title = 'Scripted ${req.url.split('?')[1]}';`);
      return;
    }
    // A page with a form, and the page the form sends to.
    if (req.url.startsWith('/form') || req.url.startsWith('/sent')) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(req.url.startsWith('/form')
        ? '<html><head><title>Form</title></head><body><form id="form" action="/sent"><textarea id="text" name="text"></textarea><button id="send">Send</button></form></body></html>'
        : '<html><head><title>Sent</title></head><body>Sent</body></html>');
      return;
    }
    // A page with two players, and the sound they play: one second of a quiet tone, as WAV.
    // "?autoplay" is a player like YouTube's: its own script sets the title and starts the sound,
    // which is inside the page, so it plays even in a preview, which blocks media requests.
    if (req.url.startsWith('/player')) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      const autoplay = req.url.includes('autoplay');
      const first = autoplay ? `src="data:audio/wav;base64,${tone().toString('base64')}"` : 'src="/tone.wav"';
      const start = autoplay ? '<script>document.title = "Autoplay"; document.getElementById("a").play();</script>' : '';
      res.end(`<html><head><title>${autoplay ? '' : 'Player'}</title><link rel="icon" href="/icon/p.svg"></head><body><audio id="a" ${first} loop></audio><audio id="b" src="/tone.wav" loop></audio>${start}</body></html>`);
      return;
    }
    // A page whose player is inside a frame of the same site, as an embedded video.
    if (req.url.startsWith('/embed')) {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><head><title>Embed</title></head><body><iframe src="/player?inner"></iframe></body></html>');
      return;
    }
    if (req.url.startsWith('/tone.wav')) {
      res.writeHead(200, { 'Content-Type': 'audio/wav' });
      res.end(tone());
      return;
    }
    if (req.url.startsWith('/icon/') || req.url.startsWith('/img/')) {
      if (req.url.startsWith('/img/')) await new Promise((r) => setTimeout(r, 1000));
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      res.end('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>');
      return;
    }
    const page = req.url.match(/^\/page\/(\d+)/)?.[1];
    // A slow server: the browser starts loading the tab before the page commits.
    if (page && headerDelayMs) await new Promise((r) => setTimeout(r, headerDelayMs));
    res.writeHead(200, { 'Content-Type': 'text/html' });
    if (!page) {
      const links = Array.from({ length: pages }, (_, i) => `<p><a id="l${i + 1}" href="/page/${i + 1}">link ${i + 1}</a></p>`);
      res.end(`<html><head><title>Start</title></head><body>${links.join('')}</body></html>`);
      return;
    }
    res.write(`<html><head><title>Page ${page}</title><link rel="icon" href="/icon/${page}.svg"></head><body>${' '.repeat(2048)}`);
    await new Promise((r) => setTimeout(r, 1500));
    // A heavy page also loads a script of its own, and a script, a frame, a video and a font of
    // another site, as most real pages do. 127.0.0.1 and localhost are two different sites.
    const other = (req.headers.host ?? '').startsWith('localhost') ? req.headers.host.replace('localhost', '127.0.0.1') : (req.headers.host ?? '').replace('127.0.0.1', 'localhost');
    const extra = heavy
      ? `<script src="/first.js?${page}"></script><script src="http://${other}/third.js?${page}"></script>`
        + `<iframe src="http://${other}/frame?${page}"></iframe><video src="/clip?${page}" muted autoplay></video>`
        + `<style>@font-face{font-family:x;src:url(/font?${page})}h1{font-family:x}</style>`
      : '';
    res.end(`<h1>Page ${page}</h1><img src="/img/${page}">${extra}</body></html>`);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({
      origin: `http://127.0.0.1:${server.address().port}`,
      requests,
      close: () => new Promise((r) => server.close(r)),
    }));
  });
}
