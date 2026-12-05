// الاستطلاعات، الميزانية والمؤشرات، الترتيب وخريطة السودان، أدوات المشرف
(function () {
  const App = window.App;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => App.esc(s);
  const fmt = (n) => App.fmtNum(n);

  // ======================= الاستطلاعات =======================
  App.pollForm = function (room) {
    App.modal('استطلاع جديد', `
      <p class="muted small" style="margin-top:0">${room.kind === 'group' ? 'يصوّت أعضاء المجموعة' : room.kind === 'locality' ? 'يصوّت مواطنو المحلية' : room.kind === 'state' ? 'يصوّت مواطنو الولاية' : 'يصوّت كل الأعضاء'}، والنتيجة تظهر لحظياً.</p>
      <form id="pollF">
        <label class="field"><span>السؤال</span><input type="text" name="question" required maxlength="200" placeholder="مثال: أي طريق نصلّح أولاً؟"></label>
        <div id="pollOpts">${[1, 2, 3].map(i => `<label class="field"><span>الخيار ${i}${i > 2 ? ' (اختياري)' : ''}</span><input type="text" name="opt" maxlength="80"></label>`).join('')}</div>
        <button type="button" class="btn sm quiet" id="addOpt" style="margin-bottom:12px">أضف خياراً</button>
        <label class="field"><span>المدة</span><select name="hours"><option value="6">6 ساعات</option><option value="24" selected>يوم</option><option value="72">3 أيام</option><option value="168">أسبوع</option></select></label>
        <p class="err" id="pollErr"></p><button class="btn block gum">انشر الاستطلاع</button>
      </form>`, (root) => {
      $('#addOpt', root).onclick = () => { const n = root.querySelectorAll('[name=opt]').length; if (n >= 6) return; $('#pollOpts', root).insertAdjacentHTML('beforeend', `<label class="field"><span>الخيار ${n + 1} (اختياري)</span><input type="text" name="opt" maxlength="80"></label>`); };
      $('#pollF', root).onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        try { await App.post('/api/polls', { room_id: room.id, question: f.question.value, options: [...f.querySelectorAll('[name=opt]')].map(i => i.value).filter(Boolean), hours: f.hours.value }); App.closeModal(); }
        catch (err) { $('#pollErr').textContent = err.message; }
      };
    });
  };
  App.hydratePolls = async function (root, onlyId) {
    if (!root) return;
    const els = [...root.querySelectorAll(onlyId ? `[data-poll="${onlyId}"]` : '[data-poll]')];
    for (const el of els) {
      try {
        const p = await App.api('/api/polls/' + el.dataset.poll);
        const max = Math.max(1, ...p.counts);
        el.querySelector('.poll-body').innerHTML = p.options.map((o, i) => {
          const pct = p.total ? Math.round(100 * p.counts[i] / p.total) : 0;
          return `<button class="poll-opt ${p.myVote === i ? 'mine' : ''} ${p.counts[i] === max && p.total ? 'lead' : ''}" data-vote="${i}" ${!p.canVote || p.closed ? 'disabled' : ''}>
            <i style="width:${pct}%"></i><span>${esc(o)}</span><b>${pct}%</b></button>`;
        }).join('') + `<div class="small muted" style="margin-top:6px">${p.total} صوت، ${p.closed ? 'انتهى الاستطلاع' : 'يُغلق ' + App.fmtDate(p.closesAt)}${!p.canVote && !p.closed ? '، التصويت: ' + esc(p.who) : ''}</div>`;
        el.onclick = async (e) => {
          const b = e.target.closest('[data-vote]'); if (!b || b.disabled) return;
          try { await App.post(`/api/polls/${p.id}/vote`, { option: Number(b.dataset.vote) }); App.hydratePolls(root, p.id); } catch (err) { App.toast(err.message); }
        };
      } catch { /* الاستطلاع غير متاح */ }
    }
  };

  // ======================= الميزانية والمؤشرات =======================
  const KIND = { spend: 'صرف على نتيجة', allocation: 'مخصص شهري', bonus: 'مكافأة أداء', transfer_in: 'دعم اتحادي', transfer_out: 'دعم لولاية' };
  App.renderEconomy = async function (scope, box) {
    if (!box) return;
    let d; try { d = await App.api('/api/economy/' + scope); } catch { return; }
    const nation = scope === 'nation';
    box.innerHTML = `
      <div class="econ">
        <div class="econ-head">
          <div><span class="small">${nation ? 'الخزينة القومية' : 'ميزانية الولاية'}</span><b>${fmt(d.balance)}</b><span class="small">مليون جنيه</span></div>
          ${nation ? '' : `<div class="econ-index"><span class="small">مؤشر التنمية</span><b>${d.index}</b><span class="small">من 100</span></div>`}
        </div>
        <div class="small" style="color:#B9C7CE">صُرف ${fmt(d.spent)} مليون على النتائج، والمخصص الشهري القادم ${App.fmtDate(d.nextAlloc)}</div>
        ${nation ? '' : `<div class="ind">${d.indicators.map(i => `<div class="ind-row"><span>${esc(i.name)}</span><span class="ind-bar"><i style="width:${Math.round(i.value)}%"></i></span><b>${Math.round(i.value)}</b></div>`).join('')}</div>`}
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
          ${d.canTransfer && !nation ? '<button class="btn sm gum" id="trBtn">دعم اتحادي لهذه الولاية</button>' : ''}
          ${d.canTransfer && nation ? '<button class="btn sm gum" id="trBtn">دعم اتحادي لولاية</button>' : ''}
          <button class="btn sm ghost" style="color:#fff;border-color:#5B7482" id="ledBtn">سجل الحركات</button>
          ${nation ? '<a class="btn sm ghost" style="color:#fff;border-color:#5B7482;text-decoration:none" href="#/ranks">الخريطة والترتيب</a>' : ''}
        </div>
      </div>`;
    $('#ledBtn', box).onclick = () => App.modal('سجل الحركات', d.ledger.length ? `<div class="list">${d.ledger.map(t => `<div class="row"><span class="grow"><span class="title">${esc(t.note || KIND[t.kind] || '')}</span><span class="sub">${KIND[t.kind] || ''}، ${App.fmtDate(t.created_at)}</span></span><b style="color:${t.amount >= 0 ? '#1D6B36' : 'var(--karkade)'}" dir="ltr">${t.amount >= 0 ? '+' : ''}${fmt(t.amount)}</b></div>`).join('')}</div>` : '<div class="empty">لا حركات بعد</div>');
    $('#trBtn', box) && ($('#trBtn', box).onclick = () => App.modal('دعم اتحادي', `
      <form id="trF">
        ${nation ? `<label class="field"><span>الولاية</span><select name="state">${App.meta.states.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>` : ''}
        <label class="field"><span>المبلغ بالمليون جنيه</span><input type="number" name="amount" min="1" step="1" required></label>
        <label class="field"><span>الغرض</span><input type="text" name="note" maxlength="200" placeholder="مثال: دعم مستشفى الكاملين"></label>
        <p class="err" id="trErr"></p><button class="btn block gum">حوّل من الخزينة القومية</button>
      </form>`, (root) => {
      $('#trF', root).onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        try { await App.post('/api/economy/transfer', { state: nation ? f.state.value : scope, amount: Number(f.amount.value), note: f.note.value }); App.closeModal(); App.toast('وصل الدعم وأُعلن في ساحة الولاية'); App.renderEconomy(scope, box); }
        catch (err) { $('#trErr').textContent = err.message; }
      };
    }));
  };

  // ======================= الترتيب والخريطة =======================
  // خريطة مربعات تقريبية: كل ولاية في موضعها النسبي من الشمال إلى الجنوب ومن الغرب إلى الشرق
  const TILES = {
    northern: [0, 2], rivernile: [0, 3], redsea: [0, 4],
    ndarfur: [1, 0], nkordofan: [1, 1], khartoum: [1, 2], gezira: [1, 3], kassala: [1, 4],
    wdarfur: [2, 0], cdarfur: [2, 1], whitenile: [2, 2], sennar: [2, 3], gedaref: [2, 4],
    sdarfur: [3, 0], edarfur: [3, 1], wkordofan: [3, 2], skordofan: [3, 3], bluenile: [3, 4],
  };
  const METRICS = [['index', 'مؤشر التنمية'], ['score', 'نشاط الأسبوع'], ['users', 'الأعضاء'], ['done', 'نتائج منفذة'], ['balance', 'الميزانية']];
  function shade(t) { // من الفاتح إلى لون النيل
    const a = [220, 237, 234], b = [14, 110, 106];
    return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`;
  }
  App.views.ranks = async function (tab = 'map') {
    App.loading();
    let d; try { d = await App.api('/api/ranks'); } catch (e) { App.page(`<div class="empty">${esc(e.message)}</div>`); return; }
    const metric = App.rankMetric || 'index';
    const tabs = [['map', 'الخريطة'], ['loc', 'المحليات'], ['states', 'الولايات']];
    const head = `<button class="back" onclick="history.back()">${App.ICON.back} رجوع</button>
      <div class="section-title"><h2>ترتيب الأسبوع</h2><span class="small muted">محلية ${esc(d.mine.name)}: ${d.mine.rank ? 'المركز ' + d.mine.rank : 'بلا نقاط بعد'}</span></div>
      <div class="chips" style="margin-bottom:14px">${tabs.map(([k, n]) => `<button class="chip" data-tab="${k}" aria-pressed="${k === tab}">${n}</button>`).join('')}</div>`;
    let body = '';
    if (tab === 'map') {
      const vals = d.states.map(s => s[metric] || 0); const max = Math.max(...vals), min = Math.min(...vals);
      // التدرج نسبي بين أقل وأعلى قيمة، حتى يظهر الفرق ولو كان صغيراً
      const rel = (v) => max === min ? (max ? .35 : .05) : .08 + .92 * (v - min) / (max - min);
      const byId = Object.fromEntries(d.states.map(s => [s.id, s]));
      body = `<div class="chips" style="margin-bottom:12px">${METRICS.map(([k, n]) => `<button class="chip" data-metric="${k}" aria-pressed="${k === metric}">${n}</button>`).join('')}</div>
        <div class="tilemap" role="img" aria-label="خريطة السودان حسب ${METRICS.find(m => m[0] === metric)[1]}">
          ${Object.entries(TILES).map(([id, [r, c]]) => { const s = byId[id]; const v = s?.[metric] || 0; const t = rel(v); return `<button class="tile" data-state="${id}" style="grid-row:${r + 1};grid-column:${c + 1};background:${shade(t)};color:${t > .5 ? '#fff' : 'var(--ink)'}"><span>${esc(s?.name || '')}</span><b>${metric === 'balance' ? fmt(v) : Math.round(v)}</b></button>`; }).join('')}
        </div>
        <p class="small muted" style="margin-top:8px">خريطة تقريبية: كل مربع ولاية في موضعها النسبي. الأغمق أعلى في «${METRICS.find(m => m[0] === metric)[1]}». اضغط أي ولاية لتفتح حكومتها.</p>`;
    } else if (tab === 'loc') {
      body = d.localities.length ? `<p class="small muted" style="margin-top:0">النقاط: رسالة أو تعليق = 1، عضو جديد = 3، نتيجة جديدة = 5، نتيجة منفذة = 20. تُحسب آخر 7 أيام.</p>
        <div class="list">${d.localities.map((l, i) => `<button class="row" data-room="loc:${l.id}"><span class="rank ${i < 3 ? 'top' : ''}">${i + 1}</span><span class="grow"><span class="title">${esc(l.name)}${l.id === d.mine.locality ? ' (محليتك)' : ''}</span><span class="sub">ولاية ${esc(l.stateName)}</span></span><b>${l.score}</b></button>`).join('')}</div>`
        : '<div class="empty">لا نشاط هذا الأسبوع بعد. كن أول من يرفع محليته!</div>';
    } else {
      const st = [...d.states].sort((a, b) => b.index - a.index || b.score - a.score);
      body = `<div class="list">${st.map((s, i) => `<button class="row" data-state="${s.id}"><span class="rank ${i < 3 ? 'top' : ''}">${i + 1}</span><span class="grow"><span class="title">${esc(s.name)}</span><span class="sub">${s.users} عضو، ${s.done} نتيجة منفذة، نشاط الأسبوع ${s.score}، الميزانية ${fmt(s.balance)} مليون</span></span><b title="مؤشر التنمية">${s.index}</b></button>`).join('')}</div>
        <p class="small muted">الرقم مؤشر التنمية من 100: متوسط مؤشرات الإنتاج والاقتصاد والبنية التحتية والصحة والتعليم والخدمات.</p>`;
    }
    App.page(head + body);
    App.main().onclick = (e) => {
      const t = e.target.closest('[data-tab]'); if (t) return App.views.ranks(t.dataset.tab);
      const m = e.target.closest('[data-metric]'); if (m) { App.rankMetric = m.dataset.metric; return App.views.ranks('map'); }
      const s = e.target.closest('[data-state]'); if (s) return App.go('gov', 'state', s.dataset.state);
      const r = e.target.closest('[data-room]'); if (r) return App.go('room', r.dataset.room);
    };
  };

  // ======================= أدوات المشرف =======================
  App.adminExtras = async function (wordsBox, suspBox) {
    try {
      const w = await App.api('/api/admin/words');
      wordsBox.innerHTML = `<div class="list" style="padding:14px">
        <p class="small muted" style="margin-top:0">مدمج: ${w.defaults.block} عبارة كراهية وتحريض تُحجب، و${w.defaults.mask} شتيمة تُخفى. أضف كلمات من لهجات المناطق.</p>
        <form id="wForm" style="display:flex;gap:8px;flex-wrap:wrap"><input type="text" name="word" placeholder="كلمة أو عبارة" required style="flex:1;min-width:140px"><select name="level" style="width:auto"><option value="mask">تُخفى</option><option value="block">تُحجب الرسالة</option></select><button class="btn sm">أضف</button></form>
        ${w.custom.length ? `<div class="chips" style="flex-wrap:wrap;margin-top:10px">${w.custom.map(c => `<button class="chip" data-rmw="${esc(c.word)}" title="اضغط للحذف">${esc(c.word)} ${c.level === 'block' ? '⛔' : '•••'} ✕</button>`).join('')}</div>` : ''}
        ${w.strikes.length ? `<p class="small" style="margin-bottom:4px"><b>الأكثر رصداً هذا الأسبوع:</b></p>${w.strikes.map(s => `<div class="small">${esc(s.user?.name || '')} <span dir="ltr">@${esc(s.user?.username || '')}</span>: ${s.n} مرة</div>`).join('')}` : ''}
      </div>`;
      $('#wForm', wordsBox).onsubmit = async (e) => { e.preventDefault(); try { await App.post('/api/admin/words', { word: e.target.word.value, level: e.target.level.value }); App.adminExtras(wordsBox, suspBox); } catch (err) { App.toast(err.message); } };
      wordsBox.onclick = async (e) => { const b = e.target.closest('[data-rmw]'); if (b) { await App.post('/api/admin/words', { word: b.dataset.rmw, remove: true }); App.adminExtras(wordsBox, suspBox); } };
      const s = await App.api('/api/admin/suspicious');
      suspBox.innerHTML = (s.sameDevice.length || s.votes.length) ? `<div class="list" style="padding:6px 14px">
        ${s.votes.map(v => `<div class="comment"><b>⚠ أصوات من جهاز واحد في انتخاب ${esc(v.office)}</b>${v.status === 'open' ? ' (مفتوح)' : ''}<div class="small">${v.count} أصوات: ${v.voters.map(u => esc(u.name) + ' @' + esc(u.username)).join('، ')}</div></div>`).join('')}
        ${s.sameDevice.map(g => `<div class="comment"><b>${g.count} حسابات من جهاز واحد</b><div class="small">${g.users.map(u => esc(u.name) + ' @' + esc(u.username)).join('، ')}</div></div>`).join('')}
        <p class="small muted">قد يكون جهازاً عائلياً مشتركاً. راجع قبل الإيقاف.</p></div>` : '<div class="list empty small">لا حسابات مشبوهة</div>';
    } catch { /* ليس مشرفاً */ }
  };
})();
