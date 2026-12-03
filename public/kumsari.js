// الكمساري — دليل داخلي يجيب من بيانات التطبيق الحية
(function () {
  const App = window.App;
  const SUGGEST = [
    'ما الجديد في التطبيق؟',
    'من هو والي ولايتي؟',
    'لوائح ولاية الجزيرة',
    'المناصب الشاغرة',
    'الانتخابات المفتوحة',
    'حدثني عن ولاية كسلا',
    'كم فدان في 10 هكتار؟',
    'كيف أترشح؟',
  ];
  const key = () => `kumsari2:${App.me.id}`;
  const load = () => { try { return JSON.parse(App.store.get(key()) || '[]'); } catch { return []; } };
  const save = (h) => App.store.set(key(), JSON.stringify(h.slice(-40)));
  // تنسيق خفيف: عريض ونقاط، والنص مأمون
  const fmt = (t) => App.esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^- /gm, '• ');

  App.views.kumsari = async function () {
    const { esc, ICON } = App;
    let history = load();
    App.main().onclick = null;
    App.main().innerHTML = `
    <div class="chat kchat">
      <div class="chat-head">
        <button class="icon-btn" id="kBack" aria-label="رجوع">${ICON.back}</button>
        <span class="av" style="background:var(--gum);color:var(--night)">${ICON.bus}</span>
        <div class="grow"><div class="name">الكمساري</div><div class="mods">يجاوب من بيانات شمارات لحظة بلحظة</div></div>
        ${history.length ? '<button class="btn sm ghost" id="kClear">مسح</button>' : ''}
      </div>
      <div class="msgs" id="kMsgs"></div>
      <div class="kchips" id="kChips"></div>
      <div class="composer">
        <textarea id="kInput" rows="1" placeholder="اسأل الكمساري أو اكتب عملية حسابية…" aria-label="سؤالك للكمساري"></textarea>
        <button class="round" id="kSend" aria-label="أرسل">${ICON.send}</button>
      </div>
    </div>`;
    const box = document.getElementById('kMsgs');
    const chips = (list) => { document.getElementById('kChips').innerHTML = (list || []).map(q => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join(''); };
    const bubble = (m) => m.role === 'user'
      ? `<div class="msg me"><div class="bubble">${esc(m.content)}</div></div>`
      : `<div class="msg"><div class="bubble">${fmt(m.content)}${m.links?.length ? `<div class="klinks">${m.links.map(l => `<a class="btn sm quiet" href="${esc(l.href)}">${esc(l.label)}</a>`).join('')}</div>` : ''}</div></div>`;
    const render = () => {
      box.innerHTML = (history.length ? '' : `
        <div class="kintro">
          <span class="av lg" style="background:var(--gum);color:var(--night);margin:0 auto 10px">${ICON.bus}</span>
          <h2>حبابك، أنا الكمساري</h2>
          <p class="muted">أعرف كل محطات شمارات. أقرأ التطبيق لحظة بلحظة وأجاوبك: من يشغل أي منصب، لوائح كل ولاية، قائد أي مجموعة، أين وصلت النتائج، الانتخابات، وآخر التغيرات. وأحسب لك، وأحدثك عن ولايات السودان وثقافتها.</p>
        </div>`) + history.map(bubble).join('');
      box.scrollTop = box.scrollHeight;
    };
    render();
    chips(history.length ? history[history.length - 1].suggest || [] : SUGGEST);
    const send = async (text) => {
      text = (text || '').trim(); if (!text) return;
      history.push({ role: 'user', content: text }); render(); chips([]);
      const inp = document.getElementById('kInput'); inp.value = ''; inp.style.height = '44px';
      try {
        const r = await App.post('/api/kumsari/ask', { q: text });
        history.push({ role: 'assistant', content: r.text, links: r.links, suggest: r.suggest });
        chips(r.suggest?.length ? r.suggest : []);
      } catch (e) { history.push({ role: 'assistant', content: e.message }); }
      save(history); render();
    };
    document.getElementById('kSend').onclick = () => send(document.getElementById('kInput').value);
    const inp = document.getElementById('kInput');
    inp.oninput = () => { inp.style.height = '44px'; inp.style.height = Math.min(120, inp.scrollHeight) + 'px'; };
    inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(inp.value); } };
    document.getElementById('kChips').onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) send(b.dataset.q); };
    document.getElementById('kBack').onclick = () => window.history.length > 1 ? window.history.back() : App.go('rooms');
    document.getElementById('kClear') && (document.getElementById('kClear').onclick = () => { history = []; save(history); App.views.kumsari(); });
    if (App.kPrefill) { const p = App.kPrefill; App.kPrefill = null; send(p); }
  };
})();
