// Локальный запуск без Vercel: node server.mjs  → http://localhost:3000
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import meshy from './api/meshy.js';
import model from './api/model.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.usdz': 'model/vnd.usdz+zip', '.css': 'text/css' };

// Мини-адаптер под сигнатуру функций Vercel (req.query, req.body, res.status().json())
function wrap(req, res, body) {
  const u = new URL(req.url, 'http://x');
  req.query = Object.fromEntries(u.searchParams);
  req.body = body;
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(o)); };
}

http.createServer(async (req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p === '/api/meshy' || p === '/api/model') {
    let raw = ''; for await (const c of req) raw += c;
    wrap(req, res, raw ? JSON.parse(raw) : undefined);
    return (p === '/api/meshy' ? meshy : model)(req, res);
  }
  const file = path.join(root, path.normalize(p === '/' ? '/index.html' : p));
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.statusCode = 404; return res.end('Not found'); }
  res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(res);
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
