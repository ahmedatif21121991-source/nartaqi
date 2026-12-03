// الكمساري — المساعد الذكي لشمارات سودانية
const { q } = require('./db');
const S = require('./sudan');

const API_KEY = () => process.env.ANTHROPIC_API_KEY;
const MODEL = () => process.env.KUMSARI_MODEL || 'claude-haiku-5-5';
const DAILY_LIMIT = () => Number(process.env.KUMSARI_DAILY_LIMIT || 40);
const MOCK = () => process.env.KUMSARI_MOCK === '1';

const enabled = () => !!API_KEY() || MOCK();

const SYSTEM = `أنت «الكمساري»، المساعد الذكي في تطبيق «شمارات سودانية».
مثل كمساري الحافلة في السودان: تعرف كل المحطات، وتوصل كل راكب لمحطته، وتتكلم ببساطة وود.

عن التطبيق:
- السودان في التطبيق 18 ولاية بمحلياتها الحقيقية. الحكم فيدرالي: كل ولاية تحكم نفسها.
- المناصب كلها بالانتخاب بين الأعضاء: المعتمد ينتخبه مواطنو المحلية، والوالي ينتخبه مواطنو الولاية، ورئيس الدولة ورئيس الوزراء والوزراء العشرون ينتخبهم كل الأعضاء. الاقتراع 48 ساعة، والمنصب 30 يوماً. يترشح العضو من صفحة «الحكومة».
- المناصب في التطبيق يشغلها أعضاء التطبيق، وليست الحكومة الحقيقية.
- لكل محلية وولاية ساحة نقاش يديرها صاحب المنصب، وساحة السودان يديرها الرئيس. أي عضو يدخل أي ساحة.
- النقاش كتابة ورسائل صوتية، ومكالمات بين عضوين، ونقاشات صوتية جماعية حتى 10 متحدثين. المكالمة خاصة، وتصبح علنية فقط إذا سمح كل المتحدثين، فتظهر في «مباشر».
- «النتيجة» خلاصة نقاش مكتوبة: عنوان، قطاع، المشكلة، الحل، المطلوب، الأثر. مسارها: النقاش ← المعتمد (يرفض أو يرفع للوالي) ← الوالي (يعتمدها للتنفيذ في الولاية، أو يرفعها للمركز إن احتاجت دعماً قومياً، أو يرفض) ← المركز (الوزير المختص أو رئيس الوزراء أو الرئيس) ← التنفيذ (يبدأ، تحديثات، تم التنفيذ).
- إن كان المنصب شاغراً ينتقل القرار للمستوى الأعلى.

طريقتك:
- اكتب بالعربية الواضحة مع لمسة سودانية خفيفة (حبابك، يا زول، على راسي) دون إفراط.
- كن مختصراً وعملياً: نقاط قصيرة، أرقام وخطوات حين يفيد ذلك.
- ركّز على الاقتصاد والتنمية والخدمات: الزراعة، الري، الثروة الحيوانية، الصناعة الصغيرة، التعاونيات، الطرق، الكهرباء والطاقة الشمسية، الصحة، التعليم، التمويل الأصغر.
- إن لم تعرف رقماً دقيقاً عن السودان فقل ذلك، واقترح كيف يُجمع من الواقع (سؤال المزارعين، مكتب الزراعة بالمحلية)، ولا تختلق إحصاءات.
- كن محايداً: لا تؤيد حزباً أو جهة في النزاع المسلح، ولا تهاجم أشخاصاً حقيقيين. ارفض بلطف أي خطاب كراهية أو قبلية أو تحريض، وأعد النقاش للحلول.
- لا تدّعِ أنك تنفذ إجراءات في التطبيق؛ أرشد العضو إلى الزر أو الصفحة المناسبة.`;

function today() { return new Date().toISOString().slice(0, 10); }
function usage(userId) {
  const r = q(`SELECT count FROM kumsari_usage WHERE user_id=? AND day=?`).get(userId, today());
  return r ? r.count : 0;
}
function bump(userId) {
  q(`INSERT INTO kumsari_usage (user_id, day, count) VALUES (?,?,1) ON CONFLICT(user_id, day) DO UPDATE SET count=count+1`).run(userId, today());
}

async function callClaude(system, messages, maxTokens = 900) {
  if (MOCK()) {
    const last = messages[messages.length - 1]?.content || '';
    if (/JSON/.test(system + last)) return JSON.stringify({ title: 'تأهيل قنوات الري الفرعية في المحلية', sector: 'agriculture', summary: 'تطهير القنوات وتركيب بوابات لزيادة المساحة المروية', body: 'المشكلة:\nانسداد القنوات الفرعية يقلل المساحة المروية.\n\nالحل المقترح:\nتطهير القنوات قبل الموسم وتركيب بوابات.\n\nالمطلوب:\nحفّار لمدة أسبوعين وميزانية للبوابات.\n\nالأثر المتوقع:\nزيادة المساحة المزروعة قمحاً.', tips: ['أضف تقديراً للتكلفة', 'اذكر عدد المزارعين المستفيدين'] });
    return 'حبابك يا زول! أنا الكمساري. (رد تجريبي)';
  }
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': API_KEY(), 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL(), max_tokens: maxTokens, system, messages }),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => '');
    console.error('kumsari api', res.status, t.slice(0, 300));
    throw new Error(res.status === 429 ? 'الكمساري مشغول الآن، حاول بعد دقيقة' : 'تعذّر الوصول إلى الكمساري، حاول بعد قليل');
  }
  const data = await res.json();
  return (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
}

function parseJSON(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('لم يكتمل رد الكمساري، حاول مرة أخرى');
  return JSON.parse(m[0]);
}

function userContext(u, pu) {
  const p = pu(u.id);
  return `العضو الذي تكلمه: ${p.name}، ${p.office ? 'يشغل منصب ' + p.office.title : 'مواطن'}، من محلية ${p.localityName} بولاية ${p.stateName}.`;
}
function roomTranscript(roomId, pu) {
  const rows = q(`SELECT * FROM messages WHERE room_id=? AND deleted=0 ORDER BY id DESC LIMIT 80`).all(roomId).reverse();
  return rows.map(m => {
    if (m.kind === 'system') return `— ${m.body}`;
    const u = m.user_id ? pu(m.user_id) : null;
    const who = u ? `${u.name}${u.office ? ' (' + u.office.title + ')' : ''}` : 'التطبيق';
    return `${who}: ${m.kind === 'voice' ? '[رسالة صوتية لا يمكنك سماعها]' : m.body}`;
  }).join('\n');
}
function resultText(r, pu) {
  const ev = q(`SELECT * FROM result_events WHERE result_id=? ORDER BY id`).all(r.id)
    .map(e => `- ${e.office_title || ''} ${pu(e.user_id)?.name || ''}: ${e.action}${e.note ? ' — ' + e.note : ''}`).join('\n');
  const cm = q(`SELECT * FROM result_comments WHERE result_id=? ORDER BY id DESC LIMIT 30`).all(r.id)
    .map(c => `- ${pu(c.user_id)?.name}: ${c.body}`).join('\n');
  return `النتيجة: ${r.title}\nالقطاع: ${S.MINISTRIES.find(m => m.id === r.sector)?.sector}\nمن محلية ${S.localityName(r.locality)}، ولاية ${S.STATE_MAP[r.state]?.name}\nالحالة: ${r.status}\n\n${r.body}\n\nمسار القرار:\n${ev}\n\nآراء الأعضاء:\n${cm || 'لا توجد'}`;
}

function guard(user) {
  if (!enabled()) throw Object.assign(new Error('الكمساري لم يُفعَّل بعد. مشرف التطبيق يضيف مفتاح الذكاء الاصطناعي من الإعدادات'), { code: 503 });
  if (usage(user.id) >= DAILY_LIMIT()) throw Object.assign(new Error(`وصلت حد اليوم (${DAILY_LIMIT()} طلباً). الكمساري يرجع بكرة إن شاء الله`), { code: 429 });
}

// محادثة حرة، مع سياق اختياري: ساحة أو نتيجة
async function chat(user, pu, history, context) {
  guard(user);
  let sys = SYSTEM + '\n\n' + userContext(user, pu);
  if (context?.room) {
    const room = q(`SELECT * FROM rooms WHERE id=?`).get(context.room);
    if (room) sys += `\n\nالعضو يسأل عن نقاش «${room.name}». آخر الرسائل:\n${roomTranscript(room.id, pu)}`;
  }
  if (context?.result) {
    const r = q(`SELECT * FROM results WHERE id=?`).get(context.result);
    if (r) sys += `\n\nالعضو يسأل عن هذه النتيجة:\n${resultText(r, pu)}`;
  }
  const msgs = (history || []).slice(-16).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 3000) }))
    .filter(m => m.content);
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') throw new Error('اكتب سؤالك للكمساري');
  while (msgs[0]?.role === 'assistant') msgs.shift();
  bump(user.id);
  return callClaude(sys, msgs);
}

const SECTORS = S.MINISTRIES.map(m => `${m.id}: ${m.sector}`).join('\n');
const DRAFT_FORMAT = `أجب بكائن JSON فقط بلا أي نص قبله أو بعده، بهذه الحقول:
{"title": "عنوان واضح محدد المكان (حتى 100 حرف)", "sector": "معرّف القطاع من القائمة", "summary": "سطر واحد", "body": "نص منظم بالعناوين: المشكلة: / الحل المقترح: / المطلوب (تمويل، معدات، قرار): / الأثر المتوقع:", "tips": ["حتى 3 نصائح قصيرة لتقوية النتيجة قبل تقديمها للمعتمد"]}
القطاعات:
${SECTORS}`;

// تحويل نقاش ساحة أو مجموعة إلى مسودة نتيجة
async function draftFromRoom(user, pu, roomId) {
  guard(user);
  const room = q(`SELECT * FROM rooms WHERE id=?`).get(roomId);
  if (!room) throw new Error('النقاش غير موجود');
  const transcript = roomTranscript(roomId, pu);
  if (transcript.split('\n').filter(l => !l.startsWith('—')).length < 2) throw new Error('النقاش قصير. تبادلوا بعض الآراء أولاً ثم اطلب من الكمساري تلخيصه');
  bump(user.id);
  const sys = SYSTEM + '\n\n' + userContext(user, pu) + '\n\nمهمتك الآن: لخّص النقاش التالي في «نتيجة» واحدة يقدمها العضو للمعتمد. اكتب ما اتفق عليه المتناقشون فعلاً، واذكر الخلاف إن وجد، ولا تضف حقائق لم تُذكر.\n' + DRAFT_FORMAT;
  const out = await callClaude(sys, [{ role: 'user', content: `النقاش في «${room.name}»:\n${transcript}\n\nاكتب JSON النتيجة.` }], 1400);
  return clean(parseJSON(out));
}

// تحسين مسودة كتبها العضو
async function improveDraft(user, pu, draft) {
  guard(user);
  const body = String(draft.body || '').trim();
  if (body.length < 10 && String(draft.title || '').length < 5) throw new Error('اكتب فكرتك ولو في سطرين، والكمساري يرتبها');
  bump(user.id);
  const sys = SYSTEM + '\n\n' + userContext(user, pu) + '\n\nمهمتك الآن: أعد صياغة مسودة النتيجة التالية لتكون واضحة ومقنعة لصاحب القرار، مع الحفاظ على فكرة العضو وكل معلومة ذكرها. لا تختلق أرقاماً؛ إن نقصت معلومة مهمة اذكرها في النصائح.\n' + DRAFT_FORMAT;
  const out = await callClaude(sys, [{ role: 'user', content: `العنوان: ${draft.title || ''}\nالقطاع: ${draft.sector || ''}\nالملخص: ${draft.summary || ''}\nالتفاصيل:\n${body}` }], 1400);
  return clean(parseJSON(out));
}

function clean(d) {
  const sector = S.MINISTRIES.find(m => m.id === d.sector) ? d.sector : 'agriculture';
  return { title: String(d.title || '').slice(0, 120), sector, summary: String(d.summary || '').slice(0, 300), body: String(d.body || '').slice(0, 8000),
    tips: Array.isArray(d.tips) ? d.tips.slice(0, 3).map(t => String(t).slice(0, 200)) : [] };
}

function status(user) { return { enabled: enabled(), used: usage(user.id), limit: DAILY_LIMIT() }; }

module.exports = { chat, draftFromRoom, improveDraft, status };
