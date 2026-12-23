const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

let supabase;

function sendJSON(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function getSupabase() {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY must be configured');
  }
  if (!supabase) {
    supabase = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return supabase;
}

function getAdminConfig() {
  const { ADMIN_PASSWORD, ADMIN_SESSION_SECRET } = process.env;
  if (!ADMIN_PASSWORD || !ADMIN_SESSION_SECRET) {
    throw new Error('ADMIN_PASSWORD and ADMIN_SESSION_SECRET must be configured');
  }
  return { ADMIN_PASSWORD, ADMIN_SESSION_SECRET };
}

function digest(value) {
  return crypto.createHash('sha256').update(value).digest();
}

function safeEqual(left, right) {
  return crypto.timingSafeEqual(digest(left), digest(right));
}

function expectedAdminToken(password, secret) {
  return crypto.createHmac('sha256', secret)
    .update(`cityoflight-admin:${password}`)
    .digest('hex');
}

function getCookie(req, name) {
  const cookies = req.headers.cookie || '';
  const prefix = `${name}=`;
  for (const part of cookies.split(';')) {
    const cookie = part.trim();
    if (cookie.startsWith(prefix)) return cookie.slice(prefix.length);
  }
  return '';
}

function isAdmin(req) {
  const { ADMIN_PASSWORD, ADMIN_SESSION_SECRET } = getAdminConfig();
  const token = getCookie(req, 'admin_token');
  return token !== '' && safeEqual(token, expectedAdminToken(ADMIN_PASSWORD, ADMIN_SESSION_SECRET));
}

function setAdminCookie(res, token, maxAge) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `admin_token=${token}; HttpOnly; Path=/; Max-Age=${maxAge}; SameSite=Strict${secure}`
  );
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch {
      return null;
    }
  }
  return {};
}

function requireAdmin(req, res) {
  if (isAdmin(req)) return true;
  sendJSON(res, 401, { error: 'Unauthorized' });
  return false;
}

function mapPrayer(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    topic: row.topic,
    message: row.message,
    createdAt: row.created_at,
    read: row.is_read
  };
}

function mapSubscriber(row) {
  return {
    id: row.id,
    email: row.email,
    createdAt: row.created_at,
    read: row.is_read
  };
}

async function notifyAdminByEmail(subject, text) {
  if (!process.env.SMTP_HOST || !process.env.ADMIN_EMAIL) return;
  try {
    const nodemailer = require('nodemailer');
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
    await transporter.sendMail({
      from: process.env.SMTP_USER || process.env.ADMIN_EMAIL,
      to: process.env.ADMIN_EMAIL,
      subject,
      text
    });
  } catch (error) {
    console.error('Email notification failed:', error);
  }
}

module.exports = async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method || 'GET';

  try {
    if (pathname === '/api/health' && method === 'GET') {
      return sendJSON(res, 200, { status: 'ok' });
    }

    if (pathname === '/api/prayer' && method === 'POST') {
      const body = readBody(req);
      if (!body || !body.name || !body.email) {
        return sendJSON(res, 400, { error: 'Name and email are required.' });
      }

      const entry = {
        name: body.name,
        email: body.email,
        topic: body.topic || '',
        message: body.message || ''
      };
      const { error } = await getSupabase().from('prayer_requests').insert(entry);
      if (error) throw error;

      await notifyAdminByEmail(
        'New Prayer Request — City of Light',
        `From: ${entry.name} (${entry.email})\nTopic: ${entry.topic}\n\n${entry.message}`
      );
      return sendJSON(res, 200, {
        success: true,
        message: 'Your prayer request has been received.'
      });
    }

    if (pathname === '/api/subscribe' && method === 'POST') {
      const body = readBody(req);
      if (!body || !body.email) {
        return sendJSON(res, 400, { error: 'Email is required.' });
      }

      const { error } = await getSupabase().from('subscribers').insert({ email: body.email });
      if (error && error.code === '23505') {
        return sendJSON(res, 200, { success: true, message: 'You are already subscribed.' });
      }
      if (error) throw error;

      await notifyAdminByEmail(
        'New Subscriber — City of Light',
        `New subscriber: ${body.email}`
      );
      return sendJSON(res, 200, {
        success: true,
        message: 'You are subscribed for reminders!'
      });
    }

    if (pathname === '/api/admin/login' && method === 'POST') {
      const body = readBody(req);
      const { ADMIN_PASSWORD, ADMIN_SESSION_SECRET } = getAdminConfig();
      if (body && typeof body.password === 'string' && safeEqual(body.password, ADMIN_PASSWORD)) {
        setAdminCookie(
          res,
          expectedAdminToken(ADMIN_PASSWORD, ADMIN_SESSION_SECRET),
          86400
        );
        return sendJSON(res, 200, { success: true });
      }
      return sendJSON(res, 401, { error: 'Incorrect password' });
    }

    if (pathname === '/api/admin/logout' && method === 'POST') {
      setAdminCookie(res, '', 0);
      return sendJSON(res, 200, { success: true });
    }

    if (pathname === '/api/admin/check' && method === 'GET') {
      return sendJSON(res, 200, { loggedIn: isAdmin(req) });
    }

    if (pathname.startsWith('/api/admin/')) {
      if (!requireAdmin(req, res)) return;
      const db = getSupabase();

      if (pathname === '/api/admin/prayers' && method === 'GET') {
        const { data, error } = await db
          .from('prayer_requests')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) throw error;
        return sendJSON(res, 200, data.map(mapPrayer));
      }

      if (pathname === '/api/admin/subscribers' && method === 'GET') {
        const { data, error } = await db
          .from('subscribers')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) throw error;
        return sendJSON(res, 200, data.map(mapSubscriber));
      }

      if (pathname === '/api/admin/unread-count' && method === 'GET') {
        const [prayerResult, subscriberResult] = await Promise.all([
          db.from('prayer_requests').select('id', { count: 'exact', head: true }).eq('is_read', false),
          db.from('subscribers').select('id', { count: 'exact', head: true }).eq('is_read', false)
        ]);
        if (prayerResult.error) throw prayerResult.error;
        if (subscriberResult.error) throw subscriberResult.error;
        const prayers = prayerResult.count || 0;
        const subs = subscriberResult.count || 0;
        return sendJSON(res, 200, { prayers, subs, total: prayers + subs });
      }

      if (pathname === '/api/admin/mark-read' && method === 'POST') {
        const body = readBody(req);
        const table = body && body.type === 'prayer'
          ? 'prayer_requests'
          : body && body.type === 'subscriber'
            ? 'subscribers'
            : null;
        if (!table || !body.id) {
          return sendJSON(res, 400, { error: 'A valid type and id are required.' });
        }
        const { error } = await db.from(table).update({ is_read: true }).eq('id', body.id);
        if (error) throw error;
        return sendJSON(res, 200, { success: true });
      }

      const deleteMatch = pathname.match(/^\/api\/admin\/(prayers|subscribers)\/([^/]+)$/);
      if (deleteMatch && method === 'DELETE') {
        const table = deleteMatch[1] === 'prayers' ? 'prayer_requests' : 'subscribers';
        const id = decodeURIComponent(deleteMatch[2]);
        const { error } = await db.from(table).delete().eq('id', id);
        if (error) throw error;
        return sendJSON(res, 200, { success: true });
      }
    }

    return sendJSON(res, 404, { error: 'Not found' });
  } catch (error) {
    console.error('API request failed:', error);
    if (error instanceof URIError) {
      return sendJSON(res, 400, { error: 'Invalid request path.' });
    }
    return sendJSON(res, 500, { error: 'Internal server error' });
  }
};
