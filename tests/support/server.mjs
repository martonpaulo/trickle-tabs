// A local site with slow pages, so a test can observe how many tabs load at the same time.
import { createServer } from 'node:http';

export function startServer({ pages, headerDelayMs = 0 }) {
  const requests = [];
  const server = createServer(async (req, res) => {
    requests.push({ at: Date.now(), path: req.url });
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
    res.end(`<h1>Page ${page}</h1><img src="/img/${page}"></body></html>`);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({
      origin: `http://127.0.0.1:${server.address().port}`,
      requests,
      close: () => new Promise((r) => server.close(r)),
    }));
  });
}
