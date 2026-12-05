// فلتر الألفاظ: يحجب خطاب الكراهية والتحريض، ويخفي الشتائم، ويحوّل المتكرر للمشرف
const { q } = require('./db');

function norm(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .toLowerCase();
}

// «block»: خطاب كراهية أو عنصرية أو تحريض — تُرفض الرسالة
// «mask»: شتيمة — تُنشر الرسالة والكلمة مخفية بنجوم
// كلمات مثل «حمار» و«كلب» و«وسخ» تُستعمل بمعناها الحقيقي في نقاش الزراعة والنظافة،
// فلا تُعد شتيمة إلا إذا وُجّهت لشخص: «يا حمار»، «انت حمار»، «انتو حمير»
const DIRECTED = ['كلب', 'كلاب', 'حمار', 'حمير', 'بهيم', 'بهايم', 'حيوان', 'حيوانات', 'خنزير', 'خنازير', 'وسخ', 'قذر', 'جاهل', 'جهله', 'فاشل', 'فاشلين'];
const DEFAULT_WORDS = {
  block: [
    'يا عبد', 'يا عبيد', 'العبيد ديل', 'عبيد ساكت', 'فلنقاي', 'فلنقايات',
    'اقتلوهم', 'اذبحوهم', 'ابيدوهم', 'ابادتهم', 'احرقوهم', 'احرقوا بيوتهم',
    'اطردوهم من البلد', 'نظفوا البلد منهم', 'طهروا البلد منهم', 'ليسوا بشرا', 'ما بشر ديل',
  ],
  mask: [
    ...DIRECTED.flatMap(w => [`يا ${w}`, `انت ${w}`, `انتو ${w}`, `انتم ${w}`, `ديل ${w}`]),
    'ابن الكلب', 'ولد الكلب', 'ابن الحرام', 'ولد الحرام', 'غبي', 'اغبياء', 'حقير', 'حقيره', 'وسخان', 'سافل', 'سافله', 'منحط', 'ملعون',
    'عرص', 'معرص', 'شرموط', 'شرموطه', 'قحبه', 'عاهره', 'منيوك', 'نيك', 'زب', 'كس', 'طيز',
  ],
};

let cache = null;
function words() {
  if (cache) return cache;
  const extra = q(`SELECT word, level FROM banned_words`).all();
  const list = { block: [...DEFAULT_WORDS.block], mask: [...DEFAULT_WORDS.mask] };
  for (const w of extra) (list[w.level] || list.mask).push(w.word);
  // الأطول أولاً حتى تُطابق العبارة قبل جزئها
  cache = { block: [...new Set(list.block.map(norm))].sort((a, b) => b.length - a.length), mask: [...new Set(list.mask.map(norm))].sort((a, b) => b.length - a.length) };
  return cache;
}
function reload() { cache = null; }

// يطابق الكلمة كاملة، مع حروف الربط الشائعة قبلها (و، ف، ب، ال، يا)
const L = 'A-Za-z0-9\\u0621-\\u064A';
function pattern(w) {
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
  return new RegExp(`(^|[^${L}])((?:و|ف|ب|ل)?(?:ال)?${esc})(?=$|[^${L}])`, 'g');
}

function check(text) {
  const n = norm(text);
  const w = words();
  const hit = w.block.find(x => pattern(x).test(n));
  if (hit) return { action: 'block', word: hit };
  // إخفاء الشتائم في النص الأصلي: نبحث في النسخة المطبّعة ونُخفي المواضع نفسها
  let out = String(text), masked = [];
  const chars = [...out];
  if (chars.length === n.length) {
    for (const x of w.mask) {
      const re = pattern(x); let m;
      while ((m = re.exec(n))) { const start = m.index + m[1].length; for (let i = start; i < start + m[2].length; i++) if (chars[i] !== ' ') chars[i] = '•'; masked.push(x); }
    }
    out = chars.join('');
  } else {
    for (const x of w.mask) if (pattern(x).test(n)) { masked.push(x); out = norm(out).replace(pattern(x), (a, p, word) => p + '•'.repeat(word.length)); }
  }
  return { action: masked.length ? 'mask' : 'ok', text: out, words: masked };
}

// يُستدعى قبل حفظ أي نص من العضو. يرجع { error } أو { text }
function moderate(user, text, onRepeat) {
  if (!text) return { text };
  const r = check(text);
  if (r.action === 'ok') return { text };
  q(`INSERT INTO mod_strikes (user_id, word, level, created_at) VALUES (?,?,?,?)`).run(user.id, r.word || r.words[0], r.action, Date.now());
  const recent = q(`SELECT COUNT(*) n FROM mod_strikes WHERE user_id=? AND created_at>?`).get(user.id, Date.now() - 864e5).n;
  if (recent === 3 && onRepeat) onRepeat(user);
  if (r.action === 'block') return { error: 'الرسالة فيها عبارات كراهية أو تحريض لا يسمح بها التطبيق. اكتب رأيك دون إساءة لأي مجموعة.' };
  return { text: r.text, masked: true };
}

module.exports = { check, moderate, reload, norm, DEFAULT_WORDS };
