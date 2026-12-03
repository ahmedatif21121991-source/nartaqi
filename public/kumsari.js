// الكمساري — واجهة المساعد الذكي
(function () {
  const App = window.App;
  App.views = App.views || {};
  const SUGGEST = [
    'كيف أترشح لمنصب المعتمد في محليتي؟',
    'اقترح ثلاثة مشاريع اقتصادية صغيرة تناسب محليتي',
    'كيف أكتب نتيجة قوية يقبلها الوالي؟',
    'اشرح لي مسار النتيجة من النقاش إلى التنفيذ',
  ];
  const key = () => `kumsari:${App.me.id}`;
  const load = () => { try { return JSON.parse(App.store.get(key()) || '[]'); } catch { return []; } };
  const save = (h) => App.store.set(key(), JSON.stringify(h.slice(-30)));
  // تنسيق خفيف: عريض ونقاط
  const fmt = (t) => App.esc(String(t).replace(/\n{3,}/g, '\n\n').replace(/\n\n(?=[-•*\d١-٩])/g, '\n')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^#{1,3}\s*(.+)$/gm, '<b>$1</b>').replace(/^[-•]\s+/gm, '• ');

  App.views.kumsari = async function () {
    const { esc, ICON } = App;
    let history = load();
    let status = { enabled: false, used: 0, limit: 0 };
    try { status = await App.api('/api/kumsari/status'); } catch {}
    const ctx = App.kContext;
    App.main().onclick = null;
    App.main().innerHTML = `
    <div class="chat kchat">
      <div class="chat-head">
        <button class="icon-btn" id="kBack" aria-label="رجوع">${ICON.back}</button>
        <span class="av" style="background:var(--gum);color:var(--night)">${ICON.bus}</span>
        <div class="grow"><div class="name">الكمساري</div><div class="mods">${status.enabled ? `مساعدك في شمارات — ${status.used} من ${status.limit} طلباً اليوم` : 'لم يُفعَّل بعد'}</div></div>
        ${history.length ? '<button class="btn sm ghost" id="kClear">محادثة جديدة</button>' : ''}
      </div>
      ${ctx ? `<div class="pinned" id="kCtx">${ICON.spark}<span style="flex:1">يقرأ معك: <b>${esc(ctx.label || '')}</b></span><button class="icon-btn" id="kCtxX" aria-label="إلغاء السياق" style="width:28px;height:28px">✕</button></div>` : ''}
      <div class="msgs" id="kMsgs"></div>
      <div class="composer">
        <textarea id="kInput" rows="1" placeholder="اسأل الكمساري…" aria-label="سؤالك للكمساري" ${status.enabled ? '' : 'disabled'}></textarea>
        <button class="round" id="kSend" aria-label="أرسل" ${status.enabled ? '' : 'disabled'}>${ICON.send}</button>
      </div>
    </div>`;
    const box = document.getElementById('kMsgs');
    const render = (thinking) => {
      box.innerHTML = (history.length ? '' : `
        <div class="kintro">
          <span class="av lg" style="background:var(--gum);color:var(--night);margin:0 auto 10px">${ICON.bus}</span>
          <h2>حبابك، أنا الكمساري</h2>
          <p class="muted">أعرف كل محطات شمارات: الساحات والانتخابات ومسار النتائج. أساعدك تكتب فكرتك، وألخّص النقاشات، وأقترح مشاريع لمحليتك.</p>
          ${status.enabled ? `<div class="ksug">${SUGGEST.map(q => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>`
            : `<p class="ktips">الكمساري يحتاج مفتاح الذكاء الاصطناعي. ${App.me.isAdmin ? 'أضف المتغير ANTHROPIC_API_KEY في إعدادات الخدمة على Railway.' : 'مشرف التطبيق يفعّله قريباً.'}</p>`}
        </div>`) +
        history.map(m => `<div class="msg ${m.role === 'user' ? 'me' : ''}"><div class="bubble">${m.role === 'user' ? esc(m.content) : fmt(m.content)}</div></div>`).join('') +
        (thinking ? `<div class="msg"><div class="bubble kthinking"><span></span><span></span><span></span></div></div>` : '');
      box.scrollTop = box.scrollHeight;
    };
    render();
    const send = async (text) => {
      text = (text || '').trim(); if (!text) return;
      history.push({ role: 'user', content: text }); save(history); render(true);
      const inp = document.getElementById('kInput'); inp.value = ''; inp.style.height = '44px';
      document.getElementById('kSend').disabled = true;
      try {
        const context = ctx ? { room: ctx.room, result: ctx.result } : undefined;
        const r = await App.post('/api/kumsari/chat', { history, context });
        history.push({ role: 'assistant', content: r.reply }); save(history);
      } catch (e) { history.pop(); save(history); App.toast(e.message, 5000); }
      document.getElementById('kSend').disabled = false;
      render();
    };
    document.getElementById('kSend').onclick = () => send(document.getElementById('kInput').value);
    const inp = document.getElementById('kInput');
    inp.oninput = () => { inp.style.height = '44px'; inp.style.height = Math.min(120, inp.scrollHeight) + 'px'; };
    inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(min-width: 700px)').matches) { e.preventDefault(); send(inp.value); } };
    box.onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) send(b.dataset.q); };
    document.getElementById('kBack').onclick = () => window.history.length > 1 ? window.history.back() : App.go('rooms');
    document.getElementById('kClear') && (document.getElementById('kClear').onclick = () => { history = []; save(history); App.views.kumsari(); });
    document.getElementById('kCtxX') && (document.getElementById('kCtxX').onclick = () => { App.kContext = null; App.views.kumsari(); });
  };
})();
