import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Fake ML service so tests run without models.
const fake = http.createServer((req, res) => {
  let body = [];
  req.on('data', (c) => body.push(c));
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/ocr') return res.end(JSON.stringify({ text: 'Tab. Crocin 500 mg 1-0-1 after food\nCap. Omez 20mg OD\nRevisit in 5 days', lines: [], warning: null }));
    if (req.url === '/translate') { const b = JSON.parse(Buffer.concat(body)); return res.end(JSON.stringify({ engine: 'fake', translations: b.texts.map((t) => `[${b.target}] ${t}`) })); }
    if (req.url === '/chat') return res.end(JSON.stringify({ engine: 'fake', answer: 'Answer.' }));
    res.statusCode = 501; res.end('{}');
  });
});
await new Promise((r) => fake.listen(0, r));
process.env.ML_API_URL = `http://localhost:${fake.address().port}`;
process.env.JWT_SECRET = 'test';
process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), 'dawaai-')));
const { app } = await import('../src/server.js');
const server = app.listen(0);
const base = `http://localhost:${server.address().port}/api`;
const j = (p, o = {}, t) => fetch(base + p, { ...o, headers: { 'Content-Type': 'application/json', ...(t && { Authorization: `Bearer ${t}` }) } });
let token;

test('signup, login and auth guard', async () => {
  const r = await j('/auth/signup', { method: 'POST', body: JSON.stringify({ name: 'A', email: 'a@x.in', password: 'password1', language: 'kan_Knda' }) });
  assert.equal(r.status, 201);
  token = (await r.json()).token;
  assert.equal((await j('/auth/login', { method: 'POST', body: JSON.stringify({ email: 'a@x.in', password: 'bad' }) })).status, 401);
  assert.equal((await j('/prescriptions')).status, 401);
});

test('upload prescription extracts medicines', async () => {
  const fd = new FormData();
  fd.append('image', new Blob([Buffer.from('fake')], { type: 'image/png' }), 'rx.png');
  const r = await fetch(base + '/prescriptions', { method: 'POST', body: fd, headers: { Authorization: `Bearer ${token}` } });
  assert.equal(r.status, 201);
  const { prescription } = await r.json();
  const names = prescription.medicines.map((m) => m.name);
  assert.deepEqual(names, ['Paracetamol', 'Omeprazole']);
  assert.match(prescription.medicines[0].schedule, /1 in the morning, 1 in the night/);
});

test('cart, chat and translate', async () => {
  await j('/cart', { method: 'POST', body: JSON.stringify({ name: 'Paracetamol', dosage: '500 mg' }) }, token);
  const c = await (await j('/cart', {}, token)).json();
  assert.equal(c.items.length, 1);
  const chat = await (await j('/chat', { method: 'POST', body: JSON.stringify({ message: 'hi', language: 'hin_Deva' }) }, token)).json();
  assert.match(chat.answer, /^\[hin_Deva\]/);
});

test.after(() => { server.close(); fake.close(); });
