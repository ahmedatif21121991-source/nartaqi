// الحسابات: قواعد اسم المستخدم وكلمة المرور، والاقتراحات، والدخول بحساب Google
const crypto = require('crypto');
const { q } = require('./db');

// اسم المستخدم: حروف إنجليزية صغيرة وأرقام و _ و . ، يبدأ بحرف، من 3 إلى 20
const USERNAME_RE = /^[a-z][a-z0-9_.]{2,19}$/;
function usernameProblem(u) {
  u = String(u || '');
  if (!u) return 'اكتب اسم المستخدم';
  if (/[A-Z]/.test(u)) return 'استعمل حروفاً صغيرة فقط (a-z)';
  if (/[؀-ۿ]/.test(u)) return 'اسم المستخدم بالحروف الإنجليزية؛ اسمك العربي يظهر للأعضاء في خانة الاسم';
  if (/\s/.test(u)) return 'بدون مسافات؛ استعمل _ بين الكلمات';
  if (!/^[a-z]/.test(u)) return 'يبدأ بحرف إنجليزي';
  if (/[^a-z0-9_.]/.test(u)) return 'المسموح: حروف إنجليزية صغيرة وأرقام و _ و . فقط';
  if (u.length < 3) return '3 أحرف على الأقل';
  if (u.length > 20) return '20 حرفاً على الأكثر';
  if (/[_.]{2,}/.test(u) || /[_.]$/.test(u)) return 'لا تكرر _ أو . ولا تنهِ الاسم بهما';
  return null;
}
const taken = (u) => !!q(`SELECT 1 FROM users WHERE username=? COLLATE NOCASE`).get(u);

// تحويل الاسم العربي إلى حروف إنجليزية بالنطق السوداني الشائع
const AR = { 'ا': 'a', 'أ': 'a', 'إ': 'e', 'آ': 'a', 'ء': '', 'ؤ': 'o', 'ئ': 'e', 'ب': 'b', 'ت': 't', 'ث': 's', 'ج': 'j', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'g', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'ة': 'a', 'و': 'w', 'ي': 'y', 'ى': 'a' };
const KNOWN = { 'محمد': 'mohamed', 'احمد': 'ahmed', 'أحمد': 'ahmed', 'محمود': 'mahmoud', 'عبدالله': 'abdalla', 'عبد': 'abd', 'الله': 'alla', 'علي': 'ali', 'عمر': 'omer', 'عثمان': 'osman', 'مصطفى': 'mustafa', 'حسن': 'hassan', 'حسين': 'hussein', 'ابراهيم': 'ibrahim', 'إبراهيم': 'ibrahim', 'يوسف': 'yousif', 'سارة': 'sara', 'فاطمة': 'fatima', 'مريم': 'mariam', 'آمنة': 'amna', 'امنة': 'amna', 'خالد': 'khalid', 'عاطف': 'atif', 'نفيسة': 'nafisa', 'منى': 'mona', 'هبة': 'hiba', 'الطيب': 'eltayeb', 'عوض': 'awad', 'صلاح': 'salah', 'الدين': 'eldin', 'عادل': 'adil', 'كمال': 'kamal' };
function translit(word) {
  if (KNOWN[word]) return KNOWN[word];
  let w = word.replace(/^ال/, 'el');
  let out = '';
  for (const ch of w) out += AR[ch] ?? (/[a-z0-9]/i.test(ch) ? ch.toLowerCase() : '');
  return out.replace(/(.)\1{2,}/g, '$1$1');
}
function baseFromName(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean).slice(0, 3);
  const latin = words.map(w => /[؀-ۿ]/.test(w) ? translit(w) : w.toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean);
  return latin;
}
function suggestions(name, typed) {
  const parts = baseFromName(name);
  const t = String(typed || '').toLowerCase().replace(/[^a-z0-9_.]/g, '').replace(/^[^a-z]+/, '');
  const cands = [];
  if (t.length >= 3) cands.push(t, `${t}_sd`, `${t}${Math.floor(10 + Math.random() * 89)}`);
  if (parts.length) {
    const [a, b] = parts;
    if (a && b) cands.push(`${a}_${b}`, `${a}.${b}`, `${a}${b}`, `${a[0]}${b}`, `${a}_${b}${Math.floor(10 + Math.random() * 89)}`);
    if (a) cands.push(a, `${a}_sd`, `${a}${new Date().getFullYear() % 100}`, `${a}${Math.floor(100 + Math.random() * 899)}`);
  }
  const seen = new Set(), out = [];
  for (let c of cands) {
    c = c.slice(0, 20).replace(/[_.]+$/, '');
    if (!c || seen.has(c)) continue; seen.add(c);
    if (!usernameProblem(c) && !taken(c)) out.push(c);
    if (out.length >= 4) break;
  }
  return out;
}

// كلمة المرور: 8 أحرف على الأقل، فيها حرف ورقم، ولا تحتوي اسم المستخدم
function passwordProblem(pw, username) {
  pw = String(pw || '');
  if (pw.length < 8) return 'كلمة المرور 8 أحرف على الأقل';
  if (!/[A-Za-z؀-ۿ]/.test(pw) || !/\d/.test(pw)) return 'اجمع في كلمة المرور بين حروف وأرقام';
  if (username && pw.toLowerCase().includes(String(username).toLowerCase())) return 'لا تضع اسم المستخدم داخل كلمة المرور';
  if (/^(12345678|password1|qwerty12|11111111)/i.test(pw)) return 'كلمة المرور سهلة التخمين، اختر غيرها';
  return null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

// ---- Google ----
const SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update(String(process.env.RAILWAY_PROJECT_ID || 'shamarat') + 'tickets').digest('hex');
async function verifyGoogle(credential) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) throw new Error('الدخول بحساب Google لم يُفعَّل بعد');
  const r = await fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(credential));
  if (!r.ok) throw new Error('تعذّر التحقق من حساب Google، حاول مرة أخرى');
  const d = await r.json();
  if (d.aud !== clientId || !['accounts.google.com', 'https://accounts.google.com'].includes(d.iss)) throw new Error('حساب Google غير صالح لهذا التطبيق');
  if (String(d.email_verified) !== 'true') throw new Error('بريد Google غير مؤكد');
  return { sub: d.sub, email: String(d.email).toLowerCase(), name: d.name || d.given_name || '' };
}
// تذكرة قصيرة العمر تربط خطوة إكمال الحساب بحساب Google الذي تحقّقنا منه
function signTicket(obj) {
  const body = Buffer.from(JSON.stringify({ ...obj, exp: Date.now() + 20 * 60e3 })).toString('base64url');
  return body + '.' + crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
}
function readTicket(t) {
  const [body, sig] = String(t || '').split('.');
  if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  const d = JSON.parse(Buffer.from(body, 'base64url').toString());
  return d.exp > Date.now() ? d : null;
}

module.exports = { usernameProblem, taken, suggestions, passwordProblem, EMAIL_RE, verifyGoogle, signTicket, readTicket };
