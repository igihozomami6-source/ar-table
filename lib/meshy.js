// Общая логика прокси к Meshy API (у Meshy нет CORS, поэтому браузер ходит через наш сервер).
const ROOT = process.env.MESHY_BASE || 'https://api.meshy.ai/openapi/v1';
const ENDPOINT = { s: 'image-to-3d', m: 'multi-image-to-3d' };

export function apiKey(req) {
  return (req.headers['x-meshy-key'] || process.env.MESHY_API_KEY || '').toString().trim();
}

// Настройки качества. «high» — подробная геометрия и PBR-текстуры, но модель остаётся лёгкой для телефона.
const QUALITY = {
  high: { ai_model: 'latest', geometry_resolution: '2k', texture_resolution: '2k', enable_pbr: true, should_remesh: true, topology: 'triangle', target_polycount: 100000 },
  std: { ai_model: 'latest', enable_pbr: false, should_remesh: true, topology: 'triangle', target_polycount: 30000 },
};

const isImg = (x) => typeof x === 'string' && /^data:image\/(png|jpe?g|webp);base64,/.test(x);

// POST {images:[dataURI], quality, prompt} -> {id}
export async function createTask(key, body = {}) {
  if (!key) return [401, { error: 'Нет ключа Meshy API: задайте MESHY_API_KEY на сервере или введите ключ в настройках.' }];
  const images = Array.isArray(body.images) ? body.images : body.image ? [body.image] : [];
  if (!images.length || images.length > 4 || !images.every(isImg))
    return [400, { error: 'Нужно от 1 до 4 фото в формате JPG, PNG или WebP.' }];
  const kind = images.length > 1 ? 'm' : 's';
  const payload = {
    ...(QUALITY[body.quality] || QUALITY.high),
    should_texture: true,
    target_formats: ['glb', 'usdz'],
    ...(kind === 'm' ? { image_urls: images } : { image_url: images[0] }),
  };
  if (typeof body.prompt === 'string' && body.prompt.trim()) payload.texture_prompt = body.prompt.trim().slice(0, 600);
  const r = await fetch(`${ROOT}/${ENDPOINT[kind]}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return [r.status, { error: j.message || `Meshy ответил ${r.status}` }];
  return [200, { id: `${kind}-${j.result}` }];
}

// GET ?id=s-xxx | m-xxx -> {status, progress, glb, usdz, thumb, error}
export async function getTask(key, id) {
  if (!key) return [401, { error: 'Нет ключа Meshy API.' }];
  const m = /^([sm])-([\w-]{6,80})$/.exec(id || '');
  if (!m) return [400, { error: 'Неверный id задачи' }];
  const r = await fetch(`${ROOT}/${ENDPOINT[m[1]]}/${m[2]}`, { headers: { Authorization: `Bearer ${key}` } });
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
