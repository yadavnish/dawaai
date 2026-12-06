const BASE = process.env.ML_API_URL || 'http://localhost:8000';

async function call(path, init) {
  let res;
  try {
    res = await fetch(BASE + path, init);
  } catch {
    throw Object.assign(new Error('The ML service is not reachable. Start ml-api and try again.'), { status: 503 });
  }
  return res;
}

async function json(path, init) {
  const res = await call(path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'ML service error'), { status: res.status });
  return data;
}

const post = (path, body) =>
  json(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export function ocr(buffer, mime, name) {
  const fd = new FormData();
  fd.append('image', new Blob([buffer], { type: mime }), name);
  return json('/ocr', { method: 'POST', body: fd });
}

export const translate = (texts, source, target) => post('/translate', { texts, source, target });
export const chat = (message) => post('/chat', { message });
export const tts = (text, language) =>
  call('/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, language }) });
