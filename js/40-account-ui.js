// The screens for accounts: the welcome panel, log in, sign up, recovery code, the agreement, Settings > Account, and your picture on the lock screen and top bar.
window.HalcyonGate = (() => {
  'use strict';
  const A = window.HalcyonAccount, L = window.HalcyonLegal, $ = (s, r = document) => r.querySelector(s), I = () => window.HalcyonIcons;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const COLORS = ['#2f7fd6', '#7c5cff', '#d6457f', '#e2622e', '#c99412', '#2c9c66', '#178f9e', '#5b6472'];
  const still = () => document.documentElement.dataset.anim === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const avatar = (i, cls = '') => `<span class="hx-av ${cls}" style="--av:${esc(i.color)}">${i.avatar ? `<img src="${esc(i.avatar)}" alt="">` : `<b>${esc((Array.from(i.name || 'G')[0] || 'G').toUpperCase())}</b>`}</span>`;
  const field = (id, label, type, ac, more = '') => `<label class="hx-f"><span>${label}</span><span class="hx-in"><input id="${id}" type="${type}" autocomplete="${ac}" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="200" ${more}>${type === 'password' ? '<button type="button" class="hx-eye" aria-label="Show password" aria-pressed="false">Show</button>' : ''}</span></label>`;
  const msg = '<p class="hx-err" role="alert" hidden></p>';

  let el = null, view = '', back = '';
  const VIEWS = {
    welcome: () => `<h1>Welcome to Halcyon</h1><p class="hx-sub">With an account, your settings, notes, files, playlists and songs follow you to any device.</p>
      <div class="hx-stack"><button type="button" class="hx-b hx-main" data-go="up">Create account</button><button type="button" class="hx-b" data-go="in">Log in</button><button type="button" class="hx-b hx-quiet" data-act="guest">Continue as guest</button></div>
      <p class="hx-fine">By continuing you agree to the <button type="button" class="hx-link" data-go="terms">License Agreement</button>. You need to be 13 or older.</p>`,
    changed: () => `<h1>The License Agreement</h1><p class="hx-sub">It changed since you last agreed. Have a look, then carry on.</p>
      <div class="hx-stack"><button type="button" class="hx-b hx-main" data-act="agree">Agree and enter</button><button type="button" class="hx-b" data-go="terms">Read it</button></div>`,
    up: () => `<h1>Create your account</h1><form data-form="up" novalidate>${field('hxId', 'Username or email', 'text', 'username')}<p class="hx-hint" id="hxIdHint">An email lets you reset your password later. A username is fine too.</p>${field('hxPw', 'Password', 'password', 'new-password')}<div class="hx-meter" aria-hidden="true"><i></i></div><p class="hx-hint" id="hxPwHint" aria-live="polite">At least 10 characters. A few random words work well.</p>
      <label class="hx-check"><input type="checkbox" id="hxOk"><span>I\u2019m 13 or older and agree to the <button type="button" class="hx-link" data-go="terms">License Agreement</button></span></label>${msg}<button class="hx-b hx-main" type="submit">Create account</button></form><p class="hx-alt">Already have one? <button type="button" class="hx-link" data-go="in">Log in</button></p>`,
    in: () => `<h1>Log in</h1><form data-form="in" novalidate>${field('hxId', 'Username or email', 'text', 'username')}${field('hxPw', 'Password', 'password', 'current-password')}${msg}<button class="hx-b hx-main" type="submit">Log in</button></form><p class="hx-alt"><button type="button" class="hx-link" data-go="forgot">Forgot password?</button><span></span><button type="button" class="hx-link" data-go="up">Create account</button></p>`,
    forgot: () => `<h1>Reset your password</h1><p class="hx-sub">This works for accounts made with an email. Afterwards you\u2019ll need your recovery code to open what you saved.</p><form data-form="forgot" novalidate>${field('hxId', 'Email', 'email', 'email')}${msg}<button class="hx-b hx-main" type="submit">Send reset link</button></form>`,
    sent: () => `<h1>Check your email</h1><p class="hx-sub">If that address has an account, a reset link is on its way. Look in spam too. Then log in with your new password.</p><button type="button" class="hx-b hx-main" data-go="in">Back to log in</button>`,
    code: () => `<h1>Enter your recovery code</h1><p class="hx-sub">Your password was reset, so your data needs the code you got when you signed up.</p><form data-form="code" novalidate>${field('hxCode', 'Recovery code', 'text', 'off', 'placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" class="hx-mono"')}${msg}<button class="hx-b hx-main" type="submit">Open my account</button></form><p class="hx-alt">Lost the code? <button type="button" class="hx-link" data-act="over">Start over without the old data</button></p>`,
    terms: () => `<div class="hx-terms" tabindex="0">${L.html()}</div><button type="button" class="hx-b hx-main" data-act="back">Done</button>`,
    busy: t => `<div class="hx-wait" role="status"><i></i><p>${esc(t)}</p></div>`,
    recovery: code => `<h1>Save your recovery code</h1><p class="hx-sub">It\u2019s the only way back to your data if you forget your password. It\u2019s shown once, and nobody else has a copy.</p><output class="hx-code">${code.split('-').map(x => `<span>${esc(x)}</span>`).join('')}</output>
      <div class="hx-pair"><button type="button" class="hx-b" data-act="copy">Copy</button><button type="button" class="hx-b" data-act="save">Save as a file</button></div><label class="hx-check"><input type="checkbox" id="hxSaved"><span>I saved it somewhere safe</span></label><button type="button" class="hx-b hx-main" data-act="done" disabled>Continue</button>`
  };
  const BACK = { up: 'welcome', in: 'welcome', forgot: 'in', code: 'in' };
  let kept = {}, code = '', after = null;
  function show(v, arg) {
    if (!el) { el = document.createElement('div'); el.id = 'hx-gate'; el.dataset.naDyn = ''; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Halcyon account'); el.innerHTML = '<div class="hx-card"><div class="hx-in-card"></div></div>'; document.body.appendChild(el); wire(); requestAnimationFrame(() => requestAnimationFrame(() => el?.classList.add('on'))); document.documentElement.classList.add('hx-open'); }
    for (const id of ['hxId']) { const n = $('#' + id, el); if (n) kept[id] = n.value; }
    if (v === 'terms') back = view; view = v; const box = $('.hx-in-card', el), card = $('.hx-card', el), h0 = card.offsetHeight;
    box.innerHTML = (BACK[v] ? `<button type="button" class="hx-back" data-go="${BACK[v]}" aria-label="Back">${I().ui('back')}</button>` : '') + VIEWS[v](arg);
    card.dataset.v = v; const id = $('#hxId', box); if (id && kept.hxId) id.value = kept.hxId;
    if (!still() && h0) { const h1 = card.offsetHeight; card.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)' }); box.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' }); }
    (id && id.value ? $('#hxPw', box) : $('input:not([type=checkbox])', box) || $('.hx-terms, .hx-main', box))?.focus({ preventScroll: true });
  }
  function close() { if (!el) return; const e = el; el = null; view = ''; kept = {}; e.classList.remove('on'); e.inert = true; document.documentElement.classList.remove('hx-open'); setTimeout(() => e.remove(), still() ? 0 : 420); }
  const go = () => document.getElementById('btn-unlock-guest')?.click();
  function enter() { L.accept(); close(); go(); }
  const arrive = () => { const i = A.info(); window.HalcyonMotion.welcome(i.name, avatar(i), go); };   // the short welcome after logging in or signing up
  function enterNew() { L.accept(); close(); arrive(); }
  const fail = e => { const p = $('.hx-err', el); if (!p) return; p.textContent = e.message; p.hidden = false; };
  const val = id => $('#' + id, el)?.value || '';
  function recovery(c, then) { code = c; after = then; show('recovery', c); }
  const reboot = () => { sessionStorage.setItem('halcyon.enter', '1'); show('busy', 'Opening your desktop\u2026'); setTimeout(A.reload, 250); };
  async function submit(kind) {
    const id = val('hxId'), pw = val('hxPw');
    if (kind === 'up') { if (!$('#hxOk', el).checked) return fail(new Error('Tick the box to agree first.')); const bad = A.checkPassword(pw, id); if (!id.trim()) return fail(new Error('Enter a username or an email.')); if (bad) return fail(new Error(bad)); }
    else if (kind !== 'code' && (!id.trim() || (kind === 'in' && !pw))) return fail(new Error(kind === 'in' ? 'Enter your login and password.' : 'Enter your email.'));
    const c = val('hxCode'); const was = view; show('busy', kind === 'up' ? 'Making your account\u2026' : kind === 'forgot' ? 'Sending\u2026' : 'Logging in\u2026');
    try {
      if (kind === 'up') { const r = await A.signUp(id, pw); L.accept(); recovery(r.code, enterNew); }
      else if (kind === 'in') { const r = await A.signIn(id, pw); L.accept(); if (r.need === 'code') show('code'); else if (r.need === 'fresh') recovery((await A.startOver()).code, reboot); else reboot(); }
      else if (kind === 'forgot') { await A.forgot(id); show('sent'); }
      else if (kind === 'code') { const r = await A.useCode(c); recovery(r.code, reboot); }
    } catch (e) { show(was); fail(e); }
  }
  function saveFile(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  const codeFile = c => saveFile('Halcyon recovery code.txt', `Halcyon recovery code\n\n${c}\n\nKeep this private. With your login, it opens everything saved in your account.\n`);
  function wire() {
    el.addEventListener('submit', e => { e.preventDefault(); submit(e.target.dataset.form); });
    el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' && view === 'terms') show(back); if (e.key === 'Tab') { const f = [...el.querySelectorAll('button:not(:disabled), input, [tabindex="0"]')].filter(x => x.offsetParent), n = f.indexOf(document.activeElement); if ((e.shiftKey && n <= 0) || (!e.shiftKey && n === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0]?.focus(); } } });
    el.addEventListener('input', e => { const x = $('.hx-err', el); if (x) x.hidden = true; if (e.target.id === 'hxPw' && view === 'up') meter(); });
    el.addEventListener('change', e => { if (e.target.id === 'hxSaved') $('[data-act="done"]', el).disabled = !e.target.checked; });
    el.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.classList.contains('hx-eye')) return eye(b);
      if (b.dataset.go) { if (view === 'code' && b.dataset.go === 'in') A.cancel(); e.preventDefault(); return show(b.dataset.go); }
      const act = b.dataset.act;
      if (act === 'guest' || act === 'agree') enter();
      else if (act === 'back') show(back || 'welcome');
      else if (act === 'copy') { try { await navigator.clipboard.writeText(code); b.textContent = 'Copied'; } catch { const r = document.createRange(); r.selectNodeContents($('.hx-code', el)); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = 'Selected, press Ctrl+C'; } }
      else if (act === 'save') codeFile(code);
      else if (act === 'done') { const f = after; code = ''; after = null; f(); }
      else if (act === 'over') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Click again to erase the old data'; return; } show('busy', 'Starting over\u2026'); try { recovery((await A.startOver()).code, reboot); } catch (x) { show('code'); fail(x); } }
    });
  }
  function eye(b) { const i = b.parentElement.querySelector('input'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Hide password' : 'Show password'); i.focus(); }
  function meter() { const p = val('hxPw'), bad = p ? A.checkPassword(p, val('hxId')) : '', kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-z0-9]/i].filter(r => r.test(p)).length, n = !p ? 0 : bad ? Math.min(30, p.length * 3) : Math.min(100, p.length * 4 + kinds * 6), m = $('.hx-meter', el); m.firstElementChild.style.transform = `scaleX(${n / 100})`; m.dataset.l = bad ? 0 : n < 70 ? 1 : 2; $('#hxPwHint', el).textContent = !p ? 'At least 10 characters. A few random words work well.' : bad || (n < 70 ? 'Good.' : 'Strong.'); }

  /* ---------- lock screen and top bar ---------- */
  function paint() {
    const i = A.info(), ico = $('#lock-user-ico'), name = $('#lock-user-name'), row = $('.lock-actions-row'), tb = $('#btn-account');
    if (ico) { ico.innerHTML = i.signedIn ? avatar(i) : I().ui('user'); ico.classList.toggle('has-av', i.signedIn); } if (name) name.textContent = i.name;
    if (row && !$('#hx-lock-login')) { const b = document.createElement('button'); b.type = 'button'; b.id = 'hx-lock-login'; b.className = 'lock-login'; b.textContent = 'Log in or create an account'; b.addEventListener('click', () => show('welcome')); row.after(b); } const ll = $('#hx-lock-login'); if (ll) ll.hidden = i.signedIn;
    if (tb) { tb.innerHTML = i.signedIn ? avatar(i, 'sm') : `<span class="tb-status-ico">${I().ui('user')}</span>`; tb.title = i.signedIn ? `${i.name} \u00b7 ${syncText(i)}` : 'Log in'; tb.setAttribute('aria-label', tb.title); tb.dataset.sync = i.sync; }
    document.querySelectorAll('.hx-sync').forEach(n => { n.textContent = syncText(i); n.dataset.s = i.sync; });
  }
  const syncText = i => ({ off: '', connecting: 'Connecting\u2026', saving: 'Saving\u2026', saved: 'Everything is saved', offline: 'Offline. Changes save when you\u2019re back.', error: 'Couldn\u2019t save. Trying again soon.', reload: 'Newer data is waiting. Reload to use it.', full: `Too big to save: ${i.tooBig.join(', ')}` })[i.sync] || '';

  /* ---------- Settings > Account ---------- */
  function pane(root, redraw) {
    const i = A.info();
    if (!i.signedIn) { root.innerHTML = `<div class="hx-guest"><h2>You\u2019re using Halcyon as a guest</h2><p>What you do is kept in this browser only. Make an account to have your settings, notes, files, playlists and songs on every device. What\u2019s here now comes along.</p><div><button type="button" class="wos-btn wos-btn-primary" data-x="up">Create account</button><button type="button" class="wos-btn" data-x="in">Log in</button></div></div>`; root.querySelectorAll('[data-x]').forEach(b => b.onclick = () => show(b.dataset.x)); return; }
    const d = { name: i.name, bio: i.bio, color: i.color, avatar: i.avatar };
    root.innerHTML = `<div class="hx-prof"><div class="hx-banner"></div><div class="hx-prof-in"><button type="button" class="hx-pic" aria-label="Change picture"></button><div class="hx-who"><b></b><span>${esc(i.login)}</span></div><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></div>
        <div class="hx-edit"><label>Name<input class="wos-input" data-k="name" maxlength="32"></label><label>About you<textarea class="wos-input" data-k="bio" maxlength="190" rows="2"></textarea></label><div class="hx-colors" role="radiogroup" aria-label="Colour">${COLORS.map(c => `<button type="button" role="radio" style="--c:${c}" data-c="${c}" aria-label="${c}"></button>`).join('')}</div>
        <div class="hx-save"><button type="button" class="wos-btn" data-x="nopic">Remove picture</button><button type="button" class="wos-btn wos-btn-primary" data-x="save" disabled>Save profile</button></div></div></div>
      <div class="set-group"><div class="set-row"><div><div class="set-label">Saved to your account</div><div class="set-sub hx-sync" data-s="${i.sync}">${esc(syncText(i))}</div></div><button type="button" class="wos-btn" data-x="sync">Save now</button></div></div>
      <div class="set-title">Chat Hub accounts</div><div class="set-group hx-links"><div class="set-row"><div class="set-sub">Loading\u2026</div></div></div>
      <div class="set-title">Security</div><div class="set-group">
        <div class="set-row"><div><div class="set-label">Password</div><div class="set-sub">${i.hasEmail ? 'Changing it logs out your other devices within an hour.' : 'This account has no email, so a forgotten password can\u2019t be reset. Keep it somewhere safe.'}</div></div><button type="button" class="wos-btn" data-x="pw">Change</button></div>
        <div class="set-row"><div><div class="set-label">Recovery code</div><div class="set-sub">Get a new one. The old code stops working.</div></div><button type="button" class="wos-btn" data-x="code">New code</button></div>
        <div class="set-row"><div><div class="set-label">Log out</div><div class="set-sub">Removes your account\u2019s data from this browser.</div></div><button type="button" class="wos-btn" data-x="out">Log out</button></div>
        <div class="set-row"><div><div class="set-label">Delete account</div><div class="set-sub">Erases everything saved in it, for good.</div></div><button type="button" class="wos-btn wos-btn-danger" data-x="del">Delete</button></div></div>`;
    const draw = () => { $('.hx-banner', root).style.setProperty('--av', d.color); $('.hx-pic', root).innerHTML = avatar(d, 'lg') + '<em>Change</em>'; $('.hx-who b', root).textContent = d.name || i.login; root.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-checked', b.dataset.c === d.color)); $('[data-x="nopic"]', root).hidden = !d.avatar; $('[data-x="save"]', root).disabled = d.name === i.name && d.bio === i.bio && d.color === i.color && d.avatar === i.avatar; };
    root.querySelectorAll('[data-k]').forEach(n => { n.value = d[n.dataset.k]; n.addEventListener('input', () => { d[n.dataset.k] = n.value; draw(); }); });
    root.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { d.color = b.dataset.c; draw(); });
    const file = $('input[type=file]', root); $('.hx-pic', root).onclick = () => file.click();
    file.onchange = async () => { const f = file.files[0]; file.value = ''; if (!f) return; try { d.avatar = await shrink(f); draw(); } catch { window.HalcyonState.toast('That picture couldn\u2019t be opened. Try a PNG or JPG.'); } };
    draw(); links($('.hx-links', root));
    const X = {
      nopic: () => { d.avatar = ''; draw(); }, save: () => { A.setProfile(d); window.HalcyonState.toast('Profile saved'); redraw(); }, sync: () => A.saveNow().catch(() => { }).then(paint),
      pw: () => ask('Change password', [['old', 'Current password', 'current-password'], ['a', 'New password', 'new-password'], ['b', 'New password again', 'new-password']], 'Change password', async v => { if (v.a !== v.b) throw new Error('The new passwords don\u2019t match.'); await A.changePassword(v.old, v.a); window.HalcyonState.toast('Password changed'); }),
      code: () => ask('New recovery code', [['old', 'Your password', 'current-password']], 'Get new code', async v => { const c = await A.newRecovery(v.old); recovery(c, close); }),
      out: async () => { const n = await window.HalcyonMusic.uploads.localOnly(); if (n && !(await window.HalcyonDialog.confirm({ title: 'Songs only on this device', message: `${n} of your songs ${n > 1 ? 'aren\u2019t' : 'isn\u2019t'} saved to your account. Logging out deletes ${n > 1 ? 'them' : 'it'} from this browser.`, okText: 'Log out anyway', danger: true }))) return; try { await A.signOut(); } catch (e) { if (!(await window.HalcyonDialog.confirm({ title: 'Log out anyway?', message: e.message + ' Logging out now loses them.', okText: 'Log out', danger: true }))) return; await A.forceOut(); } A.reload(); },
      del: () => ask('Delete your account', [['old', 'Your password', 'current-password']], 'Delete for good', async v => { await A.deleteAccount(v.old); A.reload(); }, 'Your notes, files, songs, settings and linked Chat Hub sign-ins are erased from Halcyon. Your Chat Hub accounts themselves stay. This can\u2019t be undone.')
    };
    root.querySelectorAll('[data-x]').forEach(b => b.onclick = () => X[b.dataset.x]());
  }
  async function links(box) {
    const list = await window.HalcyonLinks.list(); if (!box.isConnected) return;
    box.innerHTML = list.map((x, n) => `<div class="set-row"><div><div class="set-label">${esc(x.username)}</div>${x.active ? '<div class="set-sub">Used last</div>' : ''}</div><button type="button" class="wos-btn" data-n="${n}">Remove</button></div>`).join('') + `<div class="set-row"><div class="set-sub">${list.length ? (list.length > 1 ? 'You choose one each time you open Chat Hub.' : 'Chat Hub logs in with this by itself.') : 'None yet. Open Chat Hub and log in once, and it\u2019s remembered here.'}</div><button type="button" class="wos-btn" data-add>${list.length ? 'Add another' : 'Open Chat Hub'}</button></div>`;
    box.querySelectorAll('[data-n]').forEach(b => b.onclick = async () => { const x = list[b.dataset.n]; if (await window.HalcyonDialog.confirm({ title: 'Remove Chat Hub account', message: `${x.username} won\u2019t log in by itself any more.${x.pwSet ? '' : ' It has no password yet. Set one in Chat Hub first, or you won\u2019t be able to log in to it again.'}`, okText: 'Remove', danger: true })) { await window.HalcyonLinks.remove(x.email); links(box); } });
    $('[data-add]', box).onclick = async () => { if (list.length) await window.HalcyonLinks.another(); (window.HalcyonWM.getWindows() || []).filter(w => w.app.id === 'ich').forEach(w => window.HalcyonWM.close(w.id)); setTimeout(() => window.HalcyonWM.open('ich', { fresh: true }), 300); };
  }
  async function shrink(file) { const bmp = await createImageBitmap(file), s = Math.min(bmp.width, bmp.height), c = document.createElement('canvas'); c.width = c.height = 192; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 192, 192); let u = c.toDataURL('image/webp', .86); if (!u.startsWith('data:image/webp')) u = c.toDataURL('image/jpeg', .86); return u; }
  // a small form on top of everything, for things that need the password again
  function ask(title, fields, ok, run, note = '') {
    const bd = document.createElement('div'); bd.className = 'hx-ask'; bd.dataset.naDyn = ''; const from = document.activeElement;
    bd.innerHTML = `<form class="hx-card" role="dialog" aria-modal="true" aria-label="${esc(title)}" novalidate><h1>${esc(title)}</h1>${note ? `<p class="hx-sub">${esc(note)}</p>` : ''}<input type="text" autocomplete="username" value="${esc(A.info().login)}" hidden>${fields.map(([k, l, ac]) => field('hxa-' + k, l, 'password', ac)).join('')}${msg}<div class="hx-pair"><button type="button" class="hx-b" data-no>Cancel</button><button type="submit" class="hx-b hx-main">${esc(ok)}</button></div></form>`;
    document.body.appendChild(bd); const go = $('[type=submit]', bd), err = $('.hx-err', bd), shut = () => { bd.remove(); from?.focus?.(); }; let busy = false; $('.hx-f input', bd).focus();
    bd.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' && !busy) shut(); }); $('[data-no]', bd).onclick = () => busy || shut(); bd.querySelectorAll('.hx-eye').forEach(b => b.onclick = () => eye(b));
    $('form', bd).onsubmit = async e => { e.preventDefault(); if (busy) return; busy = true; go.disabled = true; go.textContent = 'Working\u2026'; err.hidden = true; try { await run(Object.fromEntries(fields.map(([k]) => [k, $('#hxa-' + k, bd).value]))); shut(); } catch (x) { err.textContent = x.message; err.hidden = false; busy = false; go.disabled = false; go.textContent = ok; } };
  }
  function legalPane(root) { root.innerHTML = `<div class="hx-legal">${L.html()}<button type="button" class="wos-btn">Save a copy</button></div>`; $('.wos-btn', root).onclick = () => saveFile('Halcyon License Agreement.txt', L.text()); }

  function init() {
    window.HalcyonState.on('acct:change', paint); paint();
    $('#btn-account')?.addEventListener('click', () => A.info().signedIn ? window.HalcyonWM.open('settings', { tab: 'account' }) : show('welcome'));
    if (sessionStorage.getItem('halcyon.kicked')) { sessionStorage.removeItem('halcyon.kicked'); show('in'); fail(new Error('You were logged out. If you didn\u2019t change your password, log in and change it now.')); }
    else if (sessionStorage.getItem('halcyon.enter')) { sessionStorage.removeItem('halcyon.enter'); arrive(); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(init, 0)); else init();
  return { needed: () => !L.accepted(), ask: () => show(localStorage.getItem('halcyon.terms') ? 'changed' : 'welcome'), welcome: () => show('welcome'), login: () => show('in'), pane, legalPane, avatar, get open() { return !!el; } };
})();
