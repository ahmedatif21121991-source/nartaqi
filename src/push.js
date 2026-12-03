// إشعارات الجوال — تصل حتى والتطبيق مغلق
const fs = require('fs');
const path = require('path');
const webpush = require('web-push');
const { q, DATA_DIR } = require('./db');

// مفاتيح VAPID: من متغيرات البيئة، أو تُولَّد مرة وتُحفظ في مجلد البيانات
function loadKeys() {
  if (process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE) return { publicKey: process.env.VAPID_PUBLIC, privateKey: process.env.VAPID_PRIVATE };
  const file = path.join(DATA_DIR, 'vapid.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const k = webpush.generateVAPIDKeys();
  fs.writeFileSync(file, JSON.stringify(k));
  return k;
}
const keys = loadKeys();
webpush.setVapidDetails(`mailto:${process.env.CONTACT_EMAIL || 'admin@shamarat.app'}`, keys.publicKey, keys.privateKey);

function subscribe(userId, sub) {
  if (!sub || !sub.endpoint || !sub.keys) return false;
  q(`INSERT INTO push_subs (endpoint, user_id, data, created_at) VALUES (?,?,?,?)
     ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id, data=excluded.data`).run(sub.endpoint, userId, JSON.stringify(sub), Date.now());
  return true;
}
function unsubscribe(endpoint) { q(`DELETE FROM push_subs WHERE endpoint=?`).run(endpoint); }

async function send(userId, { title, body, url = '/', tag }) {
  const subs = q(`SELECT endpoint, data FROM push_subs WHERE user_id=?`).all(userId);
  const payload = JSON.stringify({ title: title || 'شمارات سودانية', body, url, tag });
  await Promise.all(subs.map(async (s) => {
    try { await webpush.sendNotification(JSON.parse(s.data), payload, { TTL: 3600, urgency: tag === 'call' ? 'high' : 'normal' }); }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) unsubscribe(s.endpoint); }
  }));
}

module.exports = { publicKey: keys.publicKey, subscribe, unsubscribe, send };
