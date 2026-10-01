// A local site with slow pages, so a test can observe how many tabs load at the same time.
import { createServer } from 'node:http';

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
