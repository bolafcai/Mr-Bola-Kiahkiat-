/* لوحة التحكم: بتعدّل data/content.js وبترفع الفيديوهات والصور على GitHub مباشرة */
(function () {
  'use strict';
  var LS = 'kiahkAdmin';
  var S = { cfg: null, data: null, sha: null, dirty: false, tab: 'sections', blobs: {}, busy: 0 };
  var root = document.getElementById('admin');
  var toastEl = document.getElementById('toast');
  var toastTimer;

  /* ---------- أدوات ---------- */
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'class') e.className = v;
      else if (k === 'on') { for (var ev in v) e.addEventListener(ev, v[ev]); }
      else e.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function toast(msg, isErr) {
    toastEl.textContent = msg;
    toastEl.className = 'toast' + (isErr ? ' err' : '');
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, isErr ? 9000 : 6000);
  }
  function b64enc(str) {
    var bytes = new TextEncoder().encode(str), bin = '';
    for (var i = 0; i < bytes.length; i += 8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8000));
    return btoa(bin);
  }
  function b64dec(b) {
    var bin = atob(String(b).replace(/\s/g, '')), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function fileToB64(file) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1]); };
      r.onerror = function () { rej(new Error('مقدرتش أقرأ الملف')); };
      r.readAsDataURL(file);
    });
  }
  function ext(name) { var m = /\.([a-z0-9]+)$/i.exec(name); return m ? m[1].toLowerCase() : ''; }
  function slug(name) { return name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 30) || 'file'; }
  function markDirty() { S.dirty = true; var b = document.getElementById('saveBtn'); if (b) b.classList.add('dirty'); }
  function ordId() { return 'i' + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36); }
  window.addEventListener('beforeunload', function (e) { if (S.dirty || S.busy) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- GitHub ---------- */
  function errText(e) {
    var s = e.status;
    if (s === 401) return 'المفتاح (Token) غلط أو منتهي.';
    if (s === 403) return 'المفتاح مالوش صلاحية كافية، أو الطلبات كترت. اتأكد إن صلاحية Contents = Read and write.';
    if (s === 404) return 'الـ Repository أو الملف مش لاقيه. اتأكد من الاسم، ومن إن المفتاح مديله صلاحية على الـ Repository ده.';
    if (s === 409 || s === 422) return 'حصل تعارض أثناء الحفظ. جرّب تاني.';
    if (s === 413) return 'الملف كبير أوي. صغّره الأول.';
    return e.message || 'حصلت مشكلة في الاتصال.';
  }
  function gh(path, opts) {
    var c = S.cfg;
    opts = opts || {};
    return fetch('https://api.github.com/repos/' + encodeURIComponent(c.owner) + '/' + encodeURIComponent(c.repo) + path, {
      method: opts.method || 'GET',
      cache: 'no-store',
      headers: { Authorization: 'Bearer ' + c.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: opts.body
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { var e = new Error(j.message || ('HTTP ' + r.status)); e.status = r.status; throw e; }
        return j;
      });
    });
  }
  function encPath(p) { return p.split('/').map(encodeURIComponent).join('/'); }
  function putFile(path, b64, message, sha) {
    var body = { message: message, content: b64, branch: S.cfg.branch };
    if (sha) body.sha = sha;
    return gh('/contents/' + encPath(path), { method: 'PUT', body: JSON.stringify(body) });
  }
  function parseContent(text) {
    return JSON.parse(text.replace(/^[^=]*=\s*/, '').replace(/;\s*$/, ''));
  }
  function loadRemote() {
    return gh('/contents/data/content.js?ref=' + encodeURIComponent(S.cfg.branch)).then(function (f) {
      S.sha = f.sha;
      S.data = parseContent(b64dec(f.content));
    }, function (e) {
      if (e.status !== 404) throw e;
      S.sha = null;
      S.data = clone(window.CONTENT);
    });
  }

  /* ---------- الدخول ---------- */
  function savedCfg() {
    try { return JSON.parse(localStorage.getItem(LS) || sessionStorage.getItem(LS) || 'null'); } catch (e) { return null; }
  }
  function saveCfg(cfg, remember) {
    try { localStorage.removeItem(LS); sessionStorage.removeItem(LS); (remember ? localStorage : sessionStorage).setItem(LS, JSON.stringify(cfg)); } catch (e) { /* ignore */ }
  }
  function guessRepo() {
    var h = location.hostname, m = /^([^.]+)\.github\.io$/.exec(h);
    if (!m) return { owner: '', repo: '' };
    return { owner: m[1], repo: location.pathname.split('/')[1] || '' };
  }
  function connect(cfg, remember, errBox) {
    S.cfg = cfg;
    S.busy++;
    return gh('').then(function (r) {
      if (r.permissions && r.permissions.push === false) { var e = new Error('المفتاح ده للقراءة بس. لازم صلاحية Contents = Read and write.'); throw e; }
      return loadRemote();
    }).then(function () {
      S.busy--;
      saveCfg(cfg, remember);
      S.tab = 'sections';
      renderAll();
    }).catch(function (e) {
      S.busy--;
      S.cfg = null;
      if (errBox) { errBox.textContent = errText(e); errBox.className = 'status err'; }
      else renderLogin(errText(e));
    });
  }
  function fld(label, input) { return el('label', { 'class': 'fld' }, [el('span', { text: label }), input]); }
  function renderLogin(msg) {
    var g = guessRepo(), old = savedCfg() || {};
    var owner = el('input', { type: 'text', dir: 'ltr', value: old.owner || g.owner, placeholder: 'اسم حسابك على GitHub' });
    var repo = el('input', { type: 'text', dir: 'ltr', value: old.repo || g.repo || 'Mr-Bola-Kiahk' });
    var branch = el('input', { type: 'text', dir: 'ltr', value: old.branch || 'main' });
    var token = el('input', { type: 'password', dir: 'ltr', placeholder: 'github_pat_…', autocomplete: 'off', value: old.token || '' });
    var remember = el('input', { type: 'checkbox' });
    if (old.token) remember.checked = true;
    var err = el('p', { 'class': msg ? 'status err' : 'status', text: msg || '' });
    var go = el('button', { 'class': 'abtn primary', type: 'submit', text: 'دخول' });
    var form = el('form', { 'class': 'adm-card adm-login', on: { submit: function (e) {
      e.preventDefault();
      var cfg = { owner: owner.value.trim(), repo: repo.value.trim(), branch: branch.value.trim() || 'main', token: token.value.trim() };
      if (!cfg.owner || !cfg.repo || !cfg.token) { err.textContent = 'املأ كل الخانات.'; err.className = 'status err'; return; }
      go.disabled = true; err.textContent = 'جاري الاتصال…'; err.className = 'status';
      connect(cfg, remember.checked, err).then(function () { go.disabled = false; });
    } } }, [
      el('h2', { text: 'لوحة التحكم' }),
      el('p', { text: 'ادخل بمفتاح GitHub بتاعك عشان تعدّل المنصة وترفع الفيديوهات والصور. الصفحة دي مش بتشتغل من غير المفتاح، ومحدش غيرك يقدر يعدّل.' }),
      fld('اسم حسابك على GitHub', owner), fld('اسم الـ Repository', repo), fld('الفرع (Branch)', branch), fld('مفتاح GitHub (Token)', token),
      el('label', { 'class': 'fld chk' }, [remember, el('span', { text: 'افتكرني على الجهاز ده (متعملهاش على جهاز مش بتاعك)' })]),
      err, go,
      el('details', {}, [el('summary', { text: 'إزاي أجيب المفتاح؟' }), el('ol', {}, [
        el('li', { text: 'ادخل على GitHub ثم Settings ثم Developer settings.' }),
        el('li', { text: 'اختار Personal access tokens ثم Fine-grained tokens ثم Generate new token.' }),
        el('li', { text: 'Repository access: Only select repositories، واختار الـ Repository بتاع الموقع.' }),
        el('li', { text: 'Permissions ثم Repository permissions ثم Contents: Read and write.' }),
        el('li', { text: 'اضغط Generate token وانسخ المفتاح والصقه هنا.' })
      ]), el('p', { 'class': 'adm-hint', text: 'المفتاح زي الباسورد، متبعتوش لأي حد. لو ضاع، امسحه من GitHub واعمل واحد جديد.' })])
    ]);
    root.innerHTML = '';
    root.appendChild(form);
  }
  function logout() {
    try { localStorage.removeItem(LS); sessionStorage.removeItem(LS); } catch (e) { /* ignore */ }
    S.cfg = null; S.data = null; S.dirty = false;
    renderLogin();
  }

  /* ---------- حقول ---------- */
  function textField(label, obj, key, opts) {
    opts = opts || {};
    var input = opts.area ? el('textarea') : el('input', { type: 'text' });
    input.value = obj[key] || '';
    if (opts.ltr) input.setAttribute('dir', 'ltr');
    if (opts.ph) input.setAttribute('placeholder', opts.ph);
    input.addEventListener('input', function () { obj[key] = input.value; markDirty(); });
    if (opts.onChange) input.addEventListener('change', opts.onChange);
    var f = fld(label, input);
    if (opts.hint) f.appendChild(el('small', { 'class': 'adm-hint', text: opts.hint }));
    return f;
  }
  function checkField(label, obj, key, onChange) {
    var c = el('input', { type: 'checkbox' });
    c.checked = obj[key] !== false && !!obj[key];
    c.addEventListener('change', function () { obj[key] = c.checked; markDirty(); if (onChange) onChange(); });
    return el('label', { 'class': 'fld chk' }, [c, el('span', { text: label })]);
  }
  function selectField(label, obj, key, options) {
    var s = el('select');
    options.forEach(function (o) { var opt = el('option', { value: o[0], text: o[1] }); if (obj[key] === o[0]) opt.selected = true; s.appendChild(opt); });
    s.addEventListener('change', function () { obj[key] = s.value; markDirty(); });
    return fld(label, s);
  }
  function mediaField(kind, obj, key) {
    var inp = el('input', { type: 'text', dir: 'ltr', placeholder: kind === 'video' ? 'videos/ملفك.mp4' : 'assets/images/صورتك.jpg' });
    inp.value = obj[key] || '';
    var prev = el('div', { 'class': 'media-prev' });
    var status = el('span', { 'class': 'status' });
    function refresh() {
      prev.innerHTML = '';
      var v = inp.value.trim();
      if (!v) { prev.appendChild(el('span', { 'class': 'muted', text: 'لسه مفيش ملف. ارفع واحد أو اكتب مساره.' })); return; }
      var url = S.blobs[v] || v;
      prev.appendChild(kind === 'image' ? el('img', { src: url, alt: '' }) : el('video', { src: url, controls: true, preload: 'metadata' }));
    }
    inp.addEventListener('change', function () { obj[key] = inp.value.trim(); markDirty(); refresh(); });
    var file = el('input', { type: 'file', accept: kind === 'video' ? 'video/mp4,video/webm' : 'image/jpeg,image/png,image/webp,image/gif', hidden: true });
    var up = el('button', { type: 'button', 'class': 'abtn sm', text: kind === 'video' ? 'رفع فيديو' : 'رفع صورة', on: { click: function () { file.click(); } } });
    var clear = el('button', { type: 'button', 'class': 'abtn sm danger', text: 'شيل', on: { click: function () { inp.value = ''; obj[key] = ''; markDirty(); refresh(); status.textContent = ''; } } });
    file.addEventListener('change', function () {
      var f = file.files[0];
      file.value = '';
      if (!f) return;
      var e = ext(f.name), okExt = kind === 'video' ? ['mp4', 'webm'] : ['jpg', 'jpeg', 'png', 'webp', 'gif'];
      if (okExt.indexOf(e) < 0) { status.textContent = 'الصيغة دي مش مدعومة. المسموح: ' + okExt.join(' / '); status.className = 'status err'; return; }
      var mb = f.size / 1048576;
      if (mb > 95) { status.textContent = 'الملف ' + Math.round(mb) + ' ميجا، أكبر من الحد (100 ميجا). صغّره الأول.'; status.className = 'status err'; return; }
      if (mb > 25 && !window.confirm('الملف ' + Math.round(mb) + ' ميجا وهياخد وقت في الرفع. متقفلش الصفحة لحد ما يخلص. كمّل؟')) return;
      var path = (kind === 'video' ? 'videos/' : 'assets/images/uploads/') + slug(f.name) + '-' + Date.now().toString(36) + '.' + e;
      S.busy++; up.disabled = true; setBusyUi();
      status.textContent = 'جاري الرفع… (' + Math.round(mb * 10) / 10 + ' ميجا)'; status.className = 'status';
      fileToB64(f).then(function (b64) { return putFile(path, b64, 'رفع ملف من لوحة التحكم: ' + path); }).then(function () {
        S.blobs[path] = URL.createObjectURL(f);
        obj[key] = path; inp.value = path; markDirty(); refresh();
        status.textContent = 'تم الرفع ✓ دوس "حفظ ونشر" عشان يظهر في الموقع.'; status.className = 'status ok';
      }).catch(function (er) { status.textContent = 'فشل الرفع: ' + errText(er); status.className = 'status err'; })
        .then(function () { S.busy--; up.disabled = false; setBusyUi(); });
    });
    refresh();
    return el('div', { 'class': 'media' }, [inp, prev, el('div', { 'class': 'row' }, [up, clear, status]), file]);
  }
  function setBusyUi() { var b = document.getElementById('saveBtn'); if (b) b.disabled = S.busy > 0; }
  function move(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return false; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; return true; }
  function tool(txt, title, fn, cls) { return el('button', { type: 'button', 'class': 'abtn icon ' + (cls || ''), title: title, 'aria-label': title, text: txt, on: { click: fn } }); }

  /* ---------- الألسنة ---------- */
  function renderAll() {
    root.innerHTML = '';
    var saveBtn = el('button', { id: 'saveBtn', 'class': 'abtn primary' + (S.dirty ? ' dirty' : ''), text: 'حفظ ونشر', on: { click: save } });
    var backup = el('button', { 'class': 'abtn sm', text: 'نسخة احتياطية', on: { click: downloadBackup } });
    var restoreIn = el('input', { type: 'file', accept: '.js,.json', hidden: true });
    restoreIn.addEventListener('change', function () { restore(restoreIn.files[0]); restoreIn.value = ''; });
    var restoreBtn = el('button', { 'class': 'abtn sm', text: 'استرجاع', on: { click: function () { restoreIn.click(); } } });
    root.appendChild(el('div', { 'class': 'adm-bar' }, [
      el('h1', { text: 'لوحة تحكم كيهكيات' }),
      el('span', { 'class': 'adm-who', dir: 'ltr', text: S.cfg.owner + '/' + S.cfg.repo }),
      el('a', { 'class': 'abtn sm', href: 'index.html', target: '_blank', rel: 'noopener', text: 'شوف الموقع' }),
      backup, restoreBtn, restoreIn,
      el('button', { 'class': 'abtn sm danger', text: 'خروج', on: { click: function () { if (!S.dirty || confirm('فيه تعديلات متحفظتش. تخرج؟')) logout(); } } }),
      saveBtn
    ]));
    var tabs = el('div', { 'class': 'adm-tabs', role: 'tablist' });
    [{ id: 'sections', label: 'الأقسام والقائمة' }].concat(S.data.sections.map(function (s) { return { id: s.id, label: s.title }; }), [{ id: 'texts', label: 'النصوص والتواصل' }]).forEach(function (t) {
      tabs.appendChild(el('button', { type: 'button', role: 'tab', 'class': t.id === S.tab ? 'on' : '', text: t.label, on: { click: function () { S.tab = t.id; renderAll(); window.scrollTo(0, 0); } } }));
    });
    root.appendChild(tabs);
    var panel = el('div', { id: 'panel' });
    root.appendChild(panel);
    renderPanel();
    setBusyUi();
  }
  function renderPanel() {
    var panel = document.getElementById('panel'), y = window.scrollY;
    panel.innerHTML = '';
    if (S.tab === 'sections') panel.appendChild(sectionsTab());
    else if (S.tab === 'texts') panel.appendChild(textsTab());
    else {
      var sec = S.data.sections.filter(function (s) { return s.id === S.tab; })[0];
      if (sec) panel.appendChild(sectionTab(sec));
    }
    window.scrollTo(0, y);
  }
  function sectionsTab() {
    var box = el('div', {}, [el('div', { 'class': 'adm-card' }, [
      el('h2', { text: 'الأقسام والقائمة' }),
      el('p', { 'class': 'adm-hint', text: 'ترتيب الأقسام هنا هو ترتيب القائمة وكروت الصفحة الرئيسية. القسم المخفي بيختفي من القائمة والرئيسية.' })
    ])]);
    S.data.sections.forEach(function (sec, i) {
      box.appendChild(el('div', { 'class': 'sec-row' }, [
        el('div', { 'class': 'row' }, [
          el('h3', { 'class': 'grow', text: (i + 1) + '. ' + sec.title }),
          tool('↑', 'فوق', function () { if (move(S.data.sections, i, -1)) { markDirty(); renderAll(); } }),
          tool('↓', 'تحت', function () { if (move(S.data.sections, i, 1)) { markDirty(); renderAll(); } }),
          checkField('ظاهر في الموقع', sec, 'visible')
        ]),
        el('div', { 'class': 'grid2' }, [
          textField('اسم القسم (عنوان الصفحة)', sec, 'title', { onChange: renderAll }),
          textField('الاسم في القائمة', sec, 'navLabel'),
          textField('سطر تحت العنوان', sec, 'subtitle'),
          textField('وصف الكارت في الرئيسية', sec, 'tileDesc')
        ]),
        selectField('شكل العرض', sec, 'layout', [['list', 'قائمة (فيديو وصور تحت بعض)'], ['grid', 'كروت بصور في الأول، وتحتها التفاصيل']])
      ]));
    });
    return box;
  }
  function newItem(sec) {
    var it = { id: ordId(), title: '', cover: '', blocks: [] };
    (sec.defaultBlocks || []).forEach(function (t) { it.blocks.push({ type: t, src: '', text: '' }); });
    return it;
  }
  function sectionTab(sec) {
    sec.items = sec.items || [];
    var box = el('div');
    box.appendChild(el('div', { 'class': 'adm-card' }, [
      el('h2', { text: sec.title }),
      el('p', { 'class': 'adm-hint', text: 'رسالة الترحيب أعلى الصفحة اختيارية، سيبها فاضية لو مش عايزها.' }),
      el('div', { 'class': 'grid2' }, [textField('عنوان الترحيب', sec, 'introTitle'), textField('كلمة قبل اسم العنصر (مثلاً: السؤال)', sec, 'itemLabel', { hint: 'بتتكتب قبل الترتيب: السؤال الأول، السؤال الثاني…' })]),
      textField('نص الترحيب', sec, 'introText', { area: true }),
      checkField('إظهار رسالة "شكراً لكم" في آخر الصفحة', sec, 'showEnding')
    ]));
    if (!sec.items.length) box.appendChild(el('div', { 'class': 'adm-card' }, [el('p', { text: 'مفيش عناصر في القسم ده لسه.' })]));
    sec.items.forEach(function (it, i) { box.appendChild(itemEditor(sec, i)); });
    box.appendChild(el('div', { 'class': 'adm-card' }, [el('button', { 'class': 'abtn primary', text: '+ ' + (sec.addLabel || 'إضافة عنصر'), on: { click: function () {
      var it = newItem(sec); it.title = 'عنوان جديد'; sec.items.push(it); markDirty(); renderPanel();
    } } })]));
    return box;
  }
  function itemEditor(sec, i) {
    var it = sec.items[i];
    it.blocks = it.blocks || [];
    var card = el('div', { 'class': 'item' });
    card.appendChild(el('div', { 'class': 'item-head' }, [
      el('span', { 'class': 'item-num', text: String(i + 1) }),
      textField('العنوان', it, 'title'),
      el('div', { 'class': 'item-tools' }, [
        tool('↑', 'فوق', function () { if (move(sec.items, i, -1)) { markDirty(); renderPanel(); } }),
        tool('↓', 'تحت', function () { if (move(sec.items, i, 1)) { markDirty(); renderPanel(); } }),
        tool('🗑', 'احذف', function () { if (confirm('تحذف "' + (it.title || 'العنصر') + '"؟ (الملفات المرفوعة هتفضل على GitHub)')) { sec.items.splice(i, 1); markDirty(); renderPanel(); } }, 'danger')
      ])
    ]));
    if (sec.layout === 'grid') card.appendChild(el('div', { 'class': 'block' }, [el('div', { 'class': 'block-head' }, [el('b', { text: 'صورة الكارت' })]), mediaField('image', it, 'cover')]));
    it.blocks.forEach(function (b, bi) {
      var label = b.type === 'video' ? 'فيديو' : b.type === 'image' ? 'صورة' : 'كلام';
      var body = b.type === 'text' ? textField('', b, 'text', { area: true }) : mediaField(b.type, b, 'src');
      card.appendChild(el('div', { 'class': 'block' }, [
        el('div', { 'class': 'block-head' }, [el('b', { text: label }),
          tool('↑', 'فوق', function () { if (move(it.blocks, bi, -1)) { markDirty(); renderPanel(); } }),
          tool('↓', 'تحت', function () { if (move(it.blocks, bi, 1)) { markDirty(); renderPanel(); } }),
          tool('✕', 'شيل', function () { it.blocks.splice(bi, 1); markDirty(); renderPanel(); }, 'danger')]),
        body
      ]));
    });
    function add(t) { return el('button', { type: 'button', 'class': 'abtn sm', text: '+ ' + (t === 'video' ? 'فيديو' : t === 'image' ? 'صورة' : 'كلام'), on: { click: function () { it.blocks.push({ type: t, src: '', text: '' }); markDirty(); renderPanel(); } } }); }
    card.appendChild(el('div', { 'class': 'add-row' }, [add('video'), add('image'), add('text')]));
    return card;
  }
  function textsTab() {
    var s = S.data.site;
    return el('div', {}, [
      el('div', { 'class': 'adm-card' }, [el('h2', { text: 'الصفحة الرئيسية' }),
        textField('عنوان الترحيب', s.intro, 'title'), textField('نص الترحيب', s.intro, 'text', { area: true }),
        textField('عنوان كروت الأقسام', s, 'tilesTitle')]),
      el('div', { 'class': 'adm-card' }, [el('h2', { text: 'معلومات حول المنصة' }),
        textField('العنوان', s.about, 'title'), textField('الكلام', s.about, 'text', { area: true })]),
      el('div', { 'class': 'adm-card' }, [el('h2', { text: 'رسالة الختام' }),
        el('div', { 'class': 'grid2' }, [textField('العنوان', s.ending, 'title'), textField('السطر', s.ending, 'line'), textField('التوقيع', s.ending, 'signature'), textField('كلمة الزر', s.ending, 'button')])]),
      el('div', { 'class': 'adm-card' }, [el('h2', { text: 'تواصل معنا' }),
        el('p', { 'class': 'adm-hint', text: 'اللي تسيبه فاضي مش بيظهر في الموقع.' }),
        textField('العنوان', s.contact, 'title'), textField('الكلام', s.contact, 'note', { area: true }),
        el('div', { 'class': 'grid2' }, [
          textField('واتساب (رقم بالصيغة الدولية)', s.contact, 'whatsapp', { ltr: true, ph: '201012345678' }),
          textField('إيميل', s.contact, 'email', { ltr: true }),
          textField('فيسبوك (رابط)', s.contact, 'facebook', { ltr: true, ph: 'https://facebook.com/…' }),
          textField('انستجرام (رابط)', s.contact, 'instagram', { ltr: true, ph: 'https://instagram.com/…' }),
          textField('يوتيوب (رابط)', s.contact, 'youtube', { ltr: true, ph: 'https://youtube.com/…' })])])
    ]);
  }

  /* ---------- حفظ ---------- */
  function validate() {
    for (var i = 0; i < S.data.sections.length; i++) {
      var sec = S.data.sections[i];
      if (!String(sec.title || '').trim()) return 'اسم القسم رقم ' + (i + 1) + ' فاضي.';
      for (var j = 0; j < (sec.items || []).length; j++) if (!String(sec.items[j].title || '').trim()) return 'فيه عنصر من غير عنوان في قسم "' + sec.title + '".';
    }
    return '';
  }
  function save() {
    var bad = validate();
    if (bad) { toast(bad, true); return; }
    var text = 'window.CONTENT = ' + JSON.stringify(S.data, null, 2) + ';\n';
    var b64 = b64enc(text);
    S.busy++; setBusyUi();
    var btn = document.getElementById('saveBtn'); if (btn) btn.textContent = 'جاري الحفظ…';
    function attempt(sha) { return putFile('data/content.js', b64, 'تحديث محتوى المنصة من لوحة التحكم', sha); }
    attempt(S.sha).catch(function (e) {
      if (e.status === 409 || e.status === 422) {
        return gh('/contents/data/content.js?ref=' + encodeURIComponent(S.cfg.branch)).then(function (f) { return attempt(f.sha); }, function () { return attempt(null); });
      }
      throw e;
    }).then(function (r) {
      S.sha = r.content.sha; S.dirty = false;
      if (btn) btn.classList.remove('dirty');
      toast('تم الحفظ ✓ الموقع هيتحدّث خلال دقيقة أو اتنين (وممكن لحد 10 دقايق).');
    }).catch(function (e) { toast('فشل الحفظ: ' + errText(e), true); })
      .then(function () { S.busy--; if (btn) btn.textContent = 'حفظ ونشر'; setBusyUi(); });
  }
  function downloadBackup() {
    var blob = new Blob(['window.CONTENT = ' + JSON.stringify(S.data, null, 2) + ';\n'], { type: 'text/javascript' });
    var a = el('a', { href: URL.createObjectURL(blob), download: 'content-backup-' + new Date().toISOString().slice(0, 10) + '.js' });
    document.body.appendChild(a); a.click(); a.remove();
  }
  function restore(f) {
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var d = parseContent(String(r.result));
        if (!d || !Array.isArray(d.sections) || !d.site) throw new Error('x');
        if (!confirm('هيتبدّل المحتوى الحالي بمحتوى النسخة دي (ولسه مش هيتنشر لحد ما تدوس حفظ ونشر). تكمّل؟')) return;
        S.data = d; markDirty(); S.tab = 'sections'; renderAll();
        toast('تم استرجاع النسخة. راجعها وبعدين دوس حفظ ونشر.');
      } catch (e) { toast('الملف مش نسخة احتياطية صحيحة.', true); }
    };
    r.readAsText(f);
  }

  /* ---------- البداية ---------- */
  var saved = savedCfg();
  if (saved && saved.token && saved.owner && saved.repo) connect(saved, !!localStorage.getItem(LS));
  else renderLogin();
})();
