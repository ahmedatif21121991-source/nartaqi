// شمارات سودانية — خادم التطبيق
process.removeAllListeners('warning');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');
const { q, db, DATA_DIR } = require('./src/db');
const S = require('./src/sudan');
const Push = require('./src/push');
const Kumsari = require('./src/kumsari');
const Mod = require('./src/moderation');
const Econ = require('./src/economy');
const Acc = require('./src/accounts');
const compression = require('compression');

const PORT = process.env.PORT || 3000;
const ELECTION_HOURS = Number(process.env.ELECTION_HOURS || 48);   // مدة الاقتراع
const TERM_DAYS = Number(process.env.TERM_DAYS || 30);             // مدة الولاية في المنصب
const MAX_SPEAKERS = 10;
const HOUR = 3600e3, DAY = 24 * HOUR;
const now = () => Date.now();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e6 });
app.set('trust proxy', 1);
app.use(compression());
// ترويسات الأمان
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()' });
  if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
  next();
});
// حدود الطلبات: تحمي من التخمين والإغراق
const buckets = new Map();
function limited(key, max, windowMs) {
  const t = now(); const b = buckets.get(key) || { n: 0, reset: t + windowMs };
  if (t > b.reset) { b.n = 0; b.reset = t + windowMs; }
  b.n++; buckets.set(key, b);
  return b.n > max;
}
setInterval(() => { const t = now(); for (const [k, b] of buckets) if (t > b.reset) buckets.delete(k); }, 60e3);
app.use(express.json({ limit: '200kb' }));
app.get('/shamarat.apk', (req, res) => { res.set({ 'Content-Type': 'application/vnd.android.package-archive', 'Content-Disposition': 'attachment; filename="shamarat.apk"' }); res.sendFile(path.join(__dirname, 'public', 'shamarat.apk')); });
app.use(express.static(path.join(__dirname, 'public'), { maxAge: 0 }));
app.use('/media', express.static(path.join(DATA_DIR, 'voice'), { maxAge: '30d' }));

// ---------- القاعات الثابتة ----------
const insRoom = q(`INSERT OR IGNORE INTO rooms (id, kind, scope, name, created_at) VALUES (?,?,?,?,?)`);
insRoom.run('nation', 'nation', 'nation', 'ساحة السودان', now());
for (const s of S.STATES) {
  insRoom.run(`state:${s.id}`, 'state', s.id, `ساحة ولاية ${s.name}`, now());
  s.localities.forEach((l, i) => insRoom.run(`loc:${S.localityId(s.id, i)}`, 'locality', S.localityId(s.id, i), `ساحة محلية ${l}`, now()));
}

// ---------- أدوات ----------
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64).toString('hex');
const userById = q(`SELECT id, username, display_name, state, locality, is_admin, banned, deleted FROM users WHERE id=?`);
const holderOf = q(`SELECT user_id FROM office_holders WHERE office_id=?`);
const officeOfUser = q(`SELECT office_id FROM office_holders WHERE user_id=?`);
const online = new Map(); // userId -> Set(socketId)

function officeHolder(officeId) { const r = holderOf.get(officeId); return r ? r.user_id : null; }
function userOffice(uid) { const r = officeOfUser.get(uid); return r ? S.OFFICE_MAP[r.office_id] : null; }
function publicUser(u) {
  if (!u) return null;
  const off = userOffice(u.id);
  const st = S.STATE_MAP[u.state];
  if (u.deleted) return { id: u.id, name: 'حساب محذوف', username: '', state: u.state, stateName: '', locality: u.locality, localityName: '', isAdmin: false, office: null, online: false, deleted: true };
  const invites = q(`SELECT COUNT(*) n FROM users WHERE invited_by=? AND deleted=0`).get(u.id).n;
  return {
    id: u.id, name: u.display_name, username: u.username, banned: !!u.banned, invites, ambassador: invites >= 5, state: u.state, stateName: st?.name,
    locality: u.locality, localityName: S.localityName(u.locality), isAdmin: !!u.is_admin,
    office: off ? { id: off.id, title: off.title, level: off.level } : null,
    online: online.has(u.id),
  };
}
const pu = (id) => publicUser(userById.get(id));
function fail(res, msg, code = 400) { res.status(code).json({ error: msg }); }

function auth(req, res, next) {
  const t = req.get('x-token');
  const s = t && q(`SELECT user_id FROM sessions WHERE token=?`).get(t);
  if (!s) return fail(res, 'سجّل الدخول أولاً', 401);
  req.user = userById.get(s.user_id);
  if (!req.user || req.user.deleted) return fail(res, 'الحساب غير موجود', 401);
  if (req.user.banned) return fail(res, 'أوقف مشرف التطبيق هذا الحساب لمخالفته شروط الاستخدام', 403);
  next();
}

// من يدير القاعة: الرئيس لساحة السودان، الوالي لساحة الولاية، المعتمد لساحة المحلية، المنشئ للمجموعة
function roomModerators(room) {
  if (room.kind === 'nation') return [officeHolder('president'), officeHolder('pm')].filter(Boolean);
  if (room.kind === 'state') return [officeHolder(`wali:${room.scope}`)].filter(Boolean);
  if (room.kind === 'locality') {
    const m = officeHolder(`mutamad:${room.scope}`);
    return m ? [m] : [officeHolder(`wali:${room.scope.split(':')[0]}`)].filter(Boolean);
  }
  if (room.kind === 'group') return [room.owner_id];
  return [];
}
function isModerator(room, user) { return !!user.is_admin || roomModerators(room).includes(user.id); }
const getRoom = q(`SELECT * FROM rooms WHERE id=?`);
const isMember = q(`SELECT 1 FROM room_members WHERE room_id=? AND user_id=?`);
// المحادثة الخاصة تصبح علنية فقط إذا وافق طرفاها، فيقرؤها ويسمعها كل الأعضاء
const dmConsents = (roomId) => q(`SELECT user_id FROM dm_public WHERE room_id=?`).all(roomId).map(r => r.user_id);
const isPublicDm = (room) => room.kind === 'dm' && dmConsents(room.id).length >= 2;
function canAccessRoom(room, user) {
  if (!room) return false;
  if (['nation', 'state', 'locality'].includes(room.kind)) return true;
  if (room.kind === 'group' && room.is_open) return true;
  if (isMember.get(room.id, user.id)) return true;
  return isPublicDm(room);
}
function roomView(room, user) {
  const members = q(`SELECT user_id FROM room_members WHERE room_id=?`).all(room.id).map(r => r.user_id);
  let name = room.name;
  let pub = null;
  if (room.kind === 'dm') {
    const mine = members.includes(user.id);
    const other = members.find(m => m !== user.id);
    name = mine ? (pu(other)?.name || 'محادثة') : members.map(m => pu(m)?.name).join(' و');
    const cons = dmConsents(room.id);
    pub = { public: cons.length >= 2 && members.every(m => cons.includes(m)), mine: cons.includes(user.id), other: !!other && cons.includes(other), otherName: pu(other)?.name };
  }
  const last = q(`SELECT body, kind, created_at FROM messages WHERE room_id=? AND deleted=0 ORDER BY id DESC LIMIT 1`).get(room.id);
  return {
    id: room.id, kind: room.kind, scope: room.scope, name, topic: room.topic, ownerId: room.owner_id,
    isOpen: !!room.is_open, maxMembers: room.max_members, locked: !!room.locked,
    memberCount: members.length, isMember: members.includes(user.id),
    moderators: roomModerators(room).map(pu).filter(Boolean), canModerate: isModerator(room, user),
    pinned: room.pinned_msg_id ? msgView(q(`SELECT * FROM messages WHERE id=?`).get(room.pinned_msg_id)) : null,
    last: last ? { text: last.kind === 'voice' ? '🎙 رسالة صوتية' : last.body, at: last.created_at } : null,
    liveCall: [...calls.values()].find(c => c.roomId === room.id) ? true : false, publicDm: pub,
  };
}
function msgView(m) {
  if (!m) return null;
  return { id: m.id, room: m.room_id, kind: m.kind, body: m.deleted ? null : m.body, audio: m.deleted ? null : m.audio,
    duration: m.duration, refId: m.ref_id, deleted: !!m.deleted, at: m.created_at, user: m.user_id ? pu(m.user_id) : null };
}
function postMessage(roomId, userId, kind, body, extra = {}) {
  const r = q(`INSERT INTO messages (room_id, user_id, kind, body, audio, duration, ref_id, created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(roomId, userId, kind, body ?? null, extra.audio ?? null, extra.duration ?? null, extra.refId ?? null, now());
  const m = msgView(q(`SELECT * FROM messages WHERE id=?`).get(r.lastInsertRowid));
  io.to(`room:${roomId}`).emit('msg:new', m);
  if (roomId.startsWith('dm:') || roomId.startsWith('g:')) {
    for (const r of q(`SELECT user_id FROM room_members WHERE room_id=?`).all(roomId)) if (r.user_id !== userId) io.to(`user:${r.user_id}`).emit('unread:ping');
  }
  return m;
}
// إشعار داخل التطبيق، وإشعار على الجوال إن لم يكن العضو متصلاً
function notify(userId, payload) {
  io.to(`user:${userId}`).emit('notify', payload);
  if (!online.has(userId) || payload.push === 'always') {
    const url = payload.kind === 'result' ? `/#/result/${payload.id}` : payload.room ? `/#/room/${encodeURIComponent(payload.room)}` : payload.kind === 'office' ? '/#/gov' : '/';
    Push.send(userId, { body: payload.text, url, tag: payload.kind }).catch(() => {});
  }
}
const blockedBetween = (a, b) => !!q(`SELECT 1 FROM blocks WHERE (user_id=? AND blocked_id=?) OR (user_id=? AND blocked_id=?)`).get(a, b, b, a);

// ---------- الحسابات ----------
app.get('/api/meta', (req, res) => {
  res.json({
    states: S.STATES.map(s => ({ id: s.id, name: s.name, capital: s.capital, localities: s.localities.map((l, i) => ({ id: S.localityId(s.id, i), name: l })) })),
    ministries: S.MINISTRIES, electionHours: ELECTION_HOURS, termDays: TERM_DAYS, maxSpeakers: MAX_SPEAKERS,
    ice: iceServers(), googleClientId: process.env.GOOGLE_CLIENT_ID || null,
    apk: process.env.APK_URL || '/shamarat.apk',
  });
});
// خوادم الاتصال: STUN مجاني دائماً، وTURN من Cloudflare (بيانات مؤقتة تتجدد) أو من متغيرات البيئة
let cfIce = null;
async function refreshCloudflareTurn() {
  const id = process.env.CF_TURN_KEY_ID, token = process.env.CF_TURN_API_TOKEN;
  if (!id || !token) return;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: 86400 }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    if (Array.isArray(d.iceServers)) cfIce = d.iceServers;
  } catch (e) { console.error('turn', e.message); }
}
refreshCloudflareTurn(); setInterval(refreshCloudflareTurn, 12 * HOUR);
// Open Relay من Metered: خطة مجانية بلا بطاقة
let meteredIce = null;
async function refreshMeteredTurn() {
  const app = process.env.METERED_APP, key = process.env.METERED_API_KEY;
  if (!app || !key) return;
  try {
    const host = app.includes('.') ? app : `${app}.metered.live`;
    const r = await fetch(`https://${host}/api/v1/turn/credentials?apiKey=${encodeURIComponent(key)}`);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const d = await r.json();
    if (Array.isArray(d)) meteredIce = d;
  } catch (e) { console.error('metered turn', e.message); }
}
refreshMeteredTurn(); setInterval(refreshMeteredTurn, 6 * HOUR);
function iceServers() {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  if (cfIce) list.push(...cfIce);
  if (meteredIce) list.push(...meteredIce.filter(s => !String(s.urls).startsWith('stun:')));
  if (process.env.TURN_URL) list.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USER, credential: process.env.TURN_PASS });
  return list;
}
const hasTurn = () => !!(cfIce || meteredIce || process.env.TURN_URL);

// ---------- الفلتر: يُطبّق على كل نص ينشره العضو ----------
function autoReport(u) {
  q(`INSERT INTO reports (reporter_id, kind, target_id, target_user, reason, created_at) VALUES (?,?,?,?,?,?)`)
    .run(u.id, 'user', String(u.id), u.id, 'الفلتر الآلي: ألفاظ مخالفة 3 مرات خلال يوم', now());
  q(`SELECT id FROM users WHERE is_admin=1`).all().forEach(a => notify(a.id, { kind: 'report', text: `الفلتر رصد ألفاظاً مخالفة متكررة من ${u.display_name}` }));
}
function clean(user, text) { return Mod.moderate(user, text, autoReport); }
// يفحص عدة حقول؛ يرجع نصاً عن أول حقل محجوب، أو الحقول بعد إخفاء الشتائم
function cleanAll(user, fields) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) { const r = clean(user, v); if (r.error) return { error: r.error }; out[k] = r.text; }
  return { fields: out };
}

// ---------- شروط المشاركة في الانتخابات ----------
const VOTE_MIN_HOURS = Number(process.env.VOTE_MIN_HOURS ?? 24), VOTE_MIN_ACTS = Number(process.env.VOTE_MIN_ACTS ?? 3);
const RUN_MIN_DAYS = Number(process.env.RUN_MIN_DAYS ?? 3), RUN_MIN_ACTS = Number(process.env.RUN_MIN_ACTS ?? 10);
function activityOf(uid) {
  const n = (sql) => q(sql).get(uid).n;
  return n(`SELECT COUNT(*) n FROM messages WHERE user_id=? AND kind IN ('text','voice') AND deleted=0`)
    + n(`SELECT COUNT(*) n FROM result_comments WHERE user_id=?`) + n(`SELECT COUNT(*) n FROM result_support WHERE user_id=?`)
    + 3 * n(`SELECT COUNT(*) n FROM results WHERE author_id=?`);
}
const cnt = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`;
function eligibility(user) {
  const u = q(`SELECT created_at, is_admin FROM users WHERE id=?`).get(user.id);
  const ageH = (now() - u.created_at) / HOUR, acts = activityOf(user.id);
  if (u.is_admin) return { canVote: true, canRun: true, acts, ageH };
  const needVote = [], needRun = [];
  if (ageH < VOTE_MIN_HOURS) needVote.push(`يمر ${cnt(Math.ceil(VOTE_MIN_HOURS - ageH), 'ساعة', 'ساعتان', 'ساعات', 'ساعة')} على تسجيلك`);
  if (acts < VOTE_MIN_ACTS) needVote.push(`تشارك ${cnt(VOTE_MIN_ACTS - acts, 'مشاركة واحدة', 'مشاركتين', 'مشاركات', 'مشاركة')} أخرى (رسالة، تعليق، تأييد)`);
  if (ageH < RUN_MIN_DAYS * 24) needRun.push(`يمر ${cnt(Math.ceil(RUN_MIN_DAYS - ageH / 24), 'يوم', 'يومان', 'أيام', 'يوماً')} على تسجيلك`);
  if (acts < RUN_MIN_ACTS) needRun.push(`تشارك ${cnt(RUN_MIN_ACTS - acts, 'مشاركة واحدة', 'مشاركتين', 'مشاركات', 'مشاركة')} أخرى`);
  return { canVote: !needVote.length, canRun: !needRun.length, needVote, needRun, acts, ageH,
    rules: { voteHours: VOTE_MIN_HOURS, voteActs: VOTE_MIN_ACTS, runDays: RUN_MIN_DAYS, runActs: RUN_MIN_ACTS } };
}
const deviceOf = (req) => String(req.get('x-device') || '').slice(0, 64) || null;

// المطور ومشرفو التطبيق: بالاسم أو بالبريد
const listEnv = (k) => (process.env[k] || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
const isDevIdentity = (username, email) => listEnv('ADMIN_USERS').includes(String(username || '').toLowerCase()) || (!!email && listEnv('ADMIN_EMAILS').includes(String(email).toLowerCase()));
function issueSession(uid) {
  const token = crypto.randomBytes(24).toString('hex');
  q(`INSERT INTO sessions VALUES (?,?,?)`).run(token, uid, now());
  return token;
}

app.get('/api/username-check', (req, res) => {
  if (limited('uc:' + req.ip, 120, 60e3)) return res.json({ ok: false, message: 'تمهّل قليلاً' });
  const u = String(req.query.u || '').trim();
  const problem = u ? Acc.usernameProblem(u) : null;
  const available = u && !problem ? !Acc.taken(u) : false;
  res.json({ ok: !!u && !problem && available, message: problem || (u && !available ? 'هذا الاسم مأخوذ، جرّب أحد الاقتراحات' : null), suggestions: Acc.suggestions(String(req.query.name || ''), u) });
});

function createAccount(req, res, { username, password, display_name, state, locality, email, googleSub }) {
  const dn = String(display_name || '').trim().slice(0, 40);
  if (dn.length < 2) return fail(res, 'اكتب اسمك الذي يظهر للأعضاء');
  const up = Acc.usernameProblem(username); if (up) return fail(res, 'اسم المستخدم: ' + up);
  if (Mod.check(dn).action !== 'ok' || Mod.check(username).action !== 'ok') return fail(res, 'اختر اسماً لائقاً');
  if (!S.STATE_MAP[state] || !S.localityName(locality) || !String(locality).startsWith(state + ':')) return fail(res, 'اختر ولايتك ومحليتك');
  if (Acc.taken(username)) return fail(res, 'اسم المستخدم مأخوذ، اختر أحد الاقتراحات');
  if (email && q(`SELECT 1 FROM users WHERE email=? COLLATE NOCASE`).get(email)) return fail(res, 'هذا البريد مسجّل من قبل. ادخل به من «دخول»');
  const salt = crypto.randomBytes(16).toString('hex');
  const first = !q(`SELECT 1 FROM users LIMIT 1`).get();
  const isAdmin = first || isDevIdentity(username, email) ? 1 : 0;
  const inviter = req.body.ref ? q(`SELECT id FROM users WHERE invite_code=? AND deleted=0`).get(String(req.body.ref)) : null;
  const r = q(`INSERT INTO users (username, pass_hash, salt, display_name, state, locality, is_admin, created_at, invited_by, device_id, invite_code, email, google_sub) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(username, hash(password || crypto.randomBytes(24).toString('hex'), salt), salt, dn, state, locality, isAdmin, now(), inviter?.id ?? null, deviceOf(req), newInviteCode(), email || null, googleSub || null);
  if (inviter) {
    const n = q(`SELECT COUNT(*) n FROM users WHERE invited_by=?`).get(inviter.id).n;
    notify(inviter.id, { kind: 'invite', text: n === 5 ? `مبروك! أصبحت «سفير المحلية» بخمس دعوات. آخرهم ${dn}` : `${dn} سجّل في شمارات من رابط دعوتك` });
  }
  res.json({ token: issueSession(r.lastInsertRowid), user: pu(r.lastInsertRowid) });
}

app.post('/api/register', (req, res) => {
  if (limited('reg:' + req.ip, 30, HOUR)) return fail(res, 'تسجيلات كثيرة من هذه الشبكة، حاول بعد قليل', 429);
  if (!req.body?.accept_terms) return fail(res, 'وافق على شروط الاستخدام وسياسة الخصوصية للمتابعة');
  const b = req.body;
  const username = String(b.username || '').trim();
  // إكمال حساب بدأ بـ Google
  if (b.google_ticket) {
    const g = Acc.readTicket(b.google_ticket);
    if (!g) return fail(res, 'انتهت مهلة التسجيل بحساب Google، اضغط زر Google مرة أخرى');
    if (q(`SELECT 1 FROM users WHERE google_sub=?`).get(g.sub)) return fail(res, 'هذا الحساب مسجّل، ادخل بزر Google');
    return createAccount(req, res, { username, display_name: b.display_name, state: b.state, locality: b.locality, email: g.email, googleSub: g.sub });
  }
  const email = String(b.email || '').trim().toLowerCase();
  if (!Acc.EMAIL_RE.test(email)) return fail(res, 'اكتب بريداً إلكترونياً صحيحاً، مثل name@gmail.com');
  const pp = Acc.passwordProblem(b.password, username); if (pp) return fail(res, pp);
  createAccount(req, res, { username, password: b.password, display_name: b.display_name, state: b.state, locality: b.locality, email });
});

app.post('/api/auth/google', async (req, res) => {
  if (limited('g:' + req.ip, 60, 10 * 60e3)) return fail(res, 'محاولات كثيرة، انتظر قليلاً', 429);
  let g; try { g = await Acc.verifyGoogle(String(req.body?.credential || '')); } catch (e) { return fail(res, e.message); }
  let u = q(`SELECT * FROM users WHERE google_sub=?`).get(g.sub) || q(`SELECT * FROM users WHERE email=? COLLATE NOCASE`).get(g.email);
  if (u) {
    if (u.deleted) return fail(res, 'هذا الحساب محذوف');
    if (u.banned) return fail(res, 'أوقف مشرف التطبيق هذا الحساب لمخالفته شروط الاستخدام', 403);
    q(`UPDATE users SET google_sub=?, email=COALESCE(email, ?), is_admin=MAX(is_admin, ?), device_id=COALESCE(?, device_id) WHERE id=?`).run(g.sub, g.email, isDevIdentity(u.username, g.email) ? 1 : 0, deviceOf(req), u.id);
    return res.json({ token: issueSession(u.id), user: pu(u.id) });
  }
  res.json({ needsProfile: true, ticket: Acc.signTicket(g), name: g.name, email: g.email, suggestions: Acc.suggestions(g.name || g.email.split('@')[0], '') });
});

app.post('/api/login', (req, res) => {
  const { password } = req.body || {};
  const username = String(req.body?.username || '').trim();
  // شبكات الجوال تشارك عنوان الشبكة بين آلاف المستخدمين، فنحسب المحاولات الفاشلة لكل حساب، مع حد عام سخي للعنوان
  const failKey = 'loginfail:' + req.ip + ':' + String(username || '').toLowerCase();
  if ((buckets.get(failKey)?.n || 0) >= 8 && now() < buckets.get(failKey).reset) return fail(res, 'محاولات دخول خاطئة كثيرة لهذا الحساب، انتظر ربع ساعة', 429);
  if (limited('login:' + req.ip, 120, 10 * 60e3)) return fail(res, 'محاولات دخول كثيرة من هذه الشبكة، انتظر قليلاً', 429);
  // الدخول باسم المستخدم أو البريد
  const u = username.includes('@') ? q(`SELECT * FROM users WHERE email=? COLLATE NOCASE`).get(username) : q(`SELECT * FROM users WHERE username=? COLLATE NOCASE`).get(username);
  if (!u || u.deleted || hash(password || '', u.salt) !== u.pass_hash) { limited(failKey, 8, 15 * 60e3); return fail(res, u?.google_sub && !u.deleted ? 'هذا الحساب مسجّل بحساب Google، اضغط زر «الدخول بحساب Google»' : 'اسم المستخدم أو البريد أو كلمة المرور غير صحيحة'); }
  if (!u.is_admin && isDevIdentity(u.username, u.email)) q(`UPDATE users SET is_admin=1 WHERE id=?`).run(u.id);
  if (u.banned) return fail(res, 'أوقف مشرف التطبيق هذا الحساب لمخالفته شروط الاستخدام', 403);
  if (deviceOf(req)) q(`UPDATE users SET device_id=? WHERE id=?`).run(deviceOf(req), u.id);
  const token = crypto.randomBytes(24).toString('hex');
  q(`INSERT INTO sessions VALUES (?,?,?)`).run(token, u.id, now());
  res.json({ token, user: pu(u.id) });
});
app.post('/api/logout', auth, (req, res) => { q(`DELETE FROM sessions WHERE token=?`).run(req.get('x-token')); res.json({ ok: true }); });
function newInviteCode() { let c; do { c = crypto.randomBytes(4).toString('base64url').replace(/[-_]/g, '').slice(0, 6).toLowerCase(); } while (c.length < 6 || q(`SELECT 1 FROM users WHERE invite_code=?`).get(c)); return c; }
function inviteCode(uid) {
  const u = q(`SELECT invite_code FROM users WHERE id=?`).get(uid);
  if (u.invite_code) return u.invite_code;
  const c = newInviteCode(); q(`UPDATE users SET invite_code=? WHERE id=?`).run(c, uid); return c;
}
app.get('/api/me', auth, (req, res) => res.json({ user: pu(req.user.id), account: (() => { const x = q(`SELECT email, google_sub FROM users WHERE id=?`).get(req.user.id); return { email: x.email, google: !!x.google_sub }; })(), inbox: inboxFor(req.user).length + followupsFor(req.user).length,
  invite: { code: inviteCode(req.user.id), count: q(`SELECT COUNT(*) n FROM users WHERE invited_by=? AND deleted=0`).get(req.user.id).n }, eligibility: eligibility(req.user) }));
app.get('/api/invite/:code', (req, res) => {
  const u = q(`SELECT id, display_name, state, locality FROM users WHERE invite_code=? AND deleted=0 AND banned=0`).get(String(req.params.code).toLowerCase());
  if (!u) return fail(res, 'رابط الدعوة غير صحيح', 404);
  res.json({ name: u.display_name, state: u.state, locality: u.locality, stateName: S.STATE_MAP[u.state]?.name, localityName: S.localityName(u.locality) });
});
app.post('/api/me/password', auth, (req, res) => {
  const { old_password, new_password } = req.body || {};
  const u = q(`SELECT * FROM users WHERE id=?`).get(req.user.id);
  // من سجّل بحساب Google يضع كلمة مرور أول مرة بلا كلمة سابقة
  const googleFirstTime = u.google_sub && !old_password;
  if (!googleFirstTime && hash(old_password || '', u.salt) !== u.pass_hash) return fail(res, 'كلمة المرور الحالية غير صحيحة');
  const pp = Acc.passwordProblem(new_password, u.username); if (pp) return fail(res, pp);
  const salt = crypto.randomBytes(16).toString('hex');
  q(`UPDATE users SET pass_hash=?, salt=? WHERE id=?`).run(hash(new_password, salt), salt, u.id);
  q(`DELETE FROM sessions WHERE user_id=? AND token<>?`).run(u.id, req.get('x-token'));
  res.json({ ok: true });
});

// ---------- لوحة المشرف ----------
function adminOnly(req, res, next) { if (!req.user.is_admin) return fail(res, 'لمشرف التطبيق فقط', 403); next(); }
app.get('/api/admin/stats', auth, adminOnly, (req, res) => {
  const count = (sql, ...a) => q(sql).get(...a).n;
  const byStatus = Object.fromEntries(q(`SELECT status, COUNT(*) n FROM results GROUP BY status`).all().map(r => [r.status, r.n]));
  const byState = S.STATES.map(s => ({ id: s.id, name: s.name, users: count(`SELECT COUNT(*) n FROM users WHERE state=?`, s.id), results: count(`SELECT COUNT(*) n FROM results WHERE state=?`, s.id) }))
    .sort((a, b) => b.users - a.users);
  res.json({
    users: count(`SELECT COUNT(*) n FROM users`), online: online.size,
    newToday: count(`SELECT COUNT(*) n FROM users WHERE created_at>?`, now() - DAY),
    messagesToday: count(`SELECT COUNT(*) n FROM messages WHERE created_at>? AND user_id IS NOT NULL`, now() - DAY),
    offices: count(`SELECT COUNT(*) n FROM office_holders`), totalOffices: S.OFFICES.length,
    openElections: count(`SELECT COUNT(*) n FROM elections WHERE status='open'`),
    liveCalls: calls.size, results: byStatus, byState, statusNames: STATUS,
  });
});
app.post('/api/admin/reset-password', auth, adminOnly, (req, res) => {
  const { username, new_password } = req.body || {};
  const u = q(`SELECT id, username FROM users WHERE username=? COLLATE NOCASE`).get(String(username || '').trim());
  if (!u) return fail(res, 'لا يوجد عضو بهذا الاسم');
  const pp = Acc.passwordProblem(new_password, u.username); if (pp) return fail(res, pp);
  const salt = crypto.randomBytes(16).toString('hex');
  q(`UPDATE users SET pass_hash=?, salt=? WHERE id=?`).run(hash(new_password, salt), salt, u.id);
  q(`DELETE FROM sessions WHERE user_id=?`).run(u.id);
  res.json({ ok: true });
});

// ---------- الرسائل غير المقروءة ----------
const maxMsg = q(`SELECT COALESCE(MAX(id),0) m FROM messages WHERE room_id=?`);
function markRead(roomId, uid) {
  q(`INSERT INTO room_reads VALUES (?,?,?) ON CONFLICT(room_id,user_id) DO UPDATE SET last_id=excluded.last_id`).run(roomId, uid, maxMsg.get(roomId).m);
}
function unreadFor(user) {
  const ids = ['nation', `state:${user.state}`, `loc:${user.locality}`, ...q(`SELECT room_id FROM room_members WHERE user_id=?`).all(user.id).map(r => r.room_id)];
  const out = {}; let total = 0;
  for (const id of ids) {
    const r = q(`SELECT last_id FROM room_reads WHERE room_id=? AND user_id=?`).get(id, user.id);
    if (!r) { markRead(id, user.id); continue; } // أول مرة: لا نُغرق العضو الجديد برسائل قديمة
    const n = q(`SELECT COUNT(*) n FROM messages WHERE room_id=? AND id>? AND deleted=0 AND (user_id IS NULL OR user_id<>?)`).get(id, r.last_id, user.id).n;
    if (n) { out[id] = n; total += n; }
  }
  return { total, rooms: out };
}
app.get('/api/unread', auth, (req, res) => res.json(unreadFor(req.user)));

app.get('/api/players', auth, (req, res) => {
  const { q: term = '', state = '', onlineOnly } = req.query;
  let rows = q(`SELECT id FROM users WHERE deleted=0 AND banned=0 AND (display_name LIKE ? OR username LIKE ?) AND (?='' OR state=?) ORDER BY id DESC LIMIT 200`)
    .all(`%${term}%`, `%${term}%`, state, state).map(r => pu(r.id));
  if (onlineOnly === '1') rows = rows.filter(u => u.online);
  rows.sort((a, b) => (b.online - a.online) || ((a.office ? 0 : 1) - (b.office ? 0 : 1)));
  res.json(rows.slice(0, 100));
});

// ---------- الحكومة والانتخابات ----------
function electionView(e, user) {
  const office = S.OFFICE_MAP[e.office_id];
  const cands = q(`SELECT c.user_id, c.platform, (SELECT COUNT(*) FROM votes v WHERE v.election_id=c.election_id AND v.candidate_id=c.user_id) AS votes
                   FROM candidates c WHERE c.election_id=? ORDER BY votes DESC, c.created_at ASC`).all(e.id);
  const my = q(`SELECT candidate_id FROM votes WHERE election_id=? AND voter_id=?`).get(e.id, user.id);
  return { id: e.id, office: office && { id: office.id, title: office.title, level: office.level }, opensAt: e.opens_at, closesAt: e.closes_at,
    status: e.status, winner: e.winner_id ? pu(e.winner_id) : null, myVote: my ? my.candidate_id : null,
    canVote: eligible(office, user), candidates: cands.map(c => ({ user: pu(c.user_id), platform: c.platform, votes: c.votes })) };
}
function eligible(office, user) {
  if (!office) return false;
  if (office.level === 'nation') return true;
  if (office.level === 'state') return user.state === office.state;
  return user.locality === office.locality;
}
function holderView(officeId) {
  const h = q(`SELECT * FROM office_holders WHERE office_id=?`).get(officeId);
  const o = S.OFFICE_MAP[officeId];
  const e = q(`SELECT id, closes_at FROM elections WHERE office_id=? AND status='open'`).get(officeId);
  return { office: { id: o.id, title: o.title, level: o.level }, holder: h ? pu(h.user_id) : null, since: h?.since, termEnd: h?.term_end,
    openElection: e ? { id: e.id, closesAt: e.closes_at } : null };
}
app.get('/api/government', auth, (req, res) => {
  const nation = S.OFFICES.filter(o => o.level === 'nation').map(o => holderView(o.id));
  const states = S.STATES.map(s => ({ id: s.id, name: s.name, wali: holderView(`wali:${s.id}`),
    filled: s.localities.filter((_, i) => officeHolder(`mutamad:${S.localityId(s.id, i)}`)).length, total: s.localities.length }));
  res.json({ nation, states });
});
app.get('/api/government/state/:sid', auth, (req, res) => {
  const s = S.STATE_MAP[req.params.sid]; if (!s) return fail(res, 'ولاية غير معروفة', 404);
  const citizens = q(`SELECT COUNT(*) n FROM users WHERE state=?`).get(s.id).n;
  res.json({ id: s.id, name: s.name, capital: s.capital, citizens, wali: holderView(`wali:${s.id}`),
    localities: s.localities.map((l, i) => {
      const lid = S.localityId(s.id, i);
      return { id: lid, name: l, citizens: q(`SELECT COUNT(*) n FROM users WHERE locality=?`).get(lid).n, ...holderView(`mutamad:${lid}`) };
    }) });
});
app.get('/api/elections', auth, (req, res) => {
  const rows = q(`SELECT * FROM elections WHERE status='open' ORDER BY closes_at ASC`).all();
  const recent = q(`SELECT * FROM elections WHERE status='closed' ORDER BY closes_at DESC LIMIT 20`).all();
  const mine = (e) => eligible(S.OFFICE_MAP[e.office_id], req.user);
  res.json({ open: rows.map(e => electionView(e, req.user)).sort((a, b) => (b.canVote - a.canVote)), recent: recent.map(e => electionView(e, req.user)), eligibleCount: rows.filter(mine).length });
});
app.post('/api/elections/nominate', auth, (req, res) => {
  const { office_id, platform } = req.body || {};
  const office = S.OFFICE_MAP[office_id]; if (!office) return fail(res, 'منصب غير معروف');
  if (!eligible(office, req.user)) return fail(res, office.level === 'state' ? 'الترشح لمنصب الوالي لمواطني الولاية فقط' : 'الترشح لمنصب المعتمد لمواطني المحلية فقط');
  if (userOffice(req.user.id)) return fail(res, 'أنت تشغل منصباً الآن. استقل منه أولاً لتترشح لمنصب آخر');
  const already = q(`SELECT e.office_id FROM candidates c JOIN elections e ON e.id=c.election_id WHERE c.user_id=? AND e.status='open'`).get(req.user.id);
  if (already) return fail(res, `أنت مرشح الآن لمنصب ${S.OFFICE_MAP[already.office_id].title}. انسحب منه أولاً`);
  const el = eligibility(req.user);
  if (!el.canRun) return fail(res, `للترشح يلزم أن ${el.needRun.join('، وأن ')}. هذا يحمي الانتخابات من الحسابات المزيفة`);
  let p = String(platform || '').trim().slice(0, 600);
  if (p.length < 10) return fail(res, 'اكتب برنامجك الانتخابي في سطرين على الأقل');
  const cp = clean(req.user, p); if (cp.error) return fail(res, cp.error); p = cp.text;
  let e = q(`SELECT * FROM elections WHERE office_id=? AND status='open'`).get(office_id);
  if (!e) {
    const h = q(`SELECT term_end FROM office_holders WHERE office_id=?`).get(office_id);
    const closes = Math.max(now(), h ? h.term_end : 0) + ELECTION_HOURS * HOUR;
    const r = q(`INSERT INTO elections (office_id, opens_at, closes_at) VALUES (?,?,?)`).run(office_id, now(), closes);
    e = q(`SELECT * FROM elections WHERE id=?`).get(r.lastInsertRowid);
  }
  q(`INSERT INTO candidates VALUES (?,?,?,?)`).run(e.id, req.user.id, p, now());
  postMessage(scopeRoom(office), null, 'system', `${req.user.display_name} ترشح لمنصب ${office.title}`);
  res.json(electionView(e, req.user));
});
app.post('/api/elections/withdraw', auth, (req, res) => {
  q(`DELETE FROM candidates WHERE election_id=? AND user_id=?`).run(req.body.election_id, req.user.id);
  q(`DELETE FROM votes WHERE election_id=? AND candidate_id=?`).run(req.body.election_id, req.user.id);
  res.json({ ok: true });
});
app.post('/api/elections/vote', auth, (req, res) => {
  const e = q(`SELECT * FROM elections WHERE id=? AND status='open'`).get(req.body.election_id);
  if (!e) return fail(res, 'هذا الانتخاب أُغلق');
  if (!eligible(S.OFFICE_MAP[e.office_id], req.user)) return fail(res, 'التصويت لمواطني هذه المنطقة فقط');
  const el = eligibility(req.user);
  if (!el.canVote) return fail(res, `للتصويت يلزم أن ${el.needVote.join('، وأن ')}. هذا يحمي الانتخابات من الحسابات المزيفة`);
  if (!q(`SELECT 1 FROM candidates WHERE election_id=? AND user_id=?`).get(e.id, req.body.candidate_id)) return fail(res, 'المرشح غير موجود');
  q(`INSERT INTO votes (election_id, voter_id, candidate_id, device_id) VALUES (?,?,?,?) ON CONFLICT(election_id, voter_id) DO UPDATE SET candidate_id=excluded.candidate_id, device_id=excluded.device_id`).run(e.id, req.user.id, req.body.candidate_id, deviceOf(req));
  res.json(electionView(e, req.user));
});
app.post('/api/elections/close', auth, (req, res) => {
  if (!req.user.is_admin) return fail(res, 'لمشرف التطبيق فقط', 403);
  closeElection(q(`SELECT * FROM elections WHERE id=? AND status='open'`).get(req.body.election_id));
  res.json({ ok: true });
});
app.post('/api/office/resign', auth, (req, res) => {
  const off = userOffice(req.user.id); if (!off) return fail(res, 'لا تشغل منصباً');
  q(`DELETE FROM office_holders WHERE office_id=?`).run(off.id);
  postMessage(scopeRoom(off), null, 'system', `${req.user.display_name} استقال من منصب ${off.title}. المنصب شاغر وباب الترشح مفتوح`);
  res.json({ ok: true });
});
function scopeRoom(office) { return office.level === 'nation' ? 'nation' : office.level === 'state' ? `state:${office.state}` : `loc:${office.locality}`; }

function closeElection(e) {
  if (!e) return;
  const office = S.OFFICE_MAP[e.office_id];
  const top = q(`SELECT c.user_id, (SELECT COUNT(*) FROM votes v WHERE v.election_id=c.election_id AND v.candidate_id=c.user_id) AS votes
                 FROM candidates c WHERE c.election_id=? ORDER BY votes DESC, c.created_at ASC LIMIT 1`).get(e.id);
  if (!top) { // لا مرشحين: نمدد الاقتراع
    q(`UPDATE elections SET closes_at=? WHERE id=?`).run(now() + ELECTION_HOURS * HOUR, e.id); return;
  }
  // إن كان الفائز يشغل منصباً آخر الآن (فاز في انتخاب آخر)، يُنقل
  q(`DELETE FROM office_holders WHERE user_id=?`).run(top.user_id);
  q(`DELETE FROM office_holders WHERE office_id=?`).run(e.office_id);
  q(`INSERT INTO office_holders VALUES (?,?,?,?)`).run(e.office_id, top.user_id, now(), now() + TERM_DAYS * DAY);
  q(`UPDATE elections SET status='closed', winner_id=?, closes_at=? WHERE id=?`).run(top.user_id, Math.min(now(), e.closes_at), e.id);
  const w = pu(top.user_id);
  postMessage(scopeRoom(office), null, 'system', `🗳 انتهى الاقتراع على منصب ${office.title}. الفائز: ${w.name} (${top.votes} صوت)`);
  notify(top.user_id, { kind: 'office', text: `مبروك! أصبحت ${office.title}` });
}
function tick() {
  for (const e of q(`SELECT * FROM elections WHERE status='open' AND closes_at<=?`).all(now())) closeElection(e);
  for (const h of q(`SELECT * FROM office_holders WHERE term_end<=?`).all(now())) {
    const office = S.OFFICE_MAP[h.office_id];
    if (!q(`SELECT 1 FROM elections WHERE office_id=? AND status='open'`).get(h.office_id)) {
      q(`INSERT INTO elections (office_id, opens_at, closes_at) VALUES (?,?,?)`).run(h.office_id, now(), now() + ELECTION_HOURS * HOUR);
      postMessage(scopeRoom(office), null, 'system', `انتهت ولاية ${office.title}. باب الترشح مفتوح ${ELECTION_HOURS} ساعة، ويبقى الحالي في منصبه حتى إعلان الفائز`);
    }
  }
}
setInterval(tick, 60e3);
Econ.init();
setInterval(() => Econ.tick((stateId, amount) => postMessage(`state:${stateId}`, null, 'system', `💰 وصل المخصص الشهري لولاية ${S.STATE_MAP[stateId].name}: ${Econ.fmt(amount)} مليون جنيه`)), 10 * 60e3);

// ---------- القاعات والمجموعات والرسائل ----------
app.get('/api/rooms', auth, (req, res) => {
  const u = req.user;
  const squares = ['nation', `state:${u.state}`, `loc:${u.locality}`].map(id => roomView(getRoom.get(id), u));
  const mine = q(`SELECT r.* FROM rooms r JOIN room_members m ON m.room_id=r.id WHERE m.user_id=? ORDER BY r.created_at DESC`).all(u.id).map(r => roomView(r, u));
  const openGroups = q(`SELECT * FROM rooms WHERE kind='group' AND is_open=1 AND id NOT IN (SELECT room_id FROM room_members WHERE user_id=?) ORDER BY created_at DESC LIMIT 30`).all(u.id).map(r => roomView(r, u));
  res.json({ squares, mine, openGroups });
});
app.get('/api/rooms/browse', auth, (req, res) => { // كل الساحات: أي عضو يدخل أي ولاية أو محلية
  res.json(S.STATES.map(s => ({ id: `state:${s.id}`, name: s.name, localities: s.localities.map((l, i) => ({ id: `loc:${S.localityId(s.id, i)}`, name: l })) })));
});
app.get('/api/rooms/:id', auth, (req, res) => {
  const room = getRoom.get(req.params.id);
  if (!canAccessRoom(room, req.user)) return fail(res, room?.kind === 'dm' ? 'هذه محادثة خاصة بين عضوين' : 'هذه المجموعة مغلقة', 403);
  const members = q(`SELECT user_id FROM room_members WHERE room_id=?`).all(room.id).map(r => pu(r.user_id));
  res.json({ ...roomView(room, req.user), members });
});
app.get('/api/rooms/:id/messages', auth, (req, res) => {
  const room = getRoom.get(req.params.id);
  if (!canAccessRoom(room, req.user)) return fail(res, 'هذه المجموعة مغلقة', 403);
  const before = Number(req.query.before) || 1e15;
  const rows = q(`SELECT * FROM messages WHERE room_id=? AND id<? ORDER BY id DESC LIMIT 50`).all(room.id, before).reverse();
  res.json(rows.map(msgView));
});
app.post('/api/groups', auth, (req, res) => {
  const { name, topic, is_open = true, max_members = 10 } = req.body || {};
  const cg = cleanAll(req.user, { n: String(name || '').trim().slice(0, 50), tp: String(topic || '').slice(0, 200) });
  if (cg.error) return fail(res, cg.error);
  const n = cg.fields.n;
  if (n.length < 3) return fail(res, 'اكتب اسماً للمجموعة');
  const id = 'g:' + crypto.randomBytes(6).toString('hex');
  const max = Math.min(50, Math.max(2, Number(max_members) || 10));
  q(`INSERT INTO rooms (id, kind, scope, name, topic, owner_id, is_open, max_members, created_at) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(id, 'group', req.user.state, n, cg.fields.tp, req.user.id, is_open ? 1 : 0, max, now());
  q(`INSERT INTO room_members VALUES (?,?)`).run(id, req.user.id);
  postMessage(id, null, 'system', `${req.user.display_name} أنشأ المجموعة`);
  res.json(roomView(getRoom.get(id), req.user));
});
function addMember(room, uid) {
  const count = q(`SELECT COUNT(*) n FROM room_members WHERE room_id=?`).get(room.id).n;
  if (count >= room.max_members) return 'المجموعة ممتلئة';
  q(`INSERT OR IGNORE INTO room_members VALUES (?,?)`).run(room.id, uid);
  postMessage(room.id, null, 'system', `${pu(uid).name} انضم إلى المجموعة`);
  return null;
}
app.post('/api/groups/:id/join', auth, (req, res) => {
  const room = getRoom.get(req.params.id);
  if (!room || room.kind !== 'group') return fail(res, 'المجموعة غير موجودة', 404);
  if (!room.is_open) return fail(res, 'المجموعة مغلقة، تحتاج دعوة من منشئها');
  const err = addMember(room, req.user.id); if (err) return fail(res, err);
  res.json(roomView(room, req.user));
});
app.post('/api/groups/:id/invite', auth, (req, res) => {
  const room = getRoom.get(req.params.id);
  if (!room || room.kind !== 'group' || !isMember.get(room.id, req.user.id)) return fail(res, 'لست عضواً في هذه المجموعة');
  if (!room.is_open && room.owner_id !== req.user.id) return fail(res, 'الدعوة في المجموعة المغلقة لمنشئها فقط');
  const target = userById.get(req.body.user_id); if (!target) return fail(res, 'العضو غير موجود');
  const err = addMember(room, target.id); if (err) return fail(res, err);
  notify(target.id, { kind: 'room', room: room.id, text: `${req.user.display_name} أضافك إلى مجموعة «${room.name}»` });
  res.json({ ok: true });
});
app.post('/api/groups/:id/leave', auth, (req, res) => {
  q(`DELETE FROM room_members WHERE room_id=? AND user_id=?`).run(req.params.id, req.user.id);
  postMessage(req.params.id, null, 'system', `${req.user.display_name} غادر المجموعة`);
  res.json({ ok: true });
});
app.post('/api/dm', auth, (req, res) => {
  const other = userById.get(req.body.user_id);
  if (!other || other.id === req.user.id || other.deleted) return fail(res, 'اختر عضواً آخر');
  if (blockedBetween(req.user.id, other.id)) return fail(res, 'لا يمكن مراسلة هذا العضو');
  const [a, b] = [req.user.id, other.id].sort((x, y) => x - y);
  const id = `dm:${a}:${b}`;
  if (!getRoom.get(id)) {
    q(`INSERT INTO rooms (id, kind, name, max_members, is_open, created_at) VALUES (?,?,?,?,?,?)`).run(id, 'dm', 'محادثة', 2, 0, now());
    q(`INSERT INTO room_members VALUES (?,?)`).run(id, a);
    q(`INSERT INTO room_members VALUES (?,?)`).run(id, b);
  }
  res.json(roomView(getRoom.get(id), req.user));
});
app.post('/api/rooms/:id/public', auth, (req, res) => {
  const room = getRoom.get(req.params.id);
  if (!room || room.kind !== 'dm' || !isMember.get(room.id, req.user.id)) return fail(res, 'هذا للمحادثات الخاصة بين عضوين');
  const was = isPublicDm(room);
  if (req.body?.allow) q(`INSERT OR IGNORE INTO dm_public VALUES (?,?,?)`).run(room.id, req.user.id, now());
  else q(`DELETE FROM dm_public WHERE room_id=? AND user_id=?`).run(room.id, req.user.id);
  const isNow = isPublicDm(room);
  const other = room.id.split(':').slice(1).map(Number).find(x => x !== req.user.id);
  if (isNow && !was) postMessage(room.id, null, 'system', '🌐 وافق الطرفان: أصبحت المحادثة علنية، يقرؤها ويسمعها كل الأعضاء');
  else if (!isNow && was) {
    postMessage(room.id, null, 'system', `🔒 ألغى ${req.user.display_name} العلنية: عادت المحادثة خاصة`);
    // المتابعون من غير الطرفين يخرجون فوراً
    const ids = room.id.split(':').slice(1).map(Number);
    io.in(`room:${room.id}`).fetchSockets().then(list => list.filter(sk => !ids.includes(sk.data.uid)).forEach(sk => { sk.leave(`room:${room.id}`); sk.emit('room:closed', { id: room.id }); }));
  }
  else if (req.body?.allow) { postMessage(room.id, null, 'system', `${req.user.display_name} يطلب جعل المحادثة علنية — تصبح علنية إذا وافق الطرف الآخر`); notify(other, { kind: 'dm', room: room.id, text: `${req.user.display_name} يطلب جعل محادثتكما علنية` }); }
  io.to(`room:${room.id}`).emit('room:updated', { id: room.id });
  res.json(roomView(getRoom.get(room.id), req.user));
});
app.get('/api/public', auth, (req, res) => {
  const rows = q(`SELECT room_id FROM dm_public GROUP BY room_id HAVING COUNT(*)>=2`).all();
  const list = rows.map(r => {
    const room = getRoom.get(r.room_id); if (!room) return null;
    const members = q(`SELECT user_id FROM room_members WHERE room_id=?`).all(room.id).map(x => pu(x.user_id));
    const last = q(`SELECT body, kind, created_at FROM messages WHERE room_id=? AND deleted=0 AND kind<>'system' ORDER BY id DESC LIMIT 1`).get(room.id);
    const counts = q(`SELECT SUM(kind='text') t, SUM(kind='voice') v FROM messages WHERE room_id=? AND deleted=0`).get(room.id);
    return { id: room.id, members, last: last ? { text: last.kind === 'voice' ? '🎙 رسالة صوتية' : last.body, at: last.created_at } : null, texts: counts.t || 0, voices: counts.v || 0 };
  }).filter(Boolean).filter(x => !x.members.some(m => m?.deleted)).sort((a, b) => (b.last?.at || 0) - (a.last?.at || 0));
  res.json(list.slice(0, 50));
});
app.post('/api/rooms/:id/moderate', auth, (req, res) => {
  const room = getRoom.get(req.params.id);
  if (!room || !isModerator(room, req.user)) return fail(res, 'إدارة هذه الساحة لصاحب المنصب فقط', 403);
  const { action, message_id } = req.body || {};
  if (action === 'lock' || action === 'unlock') {
    q(`UPDATE rooms SET locked=? WHERE id=?`).run(action === 'lock' ? 1 : 0, room.id);
    postMessage(room.id, null, 'system', action === 'lock' ? `${req.user.display_name} أوقف الكتابة مؤقتاً في الساحة` : `${req.user.display_name} فتح الكتابة في الساحة`);
  } else if (action === 'pin' || action === 'unpin') {
    q(`UPDATE rooms SET pinned_msg_id=? WHERE id=?`).run(action === 'pin' ? message_id : null, room.id);
  } else return fail(res, 'إجراء غير معروف');
  io.to(`room:${room.id}`).emit('room:updated', { id: room.id });
  res.json(roomView(getRoom.get(room.id), req.user));
});
app.post('/api/messages/:id/delete', auth, (req, res) => {
  const m = q(`SELECT * FROM messages WHERE id=?`).get(req.params.id); if (!m) return fail(res, 'الرسالة غير موجودة');
  const room = getRoom.get(m.room_id);
  if (m.user_id !== req.user.id && !isModerator(room, req.user)) return fail(res, 'لا تملك حذف هذه الرسالة', 403);
  q(`UPDATE messages SET deleted=1 WHERE id=?`).run(m.id);
  io.to(`room:${m.room_id}`).emit('msg:deleted', { id: m.id, room: m.room_id });
  res.json({ ok: true });
});
function canPost(room, user) {
  if (!canAccessRoom(room, user)) return 'لا يمكنك الكتابة هنا';
  if (room.kind === 'group' && !isMember.get(room.id, user.id)) return 'انضم إلى المجموعة أولاً لتشارك';
  if (room.kind === 'dm' && !isMember.get(room.id, user.id)) return 'هذه محادثة علنية بين عضوين، للقراءة والاستماع فقط';
  if (room.locked && !isModerator(room, user)) return 'صاحب المنصب أوقف الكتابة في هذه الساحة مؤقتاً';
  return null;
}
// رسالة صوتية: الجسم ملف صوت خام
app.post('/api/rooms/:id/voice', auth, express.raw({ type: () => true, limit: '4mb' }), (req, res) => {
  const room = getRoom.get(req.params.id);
  const err = room ? canPost(room, req.user) : 'القاعة غير موجودة'; if (err) return fail(res, err);
  if (!req.body || req.body.length < 500) return fail(res, 'التسجيل قصير جداً');
  if (limited('voice:' + req.user.id, 20, 10 * 60e3)) return fail(res, 'رسائل صوتية كثيرة، انتظر قليلاً', 429);
  const type = String(req.get('content-type') || '');
  const ext = type.includes('mp4') || type.includes('aac') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
  const file = crypto.randomBytes(12).toString('hex') + '.' + ext;
  fs.writeFileSync(path.join(DATA_DIR, 'voice', file), req.body);
  const dur = Math.min(180, Number(req.query.d) || 0);
  res.json(postMessage(room.id, req.user.id, 'voice', null, { audio: '/media/' + file, duration: dur }));
});

// ---------- النتائج ----------
const STATUS = {
  open: 'مطروحة للنقاش', at_mutamad: 'عند المعتمد', at_wali: 'عند الوالي', at_center: 'عند المركز',
  approved_state: 'معتمدة في الولاية', approved_national: 'معتمدة قومياً', rejected: 'مرفوضة',
  in_progress: 'قيد التنفيذ', implemented: 'تم التنفيذ',
};
const DECISION_STAGES = ['at_mutamad', 'at_wali', 'at_center'];
const IMPL_STAGES = ['approved_state', 'approved_national', 'in_progress'];
// من يملك القرار في كل مرحلة — إن كان المنصب شاغراً ينتقل القرار للمستوى الأعلى، ثم لمشرف التطبيق
function deciders(r) {
  const center = [officeHolder(`minister:${r.sector}`), officeHolder('pm'), officeHolder('president')].filter(Boolean);
  const wali = officeHolder(`wali:${r.state}`);
  const mut = officeHolder(`mutamad:${r.locality}`);
  if (r.status === 'at_mutamad') return mut ? [mut] : wali ? [wali] : center;
  if (r.status === 'at_wali') return wali ? [wali] : center;
  if (r.status === 'at_center') return center;
  // التنفيذ: من اعتمدها يتابع تنفيذها — الوالي للنتائج الولائية، والمركز للقومية
  if (IMPL_STAGES.includes(r.status)) {
    const level = r.impl_level || (r.status === 'approved_national' ? 'national' : 'state');
    return level === 'state' ? (wali ? [wali] : center) : center;
  }
  return [];
}
function canDecide(r, user) {
  if (!DECISION_STAGES.includes(r.status) && !IMPL_STAGES.includes(r.status)) return false;
  const d = deciders(r);
  // المطور يملك القرار في أي مرحلة
  return d.includes(user.id) || !!user.is_admin;
}
function resultView(r, user, full = false) {
  const support = q(`SELECT COUNT(*) n FROM result_support WHERE result_id=?`).get(r.id).n;
  const comments = q(`SELECT COUNT(*) n FROM result_comments WHERE result_id=?`).get(r.id).n;
  const v = { id: r.id, title: r.title, sector: r.sector, sectorName: S.MINISTRIES.find(m => m.id === r.sector)?.sector,
    summary: r.summary, cost: r.cost, indicator: Econ.IND_NAME[Econ.indicatorOf(r.sector)], state: r.state, stateName: S.STATE_MAP[r.state]?.name, locality: r.locality, localityName: S.localityName(r.locality),
    status: r.status, statusName: STATUS[r.status], author: pu(r.author_id), createdAt: r.created_at, updatedAt: r.updated_at,
    support, comments, iSupport: !!q(`SELECT 1 FROM result_support WHERE result_id=? AND user_id=?`).get(r.id, user.id),
    canDecide: canDecide(r, user), implLevel: r.impl_level, deciders: deciders(r).map(pu), sourceRoom: r.source_room };
  if (full) {
    v.body = r.body;
    v.budget = { state: Econ.balance(r.state), nation: Econ.balance('nation') };
    v.events = q(`SELECT * FROM result_events WHERE result_id=? ORDER BY id`).all(r.id).map(e => ({ ...e, user: e.user_id ? pu(e.user_id) : null }));
    v.commentList = q(`SELECT * FROM result_comments WHERE result_id=? ORDER BY id`).all(r.id).map(c => ({ id: c.id, body: c.body, at: c.created_at, user: pu(c.user_id) }));
    v.ministry = S.MINISTRIES.find(m => m.id === r.sector)?.name;
  }
  return v;
}
function inboxFor(user) {
  return q(`SELECT * FROM results WHERE status IN ('at_mutamad','at_wali','at_center') ORDER BY updated_at DESC`).all().filter(r => canDecide(r, user));
}
function followupsFor(user) {
  return q(`SELECT * FROM results WHERE status IN ('approved_state','approved_national','in_progress') ORDER BY updated_at DESC`).all().filter(r => canDecide(r, user));
}
function logEvent(r, user, action, note) {
  const off = user ? userOffice(user.id) : null;
  q(`INSERT INTO result_events (result_id, user_id, action, office_title, note, created_at) VALUES (?,?,?,?,?,?)`)
    .run(r.id, user?.id ?? null, action, off?.title || (user?.is_admin && !['created','submitted'].includes(action) ? 'مشرف التطبيق' : null), note || null, now());
}
app.get('/api/results', auth, (req, res) => {
  const { status = '', state = '', sector = '', view = '' } = req.query;
  let rows;
  if (view === 'inbox') rows = [...inboxFor(req.user), ...followupsFor(req.user)];
  else if (view === 'done') rows = q(`SELECT * FROM results WHERE status IN ('in_progress','implemented') ORDER BY updated_at DESC LIMIT 100`).all();
  else rows = q(`SELECT * FROM results WHERE (?='' OR status=?) AND (?='' OR state=?) AND (?='' OR sector=?) AND (?<>'mine' OR author_id=?) ORDER BY updated_at DESC LIMIT 100`)
    .all(status, status, state, state, sector, sector, view, req.user.id);
  res.json(rows.map(r => resultView(r, req.user)));
});
app.get('/api/results/:id', auth, (req, res) => {
  const r = q(`SELECT * FROM results WHERE id=?`).get(req.params.id); if (!r) return fail(res, 'النتيجة غير موجودة', 404);
  res.json(resultView(r, req.user, true));
});
app.post('/api/results', auth, (req, res) => {
  const { sector, locality, source_room } = req.body || {};
  if (limited('result:' + req.user.id, 10, DAY)) return fail(res, 'وصلت حد اليوم من النتائج الجديدة (10)', 429);
  const cr = cleanAll(req.user, { t: String(req.body?.title || '').trim().slice(0, 120), b: String(req.body?.body || '').trim().slice(0, 8000), sm: String(req.body?.summary || '').slice(0, 300) });
  if (cr.error) return fail(res, cr.error);
  const { t, b, sm: summary } = cr.fields;
  const cost = Math.max(0, Math.min(100000, Number(req.body?.cost) || 0));
  if (t.length < 5) return fail(res, 'اكتب عنواناً واضحاً للنتيجة، مثل: دراسة محصول القمح في الولاية الشمالية');
  if (b.length < 30) return fail(res, 'اكتب تفاصيل النتيجة: المشكلة، الحل المقترح، والتكلفة أو الأثر المتوقع');
  if (!S.MINISTRIES.find(m => m.id === sector)) return fail(res, 'اختر القطاع');
  const loc = S.localityName(locality) ? locality : req.user.locality;
  const r = q(`INSERT INTO results (title, sector, summary, body, author_id, state, locality, source_room, created_at, updated_at, cost) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(t, sector, summary, b, req.user.id, loc.split(':')[0], loc, source_room || null, now(), now(), cost || null);
  const row = q(`SELECT * FROM results WHERE id=?`).get(r.lastInsertRowid);
  logEvent(row, req.user, 'created');
  if (source_room && getRoom.get(source_room)) postMessage(source_room, req.user.id, 'result', `نتيجة جديدة: ${t}`, { refId: row.id });
  if (source_room !== `loc:${loc}`) postMessage(`loc:${loc}`, null, 'result', `نتيجة جديدة من المحلية: ${t}`, { refId: row.id });
  res.json(resultView(row, req.user, true));
});
app.post('/api/results/:id/submit', auth, (req, res) => {
  const r = q(`SELECT * FROM results WHERE id=?`).get(req.params.id);
  if (!r || r.author_id !== req.user.id) return fail(res, 'تقديم النتيجة لكاتبها فقط');
  if (r.status !== 'open') return fail(res, 'النتيجة مقدمة من قبل');
  q(`UPDATE results SET status='at_mutamad', updated_at=? WHERE id=?`).run(now(), r.id);
  const row = q(`SELECT * FROM results WHERE id=?`).get(r.id);
  logEvent(row, req.user, 'submitted');
  deciders(row).forEach(uid => notify(uid, { kind: 'result', id: r.id, text: `طلب جديد ينتظر قرارك: ${r.title}` }));
  res.json(resultView(row, req.user, true));
});
app.post('/api/results/:id/decide', auth, (req, res) => {
  const r = q(`SELECT * FROM results WHERE id=?`).get(req.params.id);
  if (!r || !canDecide(r, req.user)) return fail(res, 'القرار في هذه المرحلة لصاحب المنصب المختص', 403);
  const { action, note } = req.body || {};
  const n = String(note || '').trim().slice(0, 600);
  const next = {
    at_mutamad: { reject: 'rejected', raise: 'at_wali' },
    at_wali: { reject: 'rejected', approve: 'approved_state', federal: 'at_center' },
    at_center: { reject: 'rejected', approve: 'approved_national' },
    approved_state: { start: 'in_progress' },
    approved_national: { start: 'in_progress' },
    in_progress: { progress: 'in_progress', done: 'implemented' },
  }[r.status]?.[action];
  if (!next) return fail(res, 'هذا الإجراء غير متاح في هذه المرحلة');
  if (action === 'reject' && n.length < 5) return fail(res, 'اكتب سبب الرفض حتى يستفيد صاحب الفكرة');
  if ((action === 'progress' || action === 'done') && n.length < 5) return fail(res, 'اكتب ما تم إنجازه حتى يتابع المواطنون التنفيذ');
  const level = next === 'approved_state' ? 'state' : next === 'approved_national' ? 'national' : r.impl_level;
  // الاعتماد يصرف التكلفة من ميزانية الولاية أو الخزينة القومية
  let cost = r.cost || 0;
  if (action === 'approve') {
    if (req.body.cost !== undefined && req.body.cost !== '') cost = Math.max(0, Math.min(100000, Number(req.body.cost) || 0));
    const sp = Econ.spend(next === 'approved_state' ? r.state : 'nation', cost, r, req.user.id);
    if (sp.error) return fail(res, sp.error);
    q(`UPDATE results SET cost=? WHERE id=?`).run(cost || null, r.id);
  }
  q(`UPDATE results SET status=?, impl_level=?, updated_at=? WHERE id=?`).run(next, level, now(), r.id);
  const row = q(`SELECT * FROM results WHERE id=?`).get(r.id);
  logEvent(row, req.user, action, n);
  notify(r.author_id, { kind: 'result', id: r.id, text: `«${r.title}»: ${STATUS[next]}` });
  deciders(row).forEach(uid => notify(uid, { kind: 'result', id: r.id, text: `طلب مرفوع إليك: ${r.title}` }));
  if (next === 'approved_state') postMessage(`state:${r.state}`, null, 'result', `✅ الوالي اعتمد النتيجة${cost ? ` وصرف ${Econ.fmt(cost)} مليون جنيه` : ''}: ${r.title}`, { refId: r.id });
  if (next === 'approved_national') postMessage('nation', null, 'result', `✅ المركز اعتمد النتيجة${cost ? ` وصرف ${Econ.fmt(cost)} مليون جنيه من الخزينة` : ''}: ${r.title}`, { refId: r.id });
  if (action === 'start') postMessage(r.impl_level === 'national' || r.status === 'approved_national' ? 'nation' : `state:${r.state}`, null, 'result', `🛠 بدأ تنفيذ: ${r.title}`, { refId: r.id });
  if (action === 'done') { const g = Econ.onImplemented({ ...r, cost }); postMessage(`state:${r.state}`, null, 'system', `📈 ارتفع مؤشر ${g.name} في ولاية ${S.STATE_MAP[r.state].name} بـ ${g.gain} نقاط بعد تنفيذ: ${r.title}`); }
  if (action === 'done') { postMessage(`loc:${r.locality}`, null, 'result', `🎉 تم تنفيذ: ${r.title}`, { refId: r.id }); postMessage('nation', null, 'result', `🎉 تم تنفيذ نتيجة من محلية ${S.localityName(r.locality)}: ${r.title}`, { refId: r.id }); }
  if (next === 'at_center') postMessage('nation', null, 'result', `ولاية ${S.STATE_MAP[r.state].name} تطلب دعم المركز: ${r.title}`, { refId: r.id });
  res.json(resultView(row, req.user, true));
});
app.post('/api/results/:id/comment', auth, (req, res) => {
  let b = String(req.body?.body || '').trim().slice(0, 1500);
  if (b.length < 2) return fail(res, 'اكتب رأيك');
  const cc = clean(req.user, b); if (cc.error) return fail(res, cc.error); b = cc.text;
  if (!q(`SELECT 1 FROM results WHERE id=?`).get(req.params.id)) return fail(res, 'النتيجة غير موجودة', 404);
  q(`INSERT INTO result_comments (result_id, user_id, body, created_at) VALUES (?,?,?,?)`).run(req.params.id, req.user.id, b, now());
  res.json(resultView(q(`SELECT * FROM results WHERE id=?`).get(req.params.id), req.user, true));
});
app.post('/api/results/:id/support', auth, (req, res) => {
  const has = q(`SELECT 1 FROM result_support WHERE result_id=? AND user_id=?`).get(req.params.id, req.user.id);
  if (has) q(`DELETE FROM result_support WHERE result_id=? AND user_id=?`).run(req.params.id, req.user.id);
  else q(`INSERT INTO result_support VALUES (?,?)`).run(req.params.id, req.user.id);
  res.json(resultView(q(`SELECT * FROM results WHERE id=?`).get(req.params.id), req.user));
});

// ---------- الوقت الحقيقي: الرسائل والمكالمات ----------
const calls = new Map();   // callId -> call
const requests = new Map(); // reqId -> {from, to, at}
const socketsOf = (uid) => [...(online.get(uid) || [])];

function callView(c) {
  return { id: c.id, title: c.title, roomId: c.roomId, hostId: c.hostId, kind: c.kind,
    public: isPublic(c), speakers: [...c.speakers].map(uid => ({ ...pu(uid), consent: c.consent.has(uid), muted: c.muted.has(uid) })),
    listeners: c.listeners.size, createdAt: c.createdAt };
}
function isPublic(c) { return c.speakers.size > 0 && [...c.speakers].every(u => c.consent.has(u)); }
function broadcastCall(c) {
  const v = callView(c);
  io.to(`call:${c.id}`).emit('call:state', v);
  if (c.roomId) io.to(`room:${c.roomId}`).emit('room:call', { room: c.roomId, call: v });
  io.emit('calls:live', liveList());
}
function liveList() {
  return [...calls.values()].filter(c => {
    if (isPublic(c)) return true;
    if (!c.roomId) return false;
    const room = getRoom.get(c.roomId);
    return room && (room.kind !== 'group' || room.is_open) && room.kind !== 'dm';
  }).map(callView);
}
function canSeeCall(c, user) {
  if (isPublic(c)) return true;
  if (c.roomId) { const room = getRoom.get(c.roomId); return canAccessRoom(room, user) && (room.kind !== 'group' || isMember.get(room.id, user.id)); }
  return c.invited.has(user.id);
}
function leaveCall(socket, uid, callId) {
  const c = calls.get(callId); if (!c) return;
  const wasSpeaker = c.speakers.delete(uid);
  c.listeners.delete(uid); c.consent.delete(uid); c.muted.delete(uid);
  socketsOf(uid).forEach(sid => io.sockets.sockets.get(sid)?.leave(`call:${c.id}`));
  io.to(`call:${c.id}`).emit('call:peer-left', { userId: uid });
  if (c.speakers.size === 0 || (c.kind === 'direct' && wasSpeaker)) return endCall(c);
  if (wasSpeaker && !isPublic(c) && c.listeners.size) kickListeners(c);
  broadcastCall(c);
}
function kickListeners(c) {
  for (const l of c.listeners) {
    notify(l, { kind: 'call', text: 'تحوّل النقاش إلى خاص، فخرجت منه' });
    io.to(`user:${l}`).emit('call:ended', { id: c.id });
    socketsOf(l).forEach(sid => io.sockets.sockets.get(sid)?.leave(`call:${c.id}`));
    io.to(`call:${c.id}`).emit('call:peer-left', { userId: l });
  }
  c.listeners.clear();
}
function endCall(c) {
  io.to(`call:${c.id}`).emit('call:ended', { id: c.id });
  io.in(`call:${c.id}`).socketsLeave(`call:${c.id}`);
  calls.delete(c.id);
  if (c.roomId) { io.to(`room:${c.roomId}`).emit('room:call', { room: c.roomId, call: null }); postMessage(c.roomId, null, 'system', `انتهى النقاش الصوتي «${c.title}»`); }
  io.emit('calls:live', liveList());
}
function userCall(uid) { return [...calls.values()].find(c => c.speakers.has(uid) || c.listeners.has(uid)); }

io.use((socket, next) => {
  const t = socket.handshake.auth?.token;
  const s = t && q(`SELECT user_id FROM sessions WHERE token=?`).get(t);
  if (!s) return next(new Error('auth'));
  const u = userById.get(s.user_id);
  if (!u || u.banned || u.deleted) return next(new Error('auth'));
  socket.uid = s.user_id; socket.data.uid = s.user_id; next();
});
io.on('connection', (socket) => {
  const uid = socket.uid;
  if (!online.has(uid)) online.set(uid, new Set());
  online.get(uid).add(socket.id);
  socket.join(`user:${uid}`);
  socket.emit('calls:live', liveList());
  const me = () => userById.get(uid);
  const ack = (cb, v) => typeof cb === 'function' && cb(v);

  socket.on('room:join', (roomId, cb) => {
    const room = getRoom.get(roomId);
    if (!canAccessRoom(room, me())) return ack(cb, { error: 'هذه المجموعة مغلقة' });
    [...socket.rooms].filter(r => r.startsWith('room:')).forEach(r => socket.leave(r));
    socket.join(`room:${roomId}`);
    markRead(roomId, uid);
    const c = [...calls.values()].find(x => x.roomId === roomId);
    ack(cb, { ok: true, call: c ? callView(c) : null });
  });
  socket.on('room:leave', (roomId) => socket.leave(`room:${roomId}`));
  socket.on('room:read', (roomId) => { if (socket.rooms.has(`room:${roomId}`)) markRead(roomId, uid); });
  socket.on('msg:send', ({ room: roomId, body }, cb) => {
    const room = getRoom.get(roomId); const u = me();
    const err = room ? canPost(room, u) : 'القاعة غير موجودة'; if (err) return ack(cb, { error: err });
    const text = String(body || '').trim().slice(0, 2000); if (!text) return ack(cb, { error: 'الرسالة فارغة' });
    if (limited('msg:' + uid, 12, 15e3)) return ack(cb, { error: 'تمهّل قليلاً، رسائل كثيرة في وقت قصير' });
    const cm = clean(u, text); if (cm.error) return ack(cb, { error: cm.error });
    const m = postMessage(roomId, uid, 'text', cm.text);
    if (room.kind === 'dm') { const other = room.id.split(':').slice(1).map(Number).find(x => x !== uid); notify(other, { kind: 'dm', room: room.id, text: `${u.display_name}: ${cm.text.slice(0, 60)}` }); }
    ack(cb, { ok: true, msg: m, notice: cm.masked ? 'أخفينا كلمات مسيئة من رسالتك' : undefined });
  });

  // --- طلب مكالمة ثنائية ---
  socket.on('call:request', ({ to }, cb) => {
    const target = userById.get(to);
    if (!target || to === uid) return ack(cb, { error: 'اختر عضواً آخر' });
    if (blockedBetween(uid, to)) return ack(cb, { error: 'لا يمكن الاتصال بهذا العضو' });
    if (limited('call:' + uid, 6, 60e3)) return ack(cb, { error: 'طلبات كثيرة، انتظر دقيقة' });
    if (!online.has(to)) { notify(to, { kind: 'call', text: `${me().display_name} يطلب مكالمة صوتية معك — افتح التطبيق` }); return ack(cb, { error: 'العضو غير متصل الآن. أرسلنا له إشعاراً على جواله ليفتح التطبيق' }); }
    if (userCall(to)) return ack(cb, { error: 'العضو في نقاش صوتي آخر الآن' });
    const reqId = crypto.randomBytes(6).toString('hex');
    requests.set(reqId, { from: uid, to, at: now() });
    io.to(`user:${to}`).emit('call:incoming', { reqId, from: pu(uid) });
    Push.send(to, { title: 'مكالمة واردة', body: `${me().display_name} يطلب مكالمة صوتية`, url: '/', tag: 'call' }).catch(() => {});
    setTimeout(() => { if (requests.delete(reqId)) { io.to(`user:${uid}`).emit('call:declined', { reqId, reason: 'لم يرد العضو' }); io.to(`user:${to}`).emit('call:cancel', { reqId }); } }, 45e3);
    ack(cb, { reqId });
  });
  socket.on('call:cancel', ({ reqId }) => { const r = requests.get(reqId); if (r && r.from === uid) { requests.delete(reqId); io.to(`user:${r.to}`).emit('call:cancel', { reqId }); } });
  socket.on('call:respond', ({ reqId, accept }, cb) => {
    const r = requests.get(reqId); if (!r || r.to !== uid) return ack(cb, { error: 'انتهى الطلب' });
    requests.delete(reqId);
    if (!accept) { io.to(`user:${r.from}`).emit('call:declined', { reqId, reason: 'اعتذر العضو عن المكالمة' }); return ack(cb, { ok: true }); }
    const a = userById.get(r.from), b = userById.get(r.to);
    const c = { id: crypto.randomBytes(6).toString('hex'), kind: 'direct', title: `${a.display_name} و${b.display_name}`, roomId: null, hostId: r.from,
      speakers: new Set(), listeners: new Set(), consent: new Set(), muted: new Set(), invited: new Set([r.from, r.to]), createdAt: now() };
    calls.set(c.id, c);
    io.to(`user:${r.from}`).emit('call:accepted', { reqId, callId: c.id });
    ack(cb, { callId: c.id });
  });

  // --- نقاش صوتي في ساحة أو مجموعة ---
  socket.on('call:start', ({ roomId, title }, cb) => {
    const room = getRoom.get(roomId); const u = me();
    const err = room ? canPost(room, u) : 'القاعة غير موجودة'; if (err) return ack(cb, { error: err });
    const existing = [...calls.values()].find(x => x.roomId === roomId);
    if (existing) return ack(cb, { callId: existing.id });
    const ct = clean(u, String(title || '')); if (ct.error) return ack(cb, { error: ct.error }); title = ct.text;
    const c = { id: crypto.randomBytes(6).toString('hex'), kind: 'room', title: String(title || room.name).slice(0, 80) || room.name, roomId, hostId: uid,
      speakers: new Set(), listeners: new Set(), consent: new Set(), muted: new Set(), invited: new Set(), createdAt: now() };
    calls.set(c.id, c);
    postMessage(roomId, uid, 'system', `${u.display_name} بدأ نقاشاً صوتياً «${c.title}» — اضغط انضم للحديث`);
    ack(cb, { callId: c.id });
  });

  socket.on('call:join', ({ callId, as }, cb) => {
    const c = calls.get(callId); const u = me();
    if (!c) return ack(cb, { error: 'انتهى هذا النقاش' });
    const current = userCall(uid);
    if (current && current.id !== callId) leaveCall(socket, uid, current.id);
    const wantSpeak = as === 'speaker';
    if (wantSpeak) {
      if (c.kind === 'direct' && !c.invited.has(uid)) return ack(cb, { error: 'هذه مكالمة بين عضوين؛ يمكنك الاستماع فقط إن كانت علنية' });
      if (c.roomId && canPost(getRoom.get(c.roomId), u)) return ack(cb, { error: canPost(getRoom.get(c.roomId), u) });
      if (c.speakers.size >= MAX_SPEAKERS && !c.speakers.has(uid)) return ack(cb, { error: `اكتمل عدد المتحدثين (${MAX_SPEAKERS}). يمكنك الاستماع` });
    } else if (!canSeeCall(c, u)) return ack(cb, { error: 'هذا النقاش خاص' });
    const wasPublic = isPublic(c);
    // المتحدثون الحاليون الذين يجب الاتصال بهم، والمستمعون الذين سيسمعون المتحدث الجديد
    const peers = wantSpeak ? [...c.speakers, ...c.listeners].filter(x => x !== uid) : [...c.speakers];
    c.listeners.delete(uid);
    if (wantSpeak) { c.speakers.add(uid); if (wasPublic && c.speakers.size > 1) c.consent.add(uid); } else c.listeners.add(uid);
    socket.join(`call:${c.id}`);
    socket.data.callId = c.id;
    ack(cb, { call: callView(c), peers, ice: iceServers(), role: wantSpeak ? 'speaker' : 'listener' });
    broadcastCall(c);
  });
  socket.on('call:leave', ({ callId }) => leaveCall(socket, uid, callId));
  socket.on('call:end', ({ callId }) => { const c = calls.get(callId); if (c && (c.hostId === uid || me().is_admin || (c.roomId && isModerator(getRoom.get(c.roomId), me())))) endCall(c); });
  socket.on('call:consent', ({ callId, allow }) => {
    const c = calls.get(callId); if (!c || !c.speakers.has(uid)) return;
    if (allow) c.consent.add(uid); else c.consent.delete(uid);
    if (!isPublic(c) && c.listeners.size) kickListeners(c);
    broadcastCall(c);
  });
  socket.on('call:mute', ({ callId, muted }) => { const c = calls.get(callId); if (!c || !c.speakers.has(uid)) return; muted ? c.muted.add(uid) : c.muted.delete(uid); broadcastCall(c); });
  socket.on('call:invite', ({ callId, to }) => {
    const c = calls.get(callId); if (!c || !c.speakers.has(uid)) return;
    c.invited.add(to);
    io.to(`user:${to}`).emit('call:invited', { callId, from: pu(uid), title: c.title });
  });
  // إشارات WebRTC
  socket.on('rtc:signal', ({ to, callId, data }) => {
    const c = calls.get(callId); if (!c) return;
    const inCall = (x) => c.speakers.has(x) || c.listeners.has(x);
    if (!inCall(uid) || !inCall(to)) return;
    io.to(`user:${to}`).emit('rtc:signal', { from: uid, callId, data });
  });

  socket.on('disconnect', () => {
    const set = online.get(uid); set?.delete(socket.id);
    if (set && set.size === 0) {
      online.delete(uid);
      setTimeout(() => { if (!online.has(uid)) { const c = userCall(uid); if (c) leaveCall(socket, uid, c.id); } }, 8000);
    }
  });
});

// ---------- اللوائح والقوانين ----------
const LAW_KIND = { nation: 'قانون قومي', state: 'لائحة ولائية', locality: 'أمر محلي' };
function lawScopeName(level, scope) {
  if (level === 'nation') return 'جمهورية السودان';
  if (level === 'state') return `ولاية ${S.STATE_MAP[scope]?.name || ''}`;
  return `محلية ${S.localityName(scope) || ''}، ولاية ${S.STATE_MAP[String(scope).split(':')[0]]?.name || ''}`;
}
// من يصدر ويلغي: الرئيس ورئيس الوزراء للقومي، الوالي للولاية، المعتمد (أو الوالي) للمحلية، والمشرف دائماً
function canLegislate(user, level, scope) {
  if (user.is_admin) return true;
  const off = userOffice(user.id); if (!off) return false;
  if (level === 'nation') return ['president', 'pm'].includes(off.id);
  if (level === 'state') return off.id === `wali:${scope}`;
  if (level === 'locality') return off.id === `mutamad:${scope}` || off.id === `wali:${String(scope).split(':')[0]}`;
  return false;
}
function lawView(l, user) {
  return { id: l.id, level: l.level, kind: LAW_KIND[l.level], scope: l.scope, scopeName: lawScopeName(l.level, l.scope), number: l.number, year: l.year,
    title: l.title, body: l.body, issuer: l.issuer_id ? pu(l.issuer_id) : null, issuerTitle: l.issuer_title, status: l.status,
    repealNote: l.repeal_note, repealedAt: l.repealed_at, createdAt: l.created_at, canRepeal: user ? l.status === 'active' && canLegislate(user, l.level, l.scope) : false };
}
const validScope = (level, scope) => level === 'nation' ? scope === 'nation' : level === 'state' ? !!S.STATE_MAP[scope] : level === 'locality' ? !!S.localityName(scope) : false;
app.get('/api/laws', auth, (req, res) => {
  const { level = '', scope = '', state = '' } = req.query;
  const rows = state
    ? q(`SELECT * FROM laws WHERE (level='state' AND scope=?) OR (level='locality' AND scope LIKE ?) ORDER BY status, level DESC, id DESC`).all(state, state + ':%')
    : q(`SELECT * FROM laws WHERE (?='' OR level=?) AND (?='' OR scope=?) ORDER BY status, id DESC LIMIT 200`).all(level, level, scope, scope);
  res.json({ laws: rows.map(l => lawView(l, req.user)), canIssue: level && scope ? canLegislate(req.user, level, scope) : state ? canLegislate(req.user, 'state', state) : false });
});
app.get('/api/laws/:id', auth, (req, res) => {
  const l = q(`SELECT * FROM laws WHERE id=?`).get(req.params.id); if (!l) return fail(res, 'اللائحة غير موجودة', 404);
  res.json(lawView(l, req.user));
});
app.post('/api/laws', auth, (req, res) => {
  const { level, scope, title, body } = req.body || {};
  if (!validScope(level, scope)) return fail(res, 'جهة الإصدار غير صحيحة');
  if (!canLegislate(req.user, level, scope)) return fail(res, level === 'nation' ? 'القوانين القومية يصدرها رئيس الدولة أو رئيس الوزراء' : level === 'state' ? 'لوائح الولاية يصدرها واليها' : 'أوامر المحلية يصدرها معتمدها أو والي الولاية', 403);
  const cl = cleanAll(req.user, { t: String(title || '').trim().slice(0, 140), b: String(body || '').trim().slice(0, 12000) });
  if (cl.error) return fail(res, cl.error);
  const { t, b } = cl.fields;
  if (t.length < 5) return fail(res, 'اكتب عنواناً واضحاً، مثل: لائحة تنظيم الأسواق الأسبوعية');
  if (b.length < 20) return fail(res, 'اكتب نص اللائحة ومواده');
  const year = new Date().getFullYear();
  const number = q(`SELECT COALESCE(MAX(number),0)+1 n FROM laws WHERE level=? AND scope=? AND year=?`).get(level, scope, year).n;
  const off = userOffice(req.user.id);
  const r = q(`INSERT INTO laws (level, scope, number, year, title, body, issuer_id, issuer_title, created_at) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(level, scope, number, year, t, b, req.user.id, off?.title || 'مشرف التطبيق', now());
  const room = level === 'nation' ? 'nation' : level === 'state' ? `state:${scope}` : `loc:${scope}`;
  postMessage(room, null, 'system', `📜 صدر ${LAW_KIND[level]} رقم ${number} لسنة ${year}: ${t}`);
  res.json(lawView(q(`SELECT * FROM laws WHERE id=?`).get(r.lastInsertRowid), req.user));
});
// ---------- أدوات المطور ----------
app.post('/api/admin/office', auth, adminOnly, (req, res) => {
  const office = S.OFFICE_MAP[req.body?.office_id]; if (!office) return fail(res, 'منصب غير معروف');
  const cur = officeHolder(office.id);
  if (req.body.remove) {
    if (!cur) return fail(res, 'المنصب شاغر أصلاً');
    q(`DELETE FROM office_holders WHERE office_id=?`).run(office.id);
    postMessage(scopeRoom(office), null, 'system', `أعفى مطور التطبيق ${pu(cur).name} من منصب ${office.title}. المنصب شاغر`);
    notify(cur, { kind: 'office', text: `أُعفيت من منصب ${office.title}` });
    return res.json({ ok: true });
  }
  const u = q(`SELECT id, display_name FROM users WHERE username=? COLLATE NOCASE AND deleted=0`).get(String(req.body.username || '').trim());
  if (!u) return fail(res, 'لا يوجد عضو بهذا الاسم');
  q(`DELETE FROM office_holders WHERE user_id=? OR office_id=?`).run(u.id, office.id);
  q(`INSERT INTO office_holders VALUES (?,?,?,?)`).run(office.id, u.id, now(), now() + TERM_DAYS * DAY);
  q(`UPDATE elections SET status='closed', winner_id=? WHERE office_id=? AND status='open'`).run(u.id, office.id);
  postMessage(scopeRoom(office), null, 'system', `عيّن مطور التطبيق ${u.display_name} في منصب ${office.title} لمدة ${TERM_DAYS} يوماً`);
  notify(u.id, { kind: 'office', text: `عُيّنت ${office.title}` });
  res.json({ ok: true });
});
app.post('/api/admin/results/:id/delete', auth, adminOnly, (req, res) => {
  const r = q(`SELECT id FROM results WHERE id=?`).get(req.params.id); if (!r) return fail(res, 'غير موجودة', 404);
  for (const t of ['result_events', 'result_comments', 'result_support']) q(`DELETE FROM ${t} WHERE result_id=?`).run(r.id);
  q(`UPDATE messages SET deleted=1 WHERE kind='result' AND ref_id=?`).run(r.id);
  q(`DELETE FROM results WHERE id=?`).run(r.id);
  res.json({ ok: true });
});
app.post('/api/admin/laws/:id/delete', auth, adminOnly, (req, res) => { q(`DELETE FROM laws WHERE id=?`).run(req.params.id); res.json({ ok: true }); });

app.post('/api/laws/:id/repeal', auth, (req, res) => {
  const l = q(`SELECT * FROM laws WHERE id=?`).get(req.params.id); if (!l) return fail(res, 'اللائحة غير موجودة', 404);
  if (l.status !== 'active') return fail(res, 'ملغاة من قبل');
  if (!canLegislate(req.user, l.level, l.scope)) return fail(res, 'الإلغاء لصاحب المنصب المختص', 403);
  q(`UPDATE laws SET status='repealed', repealed_by=?, repeal_note=?, repealed_at=? WHERE id=?`).run(req.user.id, String(req.body?.note || '').slice(0, 500), now(), l.id);
  const room = l.level === 'nation' ? 'nation' : l.level === 'state' ? `state:${l.scope}` : `loc:${l.scope}`;
  postMessage(room, null, 'system', `أُلغي ${LAW_KIND[l.level]} رقم ${l.number} لسنة ${l.year}: ${l.title}`);
  res.json(lawView(q(`SELECT * FROM laws WHERE id=?`).get(l.id), req.user));
});

// ---------- الميزانية ومؤشرات التنمية ----------
const canTransfer = (user) => !!user.is_admin || ['president', 'pm', 'minister:finance'].includes(userOffice(user.id)?.id);
app.get('/api/economy', auth, (req, res) => {
  const states = S.STATES.map(s => Econ.stateSummary(s.id)).sort((a, b) => b.index - a.index);
  res.json({ nation: Econ.nationSummary(), states, canTransfer: canTransfer(req.user), indicators: Econ.INDICATORS });
});
app.get('/api/economy/:scope', auth, (req, res) => {
  const scope = req.params.scope;
  if (scope !== 'nation' && !S.STATE_MAP[scope]) return fail(res, 'غير موجود', 404);
  const summary = scope === 'nation' ? Econ.nationSummary() : Econ.stateSummary(scope);
  res.json({ ...summary, ledger: Econ.ledger(scope, 20).map(t => ({ ...t, user: t.user_id ? pu(t.user_id) : null })), canTransfer: canTransfer(req.user) });
});
app.post('/api/economy/transfer', auth, (req, res) => {
  if (!canTransfer(req.user)) return fail(res, 'الدعم الاتحادي يقرره وزير المالية أو رئيس الوزراء أو رئيس الدولة', 403);
  const note = clean(req.user, String(req.body?.note || '').slice(0, 200)); if (note.error) return fail(res, note.error);
  const r = Econ.transfer(req.body?.state, Number(req.body?.amount), note.text, req.user.id);
  if (r.error) return fail(res, r.error);
  postMessage(`state:${req.body.state}`, null, 'system', `🏦 وصل دعم اتحادي لولاية ${S.STATE_MAP[req.body.state].name}: ${Econ.fmt(Number(req.body.amount))} مليون جنيه${note.text ? ' — ' + note.text : ''}`);
  const w = officeHolder(`wali:${req.body.state}`); if (w) notify(w, { kind: 'budget', text: `وصل دعم اتحادي لولايتك: ${Econ.fmt(Number(req.body.amount))} مليون جنيه` });
  res.json(Econ.stateSummary(req.body.state));
});

// ---------- الترتيب الأسبوعي والخريطة ----------
function weeklyScores() {
  const since = now() - 7 * DAY;
  const score = {};
  const add = (rows, w) => rows.forEach(r => { if (r.loc) score[r.loc] = (score[r.loc] || 0) + r.n * w; });
  add(q(`SELECT u.locality loc, COUNT(*) n FROM messages m JOIN users u ON u.id=m.user_id WHERE m.created_at>? AND m.kind IN ('text','voice') AND m.deleted=0 GROUP BY u.locality`).all(since), 1);
  add(q(`SELECT u.locality loc, COUNT(*) n FROM result_comments c JOIN users u ON u.id=c.user_id WHERE c.created_at>? GROUP BY u.locality`).all(since), 1);
  add(q(`SELECT locality loc, COUNT(*) n FROM results WHERE created_at>? GROUP BY locality`).all(since), 5);
  add(q(`SELECT locality loc, COUNT(*) n FROM results WHERE status='implemented' AND updated_at>? GROUP BY locality`).all(since), 20);
  add(q(`SELECT locality loc, COUNT(*) n FROM users WHERE created_at>? AND deleted=0 GROUP BY locality`).all(since), 3);
  return score;
}
app.get('/api/ranks', auth, (req, res) => {
  const sc = weeklyScores();
  const locs = Object.entries(sc).map(([id, v]) => ({ id, name: S.localityName(id), state: id.split(':')[0], stateName: S.STATE_MAP[id.split(':')[0]]?.name, score: Math.round(v) }))
    .filter(l => l.name).sort((a, b) => b.score - a.score);
  const states = S.STATES.map(s => {
    const e = Econ.stateSummary(s.id);
    return { id: s.id, name: s.name, score: Math.round(Object.entries(sc).filter(([k]) => k.startsWith(s.id + ':')).reduce((a, [, v]) => a + v, 0)), index: e.index,
      users: q(`SELECT COUNT(*) n FROM users WHERE state=? AND deleted=0`).get(s.id).n, done: q(`SELECT COUNT(*) n FROM results WHERE state=? AND status='implemented'`).get(s.id).n, balance: e.balance };
  });
  const myRank = locs.findIndex(l => l.id === req.user.locality);
  res.json({ localities: locs.slice(0, 20), states, mine: { locality: req.user.locality, name: S.localityName(req.user.locality), rank: myRank >= 0 ? myRank + 1 : null, score: Math.round(sc[req.user.locality] || 0) } });
});

// ---------- الاستطلاعات ----------
function pollEligible(room, user) {
  if (room.kind === 'nation') return true;
  if (room.kind === 'state') return user.state === room.scope;
  if (room.kind === 'locality') return user.locality === room.scope;
  return !!isMember.get(room.id, user.id);
}
function pollView(p, user) {
  const room = getRoom.get(p.room_id);
  const options = JSON.parse(p.options);
  const counts = options.map(() => 0);
  q(`SELECT option, COUNT(*) n FROM poll_votes WHERE poll_id=? GROUP BY option`).all(p.id).forEach(r => { if (counts[r.option] !== undefined) counts[r.option] = r.n; });
  const mine = q(`SELECT option FROM poll_votes WHERE poll_id=? AND user_id=?`).get(p.id, user.id);
  return { id: p.id, room: p.room_id, question: p.question, options, counts, total: counts.reduce((a, b) => a + b, 0), myVote: mine ? mine.option : null,
    closed: now() > p.closes_at, closesAt: p.closes_at, creator: pu(p.creator_id), canVote: room ? pollEligible(room, user) : false,
    who: room?.kind === 'locality' ? `مواطنو محلية ${S.localityName(room.scope)}` : room?.kind === 'state' ? `مواطنو ولاية ${S.STATE_MAP[room.scope]?.name}` : room?.kind === 'nation' ? 'كل الأعضاء' : 'أعضاء المجموعة' };
}
app.post('/api/polls', auth, (req, res) => {
  const room = getRoom.get(req.body?.room_id);
  if (!room || room.kind === 'dm') return fail(res, 'الاستطلاع في الساحات والمجموعات');
  if (!isModerator(room, req.user)) return fail(res, room.kind === 'group' ? 'الاستطلاع لقائد المجموعة' : 'الاستطلاع لصاحب المنصب الذي يدير الساحة', 403);
  const opts = (Array.isArray(req.body.options) ? req.body.options : []).map(o => String(o).trim().slice(0, 80)).filter(Boolean).slice(0, 6);
  const cl = cleanAll(req.user, { qn: String(req.body.question || '').trim().slice(0, 200), ...Object.fromEntries(opts.map((o, i) => ['o' + i, o])) });
  if (cl.error) return fail(res, cl.error);
  if (cl.fields.qn.length < 5) return fail(res, 'اكتب السؤال');
  if (opts.length < 2) return fail(res, 'اكتب خيارين على الأقل');
  const hours = Math.min(168, Math.max(1, Number(req.body.hours) || 24));
  const r = q(`INSERT INTO polls (room_id, creator_id, question, options, closes_at, created_at) VALUES (?,?,?,?,?,?)`)
    .run(room.id, req.user.id, cl.fields.qn, JSON.stringify(opts.map((_, i) => cl.fields['o' + i])), now() + hours * HOUR, now());
  postMessage(room.id, req.user.id, 'poll', cl.fields.qn, { refId: r.lastInsertRowid });
  res.json(pollView(q(`SELECT * FROM polls WHERE id=?`).get(r.lastInsertRowid), req.user));
});
app.get('/api/polls/:id', auth, (req, res) => {
  const p = q(`SELECT * FROM polls WHERE id=?`).get(req.params.id); if (!p) return fail(res, 'الاستطلاع غير موجود', 404);
  if (!canAccessRoom(getRoom.get(p.room_id), req.user)) return fail(res, 'غير متاح', 403);
  res.json(pollView(p, req.user));
});
app.post('/api/polls/:id/vote', auth, (req, res) => {
  const p = q(`SELECT * FROM polls WHERE id=?`).get(req.params.id); if (!p) return fail(res, 'الاستطلاع غير موجود', 404);
  if (now() > p.closes_at) return fail(res, 'أُغلق الاستطلاع');
  const room = getRoom.get(p.room_id);
  if (!room || !pollEligible(room, req.user)) return fail(res, 'التصويت هنا لأهل هذه المنطقة أو المجموعة فقط');
  const opt = Number(req.body?.option);
  if (!(opt >= 0 && opt < JSON.parse(p.options).length)) return fail(res, 'اختر خياراً');
  q(`INSERT INTO poll_votes VALUES (?,?,?) ON CONFLICT(poll_id, user_id) DO UPDATE SET option=excluded.option`).run(p.id, req.user.id, opt);
  io.to(`room:${p.room_id}`).emit('poll:update', { id: p.id });
  res.json(pollView(p, req.user));
});

// ---------- أدوات المشرف: الكلمات والحسابات المشبوهة ----------
app.get('/api/admin/words', auth, adminOnly, (req, res) => res.json({ custom: q(`SELECT word, level FROM banned_words ORDER BY created_at DESC`).all(), defaults: { block: Mod.DEFAULT_WORDS.block.length, mask: Mod.DEFAULT_WORDS.mask.length },
  strikes: q(`SELECT s.user_id, COUNT(*) n, MAX(s.created_at) last FROM mod_strikes s WHERE s.created_at>? GROUP BY s.user_id ORDER BY n DESC LIMIT 10`).all(now() - 7 * DAY).map(r => ({ user: pu(r.user_id), n: r.n, last: r.last })) }));
app.post('/api/admin/words', auth, adminOnly, (req, res) => {
  const w = Mod.norm(String(req.body?.word || '').trim()).slice(0, 40);
  if (w.length < 2) return fail(res, 'اكتب الكلمة');
  if (req.body.remove) q(`DELETE FROM banned_words WHERE word=?`).run(w);
  else q(`INSERT OR REPLACE INTO banned_words VALUES (?,?,?)`).run(w, req.body.level === 'block' ? 'block' : 'mask', now());
  Mod.reload(); res.json({ ok: true });
});
app.get('/api/admin/suspicious', auth, adminOnly, (req, res) => {
  const sameDevice = q(`SELECT device_id, COUNT(*) n, GROUP_CONCAT(id) ids FROM users WHERE device_id IS NOT NULL AND deleted=0 GROUP BY device_id HAVING n>1 ORDER BY n DESC LIMIT 20`).all()
    .map(r => ({ count: r.n, users: r.ids.split(',').map(Number).map(pu) }));
  const votes = q(`SELECT election_id, device_id, COUNT(*) n, GROUP_CONCAT(voter_id) ids FROM votes WHERE device_id IS NOT NULL GROUP BY election_id, device_id HAVING n>1 ORDER BY n DESC LIMIT 20`).all()
    .map(r => { const e = q(`SELECT office_id, status FROM elections WHERE id=?`).get(r.election_id); return { office: S.OFFICE_MAP[e.office_id]?.title, status: e.status, count: r.n, voters: r.ids.split(',').map(Number).map(pu) }; });
  res.json({ sameDevice, votes });
});
app.get('/api/status', (req, res) => res.json({ turn: hasTurn() }));

// ---------- الكمساري: محرك داخلي يقرأ بيانات التطبيق ----------
const kumsariCtx = { q, pu, S, officeHolder, userOffice, online, calls: () => calls, STATUS, deciders, lawView, isPublic: (c) => isPublic(c), Econ, weeklyScores, eligibility };
app.post('/api/kumsari/ask', auth, (req, res) => {
  if (limited('kq:' + req.user.id, 40, 60e3)) return fail(res, 'أسئلة كثيرة في دقيقة، تمهّل قليلاً', 429);
  try { res.json(Kumsari.ask(kumsariCtx, req.user, String(req.body?.q || ''))); }
  catch (e) { console.error('kumsari', e); fail(res, 'ما فهمت السؤال، جرّب صياغة أخرى', 500); }
});
app.post('/api/kumsari/check', auth, (req, res) => res.json(Kumsari.checkDraft(req.body || {})));

// ---------- الإشعارات ----------
app.get('/api/push/key', (req, res) => res.json({ key: Push.publicKey }));
app.post('/api/push/subscribe', auth, (req, res) => res.json({ ok: Push.subscribe(req.user.id, req.body?.subscription) }));
app.post('/api/push/unsubscribe', auth, (req, res) => { Push.unsubscribe(req.body?.endpoint || ''); res.json({ ok: true }); });

// ---------- الإبلاغ والحظر ----------
app.post('/api/report', auth, (req, res) => {
  const { kind, target_id, reason } = req.body || {};
  if (limited('report:' + req.user.id, 20, DAY)) return fail(res, 'بلاغات كثيرة اليوم', 429);
  let targetUser = null;
  if (kind === 'message') { const m = q(`SELECT user_id FROM messages WHERE id=?`).get(target_id); if (!m) return fail(res, 'الرسالة غير موجودة'); targetUser = m.user_id; }
  else if (kind === 'user') { if (!userById.get(target_id)) return fail(res, 'العضو غير موجود'); targetUser = Number(target_id); }
  else if (kind === 'result') { const r = q(`SELECT author_id FROM results WHERE id=?`).get(target_id); if (!r) return fail(res, 'النتيجة غير موجودة'); targetUser = r.author_id; }
  else return fail(res, 'نوع البلاغ غير معروف');
  q(`INSERT INTO reports (reporter_id, kind, target_id, target_user, reason, created_at) VALUES (?,?,?,?,?,?)`)
    .run(req.user.id, kind, String(target_id), targetUser, String(reason || '').slice(0, 500), now());
  q(`SELECT id FROM users WHERE is_admin=1`).all().forEach(a => notify(a.id, { kind: 'report', text: 'بلاغ جديد ينتظر المراجعة' }));
  res.json({ ok: true });
});
app.get('/api/blocks', auth, (req, res) => res.json(q(`SELECT blocked_id FROM blocks WHERE user_id=?`).all(req.user.id).map(r => r.blocked_id)));
app.post('/api/block', auth, (req, res) => {
  const id = Number(req.body?.user_id);
  if (!userById.get(id) || id === req.user.id) return fail(res, 'اختر عضواً آخر');
  if (req.body.block === false) q(`DELETE FROM blocks WHERE user_id=? AND blocked_id=?`).run(req.user.id, id);
  else q(`INSERT OR IGNORE INTO blocks VALUES (?,?,?)`).run(req.user.id, id, now());
  res.json(q(`SELECT blocked_id FROM blocks WHERE user_id=?`).all(req.user.id).map(r => r.blocked_id));
});
app.get('/api/admin/reports', auth, adminOnly, (req, res) => {
  const rows = q(`SELECT * FROM reports WHERE status='open' ORDER BY id DESC LIMIT 100`).all();
  res.json(rows.map(r => {
    const msg = r.kind === 'message' ? q(`SELECT * FROM messages WHERE id=?`).get(r.target_id) : null;
    const result = r.kind === 'result' ? q(`SELECT id, title FROM results WHERE id=?`).get(r.target_id) : null;
    return { id: r.id, kind: r.kind, reason: r.reason, at: r.created_at, reporter: pu(r.reporter_id), target: r.target_user ? pu(r.target_user) : null,
      message: msg ? msgView(msg) : null, result, reportsAgainst: q(`SELECT COUNT(*) n FROM reports WHERE target_user=?`).get(r.target_user).n };
  }));
});
app.post('/api/admin/reports/:id', auth, adminOnly, (req, res) => {
  const r = q(`SELECT * FROM reports WHERE id=?`).get(req.params.id); if (!r) return fail(res, 'البلاغ غير موجود');
  const { action } = req.body || {};
  if (action === 'delete_message' && r.kind === 'message') {
    const m = q(`SELECT * FROM messages WHERE id=?`).get(r.target_id);
    if (m) { q(`UPDATE messages SET deleted=1 WHERE id=?`).run(m.id); io.to(`room:${m.room_id}`).emit('msg:deleted', { id: m.id, room: m.room_id }); }
  } else if (action === 'ban' && r.target_user) {
    banUser(r.target_user, true);
  } else if (action !== 'dismiss') return fail(res, 'إجراء غير معروف');
  q(`UPDATE reports SET status='resolved', resolved_by=?, resolution=? WHERE id=?`).run(req.user.id, action, r.id);
  if (action === 'ban') q(`UPDATE reports SET status='resolved', resolved_by=?, resolution='ban' WHERE target_user=? AND status='open'`).run(req.user.id, r.target_user);
  res.json({ ok: true });
});
app.post('/api/admin/ban', auth, adminOnly, (req, res) => {
  const u = q(`SELECT id, is_admin FROM users WHERE username=?`).get(String(req.body?.username || '').trim());
  if (!u) return fail(res, 'لا يوجد عضو بهذا الاسم');
  if (u.is_admin) return fail(res, 'لا يمكن إيقاف مشرف');
  banUser(u.id, req.body.ban !== false);
  res.json({ ok: true });
});
function banUser(uid, ban) {
  q(`UPDATE users SET banned=? WHERE id=?`).run(ban ? 1 : 0, uid);
  if (!ban) return;
  q(`DELETE FROM sessions WHERE user_id=?`).run(uid);
  const off = userOffice(uid);
  if (off) { q(`DELETE FROM office_holders WHERE user_id=?`).run(uid); postMessage(scopeRoom(off), null, 'system', `أُوقف حساب ${off.title} لمخالفة شروط الاستخدام. المنصب شاغر`); }
  q(`DELETE FROM candidates WHERE user_id=? AND election_id IN (SELECT id FROM elections WHERE status='open')`).run(uid);
  for (const sid of socketsOf(uid)) io.sockets.sockets.get(sid)?.disconnect(true);
}

// ---------- حذف الحساب (تشترطه المتاجر) ----------
app.post('/api/me/delete', auth, (req, res) => {
  const u = q(`SELECT * FROM users WHERE id=?`).get(req.user.id);
  const confirmed = u.google_sub ? (req.body?.password ? hash(req.body.password, u.salt) === u.pass_hash : String(req.body?.confirm || '').toLowerCase() === u.username.toLowerCase()) : hash(req.body?.password || '', u.salt) === u.pass_hash;
  if (!confirmed) return fail(res, u.google_sub ? 'اكتب اسم المستخدم للتأكيد' : 'كلمة المرور غير صحيحة');
  const uid = u.id;
  const off = userOffice(uid);
  if (off) { q(`DELETE FROM office_holders WHERE user_id=?`).run(uid); postMessage(scopeRoom(off), null, 'system', `أصبح منصب ${off.title} شاغراً. باب الترشح مفتوح`); }
  for (const m of q(`SELECT audio FROM messages WHERE user_id=? AND audio IS NOT NULL`).all(uid)) { try { fs.unlinkSync(path.join(DATA_DIR, 'voice', path.basename(m.audio))); } catch {} }
  q(`UPDATE messages SET deleted=1, body=NULL, audio=NULL WHERE user_id=?`).run(uid);
  q(`DELETE FROM result_comments WHERE user_id=?`).run(uid);
  q(`DELETE FROM result_support WHERE user_id=?`).run(uid);
  q(`DELETE FROM results WHERE author_id=? AND status='open'`).run(uid);
  q(`DELETE FROM candidates WHERE user_id=? AND election_id IN (SELECT id FROM elections WHERE status='open')`).run(uid);
  q(`DELETE FROM room_members WHERE user_id=?`).run(uid);
  q(`DELETE FROM sessions WHERE user_id=?`).run(uid);
  q(`DELETE FROM push_subs WHERE user_id=?`).run(uid);
  q(`DELETE FROM blocks WHERE user_id=? OR blocked_id=?`).run(uid, uid);
  q(`UPDATE users SET deleted=1, display_name='حساب محذوف', username=?, pass_hash='-', salt='-' WHERE id=?`).run(`deleted_${uid}_${crypto.randomBytes(3).toString('hex')}`, uid);
  for (const sid of socketsOf(uid)) io.sockets.sockets.get(sid)?.disconnect(true);
  res.json({ ok: true });
});

// ---------- صفحات عامة وربط متجر Google Play ----------
function legal(file) {
  return (req, res) => {
    const email = process.env.CONTACT_EMAIL;
    const contact = 'من داخل التطبيق: استخدم زر «إبلاغ» أو راسل مشرف التطبيق' + (email ? `، أو عبر البريد <a href="mailto:${email}">${email}</a>` : '') + '.';
    res.type('html').send(fs.readFileSync(path.join(__dirname, 'src', 'legal', file), 'utf8').replace(/\{\{CONTACT\}\}/g, contact));
  };
}
app.get(['/privacy', '/privacy.html'], legal('privacy.html'));
app.get(['/terms', '/terms.html'], legal('terms.html'));
app.get('/.well-known/assetlinks.json', (req, res) => {
  const pkg = process.env.ANDROID_PACKAGE, sha = process.env.ANDROID_CERT_SHA256;
  res.json(pkg && sha ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: sha.split(',').map(s => s.trim()) } }] : []);
});

// ---------- نسخة احتياطية يومية لقاعدة البيانات ----------
function backup() {
  try {
    const dir = path.join(DATA_DIR, 'backups'); fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `shamarat-${new Date().toISOString().slice(0, 10)}.db`);
    if (fs.existsSync(file)) return;
    db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    fs.readdirSync(dir).filter(f => f.endsWith('.db')).sort().slice(0, -7).forEach(f => fs.unlinkSync(path.join(dir, f)));
  } catch (e) { console.error('backup', e.message); }
}
setTimeout(backup, 30e3); setInterval(backup, 6 * HOUR);

app.get('/healthz', (req, res) => res.send('ok'));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
server.listen(PORT, () => console.log(`شمارات سودانية يعمل على المنفذ ${PORT}`));
