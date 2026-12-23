const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3001;
const DATA_DIR = path.join(__dirname, 'data');
const PRAYERS_FILE = path.join(DATA_DIR, 'prayers.json');
const SUBS_FILE = path.join(DATA_DIR, 'subscribers.json');

// Admin password (override with env var ADMIN_PASSWORD in production)
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'cityoflight2026';
const ADMIN_TOKEN = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest('hex');

// ---------- helpers ----------
function ensureFile(file){
  if(!fs.existsSync(file)) fs.writeFileSync(file, '[]');
}
function readJSON(file){
  ensureFile(file);
  try { return JSON.parse(fs.readFileSync(file, 'utf-8')); }
  catch { return []; }
}
function writeJSON(file, data){
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}
if(!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
ensureFile(PRAYERS_FILE);
ensureFile(SUBS_FILE);

// Optional email notification — only runs if SMTP env vars are set.
// Configure: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, ADMIN_EMAIL
async function notifyAdminByEmail(subject, text){
  if(!process.env.SMTP_HOST || !process.env.ADMIN_EMAIL) return; // skip silently if not configured
  try{
    const nodemailer = require('nodemailer');
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
    await transporter.sendMail({
      from: process.env.SMTP_USER,
      to: process.env.ADMIN_EMAIL,
      subject,
      text
    });
  }catch(err){
    console.error('Email notification failed:', err.message);
  }
}

// ---------- middleware ----------
app.use(express.json());
app.use(express.static(__dirname));

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'admin.html'));
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

function cookieParser(req, _res, next){
  req.cookies = {};
  const header = req.headers.cookie;
  if(header){
    header.split(';').forEach(pair => {
      const [k, v] = pair.trim().split('=');
      req.cookies[k] = decodeURIComponent(v || '');
    });
  }
  next();
}
app.use(cookieParser);

function requireAdmin(req, res, next){
  if(req.cookies.admin_token === ADMIN_TOKEN) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

// ---------- public API ----------

// Submit a prayer request
app.post('/api/prayer', (req, res) => {
  const { name, email, topic, message } = req.body;
  if(!name || !email){
    return res.status(400).json({ error: 'Name and email are required.' });
  }
  const entry = {
    id: Date.now().toString(),
    name, email,
    topic: topic || '',
    message: message || '',
    createdAt: new Date().toISOString(),
    read: false
  };
  const all = readJSON(PRAYERS_FILE);
  all.unshift(entry);
  writeJSON(PRAYERS_FILE, all);

  notifyAdminByEmail(
    'New Prayer Request — City of Light',
    `From: ${name} (${email})\nTopic: ${topic}\n\n${message}`
  );

  res.json({ success: true, message: 'Your prayer request has been received.' });
});

// Subscribe to event reminders / newsletter
app.post('/api/subscribe', (req, res) => {
  const { email } = req.body;
  if(!email){
    return res.status(400).json({ error: 'Email is required.' });
  }
  const all = readJSON(SUBS_FILE);
  if(all.some(s => s.email.toLowerCase() === email.toLowerCase())){
    return res.json({ success: true, message: 'You are already subscribed.' });
  }
  const entry = {
    id: Date.now().toString(),
    email,
    createdAt: new Date().toISOString(),
    read: false
  };
  all.unshift(entry);
  writeJSON(SUBS_FILE, all);

  notifyAdminByEmail(
    'New Subscriber — City of Light',
    `New subscriber: ${email}`
  );

  res.json({ success: true, message: 'You are subscribed for reminders!' });
});

// ---------- admin auth ----------
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body;
  if(password === ADMIN_PASSWORD){
    res.cookie ? null : null; // express has no cookie() without cookie-parser pkg, set manually
    res.setHeader('Set-Cookie', `admin_token=${ADMIN_TOKEN}; HttpOnly; Path=/; Max-Age=86400; SameSite=Strict`);
    return res.json({ success: true });
  }
  res.status(401).json({ error: 'Incorrect password' });
});

app.post('/api/admin/logout', (req, res) => {
  res.setHeader('Set-Cookie', `admin_token=; HttpOnly; Path=/; Max-Age=0`);
  res.json({ success: true });
});

app.get('/api/admin/check', (req, res) => {
  res.json({ loggedIn: req.cookies.admin_token === ADMIN_TOKEN });
});

// ---------- admin data ----------
app.get('/api/admin/prayers', requireAdmin, (req, res) => {
  res.json(readJSON(PRAYERS_FILE));
});

app.get('/api/admin/subscribers', requireAdmin, (req, res) => {
  res.json(readJSON(SUBS_FILE));
});

app.get('/api/admin/unread-count', requireAdmin, (req, res) => {
  const prayers = readJSON(PRAYERS_FILE).filter(p => !p.read).length;
  const subs = readJSON(SUBS_FILE).filter(s => !s.read).length;
  res.json({ prayers, subs, total: prayers + subs });
});

app.post('/api/admin/mark-read', requireAdmin, (req, res) => {
  const { type, id } = req.body; // type: 'prayer' | 'subscriber'
  const file = type === 'prayer' ? PRAYERS_FILE : SUBS_FILE;
  const all = readJSON(file);
  const item = all.find(x => x.id === id);
  if(item) item.read = true;
  writeJSON(file, all);
  res.json({ success: true });
});

app.delete('/api/admin/:type/:id', requireAdmin, (req, res) => {
  const { type, id } = req.params;
  const file = type === 'prayer' ? PRAYERS_FILE : SUBS_FILE;
  const all = readJSON(file).filter(x => x.id !== id);
  writeJSON(file, all);
  res.json({ success: true });
});

app.listen(PORT, () => console.log(`City of Light server running on port ${PORT}`));