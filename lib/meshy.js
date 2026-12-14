// Общая логика прокси к Meshy API (у Meshy нет CORS, поэтому браузер ходит через наш сервер).
const BASE = process.env.MESHY_BASE || 'https://api.meshy.ai/openapi/v1/image-to-3d';

export function apiKey(req) {
  return (req.headers['x-meshy-key'] || process.env.MESHY_API_KEY || '').toString().trim();
}

// POST {image: dataURI} -> {id}
export async function createTask(key, image) {
  if (!key) return [401, { error: 'Нет ключа Meshy API: задайте MESHY_API_KEY на сервере или введите ключ в настройках.' }];
  if (typeof image !== 'string' || !/^data:image\/(png|jpe?g|webp);base64,/.test(image))
    return [400, { error: 'Картинка должна быть JPG, PNG или WebP.' }];
  const r = await fetch(BASE, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      image_url: image,
      should_texture: true,
      should_remesh: true,
      target_polycount: 30000, // лёгкая модель для телефона
      target_formats: ['glb', 'usdz'],
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return [r.status, { error: j.message || `Meshy ответил ${r.status}` }];
  return [200, { id: j.result }];
}

// GET ?id= -> {status, progress, glb, usdz, thumb, error}
export async function getTask(key, id) {
  if (!key) return [401, { error: 'Нет ключа Meshy API.' }];
  if (!/^[\w-]{6,80}$/.test(id || '')) return [400, { error: 'Неверный id задачи' }];
  const r = await fetch(`${BASE}/${id}`, { headers: { Authorization: `Bearer ${key}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return [r.status, { error: j.message || `Meshy ответил ${r.status}` }];
  return [200, {
    status: j.status, progress: j.progress,
    glb: j.model_urls?.glb, usdz: j.model_urls?.usdz, thumb: j.thumbnail_url,
    error: j.task_error?.message || '',
  }];
}

// Разрешаем проксировать файлы только с доменов Meshy
export function allowedModelUrl(u) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && /(^|\.)meshy\.ai$/.test(url.hostname) ? url : null;
  } catch { return null; }
}
