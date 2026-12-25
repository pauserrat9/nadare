'use strict';
/* ---------- accounts, route sync and sending routes to another account ---------- */
(function () {
  if (!window.FIREBASE) return;
  Object.assign(DICT, {
    'Account': ['Cuenta', 'Compte', 'アカウント'], 'Sign in to see your routes on any device and send them to friends.': ['Inicia sesión para ver tus rutas en cualquier dispositivo y enviarlas a otras personas.', 'Inicia la sessió per veure les teves rutes a qualsevol dispositiu i enviar-les a altres persones.', 'ログインすると、どの端末でもルートを見たり、他の人に送ったりできます。'],
    'Continue with Google': ['Continuar con Google', 'Continua amb Google', 'Google で続行'], 'Use email instead': ['Usar correo', 'Fes servir el correu', 'メールを使う'], 'Email': ['Correo', 'Correu', 'メール'], 'Password': ['Contraseña', 'Contrasenya', 'パスワード'],
    'Sign in': ['Iniciar sesión', 'Inicia la sessió', 'ログイン'], 'Create account': ['Crear cuenta', 'Crea un compte', 'アカウント作成'], 'Forgot password': ['He olvidado la contraseña', "He oblidat la contrasenya", 'パスワードを忘れた'], 'Sign out': ['Cerrar sesión', 'Tanca la sessió', 'ログアウト'],
    'Routes sync to this account.': ['Las rutas se sincronizan con esta cuenta.', 'Les rutes se sincronitzen amb aquest compte.', 'ルートはこのアカウントに同期されます。'], 'Shared with you': ['Compartidas contigo', 'Compartides amb tu', '共有されたルート'], 'From {e}': ['De {e}', 'De {e}', '{e} から'],
    'Save': ['Guardar', 'Desa', '保存'], 'Dismiss': ['Descartar', 'Descarta', '削除'], 'Send route': ['Enviar ruta', 'Envia la ruta', 'ルートを送る'], 'Their account email': ['Correo de su cuenta', 'Correu del seu compte', '相手のメールアドレス'], 'Send': ['Enviar', 'Envia', '送信'], 'Copy link': ['Copiar enlace', "Copia l'enllaç", 'リンクをコピー'],
    'Sent. It appears when they sign in with that email.': ['Enviada. Le aparecerá cuando inicie sesión con ese correo.', 'Enviada. Li apareixerà quan iniciï la sessió amb aquest correu.', '送信しました。相手がそのメールでログインすると表示されます。'],
    'Route saved to your account': ['Ruta guardada en tu cuenta', 'Ruta desada al teu compte', 'アカウントに保存しました'], 'A route was shared with you': ['Te han compartido una ruta', "T'han compartit una ruta", 'ルートが共有されました'],
    'Confirm your email to receive routes. Check your inbox.': ['Confirma tu correo para recibir rutas. Revisa tu bandeja de entrada.', "Confirma el correu per rebre rutes. Revisa la safata d'entrada.", 'ルートを受け取るにはメール確認が必要です。受信箱を確認してください。'], "I've confirmed": ['Ya lo he confirmado', "Ja l'he confirmat", '確認しました'],
    'Check your email to reset the password.': ['Revisa tu correo para cambiar la contraseña.', 'Revisa el correu per canviar la contrasenya.', 'パスワード再設定のメールを確認してください。'], 'Wrong email or password.': ['Correo o contraseña incorrectos.', 'Correu o contrasenya incorrectes.', 'メールまたはパスワードが違います。'],
    'That email already has an account.': ['Ese correo ya tiene una cuenta.', 'Aquest correu ja té un compte.', 'このメールは登録済みです。'], 'Use a password of 6 characters or more.': ['Usa una contraseña de 6 caracteres o más.', 'Fes servir una contrasenya de 6 caràcters o més.', 'パスワードは6文字以上にしてください。'],
    'Could not sign in. Try again.': ['No se pudo iniciar sesión. Inténtalo de nuevo.', "No s'ha pogut iniciar la sessió. Torna-ho a provar.", 'ログインできませんでした。もう一度お試しください。'], 'Could not send. Check your signal and try again.': ['No se pudo enviar. Comprueba la cobertura.', "No s'ha pogut enviar. Comprova la cobertura.", '送信できませんでした。電波を確認してください。'],
    'Could not sync your routes.': ['No se pudieron sincronizar las rutas.', "No s'han pogut sincronitzar les rutes.", 'ルートを同期できませんでした。'], 'Create an account first': ['Primero crea una cuenta', 'Primer crea un compte', 'まずアカウントを作成してください'], 'To save routes someone sent you, create an account or sign in. They are saved right after.': ['Para guardar rutas que te han enviado, crea una cuenta o inicia sesión. Se guardan justo después.', "Per desar rutes que t'han enviat, crea un compte o inicia la sessió. Es desen just després.", '共有されたルートを保存するには、アカウントを作成するかログインしてください。その後すぐに保存されます。'],
    'To save, create an account or sign in first.': ['Para guardar, primero crea una cuenta o inicia sesión.', 'Per desar, primer crea un compte o inicia la sessió.', '保存するには、まずアカウントを作成するかログインしてください。'], 'Create account to save': ['Crear cuenta para guardar', 'Crea un compte per desar', 'アカウントを作成して保存'],
    'No connection. Create an account when you have signal, then save.': ['Sin conexión. Crea una cuenta cuando tengas cobertura y guarda después.', 'Sense connexió. Crea un compte quan tinguis cobertura i desa després.', '接続がありません。電波のある場所でアカウントを作成してから保存してください。'],
    'Enter a valid email.': ['Escribe un correo válido.', 'Escriu un correu vàlid.', '正しいメールアドレスを入力してください。']
  });

  const VER = '13.5.1', CDN = m => `https://www.gstatic.com/firebasejs/${VER}/firebase-${m}.js`;
  const KEY = 'nadare.routes', BASE = 'nadare.sync';
  let A, F, auth, db, user = null, remote = null, inbox = [], stops = [], applying = false, emailOpen = false, sending = null;

  /* Saving something that came from a link needs an account. Acct.need(fn) runs fn now if signed in, otherwise shows sign-in and runs it afterwards.
     Someone who signed in before counts as signed in without signal; their routes sync later. */
  let pending = null, off = false, isReady; const ready = new Promise(ok => isReady = ok);
  const isIn = () => !!user || !!ls.get('nadare.sync', {}).uid;
  function known() { document.body.classList.toggle('signedout', !isIn()); isReady(); renderInbox(); }
  window.Acct = {in: isIn, async need(fn) {
    await ready; if (isIn()) return fn();
    if (off) return toast('No connection. Create an account when you have signal, then save.');
    pending = fn; render(); openModal('me');
  }};
  meBtn.addEventListener('click', () => { if (pending) { pending = null; render(); } });

  const sec = $('acct'); sec.className = 'sec';
  const box = document.createElement('div'); box.className = 'modal'; box.id = 'msend'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  $('settings').before(box);

  /* storage <-> account */
  const enc = r => ({name: r.name, g: r.g || '', zone: r.zone || null, line: encPoly(r.coords), meta: JSON.stringify(r.meta || {}), t: r.t || Date.now()});
  const dec = d => ({name: d.name, g: d.g || '', zone: d.zone, coords: decPoly(d.line), meta: JSON.parse(d.meta || '{}'), t: d.t});
  /* coordinates are stored to 5 decimals (about 1 m); round the local copy the same way so both sides compare equal */
  const round = r => Object.assign({}, r, {coords: r.coords.map(p => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5])});

  const rawSet = ls.set;
  function sync() {
    if (!user || !remote || applying) return;
    const st = ls.get(BASE, {}), local = ls.get(KEY, []).map(round);
    const m = Sync.merge(local, remote, st.uid === user.uid ? st.base || {} : {});
    applying = true;
    const changed = JSON.stringify(m.routes) !== JSON.stringify(local);
    if (changed) rawSet(KEY, m.routes);
    rawSet(BASE, {uid: user.uid, base: m.base});
    applying = false;
    const col = id => F.doc(db, 'users', user.uid, 'routes', id), fail = e => { console.warn(e); toast('Could not sync your routes.'); };
    m.put.forEach(([id, r]) => F.setDoc(col(id), enc(r)).catch(fail));
    m.del.forEach(id => F.deleteDoc(col(id)).catch(fail));
    if (changed) { renderSaved(); renderMe(); }
  }
  ls.set = (k, v) => { rawSet(k, v); if (applying) return; if (k === KEY) queueMicrotask(sync); else if (k === 'nadare.favs' || k === 'nadare.me' || k === 'nadare.s') queueMicrotask(pushProfile); };

  /* favourites, name, home area and settings travel together in one profile document */
  const PREFS = ['lang', 'theme', 'exag', 'grp', 'slopeMin', 'model', 'stations'], PSTATE = 'nadare.profile';
  const profile = () => ({favs: JSON.stringify(ls.get('nadare.favs', [])), me: JSON.stringify(ls.get('nadare.me', {})), prefs: JSON.stringify(PREFS.reduce((o, k) => (o[k] = S[k], o), {}))});
  let profileReady = false;
  const profileDoc = () => F.doc(db, 'users', user.uid, 'profile', 'main');
  function pushProfile() {
    if (!user || !profileReady) return;
    const p = profile(), sig = Sync.hash(p.favs + p.me + p.prefs); if (ls.get(PSTATE, {}).sig === sig) return;
    rawSet(PSTATE, {uid: user.uid, sig, dirty: true});
    F.setDoc(profileDoc(), Object.assign(p, {t: Date.now()})).then(() => rawSet(PSTATE, {uid: user.uid, sig})).catch(e => console.warn(e));
  }
  function pullProfile(d) {
    const st = ls.get(PSTATE, {}), first = st.uid !== user.uid;
    profileReady = true;
    if (!d || st.dirty && !first) { rawSet(PSTATE, {uid: user.uid}); return pushProfile(); }
    applying = true;
    let fv = JSON.parse(d.favs || '[]');
    if (first) fv = fv.concat(ls.get('nadare.favs', []).filter(f => !fv.some(g => hav(g.ll, f.ll) < 60)));
    rawSet('nadare.favs', fv); rawSet('nadare.me', Object.assign(first ? ls.get('nadare.me', {}) : {}, JSON.parse(d.me || '{}')));
    const prefs = JSON.parse(d.prefs || '{}'), before = JSON.stringify(PREFS.map(k => S[k]));
    PREFS.forEach(k => { if (prefs[k] !== undefined) S[k] = prefs[k]; }); save();
    applying = false;
    if (before !== JSON.stringify(PREFS.map(k => S[k]))) { LANG = pickLang(); ASP = ASPL[LANG]; document.documentElement.lang = LANG; theme(); trTree(document.body); renderAll(); syncSettings(); }
    renderMe();
    const p = profile(); rawSet(PSTATE, {uid: user.uid, sig: first ? null : Sync.hash(p.favs + p.me + p.prefs)}); if (first) pushProfile();
  }

  /* leaving an account takes its synced routes off this device, so the next person does not inherit them */
  function forget() {
    const st = ls.get(BASE, {}); if (!st.uid) return;
    rawSet(KEY, ls.get(KEY, []).filter(r => { const b = (st.base || {})[Sync.routeId(r)]; return !b || b !== Sync.sig(round(r)); }));
    ls.del(BASE); ls.del('nadare.favs'); ls.del('nadare.me'); ls.del(PSTATE); renderSaved();
  }

  function listen() {
    stops.forEach(s => s()); stops = []; remote = null; inbox = []; profileReady = false;
    if (!user) return;
    stops.push(F.onSnapshot(F.collection(db, 'users', user.uid, 'routes'), {includeMetadataChanges: true}, s => {
      if (s.metadata.fromCache) return; /* never merge against a partial copy: it would look like deletions */
      remote = []; s.forEach(d => { try { remote.push(dec(d.data())); } catch (e) { console.warn(e); } }); sync();
    }, e => { console.warn(e); toast('Could not sync your routes.'); }));
    stops.push(F.onSnapshot(F.doc(db, 'users', user.uid, 'profile', 'main'), {includeMetadataChanges: true}, s => {
      if (s.metadata.fromCache || s.metadata.hasPendingWrites) return;
      try { pullProfile(s.exists() ? s.data() : null); } catch (e) { applying = false; console.warn(e); }
    }, e => console.warn(e)));
    if (!user.emailVerified) return;
    let first = true;
    stops.push(F.onSnapshot(F.query(F.collection(db, 'inbox'), F.where('to', '==', user.email.toLowerCase())), s => {
      inbox = []; s.forEach(d => inbox.push(Object.assign({id: d.id}, d.data()))); inbox.sort((a, b) => b.t - a.t);
      if (inbox.length && (first || s.docChanges().some(c => c.type === 'added'))) toast('A route was shared with you');
      first = false; render();
    }, e => console.warn(e)));
  }

  /* panel */
  const ERR = {'auth/invalid-credential': 'Wrong email or password.', 'auth/wrong-password': 'Wrong email or password.', 'auth/user-not-found': 'Wrong email or password.', 'auth/email-already-in-use': 'That email already has an account.', 'auth/weak-password': 'Use a password of 6 characters or more.', 'auth/invalid-email': 'Enter a valid email.', 'auth/missing-email': 'Enter a valid email.'};
  const fail = e => { if (e && /popup-closed|cancelled-popup/.test(e.code)) return; console.warn(e); toast(ERR[e && e.code] || 'Could not sign in. Try again.'); };
  const T = k => esc(t(k));
  function render() {
    $('bme').classList.toggle('news', inbox.length > 0); renderMe();
    if (!user) {
      sec.innerHTML = `${pending ? `<div class="alert hot needmsg">${ic('route')}<div><b>${T('Create an account first')}</b>${T('To save routes someone sent you, create an account or sign in. They are saved right after.')}</div></div>` : `<h3>${T('Account')}</h3><p class="small muted">${T('Sign in to see your routes on any device and send them to friends.')}</p>`}
        <div class="btns"><button class="btn pri" id="aGoogle">${T('Continue with Google')}</button>${emailOpen ? '' : `<button class="btn" id="aMail">${T('Use email instead')}</button>`}</div>
        ${emailOpen ? `<form id="aForm"><label>${T('Email')}<input type="email" id="aEmail" autocomplete="username" required></label><label>${T('Password')}<input type="password" id="aPass" autocomplete="current-password" required></label>
        <div class="btns"><button class="btn pri" type="submit">${T('Sign in')}</button><button class="btn" type="button" id="aNew">${T('Create account')}</button></div><button class="lnk" type="button" id="aReset">${T('Forgot password')}</button></form>` : ''}`;
      $('aGoogle').onclick = () => A.signInWithPopup(auth, new A.GoogleAuthProvider()).catch(fail);
      if (!emailOpen) { $('aMail').onclick = () => { emailOpen = true; render(); $('aEmail').focus(); }; return; }
      const mail = () => $('aEmail').value.trim(), pass = () => $('aPass').value;
      $('aForm').onsubmit = e => { e.preventDefault(); A.signInWithEmailAndPassword(auth, mail(), pass()).catch(fail); };
      $('aNew').onclick = () => { if (!$('aForm').reportValidity()) return; A.createUserWithEmailAndPassword(auth, mail(), pass()).then(c => A.sendEmailVerification(c.user)).catch(fail); };
      $('aReset').onclick = () => A.sendPasswordResetEmail(auth, mail()).then(() => toast('Check your email to reset the password.')).catch(fail);
      return;
    }
    sec.innerHTML = `<div class="hrow"><h3>${T('Account')}</h3><button class="btn sm" id="aOut">${T('Sign out')}</button></div><p class="small muted">${esc(user.email)}<br>${T('Routes sync to this account.')}</p>
      ${user.emailVerified ? '' : `<p class="small">${T('Confirm your email to receive routes. Check your inbox.')}</p><button class="btn sm" id="aChk">${T("I've confirmed")}</button>`}
      ${inbox.length ? `<h3>${T('Shared with you')}</h3><div class="rlist">${inbox.map((x, i) => `<div class="ritem"><span class="rn">${esc(x.name)}<small>${esc(t('From {e}', {e: x.fromEmail}))}</small></span><button class="btn sm pri" data-take="${i}">${T('Save')}</button><button class="ib" data-drop="${i}" aria-label="${T('Dismiss')}">${ic('trash')}</button></div>`).join('')}</div>` : ''}`;
    $('aOut').onclick = () => A.signOut(auth).catch(fail);
    if ($('aChk')) $('aChk').onclick = async () => { try { await user.reload(); await user.getIdToken(true); if (user.emailVerified) { listen(); render(); } } catch (e) { fail(e); } };
    sec.querySelectorAll('[data-take]').forEach(b => b.onclick = () => take(inbox[+b.dataset.take]));
    sec.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => drop(inbox[+b.dataset.drop]));
  }
  const drop = x => F.deleteDoc(F.doc(db, 'inbox', x.id)).catch(e => console.warn(e));
  function take(x) {
    let r; try { r = dec(x); } catch (e) { toast("Couldn't open that shared route"); return; }
    const rs = ls.get(KEY, []); let name = r.name, n = 2;
    /* never overwrite one of your own routes with someone else's of the same name */
    while (rs.some(q => q.name === name && Sync.sig(round(q)) !== Sync.sig(Object.assign({}, r, {name, meta: Object.assign({}, r.meta, {name})})))) name = `${r.name} (${n++})`;
    const rec = Object.assign(r, {name, g: '', t: Date.now(), meta: Object.assign({}, r.meta, {name})});
    ls.set(KEY, [rec].concat(rs.filter(q => q.name !== name))); renderSaved(); drop(x); toast('Route saved to your account'); closeModal('me'); setTab('route'); openRoute(rec);
  }

  /* sharing: send to an account, or copy the link as before */
  const linkShare = shareRoute;
  shareRoute = async r => {
    if (!r) return; if (!user) return linkShare(r);
    sending = r;
    box.innerHTML = `<div class="mh"><h2>${T('Send route')}</h2><button class="ib" id="sdX" aria-label="${T('Close')}">${ic('close')}</button></div><p>${esc(r.name)}</p>
      <form id="sdF"><label>${T('Their account email')}<input type="email" id="sdTo" required autocomplete="off"></label><div class="btns three"><button class="btn" type="button" id="sdLink">${T('Copy link')}</button><button class="btn pri" type="submit" id="sdGo">${T('Send')}</button></div></form>`;
    $('sdX').onclick = () => closeModal('msend');
    $('sdLink').onclick = () => { closeModal('msend'); linkShare(sending); };
    $('sdF').onsubmit = async e => {
      e.preventDefault(); const to = $('sdTo').value.trim().toLowerCase(), v = enc(Object.assign({zone: S.zone}, sending)); $('sdGo').disabled = true;
      try {
        await F.addDoc(F.collection(db, 'inbox'), {to, from: user.uid, fromEmail: user.email, name: v.name, g: '', zone: v.zone || S.zone, line: v.line, meta: v.meta, t: Date.now()});
        closeModal('msend'); toast('Sent. It appears when they sign in with that email.');
      } catch (x) { console.warn(x); $('sdGo').disabled = false; toast('Could not send. Check your signal and try again.'); }
    };
    openModal('msend');
  };

  (async () => {
    try {
      const [app, a, f] = await Promise.all([import(CDN('app')), import(CDN('auth')), import(CDN('firestore'))]);
      A = a; F = f; const fb = app.initializeApp(window.FIREBASE); auth = A.getAuth(fb); db = F.getFirestore(fb); auth.languageCode = LANG;
    } catch (e) { console.warn('Accounts unavailable (offline?)', e); off = true; sec.remove(); known(); return; }
    A.onAuthStateChanged(auth, u => {
      const owner = ls.get(BASE, {}).uid; if (owner && (!u || u.uid !== owner)) forget();
      user = u; emailOpen = false;
      const go = pending; if (u) pending = null;
      listen(); render(); known();
      if (u && go && $('me').classList.contains('open')) { closeModal('me'); go(); }
    });
  })();
})();
