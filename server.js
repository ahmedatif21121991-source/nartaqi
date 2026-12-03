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

const PORT = process.env.PORT || 3000;
const ELECTION_HOURS = Number(process.env.ELECTION_HOURS || 48);   // مدة الاقتراع
const TERM_DAYS = Number(process.env.TERM_DAYS || 30);             // مدة الولاية في المنصب
const MAX_SPEAKERS = 10;
const HOUR = 3600e3, DAY = 24 * HOUR;
const now = () => Date.now();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 1e6 });
app.use(express.json({ limit: '200kb' }));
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
const userById = q(`SELECT id, username, display_name, state, locality, is_admin FROM users WHERE id=?`);
const holderOf = q(`SELECT user_id FROM office_holders WHERE office_id=?`);
const officeOfUser = q(`SELECT office_id FROM office_holders WHERE user_id=?`);
const online = new Map(); // userId -> Set(socketId)

function officeHolder(officeId) { const r = holderOf.get(officeId); return r ? r.user_id : null; }
function userOffice(uid) { const r = officeOfUser.get(uid); return r ? S.OFFICE_MAP[r.office_id] : null; }
function publicUser(u) {
  if (!u) return null;
  const off = userOffice(u.id);
  const st = S.STATE_MAP[u.state];
  return {
    id: u.id, name: u.display_name, username: u.username, state: u.state, stateName: st?.name,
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
  if (!req.user) return fail(res, 'الحساب غير موجود', 401);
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
function canAccessRoom(room, user) {
  if (!room) return false;
  if (['nation', 'state', 'locality'].includes(room.kind)) return true;
  if (room.kind === 'group' && room.is_open) return true;
  return !!isMember.get(room.id, user.id);
}
function roomView(room, user) {
  const members = q(`SELECT user_id FROM room_members WHERE room_id=?`).all(room.id).map(r => r.user_id);
  let name = room.name;
  if (room.kind === 'dm') { const other = members.find(m => m !== user.id); name = pu(other)?.name || 'محادثة'; }
  const last = q(`SELECT body, kind, created_at FROM messages WHERE room_id=? AND deleted=0 ORDER BY id DESC LIMIT 1`).get(room.id);
  return {
    id: room.id, kind: room.kind, scope: room.scope, name, topic: room.topic, ownerId: room.owner_id,
    isOpen: !!room.is_open, maxMembers: room.max_members, locked: !!room.locked,
    memberCount: members.length, isMember: members.includes(user.id),
    moderators: roomModerators(room).map(pu).filter(Boolean), canModerate: isModerator(room, user),
    pinned: room.pinned_msg_id ? msgView(q(`SELECT * FROM messages WHERE id=?`).get(room.pinned_msg_id)) : null,
    last: last ? { text: last.kind === 'voice' ? '🎙 رسالة صوتية' : last.body, at: last.created_at } : null,
    liveCall: [...calls.values()].find(c => c.roomId === room.id) ? true : false,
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
function notify(userId, payload) { io.to(`user:${userId}`).emit('notify', payload); }

// ---------- الحسابات ----------
app.get('/api/meta', (req, res) => {
  res.json({
    states: S.STATES.map(s => ({ id: s.id, name: s.name, capital: s.capital, localities: s.localities.map((l, i) => ({ id: S.localityId(s.id, i), name: l })) })),
    ministries: S.MINISTRIES, electionHours: ELECTION_HOURS, termDays: TERM_DAYS, maxSpeakers: MAX_SPEAKERS,
    ice: iceServers(),
  });
});
function iceServers() {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  if (process.env.TURN_URL) list.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USER, credential: process.env.TURN_PASS });
  return list;
}

app.post('/api/register', (req, res) => {
  const { username, password, display_name, state, locality } = req.body || {};
  if (!/^[\w؀-ۿ.]{3,24}$/.test(username || '')) return fail(res, 'اسم المستخدم من 3 إلى 24 حرفاً، بلا مسافات');
  if (!password || password.length < 6) return fail(res, 'كلمة المرور 6 أحرف على الأقل');
  const dn = String(display_name || '').trim().slice(0, 40);
  if (dn.length < 2) return fail(res, 'اكتب اسمك الذي يظهر للأعضاء');
  if (!S.STATE_MAP[state] || !S.localityName(locality) || !locality.startsWith(state + ':')) return fail(res, 'اختر ولايتك ومحليتك');
  if (q(`SELECT 1 FROM users WHERE username=?`).get(username)) return fail(res, 'اسم المستخدم مستخدم من قبل، اختر غيره');
  const salt = crypto.randomBytes(16).toString('hex');
  const first = !q(`SELECT 1 FROM users LIMIT 1`).get();
  const admins = (process.env.ADMIN_USERS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  const isAdmin = first || admins.includes(username.toLowerCase()) ? 1 : 0;
  const r = q(`INSERT INTO users (username, pass_hash, salt, display_name, state, locality, is_admin, created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(username, hash(password, salt), salt, dn, state, locality, isAdmin, now());
  const token = crypto.randomBytes(24).toString('hex');
  q(`INSERT INTO sessions VALUES (?,?,?)`).run(token, r.lastInsertRowid, now());
  res.json({ token, user: pu(r.lastInsertRowid) });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body || {};
  const u = q(`SELECT * FROM users WHERE username=?`).get(username || '');
  if (!u || hash(password || '', u.salt) !== u.pass_hash) return fail(res, 'اسم المستخدم أو كلمة المرور غير صحيحة');
  const token = crypto.randomBytes(24).toString('hex');
  q(`INSERT INTO sessions VALUES (?,?,?)`).run(token, u.id, now());
  res.json({ token, user: pu(u.id) });
});
app.post('/api/logout', auth, (req, res) => { q(`DELETE FROM sessions WHERE token=?`).run(req.get('x-token')); res.json({ ok: true }); });
app.get('/api/me', auth, (req, res) => res.json({ user: pu(req.user.id), inbox: inboxFor(req.user).length + followupsFor(req.user).length }));
app.post('/api/me/password', auth, (req, res) => {
  const { old_password, new_password } = req.body || {};
  const u = q(`SELECT * FROM users WHERE id=?`).get(req.user.id);
  if (hash(old_password || '', u.salt) !== u.pass_hash) return fail(res, 'كلمة المرور الحالية غير صحيحة');
  if (!new_password || new_password.length < 6) return fail(res, 'كلمة المرور الجديدة 6 أحرف على الأقل');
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
  const u = q(`SELECT id FROM users WHERE username=?`).get(String(username || '').trim());
  if (!u) return fail(res, 'لا يوجد عضو بهذا الاسم');
  if (!new_password || new_password.length < 6) return fail(res, 'كلمة المرور الجديدة 6 أحرف على الأقل');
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
  let rows = q(`SELECT id FROM users WHERE (display_name LIKE ? OR username LIKE ?) AND (?='' OR state=?) ORDER BY id DESC LIMIT 200`)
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
  const p = String(platform || '').trim().slice(0, 600);
  if (p.length < 10) return fail(res, 'اكتب برنامجك الانتخابي في سطرين على الأقل');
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
  if (!q(`SELECT 1 FROM candidates WHERE election_id=? AND user_id=?`).get(e.id, req.body.candidate_id)) return fail(res, 'المرشح غير موجود');
  q(`INSERT INTO votes VALUES (?,?,?) ON CONFLICT(election_id, voter_id) DO UPDATE SET candidate_id=excluded.candidate_id`).run(e.id, req.user.id, req.body.candidate_id);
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
  if (!canAccessRoom(room, req.user)) return fail(res, 'هذه المجموعة مغلقة', 403);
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
  const n = String(name || '').trim().slice(0, 50);
  if (n.length < 3) return fail(res, 'اكتب اسماً للمجموعة');
  const id = 'g:' + crypto.randomBytes(6).toString('hex');
  const max = Math.min(50, Math.max(2, Number(max_members) || 10));
  q(`INSERT INTO rooms (id, kind, scope, name, topic, owner_id, is_open, max_members, created_at) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(id, 'group', req.user.state, n, String(topic || '').slice(0, 200), req.user.id, is_open ? 1 : 0, max, now());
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
  if (!other || other.id === req.user.id) return fail(res, 'اختر عضواً آخر');
  const [a, b] = [req.user.id, other.id].sort((x, y) => x - y);
  const id = `dm:${a}:${b}`;
  if (!getRoom.get(id)) {
    q(`INSERT INTO rooms (id, kind, name, max_members, is_open, created_at) VALUES (?,?,?,?,?,?)`).run(id, 'dm', 'محادثة', 2, 0, now());
    q(`INSERT INTO room_members VALUES (?,?)`).run(id, a);
    q(`INSERT INTO room_members VALUES (?,?)`).run(id, b);
  }
  res.json(roomView(getRoom.get(id), req.user));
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
  if (room.locked && !isModerator(room, user)) return 'صاحب المنصب أوقف الكتابة في هذه الساحة مؤقتاً';
  return null;
}
// رسالة صوتية: الجسم ملف صوت خام
app.post('/api/rooms/:id/voice', auth, express.raw({ type: () => true, limit: '4mb' }), (req, res) => {
  const room = getRoom.get(req.params.id);
  const err = room ? canPost(room, req.user) : 'القاعة غير موجودة'; if (err) return fail(res, err);
  if (!req.body || req.body.length < 500) return fail(res, 'التسجيل قصير جداً');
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
  return d.includes(user.id) || (!!user.is_admin && d.length === 0);
}
function resultView(r, user, full = false) {
  const support = q(`SELECT COUNT(*) n FROM result_support WHERE result_id=?`).get(r.id).n;
  const comments = q(`SELECT COUNT(*) n FROM result_comments WHERE result_id=?`).get(r.id).n;
  const v = { id: r.id, title: r.title, sector: r.sector, sectorName: S.MINISTRIES.find(m => m.id === r.sector)?.sector,
    summary: r.summary, state: r.state, stateName: S.STATE_MAP[r.state]?.name, locality: r.locality, localityName: S.localityName(r.locality),
    status: r.status, statusName: STATUS[r.status], author: pu(r.author_id), createdAt: r.created_at, updatedAt: r.updated_at,
    support, comments, iSupport: !!q(`SELECT 1 FROM result_support WHERE result_id=? AND user_id=?`).get(r.id, user.id),
    canDecide: canDecide(r, user), implLevel: r.impl_level, deciders: deciders(r).map(pu), sourceRoom: r.source_room };
  if (full) {
    v.body = r.body;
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
  const { title, sector, summary, body, locality, source_room } = req.body || {};
  const t = String(title || '').trim().slice(0, 120), b = String(body || '').trim().slice(0, 8000);
  if (t.length < 5) return fail(res, 'اكتب عنواناً واضحاً للنتيجة، مثل: دراسة محصول القمح في الولاية الشمالية');
  if (b.length < 30) return fail(res, 'اكتب تفاصيل النتيجة: المشكلة، الحل المقترح، والتكلفة أو الأثر المتوقع');
  if (!S.MINISTRIES.find(m => m.id === sector)) return fail(res, 'اختر القطاع');
  const loc = S.localityName(locality) ? locality : req.user.locality;
  const r = q(`INSERT INTO results (title, sector, summary, body, author_id, state, locality, source_room, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)`)
    .run(t, sector, String(summary || '').slice(0, 300), b, req.user.id, loc.split(':')[0], loc, source_room || null, now(), now());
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
  q(`UPDATE results SET status=?, impl_level=?, updated_at=? WHERE id=?`).run(next, level, now(), r.id);
  const row = q(`SELECT * FROM results WHERE id=?`).get(r.id);
  logEvent(row, req.user, action, n);
  notify(r.author_id, { kind: 'result', id: r.id, text: `«${r.title}»: ${STATUS[next]}` });
  deciders(row).forEach(uid => notify(uid, { kind: 'result', id: r.id, text: `طلب مرفوع إليك: ${r.title}` }));
  if (next === 'approved_state') postMessage(`state:${r.state}`, null, 'result', `✅ الوالي اعتمد النتيجة: ${r.title}`, { refId: r.id });
  if (next === 'approved_national') postMessage('nation', null, 'result', `✅ المركز اعتمد النتيجة: ${r.title}`, { refId: r.id });
  if (action === 'start') postMessage(r.impl_level === 'national' || r.status === 'approved_national' ? 'nation' : `state:${r.state}`, null, 'result', `🛠 بدأ تنفيذ: ${r.title}`, { refId: r.id });
  if (action === 'done') { postMessage(`loc:${r.locality}`, null, 'result', `🎉 تم تنفيذ: ${r.title}`, { refId: r.id }); postMessage('nation', null, 'result', `🎉 تم تنفيذ نتيجة من محلية ${S.localityName(r.locality)}: ${r.title}`, { refId: r.id }); }
  if (next === 'at_center') postMessage('nation', null, 'result', `ولاية ${S.STATE_MAP[r.state].name} تطلب دعم المركز: ${r.title}`, { refId: r.id });
  res.json(resultView(row, req.user, true));
});
app.post('/api/results/:id/comment', auth, (req, res) => {
  const b = String(req.body?.body || '').trim().slice(0, 1500);
  if (b.length < 2) return fail(res, 'اكتب رأيك');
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
  socket.uid = s.user_id; next();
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
    const m = postMessage(roomId, uid, 'text', text);
    if (room.kind === 'dm') { const other = room.id.split(':').slice(1).map(Number).find(x => x !== uid); notify(other, { kind: 'dm', room: room.id, text: `${u.display_name}: ${text.slice(0, 60)}` }); }
    ack(cb, { ok: true, msg: m });
  });

  // --- طلب مكالمة ثنائية ---
  socket.on('call:request', ({ to }, cb) => {
    const target = userById.get(to);
    if (!target || to === uid) return ack(cb, { error: 'اختر عضواً آخر' });
    if (!online.has(to)) return ack(cb, { error: 'العضو غير متصل الآن. أرسل له رسالة كتابية' });
    if (userCall(to)) return ack(cb, { error: 'العضو في نقاش صوتي آخر الآن' });
    const reqId = crypto.randomBytes(6).toString('hex');
    requests.set(reqId, { from: uid, to, at: now() });
    io.to(`user:${to}`).emit('call:incoming', { reqId, from: pu(uid) });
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

app.get('/healthz', (req, res) => res.send('ok'));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
server.listen(PORT, () => console.log(`شمارات سودانية يعمل على المنفذ ${PORT}`));
