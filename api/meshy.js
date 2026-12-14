import { apiKey, createTask, getTask } from '../lib/meshy.js';

export default async function handler(req, res) {
  try {
    const key = apiKey(req);
    const [code, body] = req.method === 'POST'
      ? await createTask(key, (typeof req.body === 'string' ? JSON.parse(req.body) : req.body)?.image)
      : await getTask(key, req.query.id);
    res.status(code).json(body);
  } catch (e) {
    res.status(500).json({ error: 'Сбой сервера: ' + e.message });
  }
}
