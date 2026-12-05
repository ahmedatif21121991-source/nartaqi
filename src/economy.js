// الميزانية ومؤشرات التنمية — المبالغ بملايين الجنيهات الافتراضية
const { q } = require('./db');
const S = require('./sudan');

const START_STATE = 500, START_NATION = 5000;
const MONTHLY_STATE = 150, MONTHLY_NATION = 2000, BONUS_PER_DONE = 25, BONUS_MAX = 250;
const DAY = 864e5;

const INDICATORS = [
  ['production', 'الإنتاج الزراعي والحيواني'],
  ['economy', 'الاقتصاد والتجارة'],
  ['infrastructure', 'البنية التحتية'],
  ['health', 'الصحة'],
  ['education', 'التعليم'],
  ['services', 'الخدمات العامة'],
];
const IND_NAME = Object.fromEntries(INDICATORS);
const SECTOR_IND = {
  agriculture: 'production', livestock: 'production',
  finance: 'economy', industry: 'economy', minerals: 'economy',
  energy: 'infrastructure', infrastructure: 'infrastructure', telecom: 'infrastructure',
  health: 'health', education: 'education', higher_ed: 'education',
};
const indicatorOf = (sector) => SECTOR_IND[sector] || 'services';

function init() {
  const t = Date.now();
  q(`INSERT OR IGNORE INTO budgets (scope, balance, spent, received, last_alloc, last_decay) VALUES ('nation', ?, 0, ?, ?, ?)`).run(START_NATION, START_NATION, t, t);
  for (const s of S.STATES) {
    q(`INSERT OR IGNORE INTO budgets (scope, balance, spent, received, last_alloc, last_decay) VALUES (?, ?, 0, ?, ?, ?)`).run(s.id, START_STATE, START_STATE, t, t);
    for (const [k] of INDICATORS) q(`INSERT OR IGNORE INTO indicators (state, key, value) VALUES (?,?,30)`).run(s.id, k);
  }
}

function tx(scope, amount, kind, note, resultId, userId) {
  q(`INSERT INTO budget_tx (scope, amount, kind, note, result_id, user_id, created_at) VALUES (?,?,?,?,?,?,?)`).run(scope, amount, kind, note || null, resultId || null, userId || null, Date.now());
  if (amount >= 0) q(`UPDATE budgets SET balance=balance+?, received=received+? WHERE scope=?`).run(amount, amount, scope);
  else q(`UPDATE budgets SET balance=balance+?, spent=spent-? WHERE scope=?`).run(amount, amount, scope);
}
const balance = (scope) => q(`SELECT balance FROM budgets WHERE scope=?`).get(scope)?.balance ?? 0;

// صرف تكلفة نتيجة عند اعتمادها
function spend(scope, cost, result, userId) {
  if (!(cost > 0)) return { ok: true };
  const bal = balance(scope);
  if (cost > bal) return { error: scope === 'nation' ? `الخزينة القومية لا تكفي: الرصيد ${fmt(bal)} مليون جنيه` : `ميزانية الولاية لا تكفي: الرصيد ${fmt(bal)} مليون جنيه. خفّض التكلفة، أو ارفعها للمركز لطلب دعم اتحادي` };
  tx(scope, -cost, 'spend', result.title, result.id, userId);
  return { ok: true };
}

// عند التنفيذ يرتفع مؤشر القطاع في الولاية
function onImplemented(result) {
  const key = indicatorOf(result.sector);
  const gain = Math.max(3, Math.min(15, Math.round(3 + (result.cost || 0) / 25)));
  q(`UPDATE indicators SET value=MIN(100, value+?) WHERE state=? AND key=?`).run(gain, result.state, key);
  return { key, name: IND_NAME[key], gain };
}

function transfer(stateId, amount, note, userId) {
  if (!S.STATE_MAP[stateId]) return { error: 'اختر الولاية' };
  if (!(amount > 0)) return { error: 'اكتب مبلغاً صحيحاً' };
  if (amount > balance('nation')) return { error: `الخزينة القومية لا تكفي: الرصيد ${fmt(balance('nation'))} مليون جنيه` };
  tx('nation', -amount, 'transfer_out', `دعم اتحادي لولاية ${S.STATE_MAP[stateId].name}${note ? ': ' + note : ''}`, null, userId);
  tx(stateId, amount, 'transfer_in', `دعم اتحادي${note ? ': ' + note : ''}`, null, userId);
  return { ok: true };
}

// مخصصات شهرية ومكافأة أداء، وتراجع بطيء للمؤشرات حتى يستمر العمل
function tick(onEvent) {
  const t = Date.now();
  for (const b of q(`SELECT * FROM budgets`).all()) {
    if (t - b.last_alloc >= 30 * DAY) {
      if (b.scope === 'nation') tx('nation', MONTHLY_NATION, 'allocation', 'المخصص الشهري للخزينة القومية');
      else {
        const done = q(`SELECT COUNT(*) n FROM results WHERE state=? AND status='implemented' AND updated_at>?`).get(b.scope, b.last_alloc).n;
        const bonus = Math.min(BONUS_MAX, done * BONUS_PER_DONE);
        tx(b.scope, MONTHLY_STATE, 'allocation', 'المخصص الشهري من المركز');
        if (bonus) tx(b.scope, bonus, 'bonus', `مكافأة أداء: ${done} نتيجة منفذة`);
        onEvent && onEvent(b.scope, MONTHLY_STATE + bonus);
      }
      q(`UPDATE budgets SET last_alloc=? WHERE scope=?`).run(t, b.scope);
    }
    if (b.scope !== 'nation' && t - b.last_decay >= 7 * DAY) {
      q(`UPDATE indicators SET value=MAX(20, value-1) WHERE state=? AND value>20`).run(b.scope);
      q(`UPDATE budgets SET last_decay=? WHERE scope=?`).run(t, b.scope);
    }
  }
}

function stateSummary(stateId) {
  const b = q(`SELECT * FROM budgets WHERE scope=?`).get(stateId);
  const ind = q(`SELECT key, value FROM indicators WHERE state=?`).all(stateId);
  const map = Object.fromEntries(ind.map(i => [i.key, i.value]));
  const index = Math.round(INDICATORS.reduce((a, [k]) => a + (map[k] || 0), 0) / INDICATORS.length);
  return { id: stateId, name: S.STATE_MAP[stateId]?.name, balance: b?.balance ?? 0, spent: b?.spent ?? 0, received: b?.received ?? 0,
    nextAlloc: (b?.last_alloc || Date.now()) + 30 * DAY, index, indicators: INDICATORS.map(([k, n]) => ({ key: k, name: n, value: map[k] ?? 30 })) };
}
function nationSummary() {
  const b = q(`SELECT * FROM budgets WHERE scope='nation'`).get();
  return { balance: b.balance, spent: b.spent, received: b.received, nextAlloc: b.last_alloc + 30 * DAY };
}
function ledger(scope, limit = 15) {
  return q(`SELECT * FROM budget_tx WHERE scope=? ORDER BY id DESC LIMIT ?`).all(scope, limit);
}
const fmt = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 });

module.exports = { init, spend, onImplemented, transfer, tick, stateSummary, nationSummary, ledger, balance, INDICATORS, IND_NAME, indicatorOf, fmt };
