import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import { db, save, uploadsDir } from './store.js';
import * as ml from './mlClient.js';
import { extractMedicines, searchCatalog } from './medicines.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret';
if (!process.env.JWT_SECRET) console.warn('WARNING: JWT_SECRET not set. Using an insecure dev secret.');

export const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(file.mimetype.startsWith('image/') ? null : new Error('Only image files are allowed'), file.mimetype.startsWith('image/'))
});
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50 });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const id = () => crypto.randomUUID();
const publicUser = ({ passwordHash, ...u }) => u;

function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    const { sub } = jwt.verify(token, SECRET);
    req.user = db.users.find((u) => u.id === sub);
    if (!req.user) throw new Error();
    next();
  } catch {
    res.status(401).json({ error: 'Please log in again.' });
  }
}
const sign = (u) => jwt.sign({ sub: u.id }, SECRET, { expiresIn: '7d' });

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

// ---------- auth
app.post('/api/auth/signup', authLimiter, wrap(async (req, res) => {
  const { name, email, password, language = 'eng_Latn' } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required.' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  if (db.users.some((u) => u.email === email.toLowerCase())) return res.status(409).json({ error: 'An account with this email already exists.' });
  const user = { id: id(), name, email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 10), language, emergencyContact: null, createdAt: new Date().toISOString() };
  db.users.push(user);
  db.carts[user.id] = [];
  save();
  res.status(201).json({ token: sign(user), user: publicUser(user) });
}));

app.post('/api/auth/login', authLimiter, wrap(async (req, res) => {
  const { email = '', password = '' } = req.body || {};
  const user = db.users.find((u) => u.email === email.toLowerCase());
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
  res.json({ token: sign(user), user: publicUser(user) });
}));

app.get('/api/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));
app.patch('/api/me', auth, (req, res) => {
  const { language, emergencyContact, name } = req.body || {};
  if (language) req.user.language = language;
  if (name) req.user.name = name;
  if (emergencyContact !== undefined) req.user.emergencyContact = emergencyContact;
  save();
  res.json({ user: publicUser(req.user) });
});

// ---------- prescriptions
const mine = (req) => db.prescriptions.filter((p) => p.userId === req.user.id);
const findRx = (req) => mine(req).find((p) => p.id === req.params.id);
const summary = ({ imageFile, ...p }) => p;

app.post('/api/prescriptions', auth, upload.single('image'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Attach a prescription image.' });
  const result = await ml.ocr(req.file.buffer, req.file.mimetype, req.file.originalname);
  const ext = path.extname(req.file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.jpg';
  const imageFile = `${id()}${ext}`;
  fs.writeFileSync(path.join(uploadsDir, imageFile), req.file.buffer);
  const rx = {
    id: id(), userId: req.user.id, createdAt: new Date().toISOString(), imageFile,
    text: result.text, lines: result.lines, warning: result.warning ?? null,
    medicines: extractMedicines(result.text), edited: false
  };
  db.prescriptions.unshift(rx);
  save();
  res.status(201).json({ prescription: summary(rx) });
}));

app.get('/api/prescriptions', auth, (req, res) => res.json({ prescriptions: mine(req).map(summary) }));
app.get('/api/prescriptions/:id', auth, (req, res) => {
  const rx = findRx(req);
  rx ? res.json({ prescription: summary(rx) }) : res.status(404).json({ error: 'Prescription not found.' });
});
app.get('/api/prescriptions/:id/image', auth, (req, res) => {
  const rx = findRx(req);
  if (!rx) return res.status(404).json({ error: 'Prescription not found.' });
  res.sendFile(path.join(uploadsDir, rx.imageFile));
});
// Users can correct OCR mistakes; medicines are re-detected from the corrected text.
app.patch('/api/prescriptions/:id', auth, (req, res) => {
  const rx = findRx(req);
  if (!rx) return res.status(404).json({ error: 'Prescription not found.' });
  if (typeof req.body?.text !== 'string') return res.status(400).json({ error: 'text is required.' });
  rx.text = req.body.text;
  rx.medicines = extractMedicines(rx.text);
  rx.edited = true;
  save();
  res.json({ prescription: summary(rx) });
});
app.delete('/api/prescriptions/:id', auth, (req, res) => {
  const rx = findRx(req);
  if (!rx) return res.status(404).json({ error: 'Prescription not found.' });
  fs.rmSync(path.join(uploadsDir, rx.imageFile), { force: true });
  db.prescriptions = db.prescriptions.filter((p) => p.id !== rx.id);
  save();
  res.status(204).end();
});

// ---------- language, chat, speech
app.post('/api/translate', auth, wrap(async (req, res) => {
  const { texts, text, target, source = 'eng_Latn' } = req.body || {};
  const list = texts || (text ? [text] : []);
  if (!list.length || !target) return res.status(400).json({ error: 'texts and target are required.' });
  res.json(await ml.translate(list, source, target));
}));

app.post('/api/chat', auth, wrap(async (req, res) => {
  const { message, language = req.user.language } = req.body || {};
  if (!message?.trim()) return res.status(400).json({ error: 'Type a question first.' });
  const english = language === 'eng_Latn' ? message : (await ml.translate([message], language, 'eng_Latn')).translations[0];
  const reply = await ml.chat(english);
  const answer = language === 'eng_Latn' ? reply.answer : (await ml.translate([reply.answer], 'eng_Latn', language)).translations[0];
  res.json({ answer, engine: reply.engine, disclaimer: 'General information only. Not a diagnosis. Ask a doctor or pharmacist.' });
}));

app.post('/api/tts', auth, wrap(async (req, res) => {
  const { text, language = 'eng_Latn' } = req.body || {};
  if (!text) return res.status(400).json({ error: 'text is required.' });
  const r = await ml.tts(text, language);
  if (!r.ok) return res.status(501).json({ error: 'Server speech is not available. Using the browser voice.' });
  res.type('audio/wav').send(Buffer.from(await r.arrayBuffer()));
}));

// ---------- medicines and cart
app.get('/api/medicines/search', auth, (req, res) => res.json({ results: searchCatalog(String(req.query.q || '')) }));
app.get('/api/cart', auth, (req, res) => res.json({ items: db.carts[req.user.id] ?? [] }));
app.post('/api/cart', auth, (req, res) => {
  const { name, dosage = null, prescriptionId = null, qty = 1 } = req.body || {};
  if (!name) return res.status(400).json({ error: 'Medicine name is required.' });
  const cart = (db.carts[req.user.id] ??= []);
  const existing = cart.find((i) => i.name.toLowerCase() === name.toLowerCase() && i.dosage === dosage);
  if (existing) existing.qty += qty;
  else cart.push({ id: id(), name, dosage, prescriptionId, qty });
  save();
  res.status(201).json({ items: cart });
});
app.patch('/api/cart/:itemId', auth, (req, res) => {
  const item = (db.carts[req.user.id] ?? []).find((i) => i.id === req.params.itemId);
  if (!item) return res.status(404).json({ error: 'Item not found.' });
  item.qty = Math.max(1, Math.min(20, Number(req.body?.qty) || 1));
  save();
  res.json({ items: db.carts[req.user.id] });
});
app.delete('/api/cart/:itemId', auth, (req, res) => {
  db.carts[req.user.id] = (db.carts[req.user.id] ?? []).filter((i) => i.id !== req.params.itemId);
  save();
  res.json({ items: db.carts[req.user.id] });
});

// ---------- SOS: records the event and returns who to call. No SMS or call is placed by the server.
app.post('/api/sos', auth, (req, res) => {
  const { lat, lng } = req.body || {};
  db.sos.push({ id: id(), userId: req.user.id, at: new Date().toISOString(), lat: lat ?? null, lng: lng ?? null });
  save();
  res.json({
    numbers: [{ label: 'National emergency', number: '112' }, { label: 'Ambulance', number: '108' }],
    emergencyContact: req.user.emergencyContact
  });
});

app.use((err, _req, res, _next) => {
  if (err.status !== 503) console.error(err);
  res.status(err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : 500)).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Image is larger than 8 MB.' : err.message || 'Something went wrong.' });
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log(`Dawaai backend on http://localhost:${port}`));
}
