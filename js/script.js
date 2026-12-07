(function () {
  'use strict';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasObserver = 'IntersectionObserver' in window;
  function all(selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); }

  /* ===== القائمة في الموبايل ===== */
  var toggle = document.querySelector('.nav-toggle');
  var menu = document.getElementById('navLinks');
  function setMenu(open) {
    menu.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });

  /* ===== شريط التقدم ===== */
  var bar = document.getElementById('progressBar');
  function onScroll() {
    var max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(window.scrollY / max, 1) : 0) + ')';
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* ===== ظهور الأقسام تدريجياً ===== */
  if (hasObserver) {
    var revealer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          revealer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08 });
    all('.reveal').forEach(function (el) { revealer.observe(el); });
  } else {
    all('.reveal').forEach(function (el) { el.classList.add('visible'); });
  }

  /* ===== الفيديوهات: تحميل عند الاقتراب فقط ===== */
  var videos = all('.video-frame video');
  videos.forEach(function (video) {
    var source = video.querySelector('source');
    var missing = video.parentNode.querySelector('.video-missing');
    function showMissing() { video.hidden = true; missing.hidden = false; }
    source.addEventListener('error', showMissing);
    video.addEventListener('error', showMissing);
    /* تشغيل فيديو واحد فقط في نفس الوقت */
    video.addEventListener('play', function () {
      videos.forEach(function (other) { if (other !== video) other.pause(); });
    });
  });
  function loadVideo(video) {
    if (video.paused && video.readyState === 0) {
      video.preload = 'metadata';
      video.load();
    }
  }
  if (hasObserver) {
    var loader = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          loadVideo(entry.target.querySelector('video'));
          loader.unobserve(entry.target);
        }
      });
    }, { rootMargin: '300px 0px' });
    all('.video-frame').forEach(function (frame) { loader.observe(frame); });
  }

  /* ===== صور الأسئلة: يجرّب أكتر من امتداد، ولو مفيش صورة يظهر مكانها ===== */
  all('.q-image img, .ahad-img img').forEach(function (img) {
    var base = img.getAttribute('src').replace(/\.[^.\/]+$/, '');
    var types = ['jpeg', 'png', 'webp', 'JPG', 'JPEG', 'PNG', 'jpg.jpg', 'jpg.jpeg', 'jpg.png'];
    function tryNext() {
      if (types.length) {
        img.src = base + '.' + types.shift();
      } else {
        img.removeEventListener('error', tryNext);
        img.hidden = true;
        img.parentNode.querySelector('.image-missing').hidden = false;
      }
    }
    img.addEventListener('error', tryNext);
    /* لو الصورة فشلت قبل ما الكود يشتغل */
    if (img.complete && img.naturalWidth === 0) img.src = img.getAttribute('src');
  });

  /* ===== نجوم الختام ===== */
  var ending = document.getElementById('end');
  if (ending && hasObserver && !reduceMotion) {
    var party = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      party.disconnect();
      var shapes = ['★', '✦', '✧', '❤'];
      var colors = ['#e9c46a', '#fbe8ab', '#a9d6f5', '#fdf6e3'];
      for (var i = 0; i < 45; i++) {
        var s = document.createElement('span');
        s.className = 'confetti';
        s.setAttribute('aria-hidden', 'true');
        s.textContent = shapes[i % shapes.length];
        s.style.left = Math.random() * 96 + 'vw';
        s.style.color = colors[i % colors.length];
        s.style.fontSize = 12 + Math.random() * 18 + 'px';
        s.style.animationDuration = 2.5 + Math.random() * 2.5 + 's';
        s.style.animationDelay = Math.random() * 1.2 + 's';
        s.addEventListener('animationend', function (e) { e.target.remove(); });
        document.body.appendChild(s);
      }
    }, { threshold: 0.4 });
    party.observe(ending);
  }

  /* ===== النجوم العائمة ===== */
  var canvas = document.getElementById('stars');
  var ctx = canvas.getContext('2d');
  var stars = [], width = 0, height = 0;
  function setup() {
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    stars = [];
    var count = Math.min(130, Math.round(width * height / 9000));
    for (var i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * width, y: Math.random() * height,
        r: Math.random() * 1.6 + 0.4, speed: Math.random() * 0.15 + 0.03,
        phase: Math.random() * Math.PI * 2, gold: Math.random() < 0.3
      });
    }
  }
  function draw(time) {
    ctx.clearRect(0, 0, width, height);
    stars.forEach(function (s) {
      if (!reduceMotion) {
        s.y -= s.speed;
        if (s.y < -3) s.y = height + 3;
      }
      ctx.globalAlpha = 0.35 + 0.5 * Math.abs(Math.sin(time / 1400 + s.phase));
      ctx.fillStyle = s.gold ? '#fbe8ab' : '#dcefff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    if (!reduceMotion) requestAnimationFrame(draw);
  }
  var lastWidth = window.innerWidth;
  window.addEventListener('resize', function () {
    /* تجاهل تغير الارتفاع الناتج عن شريط المتصفح في الموبايل */
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    setup();
    if (reduceMotion) draw(0);
  });
  setup();
  requestAnimationFrame(draw);
})();
