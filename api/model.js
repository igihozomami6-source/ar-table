import { Readable } from 'node:stream';
import { allowedModelUrl } from '../lib/meshy.js';

// Отдаёт .glb с серверов Meshy со своего домена (иначе браузер блокирует из-за CORS)
export default async function handler(req, res) {
  const url = allowedModelUrl(req.query.url);
  if (!url) return res.status(400).json({ error: 'Недопустимая ссылка' });
  let r;
  try { r = await fetch(url); } catch { return res.status(502).json({ error: 'Не удалось скачать модель' }); }
  if (!r.ok) return res.status(r.status).json({ error: 'Файл недоступен (ссылки Meshy со временем истекают)' });
  res.setHeader('Content-Type', 'model/gltf-binary');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  const len = r.headers.get('content-length'); if (len) res.setHeader('Content-Length', len);
  Readable.fromWeb(r.body).pipe(res);
}
