// بيانات السودان: الولايات الـ18 ومحلياتها، ووزارات الحكومة الاتحادية.
// القوائم قابلة للتعديل — أضف أو احذف محلية ثم أعد تشغيل الخادم.

const STATES = [
  { id: 'khartoum', name: 'الخرطوم', capital: 'الخرطوم', localities: ['الخرطوم', 'جبل أولياء', 'أم درمان', 'كرري', 'أمبدة', 'الخرطوم بحري', 'شرق النيل'] },
  { id: 'gezira', name: 'الجزيرة', capital: 'ود مدني', localities: ['مدني الكبرى', 'الكاملين', 'الحصاحيصا', 'المناقل', 'جنوب الجزيرة', 'أم القرى', 'شرق الجزيرة', 'القرشي'] },
  { id: 'northern', name: 'الشمالية', capital: 'دنقلا', localities: ['دنقلا', 'مروي', 'الدبة', 'القولد', 'البرقيق', 'دلقو', 'حلفا'] },
  { id: 'rivernile', name: 'نهر النيل', capital: 'الدامر', localities: ['الدامر', 'عطبرة', 'شندي', 'المتمة', 'بربر', 'أبو حمد', 'البحيرة'] },
  { id: 'redsea', name: 'البحر الأحمر', capital: 'بورتسودان', localities: ['بورتسودان', 'سواكن', 'طوكر', 'القنب والأوليب', 'هيا', 'سنكات', 'جبيت المعادن', 'عقيق', 'درديب', 'حلايب'] },
  { id: 'kassala', name: 'كسلا', capital: 'كسلا', localities: ['كسلا', 'ريفي كسلا', 'حلفا الجديدة', 'نهر عطبرة', 'ود الحليو', 'خشم القربة', 'تلكوك', 'همشكوريب', 'شمال الدلتا', 'أروما', 'غرب كسلا'] },
  { id: 'gedaref', name: 'القضارف', capital: 'القضارف', localities: ['القضارف', 'وسط القضارف', 'الفاو', 'الرهد', 'القلابات الشرقية', 'القلابات الغربية', 'القريشة', 'باسندة', 'الفشقة', 'البطانة', 'قلع النحل', 'المفازة'] },
  { id: 'sennar', name: 'سنار', capital: 'سنجة', localities: ['سنار', 'سنجة', 'الدندر', 'أبو حجار', 'الدالي والمزموم', 'السوكي', 'شرق سنار'] },
  { id: 'bluenile', name: 'النيل الأزرق', capital: 'الدمازين', localities: ['الدمازين', 'الروصيرص', 'باو', 'قيسان', 'الكرمك', 'التضامن'] },
  { id: 'whitenile', name: 'النيل الأبيض', capital: 'ربك', localities: ['ربك', 'كوستي', 'الدويم', 'القطينة', 'الجبلين', 'تندلتي', 'أم رمتة', 'السلام', 'قلي'] },
  { id: 'nkordofan', name: 'شمال كردفان', capital: 'الأبيض', localities: ['شيكان', 'بارا', 'أم روابة', 'الرهد أبو دكنة', 'أم دم حاج أحمد', 'جبرة الشيخ', 'سودري', 'غرب بارا'] },
  { id: 'skordofan', name: 'جنوب كردفان', capital: 'كادقلي', localities: ['كادقلي', 'الدلنج', 'أبو جبيهة', 'تلودي', 'رشاد', 'العباسية', 'هبيلا', 'القوز', 'أبو كرشولا', 'الليري'] },
  { id: 'wkordofan', name: 'غرب كردفان', capital: 'الفولة', localities: ['الفولة', 'النهود', 'بابنوسة', 'المجلد', 'أبيي', 'الخوي', 'غبيش', 'ود بندة', 'لقاوة', 'السنوط', 'الأضية'] },
  { id: 'ndarfur', name: 'شمال دارفور', capital: 'الفاشر', localities: ['الفاشر', 'كتم', 'مليط', 'كبكابية', 'أم كدادة', 'الطويشة', 'اللعيت', 'كرنوي', 'طويلة', 'المالحة'] },
  { id: 'sdarfur', name: 'جنوب دارفور', capital: 'نيالا', localities: ['نيالا شمال', 'نيالا جنوب', 'كاس', 'عد الفرسان', 'تلس', 'برام', 'رهيد البردي', 'شطاية', 'مرشنج', 'السلام'] },
  { id: 'edarfur', name: 'شرق دارفور', capital: 'الضعين', localities: ['الضعين', 'عديلة', 'أبو كارنكا', 'شعيرية', 'ياسين', 'بحر العرب', 'أبو جابرة'] },
  { id: 'wdarfur', name: 'غرب دارفور', capital: 'الجنينة', localities: ['الجنينة', 'كرينك', 'هبيلا', 'فوربرنقا', 'سربا', 'كلبس', 'جبل مون', 'بيضة'] },
  { id: 'cdarfur', name: 'وسط دارفور', capital: 'زالنجي', localities: ['زالنجي', 'وادي صالح', 'مكجر', 'أم دخن', 'نيرتتي', 'بندسي', 'أزوم', 'شمال جبل مرة', 'وسط جبل مرة'] },
];

// قطاعات النتائج — كل قطاع مرتبط بالوزارة المختصة عند الرفع للمركز
const MINISTRIES = [
  { id: 'finance', name: 'المالية والتخطيط الاقتصادي', sector: 'الاقتصاد والمالية' },
  { id: 'agriculture', name: 'الزراعة والري', sector: 'الزراعة والري' },
  { id: 'livestock', name: 'الثروة الحيوانية والسمكية', sector: 'الثروة الحيوانية' },
  { id: 'industry', name: 'الصناعة والتجارة', sector: 'الصناعة والتجارة' },
  { id: 'minerals', name: 'المعادن', sector: 'التعدين' },
  { id: 'energy', name: 'الطاقة والنفط', sector: 'الطاقة والكهرباء' },
  { id: 'infrastructure', name: 'البنى التحتية والنقل', sector: 'الطرق والنقل' },
  { id: 'health', name: 'الصحة', sector: 'الصحة' },
  { id: 'education', name: 'التربية والتعليم', sector: 'التعليم العام' },
  { id: 'higher_ed', name: 'التعليم العالي والبحث العلمي', sector: 'الجامعات والبحث' },
  { id: 'telecom', name: 'الاتصالات والتحول الرقمي', sector: 'الاتصالات والتقنية' },
  { id: 'labor', name: 'الموارد البشرية والرعاية الاجتماعية', sector: 'العمل والرعاية' },
  { id: 'federal', name: 'الحكم الاتحادي', sector: 'الحكم المحلي' },
  { id: 'interior', name: 'الداخلية', sector: 'الأمن والخدمات المدنية' },
  { id: 'justice', name: 'العدل', sector: 'العدل والقوانين' },
  { id: 'foreign', name: 'الخارجية والتعاون الدولي', sector: 'التعاون الدولي' },
  { id: 'culture', name: 'الثقافة والإعلام والسياحة', sector: 'الثقافة والسياحة' },
  { id: 'youth', name: 'الشباب والرياضة', sector: 'الشباب والرياضة' },
  { id: 'religious', name: 'الشؤون الدينية والأوقاف', sector: 'الأوقاف' },
  { id: 'defense', name: 'الدفاع', sector: 'الدفاع' },
];

function localityId(stateId, idx) { return `${stateId}:${idx}`; }

// قائمة كل المناصب في التطبيق
function buildOffices() {
  const offices = [];
  offices.push({ id: 'president', title: 'رئيس الدولة', level: 'nation', scope: 'nation', rank: 1 });
  offices.push({ id: 'pm', title: 'رئيس الوزراء', level: 'nation', scope: 'nation', rank: 2 });
  for (const m of MINISTRIES) offices.push({ id: `minister:${m.id}`, title: `وزير ${m.name}`, level: 'nation', scope: 'nation', rank: 3, ministry: m.id });
  for (const s of STATES) {
    offices.push({ id: `wali:${s.id}`, title: `والي ${s.name}`, level: 'state', scope: s.id, rank: 4, state: s.id });
    s.localities.forEach((l, i) => offices.push({ id: `mutamad:${localityId(s.id, i)}`, title: `معتمد محلية ${l}`, level: 'locality', scope: localityId(s.id, i), rank: 5, state: s.id, locality: localityId(s.id, i) }));
  }
  return offices;
}

const OFFICES = buildOffices();
const OFFICE_MAP = Object.fromEntries(OFFICES.map(o => [o.id, o]));
const STATE_MAP = Object.fromEntries(STATES.map(s => [s.id, s]));

function localityName(locId) {
  const [sid, idx] = String(locId).split(':');
  const s = STATE_MAP[sid];
  return s ? s.localities[Number(idx)] : null;
}

module.exports = { STATES, MINISTRIES, OFFICES, OFFICE_MAP, STATE_MAP, localityId, localityName };
