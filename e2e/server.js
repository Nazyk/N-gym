// Простий сервер для тестів: віддає сайт з тими самими захисними заголовками, що й Vercel (беремо з vercel.json).
// Так тести перевіряють, що захист (CSP) нічого не ламає.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const root = process.cwd();
const rules = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8')).headers;
const headers = Object.fromEntries(rules.flatMap((r) => r.headers.map((h) => [h.key, h.value])));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.endsWith('/')) path += 'index.html';
  const file = normalize(join(root, path));
  if (!file.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { ...headers, 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, headers).end('Not found');
  }
}).listen(4173, () => console.log('http://localhost:4173'));
