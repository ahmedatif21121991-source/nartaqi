// الكمساري — محرك داخلي يجيب من بيانات التطبيق الحية، بلا ذكاء اصطناعي خارجي
const { STATE_INFO, NATIONAL_CULTURE } = require('./sudan-info');

// ---------- تطبيع النص العربي ----------
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩', FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
function norm(s, keepMath) {
  const base = String(s || '')
    .replace(/[ً-ْٰـ]/g, '')          // تشكيل وتطويل
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, d => AR_DIGITS.indexOf(d)).replace(/[۰-۹]/g, d => FA_DIGITS.indexOf(d)).replace(/٫/g, '.');
  return (keepMath ? base.replace(/[؟?!،؛:"'«»]/g, ' ') : base.replace(/[؟?!.,،؛:"'«»()\[\]]/g, ' ').replace(/(\d) (?=\d)/g, '$1'))
    .replace(/\s+/g, ' ').trim().toLowerCase();
}
const has = (t, ...words) => words.some(w => t.includes(norm(w)));
const fmtDate = (t) => new Date(t).toLocaleDateString('ar-SD', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Khartoum' });
const left = (t) => { const ms = t - Date.now(); if (ms <= 0) return 'يُغلق الآن'; const h = Math.floor(ms / 36e5); return h >= 24 ? `باقي ${Math.ceil(h / 24)} يوم` : h >= 1 ? `باقي ${h} ساعة` : `باقي ${Math.ceil(ms / 6e4)} دقيقة`; };
const num = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 4 });
const plural = (n, one, two, few, many) => n === 0 ? `لا ${many}` : n === 1 ? one : n === 2 ? two : n <= 10 ? `${num(n)} ${few}` : `${num(n)} ${many}`;

// ---------- التعرّف على الأسماء ----------
let INDEX = null;
function buildIndex(S) {
  const states = S.STATES.map(s => ({ id: s.id, name: s.name, keys: [norm(s.name), norm('ولاية ' + s.name), norm(s.capital)].filter(Boolean) }));
  // أسماء مختصرة شائعة
  const alias = { khartoum: ['العاصمه'], gezira: ['ود مدني', 'مدني', 'الجزيره'], redsea: ['بورتسودان', 'بورت سودان'], nkordofan: ['الابيض'], cdarfur: ['جبل مره'] };
  for (const st of states) (alias[st.id] || []).forEach(a => st.keys.push(norm(a)));
  const locs = [];
  S.STATES.forEach(s => s.localities.forEach((l, i) => locs.push({ id: `${s.id}:${i}`, name: l, state: s.id, key: norm(l) })));
  const ministries = S.MINISTRIES.map(m => ({ ...m, keys: [norm(m.name), norm(m.sector), ...norm(m.name).split(' ').filter(w => w.length > 3 && !['والتخطيط', 'الاقتصادي', 'والتعاون', 'الدولي', 'والري', 'والسمكيه', 'والتجاره', 'والنفط', 'التحتيه', 'والنقل', 'والتعليم', 'العلمي', 'والبحث', 'الرقمي', 'والتحول', 'البشريه', 'والرعايه', 'الاجتماعيه', 'والاعلام', 'والسياحه', 'والرياضه', 'والاوقاف'].includes(w))] }));
  const kw = { finance: ['ماليه', 'اقتصاد', 'ميزانيه'], agriculture: ['زراعه', 'ري'], livestock: ['ثروه حيوانيه', 'مواشي', 'اسماك'], industry: ['صناعه', 'تجاره'], minerals: ['معادن', 'تعدين', 'ذهب'], energy: ['طاقه', 'نفط', 'كهرباء', 'بترول'], infrastructure: ['طرق', 'نقل', 'بنيه تحتيه'], health: ['صحه'], education: ['تربيه', 'تعليم عام'], higher_ed: ['تعليم عالي', 'جامعات'], telecom: ['اتصالات', 'رقمي'], labor: ['عمل', 'رعايه اجتماعيه'], federal: ['حكم اتحادي', 'حكم محلي'], interior: ['داخليه', 'شرطه'], justice: ['عدل'], foreign: ['خارجيه'], culture: ['ثقافه', 'اعلام', 'سياحه'], youth: ['شباب', 'رياضه'], religious: ['اوقاف', 'شؤون دينيه', 'شيون دينيه'], defense: ['دفاع'] };
  ministries.forEach(m => (kw[m.id] || []).forEach(k => m.keys.push(k)));
  INDEX = { states: states.sort((a, b) => Math.max(...b.keys.map(k => k.length)) - Math.max(...a.keys.map(k => k.length))), locs: locs.sort((a, b) => b.key.length - a.key.length), ministries };
  return INDEX;
}
const wordIn = (t, k) => k && (` ${t} `).includes(` ${k} `) || (k && k.length > 4 && t.includes(k));
function findState(t, S) {
  const idx = INDEX || buildIndex(S);
  // الأطول أولاً: «شمال كردفان» قبل «كردفان»، و«نهر النيل» قبل «النيل»
  let best = null;
  for (const st of idx.states) for (const k of st.keys) if (wordIn(t, k) && (!best || k.length > best.len)) best = { st, len: k.length };
  return best ? S.STATE_MAP[best.st.id] : null;
}
function findLocality(t, S, stateId) {
  const idx = INDEX || buildIndex(S);
  const hits = idx.locs.filter(l => wordIn(t, l.key));
  if (!hits.length) return null;
  const maxLen = hits[0].key.length;
  const top = hits.filter(h => h.key.length === maxLen);
  const pick = (stateId && top.find(h => h.state === stateId)) || top[0];
  return { ...pick, others: stateId ? [] : top.filter(h => h !== pick) };
}
function findMinistry(t, S) {
  const idx = INDEX || buildIndex(S);
  let best = null;
  for (const m of idx.ministries) for (const k of m.keys) if (k && t.includes(k) && (!best || k.length > best.len)) best = { m, len: k.length };
  return best?.m || null;
}

// ---------- الحاسبة ----------
const UNITS = {
  // المساحة بالمتر المربع
  'فدان': ['area', 4200], 'افدنه': ['area', 4200], 'هكتار': ['area', 10000], 'متر مربع': ['area', 1], 'م2': ['area', 1], 'كيلو متر مربع': ['area', 1e6], 'كيلومتر مربع': ['area', 1e6], 'كم2': ['area', 1e6],
  // الوزن بالكيلوجرام
  'طن': ['mass', 1000], 'كيلو': ['mass', 1], 'كيلوجرام': ['mass', 1], 'كجم': ['mass', 1], 'جرام': ['mass', 0.001], 'رطل': ['mass', 0.4536], 'قنطار': ['mass', 44.93], 'اردب': ['mass', 140],
  // الطول بالمتر
  'متر': ['len', 1], 'كيلومتر': ['len', 1000], 'كيلو متر': ['len', 1000], 'كم': ['len', 1000], 'سم': ['len', 0.01], 'سنتيمتر': ['len', 0.01], 'ميل': ['len', 1609.34], 'قدم': ['len', 0.3048], 'بوصه': ['len', 0.0254],
  // الحجم باللتر
  'لتر': ['vol', 1], 'جالون': ['vol', 4.546], 'برميل': ['vol', 158.99], 'متر مكعب': ['vol', 1000], 'م3': ['vol', 1000],
};
const UNIT_KEYS = Object.keys(UNITS).map(norm).sort((a, b) => b.length - a.length);
const UNIT_BY_NORM = Object.fromEntries(Object.entries(UNITS).map(([k, v]) => [norm(k), [k, ...v]]));
function convertUnits(t) {
  const m = t.match(/(-?\d+(?:\.\d+)?)\s*(.+?)\s+(?:كم|كام|بكم|يساوي|الي|إلى|ب|في|=)\s*(?:يساوي\s+)?(?:من\s+)?(?:ال)?(.+)$/);
  if (!m) return null;
  const v = parseFloat(m[1]);
  const fromK = UNIT_KEYS.find(k => m[2].trim().startsWith(k) || m[2].trim() === k);
  const toK = UNIT_KEYS.find(k => m[3].includes(k));
  if (!fromK || !toK || fromK === toK) return null;
  const [fName, fDim, fF] = UNIT_BY_NORM[fromK], [tName, tDim, tF] = UNIT_BY_NORM[toK];
  if (fDim !== tDim) return { text: `ما أقدر أحوّل ${fName} إلى ${tName}: الأولى ${dimName(fDim)} والثانية ${dimName(tDim)}.` };
  const r = v * fF / tF;
  return { text: `**${num(v)} ${fName} = ${num(+r.toPrecision(8))} ${tName}**${fName === 'فدان' || tName === 'فدان' ? '\n\nالفدان السوداني = 4200 متر مربع.' : ''}${fName === 'جالون' || tName === 'جالون' ? '\n\nحسبتُ الجالون الإمبراطوري (4.546 لتر) المستخدم في السودان.' : ''}${['قنطار', 'اردب'].includes(fName) || ['قنطار', 'اردب'].includes(tName) ? '\n\nالقنطار والإردب يختلفان حسب المحصول؛ حسبتُ القنطار 44.93 كيلو والإردب 140 كيلو تقريباً.' : ''}` };
}
const dimName = (d) => ({ area: 'مساحة', mass: 'وزن', len: 'طول', vol: 'حجم' }[d]);

function evaluate(expr) {
  // يقبل: + - * / × ÷ ^ % أقواس، جذر، والكلمات: زائد ناقص ضرب في على قسمة اس
  let e = ' ' + expr + ' ';
  e = e.replace(/(\d+(?:\.\d+)?)\s*%\s*من\s*(\d+(?:\.\d+)?)/g, '($1/100*$2)')
    .replace(/(\d+(?:\.\d+)?)\s*(?:في الميه|بالميه|في المائه|بالمائه)\s*من\s*(\d+(?:\.\d+)?)/g, '($1/100*$2)')
    .replace(/الجذر التربيعي ل?|جذر|sqrt/g, ' r ')
    .replace(/\s(زايد|زائد|و)\s/g, ' + ').replace(/\s(ناقص|الا)\s/g, ' - ').replace(/\s(ضرب|مضروب في|مضروب|في|x)\s/g, ' * ')
    .replace(/\s(قسمه علي|مقسوم علي|علي|قسمه)\s/g, ' / ').replace(/\s(اس|أس|اوس)\s/g, ' ^ ')
    .replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '');
  e = e.replace(/[^\d.+\-*/^()%r\s]/g, ' ');
  const tokens = e.match(/\d+(?:\.\d+)?|[+\-*/^()%r]/g);
  if (!tokens || !tokens.some(x => /\d/.test(x))) return null;
  let i = 0;
  const peek = () => tokens[i], next = () => tokens[i++];
  function prim() {
    const tk = next();
    if (tk === '(') { const v = add(); if (next() !== ')') throw 0; return v; }
    if (tk === '-') return -prim();
    if (tk === '+') return prim();
    if (tk === 'r') return Math.sqrt(prim());
    if (tk !== undefined && /\d/.test(tk)) { let v = parseFloat(tk); if (peek() === '%') { next(); v /= 100; } return v; }
    throw 0;
  }
  function pow() { let v = prim(); if (peek() === '^') { next(); v = Math.pow(v, pow()); } return v; }
  function mul() { let v = pow(); while (peek() === '*' || peek() === '/' || peek() === '(' || peek() === 'r') { const op = peek() === '(' || peek() === 'r' ? '*' : next(); const r = pow(); v = op === '*' ? v * r : v / r; } return v; }
  function add() { let v = mul(); while (peek() === '+' || peek() === '-') { const op = next(); const r = mul(); v = op === '+' ? v + r : v - r; } return v; }
  try { const v = add(); if (i !== tokens.length || !isFinite(v)) return null; return { v, shown: tokens.join(' ').replace(/r/g, '√').replace(/\*/g, '×').replace(/\//g, '÷') }; }
  catch { return null; }
}

// ---------- أسئلة الاستخدام ----------
const FAQ = [
  { k: ['ليه ما قادر اصوت', 'ما قادر اصوت', 'متي اقدر اصوت', 'شروط التصويت', 'شروط الترشح', 'ما قادر اترشح'], a: '__ELIG__' },
  { k: ['اترشح', 'الترشح', 'ترشيح', 'ارشح نفسي'], a: 'افتح «الحكومة»، اختر المنصب الشاغر أو الذي فيه انتخاب مفتوح، واضغط «ترشح» واكتب برنامجك.\n\n- المعتمد: لمواطني المحلية فقط\n- الوالي: لمواطني الولاية فقط\n- الرئيس ورئيس الوزراء والوزراء: لكل الأعضاء\n\nالاقتراع 48 ساعة، والفائز يشغل المنصب 30 يوماً. لا تقدر تترشح وأنت تشغل منصباً، استقل أولاً من صفحتك.', l: [['افتح الحكومة', '#/gov']] },
  { k: ['اصوت', 'التصويت', 'كيف اصوت'], a: 'افتح «الحكومة» ثم «الانتخابات»، واضغط «صوّت له» تحت المرشح. تقدر تغيّر صوتك حتى يُغلق الاقتراع. تصوّت لمعتمد محليتك ووالي ولايتك وكل المناصب القومية.', l: [['الانتخابات', '#/elections']] },
  { k: ['اكتب نتيجه', 'كتابه نتيجه', 'انشر نتيجه', 'اقدم نتيجه', 'ارفع نتيجه', 'ارفع فكره', 'اقدم فكره'], a: 'من «النتائج» اضغط «اكتب نتيجة»، أو من قائمة أي ساحة (⋮) اختر «اكتب نتيجة».\n\n- اكتب: المشكلة، الحل المقترح، المطلوب، الأثر المتوقع\n- اضغط «افحصها مع الكمساري» لأراجعها لك\n- بعد النشر يعلّق الأعضاء ويؤيدون، ثم اضغط «قدّمها للمعتمد»', l: [['النتائج', '#/results']] },
  { k: ['مسار النتيجه', 'مراحل النتيجه', 'وين بتمشي', 'كيف تمشي النتيجه'], a: 'مسار النتيجة:\n\n- **النقاش**: يعلّق الأعضاء ويؤيدون\n- **المعتمد**: يرفض مع السبب، أو يرفعها للوالي\n- **الوالي**: يعتمدها للتنفيذ في الولاية، أو يرفعها للمركز إن احتاجت دعماً قومياً، أو يرفض\n- **المركز**: الوزير المختص أو رئيس الوزراء أو الرئيس يعتمد أو يرفض\n- **التنفيذ**: يبدأ، ثم تحديثات، ثم «تم التنفيذ»\n\nإن كان المنصب شاغراً ينتقل القرار للمستوى الأعلى.' },
  { k: ['اتصل', 'مكالمه', 'كلم عضو'], a: 'من «الأعضاء» اضغط سماعة الهاتف بجانب العضو. يصله طلب المكالمة، وإن قبل تبدأ المكالمة. إن كان غير متصل يصله إشعار على جواله.', l: [['الأعضاء', '#/players']] },
  { k: ['علنيه', 'علني', 'بث', 'يسمعنا الناس', 'مباشر'], a: 'المكالمة تبدأ خاصة. اضغط «اجعله علنياً» في شاشة المكالمة، وتصبح علنية فقط عندما يسمح كل المتحدثين، فتظهر في «مباشر» ويسمعها أي عضو. إن ألغى أي متحدث سماحه ترجع خاصة فوراً.', l: [['مباشر', '#/live']] },
  { k: ['محادثه علنيه', 'اجعل المحادثه علنيه', 'المحادثات العلنيه', 'يتابعونا', 'يقروا كلامنا'], a: 'في أي محادثة خاصة اضغط (⋮) ثم «اجعل المحادثة علنية». تصبح علنية فقط إذا وافق الطرفان، فتظهر في تبويب «مباشر» ويقرؤها ويسمع رسائلها الصوتية كل الأعضاء دون أن يكتبوا فيها. أي طرف يقدر يرجعها خاصة في أي وقت.', l: [['مباشر', '#/live']] },
  { k: ['سرعه الصوت', 'سرعه التشغيل', 'اسرع الصوت'], a: 'اضغط «1×» بجانب أي رسالة صوتية لتغيّر السرعة إلى 1.5× أو 2×، وتبقى السرعة محفوظة. الرسائل الصوتية المتتالية تشتغل وراء بعض تلقائياً مثل الواتساب.' },
  { k: ['نقاش صوتي', 'غرفه صوتيه', 'نقاش جماعي'], a: 'داخل أي ساحة أو مجموعة اضغط الميكروفون أعلى الشاشة لتبدأ نقاشاً صوتياً. يتكلم فيه حتى 10 أعضاء، والباقون يستمعون.' },
  { k: ['رساله صوتيه', 'تسجيل صوتي', 'فويس'], a: 'في خانة الكتابة اضغط الميكروفون، تكلم، ثم اضغط إرسال. أقصى طول 3 دقائق.' },
  { k: ['مجموعه جديده', 'انشي مجموعه', 'اعمل مجموعه', 'انشاء مجموعه'], a: 'من «الساحات» اضغط «مجموعة جديدة»، اكتب الاسم والموضوع، واختر عدد الأعضاء ومفتوحة أو مغلقة. أنت قائدها وتدعو من تشاء.', l: [['الساحات', '#/rooms']] },
  { k: ['ابلغ', 'ابلاغ', 'بلاغ'], a: 'تحت أي رسالة اضغط «إبلاغ»، أو من قائمة العضو (⋮) في «الأعضاء». يراجع المشرف البلاغ، ولا يعرف المبلَّغ عنه من أبلغ.' },
  { k: ['احظر', 'حظر'], a: 'من «الأعضاء» اضغط (⋮) بجانب العضو ثم «حظر العضو». لن ترى رسائله ولن يتصل بك أو يراسلك.' },
  { k: ['احذف حسابي', 'حذف الحساب', 'امسح حسابي'], a: 'افتح صفحتك (اضغط اسمك أعلى الشاشة) ثم «حذف حسابي نهائياً» واكتب كلمة المرور.', l: [['صفحتي', '#/me']] },
  { k: ['كلمه المرور', 'كلمه السر', 'الباسورد', 'نسيت'], a: 'لتغيير كلمة المرور: صفحتك ← «تغيير كلمة المرور». إن نسيتها، اطلب من مشرف التطبيق تعيين كلمة جديدة لك.', l: [['صفحتي', '#/me']] },
  { k: ['اشعار', 'الاشعارات', 'تنبيهات'], a: 'من صفحتك ← «إشعارات الجوال» ← «فعّل». تصلك المكالمات والرسائل الخاصة والقرارات حتى والتطبيق مغلق.', l: [['صفحتي', '#/me']] },
  { k: ['ثبت التطبيق', 'تثبيت', 'الشاشه الرئيسيه'], a: 'على أندرويد يظهر زر «ثبّت» أعلى الساحات. على الآيفون: من سفاري اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية».' },
  { k: ['استقيل', 'استقاله'], a: 'من صفحتك اضغط «استقل» بجانب منصبك. يصبح المنصب شاغراً وباب الترشح مفتوحاً.' },
  { k: ['اصدر لائحه', 'اصدار لائحه', 'اصدر قانون', 'اعمل لائحه', 'اكتب لائحه'], a: 'الوالي يصدر لوائح ولايته، والمعتمد أوامر محليته، والرئيس أو رئيس الوزراء القوانين القومية. من «الحكومة» افتح صفحة الولاية أو المستوى القومي واضغط «أصدر لائحة».', l: [['الحكومة', '#/gov']] },
  { k: ['ادعو', 'دعوه', 'رابط الدعوه', 'اجيب ناس', 'سفير'], a: 'من صفحتك انسخ «رابط دعوتك» أو اضغط «شارك» وأرسله في واتساب. من يسجّل منه يدخل محليتك مباشرة، ويُحسب لك. بخمس دعوات تصير «سفير المحلية» ويظهر اللقب بجانب اسمك.', l: [['صفحتي', '#/me']] },
  { k: ['استطلاع', 'استبيان', 'تصويت سريع'], a: 'الاستطلاع يطرحه صاحب المنصب في ساحته، أو قائد المجموعة في مجموعته: من قائمة الساحة (⋮) اختر «استطلاع جديد»، اكتب السؤال وحتى 6 خيارات ومدة. يصوّت أهل المنطقة أو أعضاء المجموعة، والنتيجة تظهر لحظياً.' },
  { k: ['توفير البيانات', 'النت ضعيف', 'الباقه', 'استهلاك النت'], a: 'من صفحتك فعّل «وضع توفير البيانات»: يوقف تحميل الخطوط والرسائل الصوتية تلقائياً. وإذا انقطع النت وأنت تكتب، رسائلك تُحفظ وتُرسل وحدها لما يرجع.', l: [['صفحتي', '#/me']] },
  { k: ['منو انت', 'من انت', 'شنو الكمساري', 'ما هو الكمساري', 'بتعرف تعمل شنو', 'تقدر تعمل'], a: 'أنا الكمساري، دليل «شمارات سودانية». أقرأ بيانات التطبيق لحظة بلحظة وأجاوبك منها:\n\n- من يشغل أي منصب، والمناصب الشاغرة\n- لوائح وقوانين أي ولاية أو محلية\n- قائد أي مجموعة وأعضاؤها\n- أين وصلت أي نتيجة، والنتائج المنفذة\n- الانتخابات المفتوحة ومرشحوها\n- الأعداد والإحصاءات وآخر التغيرات\n- معلومات عن الولايات وثقافة السودان\n- الحساب وتحويل الوحدات (الفدان، القنطار، الجالون…)\n- ميزانية كل ولاية ومؤشرات التنمية وترتيب المحليات' },
];

const SUGGEST = ['ما الجديد في التطبيق؟', 'من هو والي الجزيرة؟', 'لوائح ولاية الجزيرة', 'كم فدان في 10 هكتار؟', 'الانتخابات المفتوحة', 'حدثني عن ولاية كسلا'];

// ---------- المحرك ----------
function ask(ctx, user, question) {
  const { q, pu, S } = ctx;
  if (!INDEX) buildIndex(S);
  const raw = question.trim().slice(0, 500);
  const t = norm(raw);
  const me = pu(user.id);
  const out = (text, links = [], suggest = []) => ({ text, links: links.map(([label, href]) => ({ label, href })), suggest });
  if (!t) return out('اكتب سؤالك يا زول.', [], SUGGEST);

  const state = findState(t, S);
  const loc = findLocality(t, S, state?.id);

  // 1) الحساب وتحويل الوحدات
  const conv = convertUnits(t);
  if (conv) return out(conv.text);
  if (/\d/.test(t) && (/[+\-*/×÷^%]/.test(raw) || has(t, 'احسب', 'كم يساوي', 'ناتج', 'زائد', 'زايد', 'ناقص', 'ضرب', 'قسمه', 'جذر', 'من المية', 'في الميه', '%'))) {
    const expr = norm(raw, true).replace(/احسب(لي)?|كم يساوي|ما ناتج|ناتج|يساوي|كم|=/g, ' ');
    const r = evaluate(expr);
    if (r) return out(`**${r.shown} = ${num(+r.v.toPrecision(12))}**`);
  }

  // 2) التحية
  if (/^(السلام|سلام|مرحب|اهلا|هلا|صباح|مساء|ازيك|كيفك|كيف حالك|يا كمساري|كمساري)/.test(t) && t.split(' ').length <= 4)
    return out(`حبابك يا ${me.name}! أنا الكمساري. اسألني عن أي شيء في شمارات: المناصب، اللوائح، المجموعات، النتائج، الانتخابات، أو احسب لك.`, [], SUGGEST);

  // 3) أسئلة الاستخدام
  for (const f of FAQ) if (f.k.some(k => t.includes(norm(k))) && !(state && has(t, 'لائح', 'قانون') && !has(t, 'اصدر', 'اعمل', 'اكتب'))) {
    if (f.a === '__ELIG__') {
      const e = ctx.eligibility(user);
      return out(`**التصويت:** ${e.canVote ? 'تقدر تصوّت ✓' : 'يلزم أن ' + e.needVote.join('، وأن ')}\n**الترشح:** ${e.canRun ? 'تقدر تترشح ✓' : 'يلزم أن ' + e.needRun.join('، وأن ')}\n\nمشاركاتك حتى الآن: ${e.acts}. هذه الشروط تحمي الانتخابات من الحسابات المزيفة.`, [['الانتخابات', '#/elections']]);
    }
    return out(f.a, f.l || []);
  }

  // الميزانية
  if (has(t, 'ميزانيه', 'رصيد', 'خزينه', 'الخزينه', 'المخصص', 'دعم اتحادي', 'صرف', 'مصروفات')) {
    const E = ctx.Econ;
    if (state) {
      const e = E.stateSummary(state.id);
      const led = E.ledger(state.id, 5);
      return out(`**ميزانية ولاية ${state.name}**\n\n- الرصيد: **${E.fmt(e.balance)} مليون جنيه**\n- المصروف على النتائج: ${E.fmt(e.spent)} مليون\n- المخصص الشهري القادم: ${fmtDate(e.nextAlloc)}\n\n**آخر الحركات:**\n${led.map(x => `- ${x.amount >= 0 ? '+' : ''}${E.fmt(x.amount)}: ${x.note || ''}`).join('\n') || '- لا حركات بعد'}`, [['حكومة الولاية', `#/gov/state/${state.id}`]]);
    }
    const n = E.nationSummary();
    const top = S.STATES.map(s0 => E.stateSummary(s0.id)).sort((a, b) => b.balance - a.balance);
    return out(`**الخزينة القومية:** ${E.fmt(n.balance)} مليون جنيه\n\n**أرصدة الولايات (الأعلى):**\n${top.slice(0, 6).map(x => `- ${x.name}: ${E.fmt(x.balance)} مليون`).join('\n')}\n\nكل ولاية تبدأ بـ500 مليون، وتصلها 150 مليوناً شهرياً، ومكافأة 25 مليوناً عن كل نتيجة منفذة. الوالي يصرف من الميزانية حين يعتمد نتيجة.`, [['الخريطة والترتيب', '#/ranks']]);
  }
  // المؤشرات والترتيب
  if (has(t, 'مؤشر', 'مؤشرات', 'تنميه', 'افضل ولايه', 'ترتيب', 'انشط', 'المركز الاول', 'الاولي')) {
    const E = ctx.Econ;
    if (state && !has(t, 'ترتيب', 'انشط')) {
      const e = E.stateSummary(state.id);
      return out(`**مؤشرات ولاية ${state.name}** — مؤشر التنمية ${e.index}/100\n\n${e.indicators.map(i => `- ${i.name}: ${Math.round(i.value)}`).join('\n')}\n\nترتفع المؤشرات حين تُنفذ نتائج في قطاعها، وتتراجع نقطة كل أسبوع بلا عمل.`, [['حكومة الولاية', `#/gov/state/${state.id}`]]);
    }
    const sc = ctx.weeklyScores();
    const locs = Object.entries(sc).filter(([id]) => S.localityName(id)).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const states = S.STATES.map(s0 => E.stateSummary(s0.id)).sort((a, b) => b.index - a.index).slice(0, 5);
    const myRank = Object.entries(sc).sort((a, b) => b[1] - a[1]).findIndex(([id]) => id === user.locality);
    return out(`**أنشط المحليات هذا الأسبوع:**\n${locs.map(([id, v], i) => `${i + 1}. ${S.localityName(id)} (${S.STATE_MAP[id.split(':')[0]].name}): ${Math.round(v)} نقطة`).join('\n') || '- لا نشاط بعد'}\n\n**أعلى الولايات في مؤشر التنمية:**\n${states.map((x, i) => `${i + 1}. ${x.name}: ${x.index}`).join('\n')}\n\nمحليتك ${me.localityName}: ${myRank >= 0 ? `المركز ${myRank + 1}` : 'لم تسجّل نقاطاً هذا الأسبوع'}.`, [['الخريطة والترتيب', '#/ranks']]);
  }

  // 4) اللوائح والقوانين
  if (has(t, 'لائح', 'لوائح', 'قانون', 'قوانين', 'تشريع', 'امر محلي', 'اوامر', 'قرارات')) {
    let level, scope, title;
    if (loc && !has(t, 'ولايه')) { level = 'locality'; scope = loc.id; title = `أوامر محلية ${loc.name}`; }
    else if (state) { level = 'state'; scope = state.id; title = `لوائح ولاية ${state.name}`; }
    else if (has(t, 'قومي', 'السودان', 'الاتحادي', 'المركز', 'الدوله')) { level = 'nation'; scope = 'nation'; title = 'القوانين القومية'; }
    else if (has(t, 'ولايتي')) { level = 'state'; scope = user.state; title = `لوائح ولاية ${me.stateName}`; }
    else if (has(t, 'محليتي')) { level = 'locality'; scope = user.locality; title = `أوامر محلية ${me.localityName}`; }
    const numMatch = t.match(/رقم\s*(\d+)/);
    let rows = level
      ? q(`SELECT * FROM laws WHERE level=? AND scope=? ORDER BY status, id DESC`).all(level, scope)
      : q(`SELECT * FROM laws WHERE status='active' ORDER BY id DESC LIMIT 15`).all();
    if (level === 'state') rows = rows.concat(q(`SELECT * FROM laws WHERE level='locality' AND scope LIKE ? AND status='active' ORDER BY id DESC`).all(scope + ':%'));
    if (numMatch) rows = rows.filter(l => l.number === Number(numMatch[1]));
    const words = t.split(' ').filter(w => w.length > 3 && !['لائحه', 'لوائح', 'قانون', 'قوانين', 'ولايه', 'محليه', 'الولايه', 'المحليه', 'اللوائح', 'القوانين', 'ماهي', 'شنو', 'عايز', 'اعرف'].includes(w) && !(state && norm(state.name).includes(w)) && !(loc && loc.key.includes(w)));
    const topic = rows.filter(l => words.some(w => norm(l.title + ' ' + l.body).includes(w)));
    if (topic.length && topic.length < rows.length) rows = topic;
    const head = title || 'آخر اللوائح والقوانين السارية';
    if (!rows.length) {
      const who = level === 'state' ? `والي ${state?.name || me.stateName}` : level === 'locality' ? 'معتمد المحلية أو والي الولاية' : 'رئيس الدولة أو رئيس الوزراء';
      return out(`**${head}**\n\nلا توجد لوائح صادرة بعد${numMatch ? ' بهذا الرقم' : ''}. يصدرها ${who} من صفحة الحكومة.`, [['الحكومة', level === 'state' ? `#/gov/state/${scope}` : '#/gov']]);
    }
    const lines = rows.slice(0, 12).map(l => `- **${l.level === 'nation' ? 'قانون' : l.level === 'state' ? 'لائحة' : 'أمر محلي'} رقم ${l.number} لسنة ${l.year}: ${l.title}**${l.status !== 'active' ? ' (ملغاة)' : ''}${l.level === 'locality' && level !== 'locality' ? ` — محلية ${S.localityName(l.scope)}` : ''}\n  ${(() => { const b = l.body.replace(/\s*\n+\s*/g, '؛ '); return b.length > 240 ? b.slice(0, 240).trim() + '…' : b; })()}\n  صادرة عن ${l.issuer_title || ''} في ${fmtDate(l.created_at)}`);
    return out(`**${head}** (${plural(rows.length, 'واحدة', 'اثنتان', 'لوائح', 'لائحة')})\n\n${lines.join('\n')}`, rows.slice(0, 4).map(l => [`افتح: ${l.title.slice(0, 30)}`, `#/law/${l.id}`]));
  }

  // 5) المجموعات وقادتها
  if (has(t, 'مجموعه', 'مجموعات', 'قروب', 'جروب', 'قائد', 'مؤسس')) {
    const groups = q(`SELECT * FROM rooms WHERE kind='group'`).all();
    let g = null, bestLen = 0;
    for (const r of groups) { const n = norm(r.name); const short = n.replace(/^(مجموعه|لجنه|قروب)\s+/, ''); for (const k of [n, short]) if (k.length >= 3 && t.includes(k) && k.length > bestLen) { g = r; bestLen = k.length; } }
    if (!g) { // كلمة بعد «مجموعة»
      const m = t.match(/(?:مجموعه|قروب|جروب)\s+(.+?)(?:\s+(?:منو|من|مين|شنو|كم))?$/);
      if (m) { const w = m[1].replace(/^(ال)?/, ''); g = groups.find(r => norm(r.name).includes(w)) || groups.find(r => w.split(' ').some(x => x.length > 2 && norm(r.name).includes(x))); }
    }
    if (g) {
      const owner = pu(g.owner_id);
      const members = q(`SELECT user_id FROM room_members WHERE room_id=?`).all(g.id).map(r => pu(r.user_id)).filter(u => !u.deleted);
      const canSee = g.is_open || members.some(m => m.id === user.id) || user.is_admin;
      const last = q(`SELECT created_at FROM messages WHERE room_id=? ORDER BY id DESC LIMIT 1`).get(g.id);
      return out(`**مجموعة «${g.name.replace(/^مجموعة\s+/, '')}»**\n\n- القائد والمنشئ: **${owner?.name || 'غير معروف'}**${owner?.office ? ` (${owner.office.title})` : ''}\n- الأعضاء: ${members.length} من ${g.max_members}${canSee ? '\n- ' + members.slice(0, 12).map(m => m.name).join('، ') : ''}\n- ${g.is_open ? 'مفتوحة لأي عضو' : 'مغلقة: بدعوة من القائد'}${g.topic ? `\n- الموضوع: ${g.topic}` : ''}${last ? `\n- آخر نشاط: ${fmtDate(last.created_at)}` : ''}`,
        canSee ? [['افتح المجموعة', `#/room/${encodeURIComponent(g.id)}`]] : []);
    }
    const list = groups.filter(r => r.is_open).slice(-10).reverse();
    return out(list.length ? `ما لقيت مجموعة بهذا الاسم. المجموعات المفتوحة الآن:\n\n${list.map(r => `- **${r.name}** — قائدها ${pu(r.owner_id)?.name || ''}`).join('\n')}` : 'لا توجد مجموعات مفتوحة بعد. أنشئ واحدة من «الساحات».', [['الساحات', '#/rooms']]);
  }

  // 6) الانتخابات
  if (has(t, 'انتخاب', 'اقتراع', 'مرشح', 'المرشحين', 'تصويت', 'الاصوات')) {
    let rows = q(`SELECT * FROM elections WHERE status='open' ORDER BY closes_at`).all();
    if (state) rows = rows.filter(e => { const o = S.OFFICE_MAP[e.office_id]; return o.state === state.id; });
    if (loc) rows = rows.filter(e => S.OFFICE_MAP[e.office_id].locality === loc.id);
    const minis = findMinistry(t, S);
    if (minis && has(t, 'وزير')) rows = rows.filter(e => e.office_id === `minister:${minis.id}`);
    if (has(t, 'رئيس الدوله', 'الرئاسه')) rows = rows.filter(e => e.office_id === 'president');
    if (has(t, 'رئيس الوزراء')) rows = rows.filter(e => e.office_id === 'pm');
    if (!rows.length) {
      const recent = q(`SELECT * FROM elections WHERE status='closed' ORDER BY closes_at DESC LIMIT 5`).all();
      return out(`لا يوجد انتخاب مفتوح${state ? ` في ولاية ${state.name}` : ''} الآن. أي عضو يقدر يترشح لمنصب شاغر فيفتح الاقتراع 48 ساعة.${recent.length ? `\n\n**آخر النتائج:**\n${recent.map(e => `- ${S.OFFICE_MAP[e.office_id].title}: الفائز ${pu(e.winner_id)?.name || ''} (${fmtDate(e.closes_at)})`).join('\n')}` : ''}`, [['الحكومة', '#/gov']]);
    }
    const lines = rows.slice(0, 8).map(e => {
      const c = q(`SELECT c.user_id, (SELECT COUNT(*) FROM votes v WHERE v.election_id=c.election_id AND v.candidate_id=c.user_id) n FROM candidates c WHERE c.election_id=? ORDER BY n DESC, c.created_at`).all(e.id);
      return `- **${S.OFFICE_MAP[e.office_id].title}** (${left(e.closes_at)})\n  ${c.length ? c.map(x => `${pu(x.user_id).name}: ${x.n} صوت`).join('، ') : 'لا مرشحين بعد'}`;
    });
    return out(`**الانتخابات المفتوحة${state ? ` في ولاية ${state.name}` : ''}** (${rows.length})\n\n${lines.join('\n')}`, [['صفحة الانتخابات', '#/elections']]);
  }

  // 7) المناصب: من هو الوالي / المعتمد / الوزير / الرئيس، والمناصب الشاغرة
  const askOffice = has(t, 'والي', 'معتمد', 'وزير', 'رئيس', 'حاكم', 'منصب', 'مناصب', 'شاغر', 'مسؤول', 'يدير', 'يحكم', 'الحكومه');
  if (askOffice) {
    const holderLine = (officeId) => {
      const o = S.OFFICE_MAP[officeId]; const uid = ctx.officeHolder(officeId);
      const h = uid ? q(`SELECT since, term_end FROM office_holders WHERE office_id=?`).get(officeId) : null;
      const el = q(`SELECT closes_at FROM elections WHERE office_id=? AND status='open'`).get(officeId);
      return `**${o.title}:** ${uid ? `${pu(uid).name} — منذ ${fmtDate(h.since)}، وتنتهي الولاية ${fmtDate(h.term_end)}` : 'شاغر'}${el ? ` (انتخاب مفتوح، ${left(el.closes_at)})` : ''}`;
    };
    if (has(t, 'شاغر', 'فاضي', 'فاضيه')) {
      const offs = S.OFFICES.filter(o => state ? o.state === state.id : true).filter(o => !ctx.officeHolder(o.id));
      const nat = offs.filter(o => o.level === 'nation'), st = offs.filter(o => o.level === 'state'), lc = offs.filter(o => o.level === 'locality');
      return out(`**المناصب الشاغرة${state ? ` في ولاية ${state.name}` : ''}:** ${num(offs.length)} من ${num(state ? S.OFFICES.filter(o => o.state === state.id).length : S.OFFICES.length)}\n\n${nat.length ? `- قومية: ${nat.map(o => o.title).join('، ')}\n` : ''}${st.length ? `- ولاة: ${st.length}${state ? '' : ' ولاية بلا والٍ'}\n` : ''}${lc.length ? `- معتمدون: ${lc.length} محلية${state ? ': ' + lc.map(o => o.title.replace('معتمد محلية ', '')).join('، ') : ''}` : ''}\n\nتقدر تترشح لأي منصب في نطاقك من «الحكومة».`, [['الحكومة', state ? `#/gov/state/${state.id}` : '#/gov']]);
    }
    if (has(t, 'رئيس الوزراء')) return out(holderLine('pm'), [['الحكومة', '#/gov']]);
    if (has(t, 'رئيس الدوله', 'رئيس الجمهوريه', 'الرئيس', 'رئيس السودان') && !has(t, 'وزير')) return out(holderLine('president'), [['الحكومة', '#/gov']]);
    if (has(t, 'وزير', 'وزراء', 'وزاره')) {
      const m = findMinistry(t, S);
      if (m) return out(holderLine(`minister:${m.id}`), [['الحكومة', '#/gov']]);
      const filled = S.MINISTRIES.map(x => ({ x, uid: ctx.officeHolder(`minister:${x.id}`) }));
      return out(`**مجلس الوزراء** (${filled.filter(f => f.uid).length} من ${filled.length} مشغول)\n\n${filled.map(f => `- وزير ${f.x.name}: ${f.uid ? pu(f.uid).name : 'شاغر'}`).join('\n')}`, [['الحكومة', '#/gov']]);
    }
    if (loc && (has(t, 'معتمد') || !has(t, 'والي'))) return out(holderLine(`mutamad:${loc.id}`) + `\n\nمحلية ${loc.name} تتبع ولاية ${S.STATE_MAP[loc.state].name}.${loc.others?.length ? ` توجد أيضاً محلية بالاسم نفسه في ${loc.others.map(o => 'ولاية ' + S.STATE_MAP[o.state].name).join('، ')}؛ اذكر الولاية في سؤالك.` : ''}`, [['حكومة الولاية', `#/gov/state/${loc.state}`], [`ساحة ${loc.name}`, `#/room/${encodeURIComponent('loc:' + loc.id)}`]]);
    if (state) {
      if (has(t, 'معتمد')) {
        const lines = state.localities.map((l, i) => { const uid = ctx.officeHolder(`mutamad:${state.id}:${i}`); return `- ${l}: ${uid ? pu(uid).name : 'شاغر'}`; });
        return out(`**معتمدو محليات ولاية ${state.name}**\n\n${lines.join('\n')}`, [['حكومة الولاية', `#/gov/state/${state.id}`]]);
      }
      return out(holderLine(`wali:${state.id}`), [['حكومة الولاية', `#/gov/state/${state.id}`], [`ساحة ${state.name}`, `#/room/${encodeURIComponent('state:' + state.id)}`]]);
    }
    if (has(t, 'معتمدي', 'معتمد محليتي', 'معتمدنا')) return out(holderLine(`mutamad:${user.locality}`));
    if (has(t, 'والينا', 'والي ولايتي', 'واليي')) return out(holderLine(`wali:${user.state}`));
    if (has(t, 'حكومه', 'الحكومه')) {
      const nat = S.OFFICES.filter(o => o.level === 'nation');
      return out(`**الحكومة الاتحادية**\n\n${nat.slice(0, 2).map(o => '- ' + holderLine(o.id)).join('\n')}\n- الوزراء المشغولة مقاعدهم: ${nat.slice(2).filter(o => ctx.officeHolder(o.id)).length} من ${nat.length - 2}\n- الولاة: ${S.STATES.filter(s => ctx.officeHolder('wali:' + s.id)).length} من 18`, [['الحكومة', '#/gov']]);
    }
    if (has(t, 'منصبي')) return out(me.office ? `أنت ${me.office.title}.` : 'أنت مواطن الآن، بلا منصب. تقدر تترشح من «الحكومة».');
  }

  // 8) النتائج
  if (has(t, 'نتيجه', 'نتايج', 'النتايج', 'مشروع', 'دراسه', 'منفذه', 'تنفيذ', 'قرار')) {
    const idm = t.match(/(?:رقم|#)\s*(\d+)/);
    const all = q(`SELECT * FROM results ORDER BY updated_at DESC`).all();
    let r = idm ? all.find(x => x.id === Number(idm[1])) : null;
    if (!r) {
      const words = t.split(' ').filter(w => w.length > 3 && !['نتيجه', 'النتيجه', 'نتايج', 'النتايج', 'وصلت', 'وين', 'اين', 'حاله', 'مرحله', 'مشروع', 'دراسه', 'ولايه', 'محليه'].includes(w));
      const scored = all.map(x => ({ x, s: words.filter(w => norm(x.title).includes(w)).length })).filter(o => o.s >= Math.max(1, Math.ceil(words.length / 2))).sort((a, b) => b.s - a.s);
      if (scored.length === 1 || (scored.length && scored[0].s > (scored[1]?.s || 0))) r = scored[0].x;
    }
    if (r && !(has(t, 'نتايج', 'كم') && !idm)) {
      const ev = q(`SELECT * FROM result_events WHERE result_id=? ORDER BY id DESC LIMIT 4`).all(r.id);
      const ACT = { created: 'كُتبت', submitted: 'قُدّمت للمعتمد', raise: 'رُفعت للوالي', approve: 'اعتُمدت', reject: 'رُفضت', federal: 'رُفعت للمركز', start: 'بدأ التنفيذ', progress: 'تحديث تنفيذ', done: 'اكتمل التنفيذ' };
      const d = ctx.deciders(r).map(id => pu(id).name);
      return out(`**${r.title}**\n\n- الحالة: **${ctx.STATUS[r.status]}**\n- من محلية ${S.localityName(r.locality)}، ولاية ${S.STATE_MAP[r.state].name}\n- كتبها ${pu(r.author_id).name}، ${fmtDate(r.created_at)}${d.length ? `\n- القرار الآن عند: ${d.join('، ')}` : ''}\n- التأييد: ${q(`SELECT COUNT(*) n FROM result_support WHERE result_id=?`).get(r.id).n}\n\n**آخر ما حدث:**\n${ev.map(e => `- ${ACT[e.action] || e.action}${e.office_title ? ` (${e.office_title})` : ''}${e.note ? `: «${e.note.slice(0, 120)}»` : ''} — ${fmtDate(e.created_at)}`).join('\n')}`, [['افتح النتيجة', `#/result/${r.id}`]]);
    }
    let rows = all;
    if (state) rows = rows.filter(x => x.state === state.id);
    if (loc) rows = rows.filter(x => x.locality === loc.id);
    const m = findMinistry(t, S); if (m) rows = rows.filter(x => x.sector === m.id);
    if (has(t, 'منفذه', 'نفذت', 'تم تنفيذ')) rows = rows.filter(x => x.status === 'implemented');
    else if (has(t, 'قيد التنفيذ', 'جاري تنفيذ')) rows = rows.filter(x => x.status === 'in_progress');
    else if (has(t, 'معتمده', 'اعتمدت', 'مقبوله')) rows = rows.filter(x => ['approved_state', 'approved_national', 'in_progress', 'implemented'].includes(x.status));
    else if (has(t, 'مرفوضه', 'رفضت')) rows = rows.filter(x => x.status === 'rejected');
    if (has(t, 'نتايجي', 'نتيجتي')) rows = rows.filter(x => x.author_id === user.id);
    const by = {}; rows.forEach(x => by[x.status] = (by[x.status] || 0) + 1);
    const scope = [state && `ولاية ${state.name}`, loc && `محلية ${loc.name}`, m && `قطاع ${m.sector}`].filter(Boolean).join('، ');
    if (!rows.length) return out(`لا توجد نتائج${scope ? ` في ${scope}` : ''} بهذا الوصف بعد.`, [['النتائج', '#/results']]);
    return out(`**النتائج${scope ? ` — ${scope}` : ''}:** ${num(rows.length)}\n\n${Object.entries(by).map(([k, n]) => `- ${ctx.STATUS[k]}: ${n}`).join('\n')}\n\n**أحدثها:**\n${rows.slice(0, 6).map(x => `- ${x.title} — ${ctx.STATUS[x.status]}`).join('\n')}`, rows.slice(0, 3).map(x => [x.title.slice(0, 32), `#/result/${x.id}`]));
  }

  // 9) ما الجديد
  if (has(t, 'جديد', 'الجديد', 'اخر التغيرات', 'التغييرات', 'التغيرات', 'اخبار', 'الاخبار', 'حصل شنو', 'ماذا حدث', 'شنو حصل', 'المستجدات', 'اخر الاحداث')) {
    const since = Date.now() - 7 * 864e5;
    const items = [];
    q(`SELECT * FROM office_holders WHERE since>? ORDER BY since DESC LIMIT 6`).all(since).forEach(h => items.push([h.since, `🏛 ${pu(h.user_id).name} أصبح ${S.OFFICE_MAP[h.office_id].title}`]));
    q(`SELECT * FROM laws WHERE created_at>? ORDER BY id DESC LIMIT 6`).all(since).forEach(l => items.push([l.created_at, `📜 ${l.level === 'nation' ? 'قانون قومي' : l.level === 'state' ? 'لائحة ولاية ' + S.STATE_MAP[l.scope].name : 'أمر محلية ' + S.localityName(l.scope)}: ${l.title}`]));
    q(`SELECT e.*, r.title FROM result_events e JOIN results r ON r.id=e.result_id WHERE e.created_at>? AND e.action IN ('approve','federal','start','done','created') ORDER BY e.id DESC LIMIT 10`).all(since)
      .forEach(e => items.push([e.created_at, `${{ approve: '✅ اعتُمدت', federal: '⬆ رُفعت للمركز', start: '🛠 بدأ تنفيذ', done: '🎉 تم تنفيذ', created: '📝 نتيجة جديدة' }[e.action]}: ${e.title}`]));
    q(`SELECT * FROM elections WHERE status='open' ORDER BY closes_at LIMIT 4`).all().forEach(e => items.push([e.opens_at, `🗳 انتخاب مفتوح: ${S.OFFICE_MAP[e.office_id].title} (${left(e.closes_at)})`]));
    q(`SELECT * FROM rooms WHERE kind='group' AND is_open=1 AND created_at>? ORDER BY created_at DESC LIMIT 4`).all(since).forEach(r => items.push([r.created_at, `👥 مجموعة جديدة: ${r.name}`]));
    const live = [...ctx.calls().values()].filter(c => ctx.isPublic(c));
    items.sort((a, b) => b[0] - a[0]);
    const newUsers = q(`SELECT COUNT(*) n FROM users WHERE created_at>? AND deleted=0`).get(since).n;
    return out(`**آخر التغيرات هذا الأسبوع**\n\n${items.slice(0, 14).map(i => '- ' + i[1]).join('\n') || '- لا تغيرات كبيرة بعد'}\n- 👋 ${num(newUsers)} عضو جديد${live.length ? `\n- 🎙 ${live.length} نقاش صوتي علني الآن` : ''}`, live.length ? [['مباشر', '#/live']] : []);
  }

  // 10) الأعداد والإحصاءات
  if (has(t, 'كم', 'عدد', 'احصاء', 'احصائيات', 'احصايات', 'اعداد')) {
    if (has(t, 'متصل', 'اونلاين', 'موجود')) return out(`المتصلون الآن: **${num(ctx.online.size)}** عضو.`, [['الأعضاء', '#/players']]);
    if (has(t, 'ولايات', 'الولايات') && !state) return out(`في التطبيق **18 ولاية** و**${num(S.STATES.reduce((a, s) => a + s.localities.length, 0))} محلية**، و${num(S.OFFICES.length)} منصباً بالانتخاب: رئيس الدولة، ورئيس الوزراء، و${S.MINISTRIES.length} وزيراً، و18 والياً، والباقي معتمدون.`);
    if (has(t, 'محليات', 'المحليات') && state) return out(`ولاية ${state.name} فيها **${state.localities.length} محلية:** ${state.localities.join('، ')}.`);
    if (has(t, 'مجموعات')) return out(`المجموعات: **${num(q(`SELECT COUNT(*) n FROM rooms WHERE kind='group'`).get().n)}**، منها ${num(q(`SELECT COUNT(*) n FROM rooms WHERE kind='group' AND is_open=1`).get().n)} مفتوحة.`);
    if (has(t, 'لوائح', 'قوانين')) return out(`اللوائح والقوانين السارية: **${num(q(`SELECT COUNT(*) n FROM laws WHERE status='active'`).get().n)}**.`);
    const where = loc ? ['locality=?', loc.id, `محلية ${loc.name}`] : state ? ['state=?', state.id, `ولاية ${state.name}`] : ['1=?', 1, 'التطبيق'];
    const users = q(`SELECT COUNT(*) n FROM users WHERE deleted=0 AND ${where[0]}`).get(where[1]).n;
    const res = q(`SELECT COUNT(*) n FROM results WHERE ${where[0]}`).get(where[1]).n;
    const done = q(`SELECT COUNT(*) n FROM results WHERE status='implemented' AND ${where[0]}`).get(where[1]).n;
    return out(`**إحصاءات ${where[2]}**\n\n- الأعضاء: ${num(users)}\n- النتائج: ${num(res)}، منها ${num(done)} منفذة\n${!loc && !state ? `- المتصلون الآن: ${num(ctx.online.size)}\n- المناصب المشغولة: ${num(q(`SELECT COUNT(*) n FROM office_holders`).get().n)} من ${num(S.OFFICES.length)}` : ''}`);
  }

  // 11) الثقافة السودانية
  const C = NATIONAL_CULTURE;
  if (has(t, 'اكل', 'اكلات', 'طعام', 'وجبات', 'مطبخ')) return out(`**من المطبخ السوداني**\n\n${C.food.map(x => '- ' + x).join('\n')}\n\n**المشروبات:**\n${C.drinks.map(x => '- ' + x).join('\n')}`);
  if (has(t, 'فن', 'فنون', 'غناء', 'موسيقي', 'اغاني')) return out(`**من فنون السودان**\n\n${C.arts.map(x => '- ' + x).join('\n')}`);
  if (has(t, 'زي', 'لبس', 'ملابس', 'الثوب', 'جلابيه')) return out(`**الزي السوداني**\n\n${C.dress.map(x => '- ' + x).join('\n')}`);
  if (has(t, 'مناسبات', 'عادات', 'تقاليد', 'اعراس', 'زواج')) return out(`**من العادات والمناسبات**\n\n${C.occasions.map(x => '- ' + x).join('\n')}`);
  if (has(t, 'حرف', 'صناعات تقليديه', 'مشغولات')) return out(`**الحرف التقليدية**\n\n${C.crafts.map(x => '- ' + x).join('\n')}`);

  // 12) معلومات الولاية أو المحلية
  if (loc && !state && !has(t, 'ثقاف', 'معالم', 'اقتصاد')) {
    const st = S.STATE_MAP[loc.state];
    const uid = ctx.officeHolder(`mutamad:${loc.id}`);
    const users = q(`SELECT COUNT(*) n FROM users WHERE locality=? AND deleted=0`).get(loc.id).n;
    return out(`**محلية ${loc.name}**\n\n- الولاية: ${st.name}\n- المعتمد: ${uid ? pu(uid).name : 'شاغر'}\n- أعضاؤها في التطبيق: ${num(users)}\n- اللوائح السارية: ${q(`SELECT COUNT(*) n FROM laws WHERE level='locality' AND scope=? AND status='active'`).get(loc.id).n}`, [[`ساحة ${loc.name}`, `#/room/${encodeURIComponent('loc:' + loc.id)}`]]);
  }
  if (state) {
    const info = STATE_INFO[state.id] || {};
    const wali = ctx.officeHolder(`wali:${state.id}`);
    const users = q(`SELECT COUNT(*) n FROM users WHERE state=? AND deleted=0`).get(state.id).n;
    const laws = q(`SELECT COUNT(*) n FROM laws WHERE level='state' AND scope=? AND status='active'`).get(state.id).n;
    let focus = '';
    if (has(t, 'عاصمه')) focus = `عاصمة ولاية ${state.name}: **${state.capital}**.\n\n`;
    if (has(t, 'ثقاف', 'تراث', 'عادات')) focus = `**ثقافة ولاية ${state.name}:**\n${(info.culture || []).map(x => '- ' + x).join('\n')}\n\n`;
    if (has(t, 'معالم', 'سياح', 'اماكن', 'اثار')) focus = `**معالم ولاية ${state.name}:**\n${(info.landmarks || []).map(x => '- ' + x).join('\n')}\n\n`;
    if (has(t, 'اقتصاد', 'محاصيل', 'زراع', 'تنتج', 'تشتهر', 'موارد', 'انتاج')) focus = `**اقتصاد ولاية ${state.name}:**\n${(info.economy || []).map(x => '- ' + x).join('\n')}\n\n`;
    if (has(t, 'محليات')) focus = `**محليات ولاية ${state.name} (${state.localities.length}):** ${state.localities.join('، ')}\n\n`;
    if (focus) return out(focus.trim(), [[`حكومة ${state.name}`, `#/gov/state/${state.id}`]]);
    return out(`**ولاية ${state.name}** — ${info.region ? 'إقليم ' + info.region + '، ' : ''}العاصمة ${state.capital}\n\n${info.about || ''}\n\n**الاقتصاد:**\n${(info.economy || []).map(x => '- ' + x).join('\n')}\n\n**المعالم:**\n${(info.landmarks || []).map(x => '- ' + x).join('\n')}\n\n**الثقافة:**\n${(info.culture || []).map(x => '- ' + x).join('\n')}\n\n**في التطبيق:**\n- الوالي: ${wali ? pu(wali).name : 'شاغر'}\n- المحليات: ${state.localities.length}\n- الأعضاء: ${num(users)}\n- اللوائح السارية: ${laws}`,
      [[`حكومة ${state.name}`, `#/gov/state/${state.id}`], [`ساحة ${state.name}`, `#/room/${encodeURIComponent('state:' + state.id)}`]]);
  }
  if (has(t, 'ثقافه السودان', 'ثقافه', 'تراث')) return out(`**من ثقافة السودان**\n\n- المطبخ: ${C.food.slice(0, 3).join('؛ ')}\n- الفنون: ${C.arts.join('، ')}\n- المناسبات: ${C.occasions.join('، ')}\n- الحرف: ${C.crafts.join('، ')}\n\nاسألني عن ولاية بعينها لأحدثك عن ثقافتها ومعالمها.`);

  // 13) عضو بالاسم
  const nameQ = t.replace(/^(من هو|من هي|منو|مين|عرفني ب|معلومات عن|حدثني عن|العضو)\s+/, '').trim();
  if (nameQ.length >= 3) {
    const users = q(`SELECT id, display_name FROM users WHERE deleted=0 AND banned=0`).all().filter(u => norm(u.display_name) === nameQ || (nameQ.length >= 4 && norm(u.display_name).includes(nameQ)));
    if (users.length && users.length <= 5) {
      return out(users.map(u0 => {
        const u = pu(u0.id);
        const res = q(`SELECT COUNT(*) n FROM results WHERE author_id=?`).get(u.id).n;
        const groups = q(`SELECT name FROM rooms WHERE kind='group' AND owner_id=?`).all(u.id).map(g => g.name);
        return `**${u.name}**\n- ${u.office ? u.office.title : 'مواطن'}، من محلية ${u.localityName}، ولاية ${u.stateName}\n- ${u.online ? 'متصل الآن' : 'غير متصل الآن'}\n- كتب ${res} نتيجة${groups.length ? `\n- يقود: ${groups.join('، ')}` : ''}`;
      }).join('\n\n'), [['الأعضاء', '#/players']]);
    }
  }

  // 14) بحث عام في اللوائح والنتائج والمجموعات
  const words = t.split(' ').filter(w => w.length > 3);
  if (words.length) {
    const score = (txt) => { const n = norm(txt); return words.filter(w => n.includes(w)).length; };
    const top = (rows, f, k) => rows.map(x => ({ x, s: score(f(x)) })).filter(o => o.s > 0).sort((a, b) => b.s - a.s).filter((o, _, arr) => o.s >= arr[0].s - 1).slice(0, k).map(o => o.x);
    const lawHits = top(q(`SELECT * FROM laws WHERE status='active' ORDER BY id DESC LIMIT 300`).all(), l => l.title + ' ' + l.body, 4);
    const resHits = top(q(`SELECT * FROM results ORDER BY updated_at DESC LIMIT 300`).all(), r => r.title + ' ' + (r.summary || ''), 4);
    const grpHits = top(q(`SELECT * FROM rooms WHERE kind='group' AND is_open=1`).all(), g => g.name + ' ' + (g.topic || ''), 3);
    if (lawHits.length || resHits.length || grpHits.length) {
      return out(`**لقيت في التطبيق:**\n\n${lawHits.map(l => `- 📜 ${l.title} (${l.level === 'nation' ? 'قانون قومي' : l.level === 'state' ? 'ولاية ' + S.STATE_MAP[l.scope].name : 'محلية ' + S.localityName(l.scope)})`).join('\n')}${lawHits.length ? '\n' : ''}${resHits.map(r => `- 📝 ${r.title} — ${ctx.STATUS[r.status]}`).join('\n')}${resHits.length ? '\n' : ''}${grpHits.map(g => `- 👥 مجموعة ${g.name}`).join('\n')}`,
        [...lawHits.slice(0, 2).map(l => [l.title.slice(0, 30), `#/law/${l.id}`]), ...resHits.slice(0, 2).map(r => [r.title.slice(0, 30), `#/result/${r.id}`])]);
    }
  }

  return out('ما لقيت إجابة لهذا السؤال في بيانات التطبيق. جرّب تسأل عن منصب أو ولاية أو مجموعة أو نتيجة أو لائحة، أو اكتب عملية حسابية.', [], SUGGEST);
}

// ---------- فحص مسودة النتيجة بالقواعد ----------
function checkDraft(d) {
  const title = String(d.title || ''), body = String(d.body || ''), t = norm(title + ' ' + body);
  const tips = [];
  const sections = [['المشكله', 'المشكلة'], ['الحل', 'الحل المقترح'], ['المطلوب', 'المطلوب (تمويل، معدات، قرار)'], ['الاثر', 'الأثر المتوقع']];
  const missing = sections.filter(([k]) => !norm(body).includes(k)).map(([, n]) => n);
  if (missing.length) tips.push(`أضف: ${missing.join('، ')}`);
  if (title.trim().length < 10) tips.push('اجعل العنوان أوضح ويذكر المكان، مثل: «تأهيل قناة ري أبو عشر في محلية الكاملين»');
  if (body.trim().length < 150) tips.push('التفاصيل قصيرة؛ صاحب القرار يحتاج يعرف الحجم والتكلفة والجهة المنفذة');
  if (!/\d/.test(t)) tips.push('أضف أرقاماً: التكلفة التقريبية، عدد المستفيدين، المساحة أو المدة');
  if (!has(t, 'مستفيد', 'اسره', 'مزارع', 'طالب', 'مواطن', 'سكان')) tips.push('اذكر من يستفيد وكم عددهم');
  if (!has(t, 'مده', 'شهر', 'اسبوع', 'يوم', 'موسم', 'سنه')) tips.push('اذكر المدة المتوقعة للتنفيذ');
  // اقتراح القطاع من الكلمات
  const SEC = { agriculture: ['زراع', 'ري', 'قمح', 'ذره', 'قطن', 'محصول', 'قناه', 'سماد', 'تقاوي'], livestock: ['ماشيه', 'ابقار', 'ضان', 'بيطري', 'اسماك', 'مراعي'], health: ['مستشفي', 'صحه', 'مركز صحي', 'دواء', 'علاج'], education: ['مدرسه', 'تعليم', 'تلاميذ', 'فصول'], energy: ['كهرباء', 'طاقه', 'شمسيه', 'وقود', 'جازولين'], infrastructure: ['طريق', 'كبري', 'جسر', 'نقل', 'مواصلات', 'مياه شرب'], industry: ['مصنع', 'سوق', 'تجاره', 'ورشه'], telecom: ['انترنت', 'شبكه', 'اتصالات'], finance: ['تمويل', 'بنك', 'ضرايب', 'ميزانيه'], youth: ['شباب', 'رياضه', 'ملعب'] };
  let sector = null, best = 0;
  for (const [id, ks] of Object.entries(SEC)) { const n = ks.filter(k => t.includes(k)).length; if (n > best) { best = n; sector = id; } }
  let template = null;
  if (body.trim().length < 20) template = 'المشكلة:\n\n\nالحل المقترح:\n\n\nالمطلوب (تمويل، معدات، قرار):\n\n\nالأثر المتوقع على اقتصاد المنطقة:\n';
  if (!tips.length) tips.push('النتيجة مكتملة وواضحة. انشرها وادعُ أهل محليتك للتأييد قبل تقديمها للمعتمد');
  return { tips: tips.slice(0, 5), sector: sector !== d.sector ? sector : null, template };
}

module.exports = { ask, checkDraft, norm, evaluate };
