/* AnArA — Couture Atelier. Поведение страницы (написано с нуля, без библиотек) */
(function () {
  'use strict';
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ---------- Cookie ---------- */
  function initCookie() {
    var box = $('#cookie'); if (!box) return;
    var KEY = 'anara_cookie_ok';
    try { if (localStorage.getItem(KEY) === '1') return; } catch (e) {}
    box.classList.add('is-open');
    $('.cookie__btn', box).addEventListener('click', function () {
      box.classList.remove('is-open');
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
    });
  }

  /* ---------- Меню ≥ 1200: подсветка активного раздела ---------- */
  function initDesktopNav() {
    if (!$('#dnav')) return;
    var links = $$('.dnav__link, .drawer__list a');
    var ids = links.map(function (a) { return a.getAttribute('href').slice(1); })
      .filter(function (v, i, arr) { return v && arr.indexOf(v) === i; });
    var secs = ids.map(function (id) { return document.getElementById(id); }).filter(Boolean);
    if (!secs.length || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        links.forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('href') === '#' + en.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    secs.forEach(function (s) { io.observe(s); });
  }

  /* ---------- Выезжающее меню ---------- */
  function initDrawer() {
    var drawer = $('#drawer'), overlay = $('#drawerOverlay'); if (!drawer) return;
    var burgers = $$('.js-drawer');
    var lastTrigger = null;
    function set(open) {
      drawer.classList.toggle('is-open', open);
      overlay.classList.toggle('is-open', open);
      document.body.classList.toggle('no-scroll', open);
      burgers.forEach(function (b) { b.classList.toggle('is-open', open); b.setAttribute('aria-expanded', open ? 'true' : 'false'); });
      if (open) {
        setTimeout(function () { var first = $('a, button', drawer); if (first) first.focus(); }, 0);
      } else if (lastTrigger) {
        lastTrigger.focus(); lastTrigger = null;
      }
    }
    burgers.forEach(function (b) { b.addEventListener('click', function () { lastTrigger = b; set(!drawer.classList.contains('is-open')); }); });
    overlay.addEventListener('click', function () { set(false); });
    $('.drawer__close', drawer).addEventListener('click', function () { set(false); });
    $$('a', drawer).forEach(function (a) { a.addEventListener('click', function () { set(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
  }

  /* ---------- Галереи: перетаскивание мышью ---------- */
  function initGalleries() {
    $$('.gal__track').forEach(function (tr) {
      var down = false, moved = false, x0 = 0, s0 = 0;
      tr.addEventListener('pointerdown', function (e) {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        down = true; moved = false; x0 = e.clientX; s0 = tr.scrollLeft;
      });
      window.addEventListener('pointermove', function (e) {
        if (!down) return;
        var dx = e.clientX - x0;
        if (!moved && Math.abs(dx) > 5) { moved = true; tr.classList.add('is-drag'); }
        if (moved) tr.scrollLeft = s0 - dx;
      });
      window.addEventListener('pointerup', function () {
        if (!down) return; down = false;
        if (moved) setTimeout(function () { tr.classList.remove('is-drag'); }, 0);
      });
      tr.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') tr.scrollBy({ left: 300, behavior: 'smooth' });
        if (e.key === 'ArrowLeft') tr.scrollBy({ left: -300, behavior: 'smooth' });
      });
    });
  }

  /* ---------- Стрелки галерей ---------- */
  function initGalNav() {
    var icoL = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 4l-8 8 8 8"/></svg>';
    var icoR = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4l8 8-8 8"/></svg>';
    $$('.gal').forEach(function (sec) {
      var tr = $('.gal__track', sec); if (!tr) return;
      var nav = document.createElement('div');
      nav.className = 'gal__nav';
      nav.innerHTML = '<button type="button" class="gal__btn gal__btn_prev" aria-label="Предыдущие фото">' + icoL + '</button>' +
                      '<button type="button" class="gal__btn gal__btn_next" aria-label="Следующие фото">' + icoR + '</button>';
      sec.appendChild(nav);
      var prev = $('.gal__btn_prev', nav), next = $('.gal__btn_next', nav);
      function step() { return Math.max(240, Math.round(tr.clientWidth * 0.7)); }
      function sync() {
        var max = tr.scrollWidth - tr.clientWidth;
        var scrollable = max > 4;
        nav.style.display = scrollable ? '' : 'none';
        if (!scrollable) return;
        prev.disabled = tr.scrollLeft <= 1;
        next.disabled = tr.scrollLeft >= max - 1;
      }
      function go(d) { tr.scrollLeft += d; sync(); }
      prev.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); go(-step()); });
      next.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); go(step()); });
      tr.addEventListener('scroll', sync, { passive: true });
      window.addEventListener('resize', sync);
      sync();
    });
  }

  /* ---------- Лайтбокс ---------- */
  function initLightbox() {
    var tracks = $$('.gal__track, .colg__grid, .ring__stage').filter(function (tr) { return !tr.closest('.colg--fx'); }); if (!tracks.length) return;
    var ico = function (d) { return '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>'; };
    var lb = document.createElement('div');
    lb.className = 'lb'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Просмотр фото');
    lb.innerHTML = '<div class="lb__cap"></div><img class="lb__img" alt="">' +
      '<button type="button" class="lb__btn lb__close" aria-label="Закрыть">' + ico('M5 5l14 14M19 5L5 19') + '</button>' +
      '<button type="button" class="lb__btn lb__prev" aria-label="Предыдущее фото">' + ico('M15 4l-8 8 8 8') + '</button>' +
      '<button type="button" class="lb__btn lb__next" aria-label="Следующее фото">' + ico('M9 4l8 8-8 8') + '</button>' +
      '<div class="lb__count"></div>';
    document.body.appendChild(lb);
    var img = $('.lb__img', lb), cap = $('.lb__cap', lb), cnt = $('.lb__count', lb);
    var list = [], idx = 0, last = null;
    function show(i) {
      idx = (i + list.length) % list.length;
      var el = list[idx], fc = el.parentNode.querySelector('.gal__cap');
      img.classList.add('is-loading');
      img.onload = function () { img.classList.remove('is-loading'); };
      img.src = el.currentSrc || el.src; img.alt = el.alt;
      cap.textContent = fc ? fc.textContent : '';
      cnt.textContent = (idx + 1) + ' / ' + list.length;
    }
    function open(arr, i) { last = document.activeElement; list = arr; show(i); lb.classList.add('is-open'); document.body.classList.add('no-scroll'); $('.lb__close', lb).focus(); }
    function close() { lb.classList.remove('is-open'); document.body.classList.remove('no-scroll'); if (last) last.focus(); }
    tracks.forEach(function (tr) {
      var imgs = $$('.gal__img', tr);
      imgs.forEach(function (im, i) {
        im.tabIndex = 0;
        im.setAttribute('role', 'button');
        im.addEventListener('click', function () { if (!tr.classList.contains('is-drag')) open(imgs, i); });
        im.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); open(imgs, i); }
        });
      });
    });
    $('.lb__close', lb).addEventListener('click', close);
    $('.lb__prev', lb).addEventListener('click', function () { show(idx - 1); });
    $('.lb__next', lb).addEventListener('click', function () { show(idx + 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    document.addEventListener('keydown', function (e) {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
      if (e.key === 'Tab') {
        var f = $$('.lb__btn', lb);
        var first = f[0], lastBtn = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastBtn.focus(); }
        else if (!e.shiftKey && document.activeElement === lastBtn) { e.preventDefault(); first.focus(); }
      }
    });
    var tx = null;
    lb.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', function (e) {
      if (tx === null) return; var dx = e.changedTouches[0].clientX - tx; tx = null;
      if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1));
    });
  }

  /* ---------- Появление элементов (fadein) ---------- */
  function initAppear() {
    var els = $$('[data-anim]');
    if (!('IntersectionObserver' in window)) { els.forEach(function (el) { el.classList.add('is-in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -10% 0px' });
    els.forEach(function (el) { io.observe(el); });
  }


  /* ---------- Лайтбокс галереи коллекций: зум из миниатюры ---------- */
  function initDemoLightbox() {
    var grid = document.querySelector('.colg--fx .colg__grid');
    if (!grid) return;
    var ico = function (d) { return '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>'; };
    var lb = document.createElement('div');
    lb.className = 'lbv';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Просмотр фото');
    lb.innerHTML = '<img class="lbv__img" alt="">' +
      '<div class="lbv__count"></div><div class="lbv__cap"></div>' +
      '<button type="button" class="lbv__btn lbv__close" aria-label="Закрыть">' + ico('M5 5l14 14M19 5L5 19') + '</button>' +
      '<button type="button" class="lbv__btn lbv__prev" aria-label="Предыдущее фото">' + ico('M15 4l-8 8 8 8') + '</button>' +
      '<button type="button" class="lbv__btn lbv__next" aria-label="Следующее фото">' + ico('M9 4l8 8-8 8') + '</button>';
    document.body.appendChild(lb);

    var img = $('.lbv__img', lb), cap = $('.lbv__cap', lb), cnt = $('.lbv__count', lb);
    var list = [], idx = 0, last = null;

    function pad(n) { return ('0' + n).slice(-2); }

    function set(i, instant) {
      idx = (i + list.length) % list.length;
      var el = list[idx], fc = el.parentNode.querySelector('.gal__cap');
      var src = el.currentSrc || el.src;
      var paint = function () {
        img.src = src; img.alt = el.alt;
        cap.textContent = fc ? fc.textContent : '';
        cnt.textContent = pad(idx + 1) + ' / ' + pad(list.length);
        requestAnimationFrame(function () { img.style.opacity = '1'; });
      };
      img.style.opacity = '0';
      if (instant) paint(); else setTimeout(paint, 170);
    }

    function fly(thumb) {
      var r = thumb.getBoundingClientRect();
      var run = function () {
        var b = img.getBoundingClientRect();
        if (!b.width || !b.height) return;
        var sx = r.width / b.width, sy = r.height / b.height;
        var dx = (r.left + r.width / 2) - (b.left + b.width / 2);
        var dy = (r.top + r.height / 2) - (b.top + b.height / 2);
        img.style.transition = 'none';
        img.style.transformOrigin = 'center center';
        img.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
        img.style.opacity = '0.3';
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          img.style.transition = 'transform .6s cubic-bezier(.2,.75,.2,1), opacity .5s ease';
          img.style.transform = 'none';
          img.style.opacity = '1';
        }); });
      };
      if (img.complete && img.naturalWidth) run(); else img.addEventListener('load', run, { once: true });
    }

    function open(arr, i, thumb) {
      last = document.activeElement; list = arr;
      lb.classList.add('is-open');
      document.body.classList.add('no-scroll');
      set(i, true); fly(thumb);
      $('.lbv__close', lb).focus();
    }
    function close() {
      lb.classList.remove('is-open');
      document.body.classList.remove('no-scroll');
      img.style.transform = 'none';
      if (last) last.focus();
    }

    var imgs = $$('.gal__img', grid);
    imgs.forEach(function (im, i) {
      im.tabIndex = 0;
      im.setAttribute('role', 'button');
      im.addEventListener('click', function () { open(imgs, i, im); });
      im.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); open(imgs, i, im); }
      });
    });
    $('.lbv__close', lb).addEventListener('click', close);
    $('.lbv__prev', lb).addEventListener('click', function () { set(idx - 1); });
    $('.lbv__next', lb).addEventListener('click', function () { set(idx + 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    document.addEventListener('keydown', function (e) {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') set(idx - 1);
      if (e.key === 'ArrowRight') set(idx + 1);
    });
  }
  /* ---------- Блик по галерее коллекций: при входе и по наведению ---------- */
  function initGallerySweep() {
    var sec = document.querySelector('.colg--fx');
    if (!sec) return;
    var cards = $$('.colg__card', sec);
    if (!cards.length) return;

    function fire(card) {
      if (card.classList.contains('is-sweep')) return;
      card.classList.add('is-sweep');
      clearTimeout(card._sweepTimer);
      card._sweepTimer = setTimeout(function () { card.classList.remove('is-sweep'); }, 1600);
    }
    cards.forEach(function (card) {
      card.addEventListener('animationend', function (e) {
        if (e.animationName === 'goldSweep') card.classList.remove('is-sweep');
      });
      card.addEventListener('pointerenter', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        fire(card);
      });
    });

    var played = false;
    function playAll() {
      if (played) return;
      played = true;
      cards.forEach(function (card, i) { setTimeout(function () { fire(card); }, 140 * i); });
    }
    function checkPos() {
      var r = sec.getBoundingClientRect();
      if (r.top < window.innerHeight * 0.85 && r.bottom > 0) {
        playAll();
        window.removeEventListener('scroll', checkPos);
      }
    }
    window.addEventListener('scroll', checkPos, { passive: true });
    checkPos();
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) { playAll(); io.disconnect(); } });
      }, { threshold: 0.15 });
      io.observe(sec);
    }
  }


  /* ---------- Summer Dream: круговая карусель ---------- */
  function initRing() {
    var ring = document.querySelector('.gal--ring .ring');
    if (!ring) return;
    var stage = $('.ring__stage', ring);
    if (!stage) return;
    var items = $$('.ring__item', stage);
    if (!items.length) return;
    var n = items.length, step = 360 / n, radius = 600, theta = 0, vel = 0, target = 0, last = 0, raf = null;
    var reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var dragId = null, dragStartX = 0, dragStartTheta = 0, dragPrevTheta = 0, dragPrevT = 0, dragVel = 0, dragMoved = false, suppressClick = false, suppressTimer = null;

    function apply() {
      stage.style.transform = 'translateZ(' + (-radius).toFixed(1) + 'px) rotateY(' + theta.toFixed(3) + 'deg)';
    }
    function layout() {
      var w = items[0].offsetWidth || 270;
      radius = (w * 0.98) / (2 * Math.sin(Math.PI / n));
      for (var i = 0; i < n; i++) {
        items[i].style.transform = 'rotateY(' + (i * step).toFixed(3) + 'deg) translateZ(' + radius.toFixed(1) + 'px)';
      }
      apply();
    }
    function tick(now) {
      if (!last) { last = now; raf = requestAnimationFrame(tick); return; }
      var dt = Math.min(0.05, (now - last) / 1000); last = now;
      vel += (target - vel) * Math.min(1, dt * (target === 0 ? 14 : 6));
      if (Math.abs(vel) > 0.02 || Math.abs(target) > 0.02) {
        theta += vel * dt; apply(); raf = requestAnimationFrame(tick);
      } else { vel = 0; raf = null; }
    }
    function kick() { if (!raf) { last = 0; raf = requestAnimationFrame(tick); } }

    function releaseDrag(e) {
      if (dragId === null || (e && e.pointerId !== dragId)) return;
      var id = dragId;
      dragId = null;
      try { if (ring.hasPointerCapture && ring.hasPointerCapture(id)) ring.releasePointerCapture(id); } catch (err) {}
      if (dragMoved) {
        suppressClick = true;
        stage.classList.add('is-drag');
        clearTimeout(suppressTimer);
        suppressTimer = setTimeout(function () { suppressClick = false; stage.classList.remove('is-drag'); }, 120);
        if (!reduced) {
          target = 0;
          vel = Math.max(-1400, Math.min(1400, dragVel * 3));
          kick();
        }
      }
      dragMoved = false;
      dragVel = 0;
    }
    ring.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' || e.isPrimary === false || (e.button && e.button !== 0)) return;
      dragId = e.pointerId;
      dragStartX = e.clientX;
      dragStartTheta = theta;
      dragPrevTheta = theta;
      dragPrevT = performance.now();
      dragVel = 0;
      dragMoved = false;
      target = 0;
      vel = 0;
      if (raf) { cancelAnimationFrame(raf); raf = null; }
      try { ring.setPointerCapture(e.pointerId); } catch (err) {}
    });
    ring.addEventListener('pointermove', function (e) {
      if (dragId === null || e.pointerId !== dragId) return;
      var dx = e.clientX - dragStartX;
      if (!dragMoved && Math.abs(dx) > 6) { dragMoved = true; stage.classList.add('is-drag'); }
      if (!dragMoved) return;
      theta = dragStartTheta + dx * 0.65;
      var now = performance.now(), dt = (now - dragPrevT) / 1000;
      if (dt > 0) {
        var inst = (theta - dragPrevTheta) / dt;
        dragVel = dragVel * 0.6 + inst * 0.4;
        dragPrevTheta = theta;
        dragPrevT = now;
      }
      apply();
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    ring.addEventListener('pointerup', releaseDrag);
    ring.addEventListener('pointercancel', function (e) {
      if (dragId === null || e.pointerId !== dragId) return;
      dragId = null;
      dragMoved = false;
      dragVel = 0;
      stage.classList.remove('is-drag');
    });
    ring.addEventListener('click', function (e) {
      if (!suppressClick) return;
      e.preventDefault();
      e.stopPropagation();
      suppressClick = false;
      clearTimeout(suppressTimer);
      stage.classList.remove('is-drag');
    }, true);

    ring.addEventListener('pointermove', function (e) {
      if (reduced || (e.pointerType && e.pointerType !== 'mouse')) return;
      var r = ring.getBoundingClientRect();
      var t = ((e.clientX - r.left) / r.width) * 2 - 1;
      t = Math.max(-1, Math.min(1, t));
      var dead = 0.14, edge = 0.72;
      target = Math.abs(t) < dead ? 0 : ((t - (t > 0 ? dead : -dead)) / (1 - dead)) * edge * 120;
      kick();
    }, { passive: true });
    ring.addEventListener('pointerleave', function () { target = 0; kick(); });
    ring.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        theta += (e.key === 'ArrowRight' ? 1 : -1) * step;
        apply();
      }
    });
    window.addEventListener('resize', layout);
    layout();
  }
  document.addEventListener('DOMContentLoaded', function () {
    initCookie(); initDesktopNav(); initDrawer(); initGalleries(); initGalNav(); initLightbox(); initDemoLightbox(); initAppear(); initGallerySweep(); initRing();
    if (window.AnaraI18n) window.AnaraI18n.apply();
  });
})();
