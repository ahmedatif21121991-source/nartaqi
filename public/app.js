// شمارات سودانية — واجهة العضو
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
  const fmtTime = (t) => new Date(t).toLocaleTimeString('ar-SD', { hour: 'numeric', minute: '2-digit' });
  const fmtDate = (t) => new Date(t).toLocaleDateString('ar-SD', { day: 'numeric', month: 'long' });
  const left = (t) => { const ms = t - Date.now(); if (ms <= 0) return 'يُغلق الآن'; const h = Math.floor(ms / 36e5); return h >= 24 ? `باقي ${Math.ceil(h / 24)} يوم` : h >= 1 ? `باقي ${h} ساعة` : `باقي ${Math.ceil(ms / 6e4)} دقيقة`; };
  const COLORS = ['#0E6E6A', '#6A5A9C', '#8A5B0D', '#9E1F3C', '#2F5D8A', '#4F7A2B', '#7A3E6B'];
  const initials = (n) => (n || '؟').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('');
  const av = (u, cls = '') => u ? `<span class="av ${cls}" style="background:${COLORS[u.id % COLORS.length]}">${esc(initials(u.name))}${u.online ? '<span class="on"></span>' : ''}</span>` : '<span class="av">؟</span>';
  const stamp = (o) => o ? `<span class="stamp ${o.level}">${esc(o.title)}</span>` : '';
  const devBadge = (u) => u?.isAdmin ? '<span class="stamp dev">مطوّر التطبيق</span>' : '';
  const ICON = {
    rooms: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M17 9h3a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v3l-4-3h-3"/></svg>',
    live: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    results: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/></svg>',
    gov: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V10M19 21V10M9 21v-7M15 21v-7M2 10l10-6 10 6z"/></svg>',
    players: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.5a5 5 0 0 1 5.5 5"/></svg>',
    mic: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    micOff: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l18 18M9 9v2a3 3 0 0 0 5 2.2M15 9.3V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.3 5.5M19 11a7 7 0 0 1-.6 2.8M12 18v3"/></svg>',
    send: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M2 21l21-9L2 3v7l15 2-15 2z" transform="scale(-1,1) translate(-24,0)"/></svg>',
    phone: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
    msg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>',
    more: '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>',
    bell: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
    leave: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3" transform="rotate(135 12 12)"/></svg>',
    globe: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    lock: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    add: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6"/></svg>',
    chev: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 6l-6 6 6 6"/></svg>',
    bus: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="3"/><path d="M3 11h18M8 4v7M16 4v7"/><circle cx="7.5" cy="19.5" r="1.5"/><circle cx="16.5" cy="19.5" r="1.5"/></svg>',
    spark: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.3L20.5 10l-6.3 2.2L12 18.5l-2.2-6.3L3.5 10l6.3-1.7z"/><path d="M19 15l.9 2.6L22.5 18l-2.6.9L19 21.5l-.9-2.6L15.5 18l2.6-.4z"/></svg>',
    river: '<svg width="26" height="26" viewBox="0 0 32 32"><path d="M5 22c5-6 9 2 14-4s7-7 7-7" stroke="#C8891E" stroke-width="3.2" fill="none" stroke-linecap="round"/><circle cx="26" cy="11" r="2.6" fill="#F0C56E"/></svg>',
  };

  const App = window.App = { views: {}, me: null, meta: null, socket: null, inbox: 0, live: [], room: null, callSheetMin: false };
  App.toast = (text, ms = 3500) => { const el = document.createElement('div'); el.className = 'toast'; el.textContent = text; $('#toasts').appendChild(el); setTimeout(() => el.remove(), ms); };

  const deviceId = () => { let d = store.get('device'); if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()); store.set('device', d); } return d; };
  async function api(path, opts = {}) {
    const headers = { 'x-token': store.get('token') || '', 'x-device': deviceId() };
    let body = opts.body;
    if (body && !(body instanceof Blob)) { headers['content-type'] = 'application/json'; body = JSON.stringify(body); }
    if (body instanceof Blob) headers['content-type'] = body.type || 'audio/webm';
    let res;
    try { res = await fetch(path, { method: opts.method || (body ? 'POST' : 'GET'), headers, body }); }
    catch { throw new Error('لا يوجد اتصال بالإنترنت الآن. حاول عندما يرجع النت'); }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== '/api/login') { store.set('token', null); App.me = null; renderAuth(); throw new Error(data.error || 'سجّل الدخول'); }
    if (!res.ok) throw new Error(data.error || 'حدث خطأ، حاول مرة أخرى');
    return data;
  }
  const post = (p, b = {}) => api(p, { method: 'POST', body: b });

  // ======================= الدخول والتسجيل =======================
  // كلمات سودانية لاقتراح كلمة مرور قوية سهلة الحفظ
  const PW_WORDS = ['Nile', 'Karkade', 'Tabaldi', 'Gum', 'Sennar', 'Kassala', 'Mango', 'Baobab', 'Jebel', 'Gezira', 'Marra', 'Atbara', 'Doum', 'Aradeib', 'Sorghum', 'Camel'];
  const suggestPassword = () => { const r = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n; let a = PW_WORDS[r(PW_WORDS.length)], b; do b = PW_WORDS[r(PW_WORDS.length)]; while (b === a); return `${a}-${b}-${1000 + r(9000)}`; };
  function pwScore(pw, user) {
    const rules = [[pw.length >= 8, '8 أحرف على الأقل'], [/[A-Za-z؀-ۿ]/.test(pw) && /\d/.test(pw), 'حروف وأرقام معاً'], [!user || !pw.toLowerCase().includes(user.toLowerCase()), 'لا تحتوي اسم المستخدم']];
    let score = 0; if (pw.length >= 8) score++; if (pw.length >= 12) score++; if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++; if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
    if (!rules.every(r => r[0])) score = Math.min(score, 1);
    return { rules, score, label: ['ضعيفة', 'ضعيفة', 'مقبولة', 'جيدة', 'قوية'][score] };
  }
  function loadGoogleScript() {
    return new Promise((ok, no) => { if (window.google?.accounts?.id) return ok(); const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = ok; sc.onerror = no; document.head.appendChild(sc); });
  }
  async function mountGoogle(el) {
    if (!el || !App.meta.googleClientId) return;
    try {
      await loadGoogleScript();
      google.accounts.id.initialize({ client_id: App.meta.googleClientId, callback: onGoogle, ux_mode: 'popup', locale: 'ar' });
      google.accounts.id.renderButton(el, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'ar', width: Math.min(360, el.clientWidth || 320) });
    } catch { el.innerHTML = '<p class="small muted">تعذّر تحميل زر Google. تأكد من الاتصال أو سجّل بالبريد.</p>'; }
  }
  async function onGoogle(resp) {
    try {
      const r = await post('/api/auth/google', { credential: resp.credential });
      if (r.token) return finishAuth(r);
      App.googleSignup = r; renderAuth('google');
    } catch (e) { const el = $('#authErr'); if (el) el.textContent = e.message; else App.toast(e.message); }
  }
  function finishAuth(r) {
    store.set('token', r.token); App.me = r.user; App.invite = null; App.googleSignup = null; store.set('ref', null);
    if (location.pathname !== '/') history.replaceState(null, '', '/');
    start();
  }
  function renderAuth(mode = App.invite ? 'register' : 'login') {
    const states = App.meta.states;
    const inv = App.invite;
    const g = mode === 'google' ? App.googleSignup : null;
    const reg = mode === 'register' || mode === 'google';
    const hasGoogle = !!App.meta.googleClientId;
    $('#app').innerHTML = `
    <div class="auth">
      <div class="auth-hero">
        <h1>شمارات<br>سودانية</h1>
        <p>السودان بين يديك: ناقش أمور محليتك صوتاً وكتابة، واكتب النتائج، وارفعها من المعتمد إلى الوالي إلى المركز.</p>
        <div class="ladder"><span>مواطن</span><span>معتمد</span><span>والي</span><span>وزير</span><span class="g">رئيس الدولة</span></div>
        <svg class="river" viewBox="0 0 400 70" preserveAspectRatio="none"><path d="M0 40 C80 10 140 70 220 38 S340 18 400 34 V70 H0Z" fill="#F2F4EF"/><path d="M0 40 C80 10 140 70 220 38 S340 18 400 34" stroke="#C8891E" stroke-width="3" fill="none"/></svg>
      </div>
      <form class="auth-form" id="authForm" novalidate autocomplete="on">
        ${g ? `<div class="ktips" style="margin-bottom:14px"><b>أكمل حسابك</b>دخلت بحساب Google: ${esc(g.email)}. اختر اسم مستخدم ومحليتك.</div>` : `
        <div class="seg-ctl" role="group">
          <button type="button" data-mode="login" aria-pressed="${mode === 'login'}">دخول</button>
          <button type="button" data-mode="register" aria-pressed="${mode === 'register'}">حساب جديد</button>
        </div>
        ${hasGoogle ? `<div id="gbtn" class="gbtn"></div><div class="or"><span>أو ${mode === 'login' ? 'بالبريد أو اسم المستخدم' : 'بالبريد الإلكتروني'}</span></div>` : ''}`}
        ${reg && inv ? `<div class="ktips" style="margin-bottom:14px"><b>${esc(inv.name)} دعاك إلى شمارات</b>اخترنا لك محلية ${esc(inv.localityName)}، ولاية ${esc(inv.stateName)}. غيّرها إن كنت من محلية أخرى.</div>` : ''}
        ${reg ? `
        <label class="field"><span>اسمك كما يظهر للأعضاء (بالعربي)</span><input type="text" name="display_name" autocomplete="name" required maxlength="40" placeholder="مثال: أحمد عاطف" value="${esc(g?.name || '')}"></label>` : ''}
        ${mode === 'register' ? `<label class="field"><span>البريد الإلكتروني</span><input type="email" name="email" autocomplete="email" required dir="ltr" placeholder="name@gmail.com" inputmode="email"></label>` : ''}
        ${mode === 'login' ? `<label class="field"><span>اسم المستخدم أو البريد</span><input type="text" name="username" autocomplete="username" required dir="ltr" autocapitalize="none" spellcheck="false"></label>` : `
        <label class="field"><span>اسم المستخدم — بالإنجليزي، تدخل به التطبيق</span><input type="text" name="username" autocomplete="username" required dir="ltr" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="ahmed_atif">
          <span class="hint" id="unHint">حروف إنجليزية صغيرة وأرقام و _ — يبدأ بحرف</span><span class="sugg" id="unSugg"></span></label>`}
        ${mode === 'google' ? '' : `<label class="field"><span>كلمة المرور</span><span class="pw-wrap"><input type="password" name="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required dir="ltr"><button type="button" class="pw-eye" aria-label="إظهار كلمة المرور">👁</button></span>
          ${mode === 'register' ? `<span class="pw-meter" id="pwMeter"><i></i></span><span class="pw-rules" id="pwRules"></span><button type="button" class="btn sm quiet" id="pwGen" style="margin-top:6px">اقترح كلمة مرور قوية</button>` : ''}</label>`}
        ${reg ? `
        <label class="field"><span>ولايتك</span><select name="state" required><option value="">اختر الولاية</option>${states.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>
        <label class="field"><span>محليتك — تصوّت فيها وتترشح لمنصب معتمدها</span><select name="locality" required disabled><option value="">اختر الولاية أولاً</option></select></label>
        <label class="check"><input type="checkbox" name="accept_terms" value="1" required> <span>أوافق على <a href="/terms" target="_blank">شروط الاستخدام</a> و<a href="/privacy" target="_blank">سياسة الخصوصية</a>، وعمري 18 عاماً أو أكثر</span></label>` : ''}
        <p class="err" id="authErr"></p>
        <button class="btn block gum" type="submit">${mode === 'login' ? 'ادخل التطبيق' : 'أنشئ حسابي وادخل كمواطن'}</button>
        ${g ? '<button type="button" class="btn block ghost" id="gCancel" style="margin-top:8px">رجوع</button>' : ''}
        ${!isStandalone() && /android/i.test(navigator.userAgent) ? `<a class="btn block quiet" style="margin-top:14px;text-decoration:none" href="${esc(App.meta.apk)}">📱 حمّل تطبيق أندرويد</a>` : ''}
      </form>
    </div>`;
    const f = $('#authForm');
    f.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => renderAuth(b.dataset.mode));
    $('#gCancel') && ($('#gCancel').onclick = () => { App.googleSignup = null; renderAuth('register'); });
    mountGoogle($('#gbtn'));
    const stSel = $('select[name=state]');
    if (stSel) stSel.onchange = () => {
      const st = states.find(x => x.id === stSel.value); const ls = $('select[name=locality]');
      ls.disabled = !st; ls.innerHTML = st ? `<option value="">اختر المحلية</option>` + st.localities.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join('') : '<option value="">اختر الولاية أولاً</option>';
    };
    if (stSel && inv) { stSel.value = inv.state; stSel.onchange(); $('select[name=locality]').value = inv.locality; }
    // إظهار كلمة المرور
    f.querySelector('.pw-eye') && (f.querySelector('.pw-eye').onclick = () => { const i = f.password; i.type = i.type === 'password' ? 'text' : 'password'; });
    // اسم المستخدم: تصحيح فوري + فحص التوفر + اقتراحات
    if (reg) {
      const un = f.username, hint = $('#unHint'), sugg = $('#unSugg');
      let t, lastQ = '';
      const check = async () => {
        const qs = new URLSearchParams({ u: un.value, name: f.display_name.value }); if (qs.toString() === lastQ) return; lastQ = qs.toString();
        try {
          const r = await api('/api/username-check?' + qs);
          hint.textContent = !un.value ? 'حروف إنجليزية صغيرة وأرقام و _ — يبدأ بحرف' : r.ok ? '✓ الاسم متاح' : r.message || '';
          hint.className = 'hint ' + (!un.value ? '' : r.ok ? 'ok' : 'bad');
          sugg.innerHTML = r.ok ? '' : (r.suggestions || []).map(x => `<button type="button" class="chip" data-un="${esc(x)}" dir="ltr">${esc(x)}</button>`).join('');
        } catch {}
      };
      un.oninput = () => {
        const v = un.value, cleaned = v.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_.؀-ۿ]/g, '');
        if (cleaned !== v) un.value = cleaned;
        clearTimeout(t); t = setTimeout(check, 350);
      };
      f.display_name.addEventListener('input', () => { clearTimeout(t); t = setTimeout(check, 500); });
      sugg.onclick = (e) => { const b = e.target.closest('[data-un]'); if (b) { un.value = b.dataset.un; check(); if (f.password) f.password.oninput?.(); } };
      if (g) { sugg.innerHTML = (g.suggestions || []).map(x => `<button type="button" class="chip" data-un="${esc(x)}" dir="ltr">${esc(x)}</button>`).join(''); hint.textContent = 'اختر أحد الاقتراحات أو اكتب اسماً'; }
      else check();
    }
    // كلمة المرور: مقياس القوة والقواعد واقتراح كلمة قوية
    if (mode === 'register') {
      const pw = f.password;
      pw.oninput = () => {
        const sc = pwScore(pw.value, f.username.value);
        $('#pwMeter').className = 'pw-meter s' + sc.score; $('#pwMeter').dataset.label = pw.value ? sc.label : '';
        $('#pwRules').innerHTML = sc.rules.map(([ok, t]) => `<span class="${ok ? 'ok' : ''}">${ok ? '✓' : '○'} ${t}</span>`).join('');
      };
      pw.oninput();
      $('#pwGen').onclick = async () => {
        pw.value = suggestPassword(); pw.type = 'text'; pw.oninput();
        try { await navigator.clipboard.writeText(pw.value); App.toast('اقترحنا كلمة مرور ونسخناها. احفظها في مكان آمن'); } catch { App.toast('احفظ كلمة المرور هذه في مكان آمن'); }
      };
    }
    f.onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(f));
      if (reg && inv) fd.ref = inv.code;
      if (g) fd.google_ticket = g.ticket;
      try { finishAuth(await post(mode === 'login' ? '/api/login' : '/api/register', fd)); }
      catch (err) { $('#authErr').textContent = err.message; }
    };
  }

  // ======================= الهيكل =======================
  const TABS = [['rooms', 'الساحات'], ['live', 'مباشر'], ['results', 'النتائج'], ['gov', 'الحكومة'], ['players', 'الأعضاء']];
  function shell() {
    $('#app').innerHTML = `
    <div class="shell" id="shell">
      <header class="top">
        <div class="brand">${ICON.river}<span>شمارات سودانية</span></div>
        <button class="who" id="whoBtn" aria-label="ملفي"></button>
        <button class="bell kbtn" id="kBtn" aria-label="الكمساري — المساعد الذكي">${ICON.bus}</button>
        <button class="bell" id="bellBtn" aria-label="طلبات تنتظر قرارك">${ICON.bell}<span class="dot hidden" id="bellDot"></span></button>
      </header>
      <main id="main"></main>
      <nav class="tabs" id="tabs">${TABS.map(([id, t]) => `<button data-tab="${id}">${ICON[id]}<span>${t}</span>${id === 'live' ? '<i class="live-dot hidden" id="liveDot"></i>' : ''}${id === 'rooms' ? '<i class="tab-count hidden" id="roomsCount"></i>' : ''}</button>`).join('')}</nav>
    </div>
    <div id="callSheet"></div>
    <div id="modalRoot"></div>`;
    $('#tabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); };
    $('#whoBtn').onclick = () => go('me');
    $('#bellBtn').onclick = () => go('results', 'inbox');
    $('#kBtn').onclick = () => go('kumsari');
    renderWho();
  }
  function renderWho() {
    const m = App.me;
    $('#whoBtn').innerHTML = `<b>${esc(m.name)}</b>${m.isAdmin ? devBadge(m) : m.office ? stamp(m.office) : `<span>مواطن، ${esc(m.localityName)}</span>`}`;
    const d = $('#bellDot'); d.textContent = App.inbox; d.classList.toggle('hidden', !App.inbox);
  }
  App.unread = { total: 0, rooms: {} };
  async function loadUnread() {
    try { App.unread = await api('/api/unread'); } catch { return; }
    if (App.room) { App.unread.total -= App.unread.rooms[App.room.id] || 0; delete App.unread.rooms[App.room.id]; }
    const c = $('#roomsCount'); if (c) { c.textContent = App.unread.total > 99 ? '99+' : App.unread.total; c.classList.toggle('hidden', !App.unread.total); }
    document.querySelectorAll('#main [data-room]').forEach(el => {
      const n = App.unread.rooms[el.dataset.room] || 0; let b = el.querySelector('.ub');
      if (!n) { b?.remove(); return; }
      if (!b) { b = document.createElement('span'); b.className = 'ub'; el.appendChild(b); }
      b.textContent = n > 99 ? '99+' : n;
    });
  }
  App.loadUnread = loadUnread;
  function setLiveDot() { $('#liveDot')?.classList.toggle('hidden', !App.live.some(c => c.public)); }

  // توجيه بسيط بالرابط
  function go(...parts) { location.hash = '#/' + parts.map(encodeURIComponent).join('/'); }
  function route() {
    if (!App.me) return;
    const [tab = 'rooms', ...rest] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    document.querySelectorAll('#tabs [data-tab]').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab || (tab === 'room' && b.dataset.tab === 'rooms') || (tab === 'result' && b.dataset.tab === 'results') ? 'page' : 'false'));
    if (tab !== 'room' && App.room) { App.socket.emit('room:leave', App.room.id); App.room = null; }
    const views = { rooms: viewRooms, room: viewRoom, live: viewLive, results: viewResults, result: viewResult, gov: viewGov, players: viewPlayers, me: viewMe, elections: viewElections, ...App.views };
    (views[tab] || viewRooms)(...rest);
  }
  const main = () => $('#main');
  function page(html) { main().onclick = null; main().innerHTML = `<div class="page">${html}</div>`; main().scrollTop = 0; }
  function loading() { page('<p class="muted">جارِ التحميل…</p>'); }

  // ======================= الساحات =======================
  async function viewRooms() {
    loading();
    const d = await api('/api/rooms');
    const glyph = { nation: 'س', state: 'و', locality: 'م' };
    const sq = (r) => `<button class="square ${r.kind}" data-room="${esc(r.id)}">
        <span class="glyph">${glyph[r.kind]}</span>
        <span class="grow" style="flex:1;min-width:0">
          <span class="title" style="display:block;font-weight:600">${esc(r.name)}</span>
          <span class="sub small muted" style="display:block">${r.moderators.length ? 'يديرها ' + esc(r.moderators[0].name) : 'المنصب شاغر — الإدارة للمستوى الأعلى'}</span>
          ${r.last ? `<span class="small muted" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.last.text)}</span>` : ''}
        </span>
        ${r.liveCall ? '<span class="live-pill">صوت مباشر</span>' : ''}
      </button>`;
    const row = (r) => `<button class="row" data-room="${esc(r.id)}">
        ${r.kind === 'dm' ? av({ id: r.id.length, name: r.name }) : `<span class="av" style="background:var(--night-2)">${esc(initials(r.name))}</span>`}
        <span class="grow"><span class="title">${esc(r.name)}</span>
        <span class="sub">${r.kind === 'group' ? `${r.memberCount}/${r.maxMembers} عضو، ${r.isOpen ? 'مفتوحة' : 'مغلقة'}${r.topic ? '، ' + esc(r.topic) : ''}` : esc(r.last?.text || 'لا رسائل بعد')}</span></span>
        ${r.liveCall ? '<span class="live-pill">مباشر</span>' : ''}
      </button>`;
    page(`
      ${!isStandalone() && /android/i.test(navigator.userAgent) && !store.get('apkDismissed') ? `<div class="install" id="apkCard">📱<div style="flex:1"><b>حمّل تطبيق شمارات لأندرويد</b><div class="small">ملف APK يُثبّت على جوالك مثل أي تطبيق</div></div><a class="btn sm gum" href="${esc(App.meta.apk)}" style="text-decoration:none">حمّل</a><button class="icon-btn" aria-label="إخفاء" style="color:#fff" onclick="localStorage.setItem('apkDismissed','1');this.parentElement.remove()">✕</button></div>` : installBannerHtml()}${pushCardHtml()}
      <button class="ranks-card" onclick="location.hash='#/ranks'"><span class="rc-icon">🏆</span><span style="flex:1"><b>ترتيب الأسبوع وخريطة السودان</b><span class="small" style="display:block">أي محلية أنشط؟ وأي ولاية أعلى في التنمية؟</span></span>${ICON.chev}</button>
      <div class="section-title"><h2>ساحاتك</h2><button class="btn sm quiet" id="browseBtn">ساحات الولايات الأخرى</button></div>
      ${d.squares.slice().reverse().map(sq).join('')}
      <div class="section-title"><h2>مجموعاتك ومحادثاتك</h2><button class="btn sm" id="newGroup">مجموعة جديدة</button></div>
      ${d.mine.length ? `<div class="list">${d.mine.map(row).join('')}</div>` : `<div class="list empty">أنشئ مجموعة نقاش لموضوع واحد — مثل «تمويل صغار المزارعين» — وادعُ حتى ${App.meta.maxSpeakers} أعضاء للحديث صوتاً.</div>`}
      ${d.openGroups.length ? `<div class="section-title"><h2>مجموعات مفتوحة</h2></div><div class="list">${d.openGroups.map(row).join('')}</div>` : ''}
    `);
    main().onclick = (e) => { const b = e.target.closest('[data-room]'); if (b) go('room', b.dataset.room); };
    $('#newGroup').onclick = newGroupModal;
    $('#browseBtn').onclick = browseModal;
    $('#installBanner') && bindInstall($('#installBanner'));
    $('#pushCard') && ($('#pushCard').onclick = (e) => { if (e.target.closest('[data-push]')) enablePush(); if (e.target.closest('[data-pushx]')) { store.set('pushDismissed', '1'); $('#pushCard').remove(); } });
    loadUnread();
  }
  async function browseModal() {
    const list = await api('/api/rooms/browse');
    modal('كل ساحات السودان', `
      <p class="muted small" style="margin-top:0">ادخل ساحة أي ولاية أو محلية، واقرأ وشارك برأيك. صاحب المنصب هناك يدير الساحة.</p>
      <button class="row" data-room="nation" style="background:#fff;border-radius:12px;margin-bottom:8px"><span class="grow title">ساحة السودان</span>${ICON.chev}</button>
      ${list.map(s => `<details style="background:#fff;border-radius:12px;margin-bottom:8px;border:1px solid var(--line)"><summary style="padding:12px 14px;font-weight:500;cursor:pointer">ولاية ${esc(s.name)}</summary>
        <button class="row" data-room="${s.id}"><span class="grow">ساحة الولاية</span>${ICON.chev}</button>
        ${s.localities.map(l => `<button class="row" data-room="${l.id}"><span class="grow">محلية ${esc(l.name)}</span>${ICON.chev}</button>`).join('')}
      </details>`).join('')}`, (root) => {
      root.onclick = (e) => { const b = e.target.closest('[data-room]'); if (b) { closeModal(); go('room', b.dataset.room); } };
    });
  }
  function newGroupModal() {
    modal('مجموعة نقاش جديدة', `
      <form id="gForm">
        <label class="field"><span>اسم المجموعة</span><input type="text" name="name" required maxlength="50" placeholder="مثال: لجنة القمح بالشمالية"></label>
        <label class="field"><span>موضوع النقاش</span><input type="text" name="topic" maxlength="200" placeholder="ماذا ستناقشون؟"></label>
        <label class="field"><span>أقصى عدد للأعضاء</span><select name="max_members">${[2, 5, 10, 20, 50].map(n => `<option ${n === 10 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="field"><span>من يستطيع الانضمام</span><select name="is_open"><option value="1">مفتوحة — أي عضو من أي ولاية</option><option value="0">مغلقة — بدعوتي فقط</option></select></label>
        <p class="err" id="gErr"></p>
        <button class="btn block">أنشئ المجموعة</button>
      </form>`, (root) => {
      $('#gForm', root).onsubmit = async (e) => {
        e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
        try { const r = await post('/api/groups', { ...f, is_open: f.is_open === '1', max_members: Number(f.max_members) }); closeModal(); go('room', r.id); }
        catch (err) { $('#gErr').textContent = err.message; }
      };
    });
  }

  // ======================= المحادثة =======================
  async function viewRoom(id) {
    let room;
    try { room = await api('/api/rooms/' + encodeURIComponent(id)); } catch (e) { page(`<div class="empty">${esc(e.message)}</div>`); return; }
    App.room = room;
    main().onclick = null;
    const joinRes = await new Promise(r => App.socket.emit('room:join', id, r));
    loadUnread();
    room.call = joinRes.call;
    main().innerHTML = `
    <div class="chat">
      <div class="chat-head">
        <button class="icon-btn" id="backBtn" aria-label="رجوع">${ICON.back}</button>
        <div class="grow"><div class="name">${esc(room.name)}</div>
          <div class="mods">${room.kind === 'dm' ? (room.isMember ? (room.publicDm?.public ? 'محادثة علنية بينكما' : 'محادثة بينكما') : 'محادثة علنية بين عضوين') : room.moderators.length ? 'يديرها ' + room.moderators.map(m => esc(m.name)).join('، ') : room.kind === 'group' ? '' : 'المنصب شاغر'}${room.topic ? '، ' + esc(room.topic) : ''}</div></div>
        ${room.kind === 'dm' && !room.isMember ? '' : room.kind === 'dm' ? `<button class="icon-btn" id="dmCall" aria-label="مكالمة صوتية">${ICON.phone}</button>` : `<button class="icon-btn" id="voiceBtn" aria-label="نقاش صوتي">${ICON.mic}</button>`}
        <button class="icon-btn" id="moreBtn" aria-label="المزيد">${ICON.more}</button>
      </div>
      <div id="callBar"></div>
      <div id="pinBar"></div>
      <div id="pubBar"></div>
      <div class="msgs" id="msgs"></div>
      <div class="composer" id="composer"></div>
    </div>`;
    $('#backBtn').onclick = () => history.length > 1 ? history.back() : go('rooms');
    $('#moreBtn').onclick = () => roomMenu(room);
    if ($('#voiceBtn')) $('#voiceBtn').onclick = () => startRoomCall(room);
    if ($('#dmCall')) $('#dmCall').onclick = () => { const other = room.members.find(m => m.id !== App.me.id); if (other) requestCall(other); };
    renderCallBar(); renderPinned(); renderPublicBar(); renderComposer();
    const msgs = await api(`/api/rooms/${encodeURIComponent(id)}/messages`);
    $('#msgs').innerHTML = msgs.length ? msgs.map(msgHtml).join('') : `<div class="msg-system">ابدأ النقاش — اكتب رأيك أو سجّل رسالة صوتية</div>`;
    scrollBottom();
    $('#msgs').onclick = onMsgClick;
    App.hydratePolls && App.hydratePolls($('#msgs'));
    // رسائل محفوظة لم تُرسل بعد لهذه الساحة
    outbox.get().filter(it => it.room === id).forEach(it => $('#msgs').insertAdjacentHTML('beforeend', `<div class="msg me pending"><div class="bubble">${esc(it.body)}<span class="time">⏳ تُرسل عند رجوع النت</span></div></div>`));
  }
  function renderCallBar() {
    const room = App.room; if (!room || !$('#callBar')) return;
    const c = room.call;
    const inIt = c && RTC.state.callId === c.id;
    $('#callBar').innerHTML = c && !inIt ? `<div class="callbar"><span class="live-pill" style="color:#F0C56E"></span>
      <span class="grow">نقاش صوتي: ${esc(c.title)} — ${c.speakers.length} يتحدث${c.listeners ? `، ${c.listeners} يستمع` : ''}</span>
      <button class="btn sm gum" data-join="speaker">تحدث</button><button class="btn sm ghost" style="color:#fff;border-color:#fff" data-join="listener">استمع</button></div>` : '';
    $('#callBar').querySelectorAll('[data-join]').forEach(b => b.onclick = () => joinCall(c.id, b.dataset.join));
  }
  function renderPinned() {
    const p = App.room?.pinned; const el = $('#pinBar'); if (!el) return;
    el.innerHTML = p && !p.deleted ? `<div class="pinned">📌 <span><b>${esc(p.user?.name || '')}:</b> ${esc(p.body || 'رسالة صوتية')}</span></div>` : '';
  }
  function renderPublicBar() {
    const p = App.room?.publicDm; const el = $('#pubBar'); if (!el || !p) return;
    const member = App.room.isMember;
    el.innerHTML = p.public
      ? `<div class="pubbar on">🌐 <span style="flex:1">محادثة علنية: يقرؤها ويسمعها كل الأعضاء${member ? '' : '، وأنت تتابعها'}</span>${member ? '<button class="btn sm ghost" data-pub="0">اجعلها خاصة</button>' : ''}</div>`
      : member && p.other && !p.mine ? `<div class="pubbar">${esc(p.otherName || '')} يطلب جعل المحادثة علنية ليتابعها الأعضاء <button class="btn sm gum" data-pub="1">وافق</button></div>`
      : member && p.mine && !p.other ? `<div class="pubbar">طلبت جعل المحادثة علنية، بانتظار موافقة ${esc(p.otherName || '')} <button class="btn sm ghost" data-pub="0">تراجع</button></div>` : '';
    el.onclick = async (e) => { const b = e.target.closest('[data-pub]'); if (!b) return; try { await post(`/api/rooms/${encodeURIComponent(App.room.id)}/public`, { allow: b.dataset.pub === '1' }); } catch (err) { App.toast(err.message); } };
  }
  function renderComposer() {
    const room = App.room; const el = $('#composer'); if (!el) return;
    if (room.kind === 'dm' && !room.isMember) { el.innerHTML = `<div class="locked-note">🌐 محادثة علنية بين عضوين: للقراءة والاستماع فقط</div>`; return; }
    if (room.kind === 'group' && !room.isMember) {
      el.innerHTML = room.isOpen ? `<button class="btn block" id="joinGroup">انضم إلى المجموعة لتشارك</button>` : `<div class="locked-note">مجموعة مغلقة — تحتاج دعوة من منشئها</div>`;
      $('#joinGroup') && ($('#joinGroup').onclick = async () => { try { await post(`/api/groups/${encodeURIComponent(room.id)}/join`); viewRoom(room.id); } catch (e) { App.toast(e.message); } });
      return;
    }
    if (room.locked && !room.canModerate) { el.innerHTML = `<div class="locked-note">🔒 أوقف صاحب المنصب الكتابة هنا مؤقتاً</div>`; return; }
    el.innerHTML = `<textarea id="msgInput" rows="1" placeholder="اكتب رأيك…" aria-label="رسالة"></textarea>
      <button class="round" id="recBtn" aria-label="سجّل رسالة صوتية">${ICON.mic}</button>
      <button class="round hidden" id="sendBtn" aria-label="أرسل">${ICON.send}</button>`;
    const inp = $('#msgInput');
    inp.oninput = () => { inp.style.height = '44px'; inp.style.height = Math.min(120, inp.scrollHeight) + 'px'; const has = inp.value.trim().length > 0; $('#sendBtn').classList.toggle('hidden', !has); $('#recBtn').classList.toggle('hidden', has); };
    inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width: 700px)').matches) { e.preventDefault(); sendText(); } };
    $('#sendBtn').onclick = sendText;
    $('#recBtn').onclick = startRecording;
  }
  // صندوق الصادر: إذا انقطع النت تُحفظ الرسالة وتُرسل وحدها عند رجوعه
  const outbox = { get() { try { return JSON.parse(store.get('outbox') || '[]'); } catch { return []; } }, set(v) { store.set('outbox', JSON.stringify(v)); } };
  function emitMsg(room, body, cb) {
    App.socket.emit('msg:send', { room, body }, (r) => { if (r?.error) App.toast(r.error, 6000); else if (r?.notice) App.toast(r.notice); cb && cb(r); });
  }
  function flushOutbox() {
    const items = outbox.get(); if (!items.length || !App.socket?.connected) return;
    outbox.set([]);
    items.forEach(it => emitMsg(it.room, it.body));
    document.querySelectorAll('.msg.pending').forEach(el => el.remove());
    App.toast(items.length === 1 ? 'أُرسلت رسالتك المحفوظة' : `أُرسلت ${items.length} رسائل محفوظة`);
  }
  function sendText() {
    const inp = $('#msgInput'); const body = inp.value.trim(); if (!body) return;
    if (!App.socket.connected || !navigator.onLine) {
      outbox.set([...outbox.get(), { room: App.room.id, body, at: Date.now() }]);
      $('#msgs').insertAdjacentHTML('beforeend', `<div class="msg me pending"><div class="bubble">${esc(body)}<span class="time">⏳ تُرسل عند رجوع النت</span></div></div>`);
      scrollBottom();
    } else emitMsg(App.room.id, body);
    inp.value = ''; inp.oninput();
  }
  // تسجيل رسالة صوتية
  let rec = null;
  async function startRecording() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { App.toast('اسمح للتطبيق باستخدام الميكروفون لتسجيل رسالة صوتية'); return; }
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
    // 24 كيلوبت في الثانية: صوت واضح بحجم صغير يناسب باقات الجوال
    const mr = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24000 });
    const chunks = []; const t0 = Date.now();
    rec = { mr, stream, cancel: false };
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onstop = async () => {
      stream.getTracks().forEach(t => t.stop()); clearInterval(timer);
      const cancelled = rec.cancel; rec = null; renderComposer();
      if (cancelled) return;
      const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' });
      try { await api(`/api/rooms/${encodeURIComponent(App.room.id)}/voice?d=${Math.round((Date.now() - t0) / 1000)}`, { method: 'POST', body: blob }); }
      catch (e) { App.toast(e.message); }
    };
    mr.start();
    $('#composer').innerHTML = `<button class="round" style="background:#E7EBE4;color:var(--ink)" id="recCancel" aria-label="إلغاء">✕</button>
      <div class="recording"><span class="live-pill"></span><span id="recTime">0:00</span> جارِ التسجيل… اضغط إرسال عند الانتهاء</div>
      <button class="round" id="recSend" aria-label="أرسل التسجيل">${ICON.send}</button>`;
    const timer = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); const el = $('#recTime'); if (el) el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= 180) mr.stop(); }, 500);
    $('#recCancel').onclick = () => { rec.cancel = true; mr.stop(); };
    $('#recSend').onclick = () => mr.stop();
  }
  // مشغّل الرسائل الصوتية مثل الواتساب: تشغيل، شريط تقدم، سرعة، وتشغيل الرسالة التالية تلقائياً
  const mmss = (s) => `${Math.floor((s || 0) / 60)}:${String(Math.round(s || 0) % 60).padStart(2, '0')}`;
  const PLAY = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  const PAUSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
  function voiceHtml(m) {
    return `<div class="vn" data-src="${esc(m.audio)}" data-dur="${m.duration || 0}"><button class="vn-play" aria-label="تشغيل الرسالة الصوتية">${PLAY}</button><div class="vn-track" role="slider" aria-label="موضع التشغيل"><i></i></div><span class="vn-time">${mmss(m.duration)}</span><button class="vn-speed" aria-label="سرعة التشغيل">${store.get('vnSpeed') || '1'}×</button></div>`;
  }
  const player = { audio: new Audio(), el: null };
  player.audio.preload = 'none';
  function vnUI(el, playing) {
    if (!el) return;
    el.classList.toggle('playing', playing);
    el.querySelector('.vn-play').innerHTML = playing ? PAUSE : PLAY;
  }
  function vnPlay(el) {
    if (player.el === el && !player.audio.paused) { player.audio.pause(); return; }
    if (player.el !== el) {
      if (player.el) { vnUI(player.el, false); player.el.querySelector('.vn-track i').style.width = '0'; player.el.querySelector('.vn-time').textContent = mmss(player.el.dataset.dur); }
      player.el = el; player.audio.src = el.dataset.src;
    }
    player.audio.playbackRate = Number(store.get('vnSpeed') || 1);
    player.audio.play().catch(() => App.toast('تعذّر تشغيل الرسالة الصوتية'));
  }
  player.audio.onplay = () => vnUI(player.el, true);
  player.audio.onpause = () => vnUI(player.el, false);
  player.audio.ontimeupdate = () => {
    const el = player.el; if (!el) return;
    const d = isFinite(player.audio.duration) ? player.audio.duration : Number(el.dataset.dur) || 1;
    el.querySelector('.vn-track i').style.width = Math.min(100, 100 * player.audio.currentTime / d) + '%';
    el.querySelector('.vn-time').textContent = mmss(player.audio.currentTime);
  };
  player.audio.onended = () => {
    const el = player.el; vnUI(el, false);
    if (el) { el.querySelector('.vn-track i').style.width = '0'; el.querySelector('.vn-time').textContent = mmss(el.dataset.dur); }
    // الرسالة الصوتية التالية في نفس المحادثة تشتغل وحدها
    const all = [...document.querySelectorAll('#msgs .vn')]; const next = all[all.indexOf(el) + 1];
    if (next) vnPlay(next); else player.el = null;
  };
  document.addEventListener('click', (e) => {
    const vn = e.target.closest('.vn'); if (!vn) return;
    if (e.target.closest('.vn-play')) return vnPlay(vn);
    if (e.target.closest('.vn-speed')) {
      const next = { '1': '1.5', '1.5': '2', '2': '1' }[store.get('vnSpeed') || '1'];
      store.set('vnSpeed', next); document.querySelectorAll('.vn-speed').forEach(b => b.textContent = next + '×');
      player.audio.playbackRate = Number(next); return;
    }
    const tr = e.target.closest('.vn-track');
    if (tr && player.el === vn && isFinite(player.audio.duration)) {
      const r = tr.getBoundingClientRect(); const x = (r.right - e.clientX) / r.width; // من اليمين لليسار
      player.audio.currentTime = Math.max(0, Math.min(1, x)) * player.audio.duration;
    }
  });
  function msgHtml(m) {
    if (m.kind === 'system') return `<div class="msg-system" data-id="${m.id}">${esc(m.body)}</div>`;
    if (m.kind === 'poll') return `<div class="poll" data-poll="${m.refId}" data-id="${m.id}"><div class="small muted">📊 استطلاع من ${esc(m.user?.name || '')}</div><b>${esc(m.body || '')}</b><div class="poll-body"></div></div>`;
    if (m.kind === 'result') return `<button class="msg-result" data-result="${m.refId}" data-id="${m.id}">${ICON.results}<span style="flex:1"><b>${esc(m.body)}</b><br><span class="small muted">اضغط لقراءة النتيجة والتعليق عليها</span></span></button>`;
    const mine = m.user?.id === App.me.id;
    const canDel = mine || App.room?.canModerate;
    if (!mine && m.user && (App.blocks || []).includes(m.user.id)) return `<div class="msg-system" data-id="${m.id}">رسالة من عضو حظرته</div>`;
    return `<div class="msg ${mine ? 'me' : ''}" data-id="${m.id}">
      ${!mine ? `<div class="who-line"><b>${esc(m.user?.name || '')}</b>${devBadge(m.user)}${stamp(m.user?.office)}${m.user && !m.user.office && App.room?.kind !== 'locality' ? `<span>${esc(m.user.localityName || '')}</span>` : ''}</div>` : ''}
      <div class="bubble">${m.deleted ? '<span class="deleted">حُذفت هذه الرسالة</span>' : m.kind === 'voice' ? voiceHtml(m) : esc(m.body)}<span class="time">${fmtTime(m.at)}</span></div>
      ${!m.deleted ? `<div class="msg-actions">${App.room?.canModerate && App.room.kind !== 'dm' ? `<button data-pin="${m.id}">تثبيت</button>` : ''}${canDel ? `<button data-del="${m.id}">حذف</button>` : ''}${!mine ? `<button data-report="${m.id}">إبلاغ</button>` : ''}</div>` : ''}
    </div>`;
  }
  async function onMsgClick(e) {
    const r = e.target.closest('[data-result]'); if (r) return go('result', r.dataset.result);
    const rp = e.target.closest('[data-report]'); if (rp) return reportModal('message', rp.dataset.report);
    const d = e.target.closest('[data-del]'); if (d) { try { await post(`/api/messages/${d.dataset.del}/delete`); } catch (err) { App.toast(err.message); } return; }
    const p = e.target.closest('[data-pin]'); if (p) { try { App.room = { ...App.room, ...(await post(`/api/rooms/${encodeURIComponent(App.room.id)}/moderate`, { action: 'pin', message_id: Number(p.dataset.pin) })) }; renderPinned(); App.toast('ثُبّتت الرسالة أعلى الساحة'); } catch (err) { App.toast(err.message); } }
  }
  function scrollBottom() { const m = $('#msgs'); if (m) m.scrollTop = m.scrollHeight; }
  function roomMenu(room) {
    const items = [];
    if (room.kind !== 'dm') items.push(['result', 'اكتب نتيجة من هذا النقاش']);
    if (room.kind !== 'dm' && room.canModerate) items.push(['poll', '📊 استطلاع جديد']);
    if (room.kind === 'group' && room.isMember && (room.isOpen || room.ownerId === App.me.id)) items.push(['invite', 'ادعُ عضواً إلى المجموعة']);
    if (room.kind === 'dm' && room.isMember) items.push(['pub', room.publicDm?.mine ? '🔒 ألغِ موافقتي على العلنية' : '🌐 اجعل المحادثة علنية (بموافقة الطرفين)']);
    if (room.kind === 'group' || room.kind === 'dm') items.push(['members', `الأعضاء (${room.memberCount})`]);
    if (room.canModerate && room.kind !== 'dm') items.push([room.locked ? 'unlock' : 'lock', room.locked ? 'افتح الكتابة في الساحة' : 'أوقف الكتابة مؤقتاً'], ['unpin', 'ألغِ تثبيت الرسالة']);
    if (room.kind === 'group' && room.isMember) items.push(['leave', 'غادر المجموعة']);
    modal(room.name, `<div class="list">${items.map(([a, t]) => `<button class="row" data-a="${a}"><span class="grow">${t}</span>${ICON.chev}</button>`).join('')}</div>`, (root) => {
      root.onclick = async (e) => {
        const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
        try {
          if (a === 'pub') { closeModal(); await post(`/api/rooms/${encodeURIComponent(room.id)}/public`, { allow: !room.publicDm?.mine }); App.toast(room.publicDm?.mine ? 'ألغيت موافقتك' : 'أرسلنا الطلب. تصبح علنية حين يوافق الطرف الآخر'); }
          else if (a === 'poll') { closeModal(); App.pollForm(room); }
          else if (a === 'result') { closeModal(); resultForm({ source_room: room.id, locality: room.kind === 'locality' ? room.scope : undefined }); }
          else if (a === 'invite') pickPlayer('ادعُ عضواً', async (u) => { await post(`/api/groups/${encodeURIComponent(room.id)}/invite`, { user_id: u.id }); App.toast(`أُضيف ${u.name} إلى المجموعة`); });
          else if (a === 'members') modal('الأعضاء', `<div class="list">${room.members.map(m => `<div class="row">${av(m)}<span class="grow"><span class="title">${esc(m.name)}</span><span class="sub">${m.office ? esc(m.office.title) : 'مواطن، ' + esc(m.localityName)}</span></span></div>`).join('')}</div>`);
          else if (a === 'leave') { await post(`/api/groups/${encodeURIComponent(room.id)}/leave`); closeModal(); go('rooms'); }
          else { await post(`/api/rooms/${encodeURIComponent(room.id)}/moderate`, { action: a }); closeModal(); viewRoom(room.id); }
        } catch (err) { App.toast(err.message); }
      };
    });
  }

  // ======================= الصوت المباشر =======================
  async function startRoomCall(room) {
    if (room.call) return joinCall(room.call.id, 'speaker');
    modal('نقاش صوتي في ' + room.name, `
      <p class="muted" style="margin-top:0">يبدأ النقاش خاصاً بأعضاء ${room.kind === 'group' ? 'المجموعة' : 'الساحة'}. إذا سمح كل المتحدثين بالبث العلني، يظهر في «مباشر» ويستطيع أي عضو في السودان الاستماع.</p>
      <label class="field"><span>عنوان النقاش</span><input type="text" id="callTitle" maxlength="80" value="${esc(room.topic || '')}" placeholder="مثال: أسعار السماد هذا الموسم"></label>
      <button class="btn block gum" id="goCall">${ICON.mic} ابدأ وتحدث</button>`, (root) => {
      $('#goCall', root).onclick = () => {
        App.socket.emit('call:start', { roomId: room.id, title: $('#callTitle').value.trim() }, async (r) => {
          if (r.error) return App.toast(r.error);
          closeModal(); joinCall(r.callId, 'speaker');
        });
      };
    });
  }
  async function joinCall(callId, as) {
    try { await RTC.join(callId, as); App.callSheetMin = false; renderCallSheet(); }
    catch (e) { App.toast(e.message); }
  }
  function renderCallSheet() {
    const el = $('#callSheet'); if (!el) return;
    const c = RTC.state.call;
    $('#shell')?.classList.toggle('with-sheet', !!c);
    if (!c) { el.innerHTML = ''; renderCallBar(); return; }
    const me = App.me.id;
    const speaking = RTC.state.role === 'speaker';
    const myConsent = c.speakers.find(s => s.id === me)?.consent;
    const head = `<div class="handle"><div class="grow"><div class="ttl">${esc(c.title)}</div>
      <span class="vis ${c.public ? 'pub' : 'priv'}">${c.public ? `${ICON.globe.replace('22', '14').replace('22', '14')} علني — ${c.listeners} يستمع` : `${ICON.lock.replace('22', '14').replace('22', '14')} خاص — لا يسمعه غيركم`}</span></div>
      <button class="icon-btn" id="csToggle" aria-label="${App.callSheetMin ? 'كبّر' : 'صغّر'}" style="color:#fff">${App.callSheetMin ? '▲' : '▼'}</button></div>`;
    if (App.callSheetMin) { el.innerHTML = `<div class="callsheet min">${head}</div>`; }
    else {
      el.innerHTML = `<div class="callsheet">${head}
      <div class="speakers">${c.speakers.map(s => `<div class="spk" data-uid="${s.id}"><span style="position:relative">${av(s)}${s.muted ? `<span class="mic-off">${ICON.micOff.replace(/22/g, '12')}</span>` : ''}</span><span>${esc(s.name)}</span>${s.office ? `<span class="cons">${esc(s.office.title)}</span>` : ''}<span class="cons ${s.consent ? 'ok' : ''}">${s.consent ? 'يسمح بالعلني' : 'خاص'}</span></div>`).join('')}</div>
      ${speaking ? `<p class="consent-note">${c.public ? 'النقاش علني لأن كل المتحدثين سمحوا. إن ألغيت سماحك يصبح خاصاً فوراً.' : 'يصبح النقاش علنياً عندما يسمح كل المتحدثين.'}</p>` : `<p class="consent-note">أنت تستمع. ${c.kind === 'room' ? 'اضغط «تحدث» لتنضم للمتحدثين.' : ''}</p>`}
      <div class="call-acts">
        ${speaking ? `<button class="cbtn ${RTC.state.muted ? 'on' : ''}" id="csMute"><span class="c">${RTC.state.muted ? ICON.micOff : ICON.mic}</span>${RTC.state.muted ? 'الصوت مكتوم' : 'اكتم صوتي'}</button>
        <button class="cbtn pubbtn ${myConsent ? 'on' : ''}" id="csPub"><span class="c">${myConsent ? ICON.globe : ICON.lock}</span>${myConsent ? 'أسمح بالعلني' : 'اجعله علنياً'}</button>
        <button class="cbtn" id="csInvite"><span class="c">${ICON.add}</span>ادعُ عضواً</button>`
        : c.kind === 'room' ? `<button class="cbtn" id="csSpeak"><span class="c">${ICON.mic}</span>تحدث</button>` : ''}
        <button class="cbtn leave" id="csLeave"><span class="c">${ICON.leave}</span>${speaking ? 'غادر' : 'توقف عن الاستماع'}</button>
      </div></div>`;
    }
    $('#csToggle').onclick = () => { App.callSheetMin = !App.callSheetMin; renderCallSheet(); };
    $('#csMute') && ($('#csMute').onclick = () => RTC.setMuted(!RTC.state.muted));
    $('#csPub') && ($('#csPub').onclick = () => RTC.setConsent(!myConsent));
    $('#csSpeak') && ($('#csSpeak').onclick = () => joinCall(c.id, 'speaker'));
    $('#csLeave') && ($('#csLeave').onclick = () => { RTC.leave(); renderCallSheet(); });
    $('#csInvite') && ($('#csInvite').onclick = () => pickPlayer('ادعُ عضواً للنقاش', (u) => { App.socket.emit('call:invite', { callId: c.id, to: u.id }); App.toast(`أُرسلت الدعوة إلى ${u.name}`); }));
    renderCallBar();
  }
  function requestCall(u) {
    if (!u.online) return App.toast(`${u.name} غير متصل الآن. أرسل له رسالة كتابية`);
    App.socket.emit('call:request', { to: u.id }, (r) => {
      if (r.error) return App.toast(r.error);
      modal('طلب مكالمة', `<div class="ring">${av(u, 'lg')}<h2>${esc(u.name)}</h2><p class="muted">ننتظر أن يقبل الطلب…</p><button class="btn red" id="cancelReq">إلغاء الطلب</button></div>`, (root) => {
        $('#cancelReq', root).onclick = () => { App.socket.emit('call:cancel', { reqId: r.reqId }); closeModal(); };
      });
      App.pendingReq = r.reqId;
    });
  }
  async function viewLive() {
    const list = App.live;
    let pubs = []; try { pubs = await api('/api/public'); } catch {}
    const pubHtml = `<div class="section-title"><h2>محادثات علنية</h2></div>
      <p class="muted small" style="margin-top:-4px">محادثات بين عضوين وافقا على أن يتابعها الجميع، كتابة ورسائل صوتية.</p>
      ${pubs.length ? `<div class="list">${pubs.map(p => `<button class="row" data-goroom="${esc(p.id)}"><span class="faces" style="display:flex">${p.members.map(m => av(m)).join('')}</span><span class="grow"><span class="title">${p.members.map(m => esc(m.name)).join(' و')}</span><span class="sub">${p.members.filter(m => m.office).map(m => esc(m.office.title)).join('، ') || 'مواطنون'}، ${p.texts} رسالة و${p.voices} صوتية${p.last ? '، آخرها: ' + esc(p.last.text).slice(0, 40) : ''}</span></span>${ICON.chev}</button>`).join('')}</div>`
        : '<div class="list empty small">لا محادثات علنية بعد. في أي محادثة خاصة اضغط (⋮) ثم «اجعل المحادثة علنية».</div>'}`;
    page(`${pubHtml}<div class="section-title"><h2>مباشر الآن</h2></div>
      <p class="muted small" style="margin-top:-4px">نقاشات صوتية سمح كل متحدثيها بالاستماع العلني، ونقاشات الساحات المفتوحة لك.</p>
      ${list.length ? list.map(c => `<div class="live-card">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><h3>${esc(c.title)}</h3>${c.public ? '<span class="live-pill">علني</span>' : '<span class="small muted">خاص بالساحة</span>'}</div>
        <div class="faces">${c.speakers.slice(0, 8).map(s => av(s)).join('')}</div>
        <div class="small muted">${c.speakers.map(s => esc(s.name) + (s.office ? ` (${esc(s.office.title)})` : '')).join('، ')}</div>
        <div class="meta-row"><span>${c.speakers.length} يتحدث</span><span>${c.listeners} يستمع</span></div>
        <div style="display:flex;gap:8px;margin-top:12px">
          ${RTC.state.callId === c.id ? '<span class="status">أنت في هذا النقاش</span>' : `<button class="btn sm" data-listen="${c.id}">استمع</button>${c.roomId ? `<button class="btn sm ghost" data-goroom="${esc(c.roomId)}">افتح الساحة</button>` : ''}`}
        </div></div>`).join('') : `<div class="empty">لا يوجد نقاش علني الآن.<br>ابدأ نقاشاً صوتياً في ساحة محليتك، أو اتصل بعضو من صفحة «الأعضاء».<br><button class="btn" onclick="location.hash='#/players'">ابحث عن عضو</button></div>`}`);
    main().onclick = (e) => {
      const l = e.target.closest('[data-listen]'); if (l) joinCall(l.dataset.listen, 'listener');
      const g = e.target.closest('[data-goroom]'); if (g) go('room', g.dataset.goroom);
    };
  }

  // ======================= النتائج =======================
  const STAGES = [['at_mutamad', 'المعتمد'], ['at_wali', 'الوالي'], ['at_center', 'المركز']];
  function trackHtml(r, events = []) {
    // مسار النتيجة: النقاش ← المعتمد ← الوالي ← المركز ← التنفيذ
    const s = r.status;
    const labels = ['النقاش', 'المعتمد', 'الوالي', 'المركز', 'التنفيذ'];
    const cls = ['', '', '', '', ''];
    const idx = { open: 0, at_mutamad: 1, at_wali: 2, at_center: 3 };
    const implemented = ['approved_state', 'approved_national', 'in_progress', 'implemented'].includes(s);
    if (s in idx) { for (let i = 0; i < idx[s]; i++) cls[i] = 'done'; cls[idx[s]] = 'here'; }
    else if (s === 'rejected') {
      const last = [...events].reverse().find(e => ['submitted', 'raise', 'federal'].includes(e.action))?.action;
      const at = { submitted: 1, raise: 2, federal: 3 }[last] || 1;
      for (let i = 0; i < at; i++) cls[i] = 'done'; cls[at] = 'no';
    } else if (implemented) {
      const national = (r.implLevel || (s === 'approved_national' ? 'national' : 'state')) === 'national';
      for (let i = 0; i <= 3; i++) cls[i] = 'done';
      if (!national) cls[3] = 'skip';
      cls[4] = s === 'implemented' ? 'done' : 'here';
    }
    let html = '';
    labels.forEach((label, i) => {
      if (i > 0) html += `<span class="seg ${['done', 'skip'].includes(cls[i]) || (cls[i] === 'here' && i === 4) || cls[i - 1] === 'skip' && cls[i] ? 'done' : ''} ${s === 'in_progress' && i === 4 ? 'flow' : ''}"></span>`;
      html += `<span class="node ${cls[i]}"><i></i>${label}</span>`;
    });
    return `<div class="track" aria-label="مرحلة النتيجة: ${esc(r.statusName)}">${html}</div>`;
  }
  function resultCard(r) {
    return `<button class="result-card" data-result="${r.id}">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><h3>${esc(r.title)}</h3><span class="status ${r.status}">${esc(r.statusName)}</span></div>
      <div class="origin">صادرة من محلية ${esc(r.localityName)}، ولاية ${esc(r.stateName)}، ${esc(r.sectorName)}</div>
      ${r.summary ? `<p style="margin:8px 0 0">${esc(r.summary)}</p>` : ''}
      ${trackHtml(r)}
      <div class="meta-row"><span>بقلم ${esc(r.author.name)}</span><span>${r.support} تأييد</span><span>${r.comments} رأي</span><span>${fmtDate(r.updatedAt)}</span></div>
    </button>`;
  }
  async function viewResults(view = '') {
    loading();
    const f = App.resFilter || (App.resFilter = { state: '', sector: '', status: '' });
    const qs = new URLSearchParams({ view, ...(view ? {} : f) });
    const list = await api('/api/results?' + qs);
    const chips = [['', 'كل النتائج'], ['inbox', `تنتظر قراري${App.inbox ? ` (${App.inbox})` : ''}`], ['done', 'المنفّذة'], ['mine', 'نتائجي']];
    page(`
      <div class="section-title"><h2>النتائج</h2><button class="btn sm gum" id="newRes">اكتب نتيجة</button></div>
      <div class="chips" style="margin-bottom:12px">${chips.map(([v, t]) => `<button class="chip" data-view="${v}" aria-pressed="${v === view}">${t}</button>`).join('')}</div>
      ${!view ? `<div class="grid2" style="margin-bottom:12px">
        <select id="fState" aria-label="الولاية"><option value="">كل الولايات</option>${App.meta.states.map(s => `<option value="${s.id}" ${f.state === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
        <select id="fSector" aria-label="القطاع"><option value="">كل القطاعات</option>${App.meta.ministries.map(m => `<option value="${m.id}" ${f.sector === m.id ? 'selected' : ''}>${esc(m.sector)}</option>`).join('')}</select>
      </div>` : ''}
      ${list.length ? list.map(resultCard).join('') : `<div class="empty">${view === 'inbox' ? 'لا توجد طلبات تنتظر قرارك الآن.' : view === 'mine' ? 'لم تكتب نتيجة بعد. ناقش فكرة في ساحتك ثم اكتبها هنا وقدّمها للمعتمد.' : 'لا توجد نتائج بهذه التصفية.'}<br><button class="btn" id="newRes2">اكتب نتيجة</button></div>`}
    `);
    main().onclick = (e) => {
      const c = e.target.closest('[data-result]'); if (c) return go('result', c.dataset.result);
      const v = e.target.closest('[data-view]'); if (v) return v.dataset.view ? go('results', v.dataset.view) : go('results');
      if (e.target.closest('#newRes, #newRes2')) resultForm({});
    };
    const onF = () => { f.state = $('#fState').value; f.sector = $('#fSector').value; viewResults(); };
    $('#fState') && ($('#fState').onchange = onF); $('#fSector') && ($('#fSector').onchange = onF);
  }
  function resultForm(pre) {
    const me = App.me;
    const myState = App.meta.states.find(s => s.id === (pre.locality ? pre.locality.split(':')[0] : me.state)) || App.meta.states.find(s => s.id === me.state);
    modal('نتيجة جديدة', `
      <p class="muted small" style="margin-top:0">النتيجة خلاصة نقاشكم مكتوبة نصاً. تُطرح أولاً لكل الأعضاء للتأييد والتعليق، ثم تقدّمها لمعتمد المحلية.</p>
      <form id="rForm">
        <label class="field"><span>العنوان</span><input type="text" name="title" required maxlength="120" placeholder="مثال: دراسة زراعة القمح الشتوي في محلية مروي"></label>
        <label class="field"><span>القطاع — يحدد الوزارة المختصة إن رُفعت للمركز</span><select name="sector" required>${App.meta.ministries.map(m => `<option value="${m.id}" ${m.id === 'agriculture' ? 'selected' : ''}>${esc(m.sector)} — وزارة ${esc(m.name)}</option>`).join('')}</select></label>
        <label class="field"><span>المحلية التي صدرت منها</span><select name="locality">${myState.localities.map(l => `<option value="${l.id}" ${l.id === (pre.locality || me.locality) ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>
        <label class="field"><span>التكلفة التقديرية بالمليون جنيه (اختياري)</span><input type="number" name="cost" min="0" step="0.5" inputmode="decimal" placeholder="مثال: 120"></label>
        <label class="field"><span>ملخص في سطر</span><input type="text" name="summary" maxlength="300" placeholder="الفكرة باختصار"></label>
        <label class="field"><span>التفاصيل</span><textarea name="body" required rows="8" placeholder="المشكلة:&#10;الحل المقترح:&#10;ما نحتاجه (تمويل، معدات، قرار):&#10;الأثر المتوقع على اقتصاد المنطقة:"></textarea></label>
        <div id="kTips"></div>
        <p class="err" id="rErr"></p>
        <div style="display:flex;gap:8px"><button type="button" class="btn quiet" id="kImprove" style="flex:1">${ICON.bus} افحصها مع الكمساري</button><button class="btn gum" style="flex:1">انشر النتيجة للنقاش</button></div>
      </form>`, (root) => {
      const f = $('#rForm', root);
      const fill = (d) => { if (d.title) f.title.value = d.title; if (d.sector) f.sector.value = d.sector; if (d.summary) f.summary.value = d.summary; if (d.body) f.body.value = d.body;
        $('#kTips').innerHTML = d.tips?.length ? `<div class="ktips"><b>${ICON.bus} نصائح الكمساري قبل التقديم</b><ul>${d.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''; };
      if (pre.draft) fill(pre.draft);
      $('#kImprove').onclick = async () => {
        try {
          const d = await post('/api/kumsari/check', Object.fromEntries(new FormData(f)));
          if (d.template && !f.body.value.trim()) f.body.value = d.template;
          const secName = d.sector && App.meta.ministries.find(m => m.id === d.sector)?.sector;
          fill({ tips: d.tips.concat(secName ? [`يبدو أن القطاع الأنسب: ${secName}`] : []) });
          if (d.sector) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm quiet'; b.textContent = `اختر قطاع ${secName}`; b.onclick = () => { f.sector.value = d.sector; b.remove(); }; $('#kTips .ktips').appendChild(b); }
        } catch (err) { $('#rErr').textContent = err.message; }
      };
      $('#rForm', root).onsubmit = async (e) => {
        e.preventDefault();
        try { const r = await post('/api/results', { ...Object.fromEntries(new FormData(e.target)), source_room: pre.source_room }); closeModal(); go('result', r.id); App.toast('نُشرت النتيجة. قدّمها للمعتمد عندما تكتمل الآراء'); }
        catch (err) { $('#rErr').textContent = err.message; }
      };
    });
  }
  const ACTION_NAME = { created: 'كتب النتيجة وطرحها للنقاش', submitted: 'قدّمها إلى المعتمد', raise: 'رفعها إلى الوالي', approve: 'اعتمدها', reject: 'رفضها', federal: 'طلب دعم المركز ورفعها للوزارة المختصة', start: 'بدأ التنفيذ', progress: 'أضاف تحديثاً عن التنفيذ', done: 'أعلن اكتمال التنفيذ' };
  async function viewResult(id) {
    loading();
    let r; try { r = await api('/api/results/' + id); } catch (e) { page(`<div class="empty">${esc(e.message)}</div>`); return; }
    const acts = {
      at_mutamad: [['raise', 'ارفعها للوالي', 'btn'], ['reject', 'ارفض', 'btn red']],
      at_wali: [['approve', 'اعتمدها للتنفيذ في الولاية', 'btn gum'], ['federal', 'الولاية تحتاج دعم المركز — ارفعها', 'btn'], ['reject', 'ارفض', 'btn red']],
      at_center: [['approve', 'اعتمدها قومياً', 'btn gum'], ['reject', 'ارفض', 'btn red']],
      approved_state: [['start', 'ابدأ التنفيذ', 'btn gum']],
      approved_national: [['start', 'ابدأ التنفيذ', 'btn gum']],
      in_progress: [['progress', 'أضف تحديثاً عن التنفيذ', 'btn'], ['done', 'تم التنفيذ', 'btn gum']],
    }[r.status] || [];
    const implStage = ['approved_state', 'approved_national', 'in_progress'].includes(r.status);
    const centerName = `وزير ${r.ministry} أو رئيس الوزراء أو رئيس الدولة`;
    const whoDecides = { at_mutamad: 'معتمد المحلية', at_wali: 'والي الولاية', at_center: centerName }[r.status]
      || (implStage ? `متابعة التنفيذ عند ${(r.implLevel || (r.status === 'approved_national' ? 'national' : 'state')) === 'national' ? centerName : 'والي الولاية'}` : null);
    page(`
      <button class="back" onclick="history.back()">${ICON.back} رجوع</button>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><span class="status ${r.status}">${esc(r.statusName)}</span><span class="small muted">${esc(r.sectorName)}</span></div>
      <h2 style="font-size:23px">${esc(r.title)}</h2>
      <div class="origin" style="margin-top:4px">صادرة من محلية ${esc(r.localityName)}، ولاية ${esc(r.stateName)}، بقلم ${esc(r.author.name)}، ${fmtDate(r.createdAt)}</div>
      ${trackHtml(r, r.events)}
      ${whoDecides ? `<p class="small muted" style="margin:0 0 12px">${implStage ? '' : 'القرار الآن عند '}${whoDecides}${r.deciders.length ? `: <b>${r.deciders.map(d => esc(d.name)).join('، ')}</b>` : ' — المنصب شاغر، فينتقل القرار للمستوى الأعلى'}</p>` : ''}
      ${r.summary ? `<p style="font-weight:500">${esc(r.summary)}</p>` : ''}
      <div class="cost-row"><span>💰 التكلفة: <b>${r.cost ? fmtNum(r.cost) + ' مليون جنيه' : 'غير محددة'}</b></span><span>📈 يرفع مؤشر: <b>${esc(r.indicator || '')}</b></span></div>
      <div class="result-body">${esc(r.body)}</div>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
        <button class="btn ${r.iSupport ? '' : 'ghost'}" id="supBtn">${r.iSupport ? '✓ أؤيد' : 'أؤيد هذه النتيجة'} (${r.support})</button>
        ${r.status === 'open' && r.author.id === App.me.id ? `<button class="btn gum" id="submitBtn">قدّمها للمعتمد</button>` : ''}
        ${r.sourceRoom ? `<button class="btn quiet" id="srcBtn">افتح النقاش الأصلي</button>` : ''}
        <button class="btn quiet" id="kRes">${ICON.bus} اسأل الكمساري</button>
        ${r.author.id !== App.me.id ? '<button class="btn sm ghost" id="repRes" style="align-self:center">إبلاغ</button>' : ''}
        ${App.me.isAdmin ? '<button class="btn sm red" id="devDelRes" style="align-self:center">حذف (المطور)</button>' : ''}
      </div>
      ${r.canDecide ? `<div class="decide"><h3>${implStage ? 'متابعة التنفيذ بيدك' : 'القرار بيدك'}</h3>
        <p class="small" style="margin:0 0 10px;color:#B9C7CE">${implStage ? 'اكتب للمواطنين ما تم على أرض الواقع: الميزانية، المقاول، نسبة الإنجاز. كل تحديث يظهر في مسار النتيجة.' : r.status === 'at_wali' ? 'إن استطاعت الولاية تنفيذها اعتمدها. وإن احتاجت تمويلاً أو قراراً قومياً ارفعها للمركز.' : r.status === 'at_mutamad' ? 'ارفعها للوالي إن كانت مفيدة للمحلية، أو ارفضها مع ذكر السبب.' : 'المركز يساعد الولاية حين تعجز عن التنفيذ وحدها.'}</p>
        ${['at_wali', 'at_center'].includes(r.status) ? `<label class="field" style="margin-bottom:10px"><span style="color:#B9C7CE">التكلفة المعتمدة بالمليون جنيه — ${r.status === 'at_wali' ? `رصيد الولاية ${fmtNum(r.budget.state)}` : `الخزينة القومية ${fmtNum(r.budget.nation)}`} مليون</span><input type="number" id="decCost" min="0" step="0.5" value="${r.cost || ''}" placeholder="0 إن لم تحتج صرفاً" style="background:var(--night-2);border-color:#35505F;color:#fff"></label>` : ''}
        <textarea id="decNote" placeholder="${implStage ? 'ما الذي أُنجز؟ (مطلوب للتحديث وإعلان الاكتمال)' : 'ملاحظتك أو سبب القرار (مطلوب عند الرفض)'}"></textarea>
        <div class="acts">${acts.map(([a, t, c]) => `<button class="${c} sm" data-dec="${a}">${t}</button>`).join('')}</div></div>` : ''}
      <div class="section-title"><h3>مسار القرار والتنفيذ</h3></div>
      <ul class="timeline">${r.events.map(e => `<li class="${e.action === 'reject' ? 'reject' : ''}"><b>${esc(e.user?.name || '')}</b>${e.office_title ? ` <span class="small muted">(${esc(e.office_title)})</span>` : ''} ${ACTION_NAME[e.action] || e.action}<div class="small muted">${fmtDate(e.created_at)} ${fmtTime(e.created_at)}</div>${e.note ? `<div style="margin-top:4px">«${esc(e.note)}»</div>` : ''}</li>`).join('')}</ul>
      <div class="section-title"><h3>آراء الأعضاء (${r.commentList.length})</h3></div>
      <div class="list" style="padding:0 14px">${r.commentList.map(c => `<div class="comment"><div class="small"><b>${esc(c.user.name)}</b> ${stamp(c.user.office)} <span class="muted">${c.user.office ? '' : esc(c.user.localityName) + '،'} ${esc(c.user.stateName)}</span></div><div style="white-space:pre-wrap">${esc(c.body)}</div></div>`).join('') || '<p class="muted">لا آراء بعد — كن أول من يعلّق.</p>'}</div>
      <form id="cForm" style="margin-top:10px;display:flex;gap:8px"><input type="text" name="body" placeholder="رأيك في هذه النتيجة" required><button class="btn">أرسل</button></form>
    `);
    $('#supBtn').onclick = async () => { await post(`/api/results/${id}/support`); viewResult(id); };
    $('#submitBtn') && ($('#submitBtn').onclick = async () => { try { await post(`/api/results/${id}/submit`); App.toast('قُدّمت النتيجة إلى المعتمد'); viewResult(id); } catch (e) { App.toast(e.message); } });
    $('#srcBtn') && ($('#srcBtn').onclick = () => go('room', r.sourceRoom));
    $('#kRes').onclick = () => { App.kPrefill = `أين وصلت النتيجة رقم ${r.id}`; go('kumsari'); };
    $('#repRes') && ($('#repRes').onclick = () => reportModal('result', r.id));
    $('#devDelRes') && ($('#devDelRes').onclick = async () => { if (!confirm('حذف النتيجة نهائياً مع تعليقاتها؟')) return; await post(`/api/admin/results/${r.id}/delete`); go('results'); });
    main().querySelectorAll('[data-dec]').forEach(b => b.onclick = async () => {
      try { await post(`/api/results/${id}/decide`, { action: b.dataset.dec, note: $('#decNote').value, cost: $('#decCost')?.value }); refreshMe(); viewResult(id); }
      catch (e) { App.toast(e.message); }
    });
    $('#cForm').onsubmit = async (e) => { e.preventDefault(); try { await post(`/api/results/${id}/comment`, { body: e.target.body.value }); viewResult(id); } catch (err) { App.toast(err.message); } };
  }

  // ======================= الحكومة والانتخابات =======================
  function seat(h, compact) {
    const u = h.holder;
    return `<div class="seat">${u ? av(u) : '<span class="av" style="background:var(--line);color:var(--muted)">—</span>'}
      <div class="grow"><div class="office">${esc(h.office.title)}</div>
      <div class="holder">${u ? esc(u.name) : '<span class="vacant">شاغر</span>'}</div>
      ${h.openElection ? `<div class="small" style="color:#8A5B0D">انتخاب مفتوح، ${left(h.openElection.closesAt)}</div>` : ''}</div>
      ${u && u.id !== App.me.id ? `<button class="icon-btn" data-call="${u.id}" aria-label="اتصل">${ICON.phone}</button><button class="icon-btn" data-dm="${u.id}" aria-label="راسل">${ICON.msg}</button>` : ''}
      ${!u || h.openElection ? `<button class="btn sm ${h.openElection ? 'quiet' : 'gum'}" data-run="${h.office.id}">${h.openElection ? 'الانتخاب' : 'ترشح'}</button>` : ''}
      ${App.me.isAdmin ? `<button class="icon-btn" data-dev-office="${h.office.id}" data-title="${esc(h.office.title)}" data-holder="${u ? esc(u.name) : ''}" aria-label="صلاحيات المطور على المنصب">⚙</button>` : ''}
    </div>`;
  }
  function devOffice(officeId, holderName, title) {
    modal('صلاحية المطور: ' + (title || 'المنصب'), `
      <p class="muted small" style="margin-top:0">التعيين المباشر يتجاوز الانتخاب، ويُعلن في الساحة. استعمله لتأسيس الحكومة في البداية.</p>
      ${holderName ? `<div class="list" style="margin-bottom:12px"><div class="row"><span class="grow"><span class="sub">يشغله الآن</span><span class="title">${esc(holderName)}</span></span><button class="btn sm red" id="devRemove">أعفِه</button></div></div>` : ''}
      <form id="devF"><label class="field"><span>عيّن عضواً باسم المستخدم</span><input type="text" name="username" dir="ltr" required placeholder="username"></label><button class="btn block gum">عيّن</button></form>`, (root) => {
      $('#devF', root).onsubmit = async (e) => { e.preventDefault(); try { await post('/api/admin/office', { office_id: officeId, username: e.target.username.value }); closeModal(); App.toast('تم التعيين'); route(); } catch (err) { App.toast(err.message); } };
      $('#devRemove', root) && ($('#devRemove', root).onclick = async () => { try { await post('/api/admin/office', { office_id: officeId, remove: true }); closeModal(); App.toast('أُعفي من المنصب'); route(); } catch (err) { App.toast(err.message); } });
    });
  }
  function bindPeople(root, users = {}) {
    root.addEventListener('click', async (e) => {
      const dv = e.target.closest('[data-dev-office]'); if (dv) return devOffice(dv.dataset.devOffice, dv.dataset.holder, dv.dataset.title);
      const c = e.target.closest('[data-call]'); if (c) { const u = users[c.dataset.call] || (await api('/api/players')).find(x => x.id == c.dataset.call); if (u) requestCall(u); return; }
      const d = e.target.closest('[data-dm]'); if (d) { try { const r = await post('/api/dm', { user_id: Number(d.dataset.dm) }); go('room', r.id); } catch (err) { App.toast(err.message); } return; }
      const r = e.target.closest('[data-run]'); if (r) { const h = App.seats?.[r.dataset.run]; if (h?.openElection) go('elections', r.dataset.run); else nominateModal(r.dataset.run, h?.office.title); }
    });
  }
  async function viewGov(sub, sid) {
    if (sub === 'state') return viewState(sid);
    loading();
    const g = await api('/api/government');
    App.seats = Object.fromEntries(g.nation.map(h => [h.office.id, h]).concat(g.states.map(s => [s.wali.office.id, s.wali])));
    const users = {}; g.nation.concat(g.states.map(s => s.wali)).forEach(h => h.holder && (users[h.holder.id] = h.holder));
    const [pres, pm, ...ministers] = g.nation;
    const head = (h) => `<div class="head-seat two"><span class="office">${esc(h.office.title)}</span><span class="holder">${h.holder ? esc(h.holder.name) : 'شاغر'}</span>
      ${h.holder ? `<span class="small" style="color:#B9C7CE">منذ ${fmtDate(h.since)}، تنتهي الولاية ${fmtDate(h.termEnd)}</span>` : ''}
      <span style="display:flex;gap:6px;margin-top:4px">${h.holder && h.holder.id !== App.me.id ? `<button class="btn sm gum" data-call="${h.holder.id}">اتصل</button>` : ''}${!h.holder || h.openElection ? `<button class="btn sm ${h.holder ? 'quiet' : 'gum'}" data-run="${h.office.id}">${h.openElection ? 'الانتخاب، ' + left(h.openElection.closesAt) : 'ترشح'}</button>` : ''}${App.me.isAdmin ? `<button class="btn sm quiet" data-dev-office="${h.office.id}" data-title="${esc(h.office.title)}" data-holder="${h.holder ? esc(h.holder.name) : ''}">⚙ تعيين</button>` : ''}</span></div>`;
    page(`
      <div class="section-title"><h2>الحكومة الاتحادية — الخرطوم</h2><button class="btn sm gum" id="elBtn">الانتخابات</button></div>
      <p class="muted small" style="margin-top:-4px">كل المناصب بالانتخاب. الوالي ينتخبه مواطنو ولايته، والمعتمد ينتخبه مواطنو محليته، والحكومة الاتحادية ينتخبها كل الأعضاء. مدة المنصب ${App.meta.termDays} يوماً.</p>
      <div class="grid2">${head(pres)}${head(pm)}</div>
      <div class="section-title"><h3>مجلس الوزراء</h3></div>
      <div class="list">${ministers.map(h => seat(h)).join('')}</div>
      <div id="econNation"></div>
      <div class="section-title"><h3>القوانين القومية</h3><span id="natLawBtn"></span></div>
      <div id="natLaws"><p class="muted">جارِ التحميل…</p></div>
      <div class="section-title"><h3>الولايات الثماني عشرة</h3></div>
      <p class="muted small" style="margin-top:-6px">كل ولاية تحكم نفسها. إذا عجزت عن أمر، يرفعه الوالي إلى المركز.</p>
      <div class="grid2">${g.states.map(s => `<button class="state-tile" data-state="${s.id}"><div class="n">${esc(s.name)}</div><div class="w">${s.wali.holder ? 'الوالي: ' + esc(s.wali.holder.name) : 'الوالي: شاغر'}</div><div class="small muted">${s.filled} من ${s.total} معتمدين</div><div class="bar"><i style="width:${Math.round(100 * s.filled / s.total)}%"></i></div></button>`).join('')}</div>
    `);
    bindPeople(main().firstElementChild, users);
    main().onclick = (e) => { const s = e.target.closest('[data-state]'); if (s) go('gov', 'state', s.dataset.state); };
    $('#elBtn').onclick = () => go('elections');
    loadLaws({ level: 'nation', scope: 'nation' }, $('#natLaws'), $('#natLawBtn'), 'nation', 'nation');
    App.renderEconomy && App.renderEconomy('nation', $('#econNation'));
  }
  async function viewState(sid) {
    loading();
    const s = await api('/api/government/state/' + sid);
    App.seats = Object.fromEntries([[s.wali.office.id, s.wali], ...s.localities.map(l => [l.office.id, l])]);
    page(`
      <button class="back" onclick="history.back()">${ICON.back} الحكومة</button>
      <div class="section-title"><h2>ولاية ${esc(s.name)}</h2><span class="small muted">العاصمة ${esc(s.capital)}، ${s.citizens} مواطن</span></div>
      <div class="list" style="margin-bottom:8px">${seat(s.wali)}</div>
      <button class="btn sm quiet" data-goroom="state:${s.id}">ادخل ساحة الولاية</button>
      <div id="econState"></div>
      <div class="section-title"><h3>لوائح الولاية وأوامر المحليات</h3><span id="stLawBtn"></span></div>
      <div id="stLaws"><p class="muted">جارِ التحميل…</p></div>
      <div class="section-title"><h3>المحليات ومعتمدوها</h3></div>
      <div class="list">${s.localities.map(l => `${seat(l)}<div style="padding:0 14px 10px;margin-top:-6px;border-bottom:1px solid var(--line)" class="small muted">${l.citizens} مواطن، <a href="#/room/${encodeURIComponent('loc:' + l.id)}">ساحة محلية ${esc(l.name)}</a></div>`).join('')}</div>
    `);
    const users = {}; [s.wali, ...s.localities].forEach(h => h.holder && (users[h.holder.id] = h.holder));
    bindPeople(main().firstElementChild, users);
    main().onclick = (e) => { const g = e.target.closest('[data-goroom]'); if (g) go('room', g.dataset.goroom); };
    loadLaws({ state: s.id }, $('#stLaws'), $('#stLawBtn'), 'state', s.id, s);
    App.renderEconomy && App.renderEconomy(s.id, $('#econState'));
  }
  App.viewGov = viewGov;

  // ======================= اللوائح والقوانين =======================
  const LAW_WORD = { nation: 'قانون', state: 'لائحة', locality: 'أمر محلي' };
  async function loadLaws(query, box, btnBox, level, scope, stateData) {
    const d = await api('/api/laws?' + new URLSearchParams(query));
    const myOff = App.me.office?.id || '';
    // من يحق له الإصدار هنا: الوالي/المشرف للولاية، والمعتمد لمحليته
    const opts = [];
    if (d.canIssue) opts.push([level, scope]);
    if (stateData && myOff.startsWith('mutamad:' + stateData.id + ':')) opts.push(['locality', myOff.slice(8)]);
    if (stateData && (d.canIssue)) stateData.localities.forEach(l => opts.push(['locality', l.id]));
    if (btnBox && opts.length) { btnBox.innerHTML = `<button class="btn sm gum">${level === 'nation' ? 'أصدر قانوناً' : 'أصدر لائحة'}</button>`; btnBox.firstChild.onclick = () => lawForm(opts, stateData); }
    box.innerHTML = d.laws.length ? `<div class="list">${d.laws.map(l => `<button class="row" data-law="${l.id}"><span class="av" style="background:${l.status === 'active' ? 'var(--gum-soft)' : '#E7EBE4'};color:#8A5B0D;border-radius:10px">📜</span><span class="grow"><span class="title">${esc(l.title)}</span><span class="sub">${LAW_WORD[l.level]} رقم ${l.number} لسنة ${l.year}${l.level === 'locality' && level !== 'locality' ? '، ' + esc(l.scopeName.split('،')[0]) : ''}${l.status !== 'active' ? '، ملغاة' : ''}</span></span>${ICON.chev}</button>`).join('')}</div>`
      : `<div class="list empty small">${level === 'nation' ? 'لم يصدر قانون قومي بعد. يصدره رئيس الدولة أو رئيس الوزراء.' : 'لم تصدر لوائح بعد. يصدرها الوالي، ويصدر المعتمد أوامر محليته.'}</div>`;
    box.onclick = (e) => { const b = e.target.closest('[data-law]'); if (b) go('law', b.dataset.law); };
  }
  function lawForm(opts, stateData) {
    const label = ([lv, sc]) => lv === 'nation' ? 'قانون قومي' : lv === 'state' ? `لائحة ولاية ${stateData?.name || ''}` : `أمر محلي — محلية ${stateData?.localities.find(l => l.id === sc)?.name || ''}`;
    modal('إصدار ' + (opts[0][0] === 'nation' ? 'قانون' : 'لائحة'), `
      <form id="lawForm">
        ${opts.length > 1 ? `<label class="field"><span>نوع الإصدار</span><select name="target">${opts.map((o, i) => `<option value="${i}">${esc(label(o))}</option>`).join('')}</select></label>` : `<p class="muted small" style="margin-top:0">${esc(label(opts[0]))}</p>`}
        <label class="field"><span>العنوان</span><input type="text" name="title" required maxlength="140" placeholder="مثال: لائحة تنظيم الأسواق الأسبوعية"></label>
        <label class="field"><span>النص والمواد</span><textarea name="body" rows="10" required placeholder="المادة (1): …&#10;المادة (2): …&#10;المادة (3): يُعمل بهذه اللائحة من تاريخ صدورها."></textarea></label>
        <p class="err" id="lawErr"></p><button class="btn block gum">أصدرها</button>
      </form>`, (root) => {
      $('#lawForm', root).onsubmit = async (e) => {
        e.preventDefault(); const f = e.target; const [level, scope] = opts[Number(f.target?.value || 0)];
        try { const l = await post('/api/laws', { level, scope, title: f.title.value, body: f.body.value }); closeModal(); App.toast('صدرت وأُعلنت في الساحة'); go('law', l.id); }
        catch (err) { $('#lawErr').textContent = err.message; }
      };
    });
  }
  App.views.law = async function (id) {
    loading();
    let l; try { l = await api('/api/laws/' + id); } catch (e) { page(`<div class="empty">${esc(e.message)}</div>`); return; }
    page(`<button class="back" onclick="history.back()">${ICON.back} رجوع</button>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><span class="status ${l.status === 'active' ? 'approved_state' : 'rejected'}">${l.status === 'active' ? 'سارية' : 'ملغاة'}</span><span class="small muted">${esc(l.kind)} رقم ${l.number} لسنة ${l.year}</span></div>
      <h2 style="font-size:23px">${esc(l.title)}</h2>
      <div class="origin" style="margin:4px 0 14px">${esc(l.scopeName)}، أصدرها ${esc(l.issuer?.name || '')} (${esc(l.issuerTitle || '')}) في ${fmtDate(l.createdAt)}</div>
      <div class="result-body law-body">${esc(l.body)}</div>
      ${l.status !== 'active' ? `<p class="small" style="color:var(--karkade)">أُلغيت في ${fmtDate(l.repealedAt)}${l.repealNote ? `: «${esc(l.repealNote)}»` : ''}</p>` : ''}
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
        <button class="btn quiet" id="lawK">${ICON.bus} اسأل الكمساري عن لوائح ${l.level === 'nation' ? 'السودان' : esc(l.scopeName.split('،').pop().trim())}</button>
        ${l.canRepeal ? '<button class="btn red" id="lawRepeal">ألغِ هذه اللائحة</button>' : ''}
        ${App.me.isAdmin ? '<button class="btn ghost" id="lawDel">حذف (المطور)</button>' : ''}
      </div>`);
    $('#lawDel') && ($('#lawDel').onclick = async () => { if (!confirm('حذف اللائحة نهائياً؟')) return; await post(`/api/admin/laws/${l.id}/delete`); history.back(); });
    $('#lawK').onclick = () => { App.kPrefill = l.level === 'nation' ? 'القوانين القومية' : `لوائح ${l.scopeName.split('،').pop().trim()}`; go('kumsari'); };
    $('#lawRepeal') && ($('#lawRepeal').onclick = () => modal('إلغاء اللائحة', `<label class="field"><span>سبب الإلغاء</span><input type="text" id="rpNote" maxlength="300"></label><button class="btn block red" id="rpGo">ألغِها</button>`, (root) => {
      $('#rpGo', root).onclick = async () => { try { await post(`/api/laws/${l.id}/repeal`, { note: $('#rpNote').value }); closeModal(); App.views.law(l.id); } catch (e) { App.toast(e.message); } };
    }));
  };
  function nominateModal(officeId, title) {
    modal('ترشح لمنصب ' + (title || ''), `
      <p class="muted small" style="margin-top:0">يفتح ترشحك باب الاقتراع ${App.meta.electionHours} ساعة. يفوز صاحب أكثر الأصوات ويشغل المنصب ${App.meta.termDays} يوماً.</p>
      <form id="nForm"><label class="field"><span>برنامجك الانتخابي</span><textarea name="platform" required placeholder="ماذا ستفعل لاقتصاد المنطقة؟ مثال: إحياء الجمعيات التعاونية، تأهيل طريق السوق…"></textarea></label>
      <p class="err" id="nErr"></p><button class="btn block gum">أعلن ترشحي</button></form>`, (root) => {
      $('#nForm', root).onsubmit = async (e) => {
        e.preventDefault();
        try { await post('/api/elections/nominate', { office_id: officeId, platform: e.target.platform.value }); closeModal(); App.toast('تم ترشحك. ادعُ مواطني منطقتك للتصويت لك'); go('elections', officeId); }
        catch (err) { $('#nErr').textContent = err.message; }
      };
    });
  }
  async function viewElections(focus) {
    loading();
    const d = await api('/api/elections');
    const el = (e) => {
      const total = e.candidates.reduce((a, c) => a + c.votes, 0) || 1;
      return `<div class="election" id="el-${esc(e.office.id)}">
        <div style="display:flex;justify-content:space-between;gap:8px"><h3>${esc(e.office.title)}</h3><span class="small" style="color:#8A5B0D">${left(e.closesAt)}</span></div>
        ${!e.canVote ? '<p class="small muted" style="margin:4px 0 0">التصويت لمواطني هذه المنطقة فقط</p>' : ''}
        ${e.candidates.map(c => `<div class="cand ${e.myVote === c.user.id ? 'voted' : ''}">
          <div style="display:flex;gap:10px;align-items:center">${av(c.user)}<div style="flex:1;min-width:0"><b>${esc(c.user.name)}</b><div class="small muted">${esc(c.user.localityName)}، ${esc(c.user.stateName)}</div></div><b>${c.votes}</b></div>
          <p style="margin:8px 0 0;white-space:pre-wrap">${esc(c.platform)}</p>
          <div class="votes-bar"><i style="width:${Math.round(100 * c.votes / total)}%"></i></div>
          <div style="display:flex;gap:8px;margin-top:10px">
            ${e.canVote ? (e.myVote === c.user.id ? '<span class="status">صوّتَّ له</span>' : `<button class="btn sm" data-vote="${e.id}" data-cand="${c.user.id}">صوّت له</button>`) : ''}
            ${c.user.id === App.me.id ? `<button class="btn sm ghost" data-withdraw="${e.id}">انسحب</button>` : `<button class="btn sm quiet" data-call="${c.user.id}">اسأله صوتياً</button>`}
          </div></div>`).join('')}
        <div style="display:flex;gap:8px;margin-top:10px">${e.canVote ? `<button class="btn sm gum" data-run="${e.office.id}">ترشح أنت أيضاً</button>` : ''}${App.me.isAdmin ? `<button class="btn sm ghost" data-close="${e.id}">أنهِ الاقتراع الآن (مشرف)</button>` : ''}</div>
      </div>`;
    };
    page(`<button class="back" onclick="history.back()">${ICON.back} رجوع</button>
      <div class="section-title"><h2>الانتخابات المفتوحة</h2></div>
      ${d.open.length ? d.open.map(el).join('') : `<div class="empty">لا يوجد انتخاب مفتوح. المناصب الشاغرة تنتظر من يترشح لها — افتح «الحكومة» واختر منصباً.</div>`}
      ${d.recent.length ? `<div class="section-title"><h3>نتائج الانتخابات الأخيرة</h3></div><div class="list">${d.recent.map(e => `<div class="row"><span class="grow"><span class="title">${esc(e.office.title)}</span><span class="sub">فاز ${esc(e.winner?.name || '')}، ${fmtDate(e.closesAt)}</span></span></div>`).join('')}</div>` : ''}`);
    const users = {}; d.open.forEach(e => e.candidates.forEach(c => users[c.user.id] = c.user));
    App.seats = {};
    main().onclick = async (e) => {
      const v = e.target.closest('[data-vote]');
      try {
        if (v) { await post('/api/elections/vote', { election_id: Number(v.dataset.vote), candidate_id: Number(v.dataset.cand) }); App.toast('سُجّل صوتك'); return viewElections(); }
        const w = e.target.closest('[data-withdraw]'); if (w) { await post('/api/elections/withdraw', { election_id: Number(w.dataset.withdraw) }); return viewElections(); }
        const c = e.target.closest('[data-close]'); if (c) { await post('/api/elections/close', { election_id: Number(c.dataset.close) }); await refreshMe(); return viewElections(); }
      } catch (err) { App.toast(err.message); }
    };
    bindPeople(main().firstElementChild, users);
    if (focus) document.getElementById('el-' + focus)?.scrollIntoView({ block: 'start' });
  }

  // ======================= الأعضاء =======================
  async function viewPlayers() {
    const f = App.plFilter || (App.plFilter = { q: '', state: '', onlineOnly: '' });
    page(`<div class="section-title"><h2>الأعضاء</h2></div>
      <input type="search" id="pq" placeholder="ابحث بالاسم" value="${esc(f.q)}" style="margin-bottom:8px">
      <div class="grid2" style="margin-bottom:12px">
        <select id="pst"><option value="">كل الولايات</option>${App.meta.states.map(s => `<option value="${s.id}" ${f.state === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
        <select id="pon"><option value="">الكل</option><option value="1" ${f.onlineOnly ? 'selected' : ''}>المتصلون الآن</option></select>
      </div><div id="plist"></div>`);
    const load = async () => {
      const list = await api('/api/players?' + new URLSearchParams(f));
      const users = Object.fromEntries(list.map(u => [u.id, u]));
      $('#plist').innerHTML = list.length ? `<div class="list">${list.map(u => `<div class="row">${av(u)}<span class="grow"><span class="title">${esc(u.name)} ${u.id === App.me.id ? '<span class="small muted">(أنت)</span>' : ''}</span><span class="sub">${u.office ? esc(u.office.title) : `مواطن، ${esc(u.localityName)}، ${esc(u.stateName)}`}</span></span>
        ${u.id !== App.me.id ? `<button class="icon-btn" data-call="${u.id}" aria-label="مكالمة صوتية" ${u.online ? '' : 'style="opacity:.4"'}>${ICON.phone}</button><button class="icon-btn" data-dm="${u.id}" aria-label="رسالة">${ICON.msg}</button><button class="icon-btn" data-more="${u.id}" aria-label="المزيد">${ICON.more}</button>` : ''}</div>`).join('')}</div>` : '<div class="empty">لا يوجد أعضاء بهذه التصفية</div>';
      App.plUsers = users;
    };
    let t; $('#pq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { f.q = e.target.value; load(); }, 300); };
    $('#pst').onchange = (e) => { f.state = e.target.value; load(); };
    $('#pon').onchange = (e) => { f.onlineOnly = e.target.value; load(); };
    main().onclick = null;
    $('#plist').addEventListener('click', async (e) => {
      const c = e.target.closest('[data-call]'); if (c) return requestCall(App.plUsers[c.dataset.call]);
      const mo = e.target.closest('[data-more]'); if (mo) return userMenu(App.plUsers[mo.dataset.more]);
      const d = e.target.closest('[data-dm]'); if (d) { const r = await post('/api/dm', { user_id: Number(d.dataset.dm) }); go('room', r.id); }
    });
    load();
  }
  function pickPlayer(title, onPick) {
    modal(title, `<input type="search" id="ppq" placeholder="ابحث بالاسم" autofocus><div id="ppl" style="margin-top:10px"></div>`, (root) => {
      const load = async (q = '') => {
        const list = (await api('/api/players?' + new URLSearchParams({ q }))).filter(u => u.id !== App.me.id);
        $('#ppl').innerHTML = `<div class="list">${list.map(u => `<button class="row" data-pick="${u.id}">${av(u)}<span class="grow"><span class="title">${esc(u.name)}</span><span class="sub">${u.office ? esc(u.office.title) : esc(u.localityName) + '، ' + esc(u.stateName)}</span></span></button>`).join('') || '<div class="empty">لا نتائج</div>'}</div>`;
        $('#ppl').onclick = async (e) => { const b = e.target.closest('[data-pick]'); if (!b) return; try { await onPick(list.find(u => u.id == b.dataset.pick)); closeModal(); } catch (err) { App.toast(err.message); } };
      };
      let t; $('#ppq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => load(e.target.value), 300); };
      load();
    });
  }

  // ======================= الإبلاغ والحظر =======================
  const REASONS = ['إساءة أو شتم', 'كراهية أو قبلية أو تحريض', 'إزعاج أو إعلانات', 'محتوى غير لائق', 'انتحال شخصية', 'سبب آخر'];
  function reportModal(kind, id) {
    modal('إبلاغ مشرف التطبيق', `<p class="muted small" style="margin-top:0">يراجع المشرف البلاغ ويتخذ الإجراء. لا يعرف المبلَّغ عنه من أبلغ.</p>
      <div class="list">${REASONS.map((r, i) => `<label class="row"><input type="radio" name="rr" value="${esc(r)}" ${i === 0 ? 'checked' : ''}><span class="grow">${r}</span></label>`).join('')}</div>
      <label class="field" style="margin-top:12px"><span>تفاصيل (اختياري)</span><input type="text" id="rrNote" maxlength="300"></label>
      <button class="btn block red" id="rrSend">أرسل البلاغ</button>`, (root) => {
      $('#rrSend', root).onclick = async () => {
        try { await post('/api/report', { kind, target_id: id, reason: root.querySelector('[name=rr]:checked').value + ($('#rrNote').value ? ' — ' + $('#rrNote').value : '') }); closeModal(); App.toast('وصل البلاغ. شكراً لحرصك على النقاش'); }
        catch (e) { App.toast(e.message); }
      };
    });
  }
  function userMenu(u) {
    const blocked = (App.blocks || []).includes(u.id);
    modal(u.name, `<div class="list">
      <button class="row" data-u="report"><span class="grow">إبلاغ عن العضو</span>${ICON.chev}</button>
      <button class="row" data-u="block"><span class="grow">${blocked ? 'إلغاء الحظر' : 'حظر العضو — لن ترى رسائله ولن يتصل بك'}</span>${ICON.chev}</button></div>`, (root) => {
      root.onclick = async (e) => {
        const b = e.target.closest('[data-u]'); if (!b) return;
        if (b.dataset.u === 'report') return reportModal('user', u.id);
        try { App.blocks = await post('/api/block', { user_id: u.id, block: !blocked }); closeModal(); App.toast(blocked ? `ألغيت حظر ${u.name}` : `حظرت ${u.name}`); } catch (err) { App.toast(err.message); }
      };
    });
  }
  async function loadBlocks() { try { App.blocks = await api('/api/blocks'); } catch {} }

  // ======================= إشعارات الجوال =======================
  const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  async function subscribePush() {
    const reg = await navigator.serviceWorker.ready;
    const { key } = await api('/api/push/key');
    const raw = atob(key.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - key.length % 4) % 4));
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, c => c.charCodeAt(0)) });
    await post('/api/push/subscribe', { subscription: sub.toJSON() });
  }
  async function enablePush() {
    if (!pushSupported()) return App.toast(isIOS() ? 'على الآيفون ثبّت التطبيق على الشاشة الرئيسية أولاً، ثم فعّل الإشعارات من داخله' : 'متصفحك لا يدعم الإشعارات');
    const p = await Notification.requestPermission();
    if (p !== 'granted') return App.toast('لم تسمح بالإشعارات. تقدر تفعّلها لاحقاً من إعدادات المتصفح');
    try { await subscribePush(); App.toast('تفعّلت الإشعارات'); $('#pushCard')?.remove(); } catch (e) { App.toast('تعذّر تفعيل الإشعارات'); }
  }
  function pushCardHtml() {
    if (!pushSupported() || Notification.permission !== 'default' || store.get('pushDismissed')) return '';
    return `<div class="install push" id="pushCard">${ICON.bell}<div style="flex:1"><b>فعّل الإشعارات</b><div class="small">تصلك المكالمات والرسائل الخاصة والقرارات حتى والتطبيق مغلق</div></div><button class="btn sm gum" data-push>فعّل</button><button class="icon-btn" data-pushx aria-label="إخفاء" style="color:#fff">✕</button></div>`;
  }
  App.enablePush = enablePush;

  // ======================= التثبيت على الجوال =======================
  const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); App.installEvt = e; if (location.hash.startsWith('#/rooms') || !location.hash) { const b = $('#installBanner'); if (!b && App.me) route(); } });
  window.addEventListener('appinstalled', () => { App.installEvt = null; App.toast('ثُبّت التطبيق على جوالك'); $('#installBanner')?.remove(); });
  function installBannerHtml() {
    if (isStandalone() || store.get('installDismissed')) return '';
    if (!App.installEvt && !isIOS()) return '';
    return `<div class="install" id="installBanner">${ICON.river}<div style="flex:1"><b>ثبّت شمارات سودانية على جوالك</b><div class="small">${App.installEvt ? 'يفتح من الشاشة الرئيسية مثل أي تطبيق' : 'من زر المشاركة في سفاري اختر «إضافة إلى الشاشة الرئيسية»'}</div></div>${App.installEvt ? '<button class="btn sm gum" data-install>ثبّت</button>' : ''}<button class="icon-btn" data-dismiss aria-label="إخفاء" style="color:#fff">✕</button></div>`;
  }
  function bindInstall(el) {
    el.onclick = async (e) => {
      if (e.target.closest('[data-dismiss]')) { store.set('installDismissed', '1'); el.remove(); return; }
      if (e.target.closest('[data-install]') && App.installEvt) { App.installEvt.prompt(); await App.installEvt.userChoice; App.installEvt = null; el.remove(); }
    };
  }

  // ======================= ملفي =======================
  async function viewMe() {
    await refreshMe();
    const m = App.me;
    page(`<div style="display:flex;gap:14px;align-items:center;margin-bottom:16px">${av(m, 'lg')}<div><h2>${esc(m.name)}</h2><div class="muted small" dir="ltr" style="text-align:right">@${esc(m.username)}</div></div></div>
      <div class="list">
        <div class="row"><span class="grow"><span class="sub">المنصب</span><span class="title">${m.office ? esc(m.office.title) : 'مواطن'}</span></span>${m.office ? '<button class="btn sm red" id="resign">استقل</button>' : '<button class="btn sm gum" id="toGov">ترشح لمنصب</button>'}</div>
        <div class="row"><span class="grow"><span class="sub">الولاية</span><span class="title">${esc(m.stateName)}</span></span></div>
        <div class="row"><span class="grow"><span class="sub">المحلية</span><span class="title">${esc(m.localityName)}</span></span></div>
        ${m.isAdmin ? '<div class="row"><span class="grow"><span class="sub">الصلاحية</span><span class="title">مطوّر التطبيق، كامل الصلاحيات: تعيين وإعفاء أصحاب المناصب، حسم أي قرار، حذف النتائج واللوائح، إدارة البلاغات والحظر</span></span></div>' : ''}
      </div>
      ${App.inviteInfo ? `<div class="invite-card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b>ادعُ أهل محليتك</b>${m.ambassador ? '<span class="stamp nation">سفير المحلية</span>' : ''}</div>
        <p class="small" style="margin:6px 0 10px">من يسجّل من رابطك يدخل محلية ${esc(m.localityName)} مباشرة. دعوت ${App.inviteInfo.count} ${App.inviteInfo.count >= 5 ? '' : `— بخمس دعوات تصير «سفير المحلية»`}</p>
        <div class="invite-link" dir="ltr">${esc(location.origin + '/join/' + App.inviteInfo.code)}</div>
        <div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm gum" id="invShare">شارك الرابط</button><button class="btn sm quiet" id="invCopy">انسخ</button></div></div>` : ''}
      ${App.elig ? `<div class="list" style="margin-top:12px"><div class="row"><span class="grow"><span class="sub">المشاركة في الانتخابات</span><span class="title">${App.elig.canVote ? '✓ تقدر تصوّت' : '✗ التصويت: يلزم أن ' + App.elig.needVote.join('، وأن ')}</span><span class="title" style="margin-top:4px">${App.elig.canRun ? '✓ تقدر تترشح' : '✗ الترشح: يلزم أن ' + App.elig.needRun.join('، وأن ')}</span></span></div></div>` : ''}
      <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap"><button class="btn quiet" onclick="location.hash='#/results/mine'">نتائجي</button>${!isStandalone() && App.installEvt ? '<button class="btn gum" id="installBtn">ثبّت التطبيق على جوالك</button>' : ''}<button class="btn ghost" id="logout">تسجيل الخروج</button></div>
      <div class="section-title"><h3>تغيير كلمة المرور</h3></div>
      <form id="pwForm" class="list" style="padding:14px">
        ${App.account?.email ? `<p class="small muted" style="margin-top:0">بريدك: <span dir="ltr">${esc(App.account.email)}</span>${App.account.google ? '، مربوط بحساب Google' : ''}. تدخل باسم المستخدم أو البريد.</p>` : ''}
        <label class="field"><span>كلمة المرور الحالية${App.account?.google ? ' (اتركها فارغة إن لم تضع كلمة مرور من قبل)' : ''}</span><input type="password" name="old_password" autocomplete="current-password" ${App.account?.google ? '' : 'required'} dir="ltr"></label>
        <label class="field"><span>كلمة المرور الجديدة</span><input type="password" name="new_password" autocomplete="new-password" required dir="ltr" minlength="8"></label>
        <p class="small muted" style="margin:-6px 0 10px">8 أحرف على الأقل، فيها حروف وأرقام، ولا تحتوي اسم المستخدم.</p>
        <p class="err" id="pwErr"></p><button class="btn">غيّر كلمة المرور</button>
      </form>
      <div class="section-title"><h3>الإشعارات والخصوصية</h3></div>
      <div class="list">
        <div class="row"><span class="grow"><span class="title">إشعارات الجوال</span><span class="sub">${!pushSupported() ? 'غير مدعومة في هذا المتصفح' : Notification.permission === 'granted' ? 'مفعّلة' : Notification.permission === 'denied' ? 'مرفوضة — فعّلها من إعدادات المتصفح' : 'غير مفعّلة'}</span></span>${pushSupported() && Notification.permission === 'default' ? '<button class="btn sm gum" id="pushBtn">فعّل</button>' : ''}</div>
        <label class="row"><span class="grow"><span class="title">وضع توفير البيانات</span><span class="sub">يوقف تحميل الخطوط والرسائل الصوتية تلقائياً</span></span><input type="checkbox" id="saverT" ${store.get('saver') ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--nile)"></label>
        <a class="row" href="/privacy" target="_blank" style="text-decoration:none;color:inherit"><span class="grow">سياسة الخصوصية</span>${ICON.chev}</a>
        <a class="row" href="/terms" target="_blank" style="text-decoration:none;color:inherit"><span class="grow">شروط الاستخدام</span>${ICON.chev}</a>
        <button class="row" id="delAcc"><span class="grow" style="color:var(--karkade)">حذف حسابي نهائياً</span>${ICON.chev}</button>
      </div>
      ${m.isAdmin ? '<div id="adminBox"></div>' : ''}`);
    $('#saverT').onchange = (e) => { store.set('saver', e.target.checked ? '1' : null); App.toast(e.target.checked ? 'تفعّل وضع توفير البيانات' : 'أُلغي وضع توفير البيانات'); applySaver(); };
    $('#invShare') && ($('#invShare').onclick = async () => { const url = location.origin + '/join/' + App.inviteInfo.code; const text = `انضم لي في شمارات سودانية، ونناقش أمور محلية ${m.localityName} صوتاً وكتابة:`; try { if (navigator.share) await navigator.share({ title: 'شمارات سودانية', text, url }); else { await navigator.clipboard.writeText(text + ' ' + url); App.toast('نُسخ الرابط. ألصقه في واتساب'); } } catch {} });
    $('#invCopy') && ($('#invCopy').onclick = async () => { try { await navigator.clipboard.writeText(location.origin + '/join/' + App.inviteInfo.code); App.toast('نُسخ رابط الدعوة'); } catch { App.toast('انسخ الرابط يدوياً'); } });
    $('#pushBtn') && ($('#pushBtn').onclick = async () => { await enablePush(); viewMe(); });
    $('#delAcc').onclick = () => modal('حذف الحساب', `<p>يُحذف اسمك ورسائلك وتعليقاتك ورسائلك الصوتية، وتُخلى مناصبك وترشحاتك. النتائج التي وصلت لصاحب القرار تبقى بدون اسمك. لا يمكن التراجع.</p>
      <label class="field"><span>${App.account?.google ? 'اكتب اسم المستخدم للتأكيد' : 'اكتب كلمة المرور للتأكيد'}</span><input type="${App.account?.google ? 'text' : 'password'}" id="delPw" dir="ltr"></label><p class="err" id="delErr"></p>
      <button class="btn block red" id="delGo">احذف حسابي نهائياً</button>`, (root) => {
      $('#delGo', root).onclick = async () => { try { await post('/api/me/delete', App.account?.google ? { confirm: $('#delPw').value } : { password: $('#delPw').value }); store.set('token', null); location.hash = ''; location.reload(); } catch (e) { $('#delErr').textContent = e.message; } };
    });
    $('#pwForm').onsubmit = async (e) => { e.preventDefault(); try { await post('/api/me/password', Object.fromEntries(new FormData(e.target))); e.target.reset(); $('#pwErr').textContent = ''; App.toast('تغيّرت كلمة المرور'); } catch (err) { $('#pwErr').textContent = err.message; } };
    $('#installBtn') && ($('#installBtn').onclick = async () => { App.installEvt.prompt(); await App.installEvt.userChoice; App.installEvt = null; viewMe(); });
    if (m.isAdmin) adminBox();
    $('#logout').onclick = async () => { await post('/api/logout').catch(() => {}); store.set('token', null); location.hash = ''; location.reload(); };
    $('#resign') && ($('#resign').onclick = async () => { if (!confirm('تستقيل من منصبك؟ يصبح المنصب شاغراً')) return; await post('/api/office/resign'); viewMe(); });
    $('#toGov') && ($('#toGov').onclick = () => go('gov'));
  }

  async function adminBox() {
    const d = await api('/api/admin/stats');
    const order = ['open', 'at_mutamad', 'at_wali', 'at_center', 'approved_state', 'approved_national', 'in_progress', 'implemented', 'rejected'];
    const max = Math.max(1, ...d.byState.map(s => s.users));
    $('#adminBox').innerHTML = `
      <div class="section-title"><h2>لوحة المشرف</h2></div>
      <div class="stats">
        <div><b>${d.users}</b><span>عضو</span></div><div><b>${d.online}</b><span>متصل الآن</span></div>
        <div><b>${d.newToday}</b><span>جديد اليوم</span></div><div><b>${d.messagesToday}</b><span>رسالة اليوم</span></div>
        <div><b>${d.offices}/${d.totalOffices}</b><span>منصب مشغول</span></div><div><b>${d.openElections}</b><span>انتخاب مفتوح</span></div>
      </div>
      <div class="section-title"><h3>النتائج حسب المرحلة</h3></div>
      <div class="list">${order.filter(k => d.results[k]).map(k => `<div class="row"><span class="grow">${esc(d.statusNames[k])}</span><b>${d.results[k]}</b></div>`).join('') || '<div class="empty">لا نتائج بعد</div>'}</div>
      <div class="section-title"><h3>الأعضاء حسب الولاية</h3></div>
      <div class="list" style="padding:6px 14px">${d.byState.map(s => `<div style="display:flex;align-items:center;gap:10px;padding:6px 0"><span style="width:96px;flex:none" class="small">${esc(s.name)}</span><span class="bar" style="flex:1;margin:0;height:8px"><i style="width:${Math.round(100 * s.users / max)}%"></i></span><span class="small" style="width:70px;text-align:left">${s.users}، ${s.results} نتيجة</span></div>`).join('')}</div>
      <div class="section-title"><h3>فلتر الألفاظ</h3></div>
      <div id="wordsBox"></div>
      <div class="section-title"><h3>حسابات مشبوهة (جهاز واحد)</h3></div>
      <div id="suspBox"></div>
      <div class="section-title"><h3>البلاغات المفتوحة</h3></div>
      <div id="reportsBox"><p class="muted">جارِ التحميل…</p></div>
      <div class="section-title"><h3>إيقاف حساب أو إعادته</h3></div>
      <form id="banForm" class="list" style="padding:14px">
        <label class="field"><span>اسم المستخدم</span><input type="text" name="username" required dir="ltr"></label>
        <div style="display:flex;gap:8px"><button class="btn red" name="ban" value="1">أوقف الحساب</button><button class="btn ghost" name="ban" value="0">أعِد الحساب</button></div>
      </form>
      <div class="section-title"><h3>إعادة تعيين كلمة مرور عضو</h3></div>
      <form id="rpForm" class="list" style="padding:14px">
        <label class="field"><span>اسم المستخدم</span><input type="text" name="username" required dir="ltr"></label>
        <label class="field"><span>كلمة المرور الجديدة</span><input type="text" name="new_password" required dir="ltr" minlength="6"></label>
        <p class="err" id="rpErr"></p><button class="btn red">عيّن كلمة المرور الجديدة</button>
      </form>`;
    $('#banForm').onsubmit = async (e) => { e.preventDefault(); const ban = e.submitter?.value !== '0'; if (ban && !confirm('إيقاف الحساب يخرجه من التطبيق ويخلي منصبه. متأكد؟')) return; try { await post('/api/admin/ban', { username: e.target.username.value, ban }); App.toast(ban ? 'أُوقف الحساب' : 'أُعيد الحساب'); e.target.reset(); } catch (err) { App.toast(err.message); } };
    loadReports(); App.adminExtras && App.adminExtras($('#wordsBox'), $('#suspBox'));
    $('#rpForm').onsubmit = async (e) => { e.preventDefault(); try { await post('/api/admin/reset-password', Object.fromEntries(new FormData(e.target))); e.target.reset(); $('#rpErr').textContent = ''; App.toast('عُيّنت كلمة المرور. أرسلها للعضو ليدخل بها'); } catch (err) { $('#rpErr').textContent = err.message; } };
  }

  async function loadReports() {
    const list = await api('/api/admin/reports');
    const box = $('#reportsBox'); if (!box) return;
    box.innerHTML = list.length ? list.map(r => `<div class="election" data-rep="${r.id}">
      <div class="small muted">${r.kind === 'message' ? 'رسالة' : r.kind === 'user' ? 'عضو' : 'نتيجة'}، أبلغ ${esc(r.reporter?.name)}، ${fmtDate(r.at)}</div>
      <div><b>${esc(r.reason || '')}</b></div>
      <div class="small">ضد: ${esc(r.target?.name || '')} ${r.target?.username ? `<span dir="ltr">@${esc(r.target.username)}</span>` : ''} — ${r.reportsAgainst} بلاغ ضده</div>
      ${r.message ? `<div class="result-body" style="margin-top:8px;padding:10px">${r.message.deleted ? '<i>محذوفة</i>' : r.message.kind === 'voice' ? `<audio controls src="${esc(r.message.audio)}"></audio>` : esc(r.message.body)}</div>` : ''}
      ${r.result ? `<a href="#/result/${r.result.id}">${esc(r.result.title)}</a>` : ''}
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">${r.message && !r.message.deleted ? '<button class="btn sm" data-ra="delete_message">احذف الرسالة</button>' : ''}<button class="btn sm red" data-ra="ban">أوقف الحساب</button><button class="btn sm ghost" data-ra="dismiss">تجاهل</button></div>
    </div>`).join('') : '<div class="list empty">لا بلاغات مفتوحة</div>';
    box.onclick = async (e) => {
      const b = e.target.closest('[data-ra]'); if (!b) return;
      if (b.dataset.ra === 'ban' && !confirm('إيقاف الحساب يخرجه من التطبيق ويخلي منصبه. متأكد؟')) return;
      try { await post(`/api/admin/reports/${b.closest('[data-rep]').dataset.rep}`, { action: b.dataset.ra }); loadReports(); } catch (err) { App.toast(err.message); }
    };
  }

  // ======================= النوافذ =======================
  function modal(title, html, bind) {
    $('#modalRoot').innerHTML = `<div class="modal-wrap" id="mw"><div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" id="mClose" aria-label="إغلاق">✕</button></div><div id="mBody">${html}</div></div></div>`;
    $('#mClose').onclick = closeModal;
    $('#mw').onclick = (e) => { if (e.target.id === 'mw') closeModal(); };
    bind && bind($('#mBody'));
  }
  function closeModal() { $('#modalRoot') && ($('#modalRoot').innerHTML = ''); }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  // ======================= الاتصال الحي =======================
  async function refreshMe() { const r = await api('/api/me'); App.me = r.user; App.inbox = r.inbox; App.inviteInfo = r.invite; App.elig = r.eligibility; App.account = r.account; renderWho(); }
  // وضع توفير البيانات: لا خطوط من الشبكة، ولا تحميل مسبق للصوت
  function applySaver() {
    const on = !!store.get('saver');
    document.documentElement.classList.toggle('saver', on);
    const link = document.getElementById('gfonts');
    if (!on && !link) { const l = document.createElement('link'); l.id = 'gfonts'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Readex+Pro:wght@300;400;500;600&family=Reem+Kufi:wght@500;700&display=swap'; document.head.appendChild(l); }
    if (on && link) link.remove();
  }
  applySaver();
  const fmtNum = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 1 });
  function connectSocket() {
    const s = App.socket = io({ auth: { token: store.get('token') } });
    s.on('connect_error', () => {});
    s.on('msg:new', (m) => {
      if (App.room?.id !== m.room || !$('#msgs')) return;
      const near = $('#msgs').scrollHeight - $('#msgs').scrollTop - $('#msgs').clientHeight < 160;
      $('#msgs').insertAdjacentHTML('beforeend', msgHtml(m));
      s.emit('room:read', m.room);
      if (m.kind === 'poll' && App.hydratePolls) App.hydratePolls($('#msgs'), m.refId);
      if (near || m.user?.id === App.me.id) scrollBottom();
    });
    s.on('msg:deleted', ({ id }) => { const el = document.querySelector(`#msgs [data-id="${id}"] .bubble`); if (el) el.innerHTML = '<span class="deleted">حُذفت هذه الرسالة</span>'; });
    s.on('room:updated', ({ id }) => { if (App.room?.id === id) viewRoom(id); });
    s.on('room:closed', ({ id }) => { if (App.room?.id === id) { App.toast('عادت هذه المحادثة خاصة'); go('live'); } });
    s.on('room:call', ({ room, call }) => { if (App.room?.id === room) { App.room.call = call; renderCallBar(); } });
    s.on('calls:live', (list) => { App.live = list; setLiveDot(); if (location.hash.startsWith('#/live')) viewLive(); });
    s.on('unread:ping', () => loadUnread());
    s.on('notify', (n) => { App.toast(n.text, 5000); if (n.kind === 'result' || n.kind === 'office') refreshMe(); });
    s.on('call:incoming', ({ reqId, from }) => {
      if ((App.blocks || []).includes(from.id)) return s.emit('call:respond', { reqId, accept: false });
      modal('مكالمة واردة', `<div class="ring">${av(from, 'lg')}<h2>${esc(from.name)}</h2><p class="muted">${from.office ? esc(from.office.title) : `مواطن من ${esc(from.localityName)}، ${esc(from.stateName)}`}<br>يطلب مكالمة صوتية لمناقشة أمور الدولة</p>
        <div style="display:flex;gap:10px;justify-content:center"><button class="btn red" id="decl">اعتذر</button><button class="btn gum" id="acc">${ICON.phone} اقبل</button></div></div>`, (root) => {
        $('#decl', root).onclick = () => { s.emit('call:respond', { reqId, accept: false }); closeModal(); };
        $('#acc', root).onclick = () => s.emit('call:respond', { reqId, accept: true }, async (r) => { closeModal(); if (r.error) return App.toast(r.error); await joinCall(r.callId, 'speaker'); });
      });
      App.incoming = reqId;
    });
    s.on('call:cancel', ({ reqId }) => { if (App.incoming === reqId) { closeModal(); App.toast('أُلغي طلب المكالمة'); } });
    s.on('call:accepted', async ({ reqId, callId }) => { if (App.pendingReq === reqId) { closeModal(); await joinCall(callId, 'speaker'); } });
    s.on('call:declined', ({ reqId, reason }) => { if (App.pendingReq === reqId) { closeModal(); App.toast(reason); } });
    s.on('call:invited', ({ callId, from, title }) => {
      modal('دعوة لنقاش صوتي', `<div class="ring">${av(from, 'lg')}<h2>${esc(from.name)}</h2><p class="muted">يدعوك للحديث في «${esc(title)}»</p>
        <div style="display:flex;gap:10px;justify-content:center"><button class="btn ghost" id="ni">لاحقاً</button><button class="btn gum" id="yi">انضم وتحدث</button></div></div>`, (root) => {
        $('#ni', root).onclick = closeModal; $('#yi', root).onclick = () => { closeModal(); joinCall(callId, 'speaker'); };
      });
    });
    RTC.init(s, (ev) => { if (ev === 'ended') App.toast('انتهى النقاش الصوتي'); renderCallSheet(); });
    s.on('connect', () => { if (App.room) s.emit('room:join', App.room.id, () => {}); setOffline(false); flushOutbox(); });
    s.on('disconnect', () => setOffline(true));
    s.on('poll:update', ({ id }) => App.hydratePolls && App.hydratePolls(document, id));
  }

  function setOffline(off) {
    let b = document.getElementById('offlineBar');
    if (off && !b) { b = document.createElement('div'); b.id = 'offlineBar'; b.className = 'offline-bar'; b.textContent = 'لا يوجد اتصال — رسائلك تُحفظ وتُرسل عند رجوع النت'; document.body.appendChild(b); }
    if (!off && b) b.remove();
  }
  window.addEventListener('offline', () => setOffline(true));
  window.addEventListener('online', () => { if (App.socket?.connected) { setOffline(false); flushOutbox(); } });
  async function start() {
    shell(); connectSocket();
    await refreshMe();
    window.onhashchange = route;
    route();
    loadUnread(); setInterval(loadUnread, 20000);
    loadBlocks();
    if (pushSupported() && Notification.permission === 'granted') subscribePush().catch(() => {});
  }
  App.views = App.views || {};
  Object.assign(App, { api, post, modal, closeModal, go, esc, av, stamp, ICON, page, main, loading, resultForm, fmtDate, fmtTime, store, route, fmtNum, refreshMe });
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  (async function boot() {
    App.meta = await api('/api/meta');
    const jm = location.pathname.match(/^\/join\/([a-z0-9]{4,12})/i);
    const ref = jm ? jm[1].toLowerCase() : store.get('ref');
    if (ref && !store.get('token')) { try { App.invite = { code: ref, ...(await api('/api/invite/' + ref)) }; store.set('ref', ref); } catch { store.set('ref', null); } }
    if (jm && store.get('token')) history.replaceState(null, '', '/');
    if (!store.get('token')) return renderAuth();
    try { const r = await api('/api/me'); App.me = r.user; start(); } catch { renderAuth(); }
  })();
})();
