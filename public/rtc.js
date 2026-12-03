// النقاش الصوتي: شبكة اتصال مباشر بين المتحدثين، والمستمعون يستقبلون فقط
window.RTC = (function () {
  let socket = null, onChange = () => {};
  const st = { callId: null, role: null, stream: null, pcs: new Map(), audios: new Map(), pending: new Map(), muted: false, ice: [], call: null, levels: new Map() };
  let audioCtx = null, meterTimer = null;

  function init(sock, changeCb) {
    socket = sock; onChange = changeCb;
    socket.on('rtc:signal', handleSignal);
    socket.on('call:peer-left', ({ userId }) => closePeer(userId));
    socket.on('call:state', (c) => { if (c.id === st.callId) { st.call = c; onChange(); } });
    socket.on('call:ended', ({ id }) => { if (id === st.callId) { cleanup(); onChange('ended'); } });
  }

  async function join(callId, as) {
    if (st.callId && st.callId !== callId) leave();
    closeAllPeers();
    if (as === 'speaker' && !st.stream) {
      try {
        st.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      } catch (e) { throw new Error('اسمح للتطبيق باستخدام الميكروفون من إعدادات المتصفح ثم حاول مرة أخرى'); }
      st.stream.getAudioTracks().forEach(t => t.enabled = !st.muted);
      watchLevel(window.App?.me?.id, st.stream);
    }
    if (as === 'listener' && st.stream) { st.stream.getTracks().forEach(t => t.stop()); st.stream = null; }
    const res = await new Promise(r => socket.emit('call:join', { callId, as }, r));
    if (res.error) { if (as === 'speaker' && st.stream && !st.callId) { st.stream.getTracks().forEach(t => t.stop()); st.stream = null; } throw new Error(res.error); }
    st.callId = callId; st.role = res.role; st.ice = res.ice; st.call = res.call;
    for (const peer of res.peers) await connect(peer, true);
    onChange();
  }

  function makePC(peer) {
    const pc = new RTCPeerConnection({ iceServers: st.ice });
    pc.onicecandidate = (e) => { if (e.candidate) send(peer, { candidate: e.candidate }); };
    pc.ontrack = (e) => {
      let a = st.audios.get(peer);
      if (!a) { a = new Audio(); a.autoplay = true; a.setAttribute('playsinline', ''); st.audios.set(peer, a); document.body.appendChild(a); a.style.display = 'none'; }
      a.srcObject = e.streams[0] || new MediaStream([e.track]);
      a.play().catch(() => {});
      watchLevel(peer, a.srcObject);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') window.App?.toast('تعذّر الاتصال الصوتي ببعض المشاركين — قد تحتاج الشبكة خادم TURN');
    };
    st.pcs.set(peer, pc);
    return pc;
  }

  async function connect(peer, initiator) {
    closePeer(peer);
    const pc = makePC(peer);
    if (!initiator) return pc;
    if (st.stream) st.stream.getTracks().forEach(t => pc.addTrack(t, st.stream));
    else pc.addTransceiver('audio', { direction: 'recvonly' });
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    send(peer, { sdp: pc.localDescription });
    return pc;
  }

  async function handleSignal({ from, callId, data }) {
    if (callId !== st.callId) return;
    try {
      if (data.sdp && data.sdp.type === 'offer') {
        const pc = await connect(from, false);
        await pc.setRemoteDescription(data.sdp);
        if (st.stream) st.stream.getTracks().forEach(t => pc.addTrack(t, st.stream));
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        send(from, { sdp: pc.localDescription });
        flush(from);
      } else if (data.sdp && data.sdp.type === 'answer') {
        const pc = st.pcs.get(from); if (!pc) return;
        await pc.setRemoteDescription(data.sdp);
        flush(from);
      } else if (data.candidate) {
        const pc = st.pcs.get(from);
        if (pc && pc.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => {});
        else { if (!st.pending.has(from)) st.pending.set(from, []); st.pending.get(from).push(data.candidate); }
      }
    } catch (e) { console.warn('rtc', e); }
  }
  function flush(peer) {
    const pc = st.pcs.get(peer); const list = st.pending.get(peer) || [];
    st.pending.delete(peer);
    list.forEach(c => pc.addIceCandidate(c).catch(() => {}));
  }
  function send(to, data) { socket.emit('rtc:signal', { to, callId: st.callId, data }); }

  function closePeer(peer) {
    st.pcs.get(peer)?.close(); st.pcs.delete(peer);
    const a = st.audios.get(peer); if (a) { a.srcObject = null; a.remove(); st.audios.delete(peer); }
    st.levels.delete(peer);
  }
  function closeAllPeers() { [...st.pcs.keys()].forEach(closePeer); st.pending.clear(); }

  // مؤشر من يتكلم الآن
  function watchLevel(uid, stream) {
    if (!uid || !stream || !window.AudioContext) return;
    try {
      audioCtx = audioCtx || new AudioContext();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const src = audioCtx.createMediaStreamSource(stream);
      const an = audioCtx.createAnalyser(); an.fftSize = 512; src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      st.levels.set(uid, () => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); return m; });
      if (!meterTimer) meterTimer = setInterval(() => {
        const talking = new Set();
        for (const [id, fn] of st.levels) if (fn() > 10 && !(id === window.App?.me?.id && st.muted)) talking.add(id);
        document.querySelectorAll('.spk[data-uid]').forEach(el => el.classList.toggle('talking', talking.has(Number(el.dataset.uid))));
      }, 200);
    } catch (e) { /* المؤشر اختياري */ }
  }

  function setMuted(m) {
    st.muted = m;
    st.stream?.getAudioTracks().forEach(t => t.enabled = !m);
    if (st.callId) socket.emit('call:mute', { callId: st.callId, muted: m });
    onChange();
  }
  function setConsent(allow) { if (st.callId) socket.emit('call:consent', { callId: st.callId, allow }); }
  function cleanup() {
    closeAllPeers();
    st.stream?.getTracks().forEach(t => t.stop());
    st.stream = null; st.callId = null; st.role = null; st.call = null; st.muted = false;
    st.levels.clear();
    if (meterTimer) { clearInterval(meterTimer); meterTimer = null; }
  }
  function leave() { if (st.callId) socket.emit('call:leave', { callId: st.callId }); cleanup(); onChange(); }
  function end() { if (st.callId) socket.emit('call:end', { callId: st.callId }); }

  return { init, join, leave, end, setMuted, setConsent, state: st };
})();
