/* بيبني الصفحات من data/content.js. الداش بورد (admin.html) هي اللي بتعدّل الملف ده. */
(function () {
  'use strict';
  var C = window.CONTENT;
  var page = document.body.getAttribute('data-page') || 'home';
  var app = document.getElementById('app');
  var CROSS = 'assets/icons/cross.svg';
  var ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
  var AR = '٠١٢٣٤٥٦٧٨٩';

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    for (var k in (attrs || {})) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'text') e.textContent = v;
      else if (k === 'class') e.className = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function arNum(n) { return String(n).replace(/\d/g, function (d) { return AR[d]; }); }
  function mediaPath(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/^https?:\/\//i.test(u)) return u;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u) || u.indexOf('..') > -1) return '';
    return u.replace(/^\/+/, '');
  }
  function linkUrl(key, v) {
    v = String(v || '').trim();
    if (!v) return '';
    if (key === 'whatsapp') { v = v.replace(/\D/g, ''); return v ? 'https://wa.me/' + v : ''; }
    if (key === 'email') return /^[^\s@]+@[^\s@]+$/.test(v) ? 'mailto:' + v : '';
    return /^https?:\/\//i.test(v) ? v : '';
  }
  function paras(text, cls) {
    return String(text || '').split(/\n+/).filter(function (t) { return t.trim(); }).map(function (t) { return el('p', { 'class': cls, text: t }); });
  }
  function withHeart(node, text) {
    var parts = String(text || '').split('❤️');
    node.appendChild(document.createTextNode(parts[0]));
    for (var i = 1; i < parts.length; i++) {
      node.appendChild(el('span', { 'class': 'heart', text: '❤️' }));
      node.appendChild(document.createTextNode(parts[i]));
    }
    return node;
  }
  function divider() {
    return el('div', { 'class': 'divider reveal', 'aria-hidden': 'true' }, [
      el('span'), el('i', { text: '✦' }), el('img', { src: CROSS, alt: '', width: 40, height: 40 }), el('i', { text: '✦' }), el('span')
    ]);
  }
  function missingBox(cls, title, path) {
    var box = el('div', { 'class': cls, hidden: true }, [el('strong', { text: title }), el('span', { dir: 'ltr', text: path })]);
    if (cls === 'video-missing') box.insertBefore(el('img', { src: CROSS, alt: '', width: 40, height: 40 }), box.firstChild);
    return box;
  }
  function videoBlock(src, label) {
    var path = mediaPath(src);
    if (!path) return null;
    var type = /\.webm$/i.test(path) ? 'video/webm' : 'video/mp4';
    return el('div', { 'class': 'video-frame' }, [
      el('video', { controls: true, playsinline: true, preload: 'none', poster: 'assets/images/poster.svg', 'aria-label': label }, [
        el('source', { src: path, type: type }), 'المتصفح لا يدعم تشغيل الفيديو.'
      ]),
      missingBox('video-missing', 'الفيديو لسه مش متاح', path)
    ]);
  }
  function imageBlock(src, label, cls) {
    var path = mediaPath(src);
    if (!path) return null;
    return el('figure', { 'class': cls || 'q-image' }, [
      el('img', { src: path, alt: label, loading: 'lazy' }),
      missingBox('image-missing', 'مكان الصورة', path)
    ]);
  }
  function blockNode(b, label) {
    if (b.type === 'video') return videoBlock(b.src, 'فيديو ' + label);
    if (b.type === 'image') return imageBlock(b.src, 'صورة ' + label);
    if (b.type === 'text') { var p = paras(b.text, 'person-text'); return p.length ? el('div', {}, p) : null; }
    return null;
  }
  function itemCard(sec, item, i) {
    var label = sec.itemLabel ? sec.itemLabel + ' ' + (ORD[i] || arNum(i + 1)) : '';
    var card = el('article', { 'class': 'card glass reveal' }, [
      el('div', { 'class': 'q-number', 'aria-hidden': 'true', text: arNum(i + 1) }),
      label ? el('p', { 'class': 'q-label', text: label }) : null,
      el('h2', { 'class': 'q-title', id: 'title-' + item.id, text: item.title })
    ]);
    var added = 0;
    (item.blocks || []).forEach(function (b) {
      var n = blockNode(b, item.title);
      if (n) { card.appendChild(n); added++; }
    });
    if (!added && sec.layout === 'grid') card.appendChild(el('p', { 'class': 'soon', text: 'المحتوى (فيديوهات وصور) هيتضاف قريباً.' }));
    return el('section', { id: 'item-' + item.id, 'class': 'section question', 'aria-labelledby': 'title-' + item.id }, [card]);
  }
  function pageHead(title, sub) {
    return el('header', { 'class': 'page-head', id: 'top' }, [
      el('div', { 'class': 'page-head-box reveal' }, [el('h1', { text: title }), sub ? el('p', { text: sub }) : null])
    ]);
  }
  function notice(text, extra) {
    return el('section', { 'class': 'section' }, [el('article', { 'class': 'card glass reveal plain' }, [el('p', { 'class': 'about-text', text: text })].concat(extra || []))]);
  }
  function visibleSections() { return C.sections.filter(function (s) { return s.visible !== false; }); }

  /* ===== القائمة ===== */
  function buildNav() {
    var nav = document.getElementById('navLinks');
    var items = [{ key: 'home', href: 'index.html', label: 'الرئيسية' }];
    visibleSections().forEach(function (s) { items.push({ key: s.id, href: s.page, label: s.navLabel || s.title }); });
    items.push({ key: 'contact', href: 'index.html#contact', label: 'تواصل معنا' });
    items.forEach(function (it) { nav.appendChild(el('a', { href: it.href, 'class': it.key === page ? 'active' : null, text: it.label })); });
  }

  /* ===== الرئيسية ===== */
  function buildHome() {
    var s = C.site;
    var intro = el('div', { 'class': 'intro-box glass reveal' }, [
      withHeart(el('h2'), s.intro.title), el('p', { text: s.intro.text })
    ]);
    app.appendChild(el('section', { id: 'platform', 'class': 'section intro' }, [intro]));
    app.appendChild(divider());

    var tiles = el('div', { 'class': 'tiles' });
    visibleSections().forEach(function (sec, i) {
      tiles.appendChild(el('a', { 'class': 'tile glass reveal', href: sec.page }, [
        el('span', { 'class': 'tile-num', 'aria-hidden': 'true', text: arNum(i + 1) }),
        el('h3', { text: sec.title }), el('p', { text: sec.tileDesc || '' }),
        el('span', { 'class': 'tile-go' }, ['يلا بينا ', el('span', { 'aria-hidden': 'true', text: '←' })])
      ]));
    });
    app.appendChild(el('section', { id: 'sections', 'class': 'section' }, [el('h2', { 'class': 'section-title reveal', text: s.tilesTitle }), tiles]));
    app.appendChild(divider());

    var list = el('ul', { 'class': 'about-list' });
    visibleSections().forEach(function (sec) { list.appendChild(el('li', {}, [el('a', { href: sec.page, text: sec.navLabel || sec.title })])); });
    app.appendChild(el('section', { id: 'about', 'class': 'section' }, [
      el('article', { 'class': 'card glass reveal plain' }, [el('h2', { 'class': 'q-title', text: s.about.title })].concat(paras(s.about.text, 'about-text'), [list]))
    ]));

    var cl = el('ul', { 'class': 'contact-list' });
    var icons = { whatsapp: ['💬', 'واتساب'], facebook: ['👍', 'فيسبوك'], instagram: ['📷', 'انستجرام'], youtube: ['▶', 'يوتيوب'], email: ['✉', 'إيميل'] };
    var count = 0;
    Object.keys(icons).forEach(function (k) {
      var url = linkUrl(k, s.contact[k]);
      if (!url) return;
      count++;
      cl.appendChild(el('li', {}, [el('a', { href: url, target: k === 'email' ? null : '_blank', rel: 'noopener' }, [el('span', { 'aria-hidden': 'true', text: icons[k][0] + ' ' }), icons[k][1]])]));
    });
    app.appendChild(el('section', { id: 'contact', 'class': 'section' }, [
      el('article', { 'class': 'card glass reveal plain' }, [el('h2', { 'class': 'q-title', text: s.contact.title })].concat(
        paras(s.contact.note, 'about-text'), [cl], count ? [] : [el('p', { 'class': 'contact-soon', text: 'وسائل التواصل هتتضاف قريباً.' })]))
    ]));
  }

  /* ===== صفحات الأقسام ===== */
  function buildSection(sec) {
    document.title = sec.title + ' | كيهكيات مع مستر بولا';
    if (sec.visible === false) {
      app.appendChild(pageHead(sec.title));
      app.appendChild(notice('القسم ده مش متاح دلوقتي.', [el('a', { 'class': 'btn small', href: 'index.html', text: 'الرئيسية' })]));
      return;
    }
    app.appendChild(pageHead(sec.title, sec.subtitle));
    if (sec.introText || sec.introTitle) {
      app.appendChild(el('section', { id: 'intro', 'class': 'section intro' }, [
        el('div', { 'class': 'intro-box glass reveal' }, [withHeart(el('h2'), sec.introTitle || ''), el('p', { text: sec.introText || '' })])
      ]));
      app.appendChild(divider());
    }
    var items = sec.items || [];
    if (!items.length) {
      app.appendChild(notice('المحتوى هيتضاف قريباً.'));
    } else if (sec.layout === 'grid') {
      var grid = el('div', { 'class': 'ahad-grid' });
      items.forEach(function (it) {
        var fig = imageBlock(it.cover, it.title, 'ahad-img') || el('figure', { 'class': 'ahad-img' });
        grid.appendChild(el('a', { 'class': 'ahad-card glass reveal', href: '#item-' + it.id }, [fig, el('h3', { text: it.title }),
          el('span', { 'class': 'tile-go' }, ['يلا نشوف ', el('span', { 'aria-hidden': 'true', text: '↓' })])]));
      });
      app.appendChild(el('section', { 'class': 'section' }, [grid]));
      app.appendChild(divider());
    }
    items.forEach(function (it, i) { app.appendChild(itemCard(sec, it, i)); app.appendChild(divider()); });
    if (sec.showEnding) {
      var e = C.site.ending;
      app.appendChild(el('section', { id: 'end', 'class': 'section ending' }, [
        el('div', { 'class': 'end-box glass reveal' }, [
          el('div', { 'class': 'end-stars', 'aria-hidden': 'true' }, [el('i', { text: '★' }), el('i', { text: '✦' }), el('i', { text: '★' })]),
          withHeart(el('h2'), e.title), el('p', { text: e.line }), el('p', { 'class': 'signature', text: e.signature }),
          el('a', { 'class': 'btn ghost', href: '#top' }, [e.button + ' ', el('span', { 'aria-hidden': 'true', text: '↑' })])
        ])
      ]));
    } else {
      app.appendChild(el('div', { 'class': 'back-wrap' }, [el('a', { 'class': 'btn small', href: 'index.html#sections' }, ['نرجع للأقسام ', el('span', { 'aria-hidden': 'true', text: '↑' })])]));
    }
  }

  if (!C || !C.sections) {
    app.appendChild(notice('تعذّر تحميل محتوى الموقع (data/content.js).'));
    return;
  }
  buildNav();
  if (page === 'home') { buildHome(); }
  else {
    var sec = C.sections.filter(function (s) { return s.id === page; })[0];
    if (sec) buildSection(sec); else app.appendChild(notice('الصفحة دي مش موجودة.'));
  }
})();
