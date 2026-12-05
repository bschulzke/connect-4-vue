// Serves the built app (dist/) for the end-to-end tests, the way GitHub Pages
// serves it: under /connect-4-vue/. Three ports:
//
//   APP_PORT        the app, no CORS headers
//   APP_CORS_PORT   the app, with Access-Control-Allow-Origin: * (as GitHub Pages sends)
//   HARNESS_PORT    harness pages that embed the app in an <iframe>, from another origin
//
// Harness: /harness.html?sandbox=<tokens|none>&cors=0|1&width=390&height=600
//   sandbox=none leaves the attribute off; sandbox= (empty) is the strictest sandbox.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const APP_PORT = Number(process.env.APP_PORT ?? 4310);
export const APP_CORS_PORT = Number(process.env.APP_CORS_PORT ?? 4312);
export const HARNESS_PORT = Number(process.env.HARNESS_PORT ?? 4311);
const BASE = '/connect-4-vue/';

const root = resolve(fileURLToPath(new URL('../../dist/', import.meta.url)));

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function appServer(cors) {
  return createServer(async (req, res) => {
    const headers = cors ? { 'Access-Control-Allow-Origin': '*' } : {};
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith(BASE)) {
      res.writeHead(404, headers).end('not found');
      return;
    }
    const rel = decodeURIComponent(url.pathname.slice(BASE.length)) || 'index.html';
    const file = normalize(join(root, rel));
    if (!file.startsWith(root)) {
      res.writeHead(403, headers).end('forbidden');
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        ...headers,
        'Content-Type': types[extname(file)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404, headers).end('not found');
    }
  });
}

function escapeAttr(value) {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

const harness = createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/harness.html') {
    res.writeHead(404).end('not found');
    return;
  }
  const sandbox = url.searchParams.get('sandbox') ?? 'none';
  const cors = url.searchParams.get('cors') === '1';
  const width = Number(url.searchParams.get('width') ?? 390);
  const height = Number(url.searchParams.get('height') ?? 600);
  const port = cors ? APP_CORS_PORT : APP_PORT;
  const sandboxAttr = sandbox === 'none' ? '' : ` sandbox="${escapeAttr(sandbox)}"`;
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Embedding harness</title>
<style>body { margin: 0; } iframe { border: 0; display: block; }</style></head>
<body>
<iframe id="app" title="Connect Four" width="${width}" height="${height}"${sandboxAttr}
  src="http://localhost:${port}${BASE}"></iframe>
</body>
</html>`);
});

export function start() {
  const servers = [
    [appServer(false), APP_PORT],
    [appServer(true), APP_CORS_PORT],
    [harness, HARNESS_PORT],
  ];
  return Promise.all(
    servers.map(([server, port]) => new Promise((ok) => server.listen(port, 'localhost', () => ok(server)))),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await start();
  console.log(`app http://localhost:${APP_PORT}${BASE} (cors: http://localhost:${APP_CORS_PORT}${BASE}), harness http://localhost:${HARNESS_PORT}/harness.html`);
}
