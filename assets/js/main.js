/* Adrián Bricio portfolio: vanilla JS, no dependencies.
   Every module runs inside its own guard, so a failure in one part never stops the rest of the page.
   Everything degrades to plain HTML, images and the browser's native video controls. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var conn = navigator.connection || {};
  var saveData = !!conn.saveData || /(^|-)2g$/.test(conn.effectiveType || '');
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };
  function safe(name, fn) { try { fn(); } catch (err) { if (window.console) console.error('[portfolio] ' + name + ' failed', err); } }
  function parseJSON(str, fallback, what) {
    if (!str) return fallback;
    try { return JSON.parse(str); } catch (err) { if (window.console) console.warn('[portfolio] invalid JSON in ' + what, err); return fallback; }
  }

  /* ---------- scroll lock and inert background (counted, so one feature never releases another's lock) ---------- */
  var locks = {}, inerts = {};
  function lockScroll(key) { locks[key] = true; root.classList.add('scroll-locked'); }
  function unlockScroll(key) { delete locks[key]; if (!Object.keys(locks).length) root.classList.remove('scroll-locked'); }
  function setInert(key, els) {
    if (els) inerts[key] = els; else delete inerts[key];
    if (!('inert' in doc.documentElement)) return;
    $$('header.nav, main, footer, .skip').forEach(function (n) { n.inert = false; });
    Object.keys(inerts).forEach(function (k) { inerts[k].forEach(function (n) { if (n) n.inert = true; }); });
  }
  /* a page restored from the back/forward cache must never come back locked */
  window.addEventListener('pageshow', function (e) { if (e.persisted && !menuOpen && !lbOpen) { locks = {}; root.classList.remove('scroll-locked'); setInert('menu', null); setInert('lightbox', null); } });

  /* ---------- mobile menu ---------- */
  var nav = $('.nav'), toggle = $('.menu-toggle'), menuOpen = false, lbOpen = false;
  safe('menu', function () {
    if (!toggle) return;
    var menu = $('.menu'), mq = window.matchMedia('(max-width: 760px)');
    function focusables() { return $$('.brand, .menu a, .menu-toggle', nav).filter(function (n) { return n.offsetParent !== null || n === toggle; }); }
    function setMenu(open, restoreFocus) {
      if (open === menuOpen) return;
      menuOpen = open;
      root.classList.toggle('menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (open) {
        lockScroll('menu'); setInert('menu', [$('main'), $('footer'), $('.skip')]);
        var first = $('a', menu); if (first) first.focus({ preventScroll: true });
      } else {
        unlockScroll('menu'); setInert('menu', null);
        if (restoreFocus !== false) toggle.focus({ preventScroll: true });
      }
    }
    toggle.addEventListener('click', function () { setMenu(!menuOpen); });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false, false); }); });
    doc.addEventListener('keydown', function (e) {
      if (!menuOpen) return;
      if (e.key === 'Escape') { e.preventDefault(); setMenu(false); return; }
      if (e.key !== 'Tab') return;
      var f = focusables(); if (!f.length) return;
      var i = f.indexOf(doc.activeElement);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
    });
    /* the overlay only exists on narrow screens: closing it when the window grows prevents a stuck lock */
    var onMq = function (e) { if (!e.matches) setMenu(false, false); };
    if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
    window.addEventListener('resize', function () { if (menuOpen && !mq.matches) setMenu(false, false); });   /* safety net next to the media-query listener */
  });

  /* ---------- nav behaviour ---------- */
  safe('nav', function () {
    if (!nav) return;
    var lastY = 0, ticking = false;
    function onScroll() {
      var y = window.scrollY;
      nav.classList.toggle('solid', y > 40);
      nav.classList.toggle('hide', y > 320 && y > lastY + 6 && !menuOpen && !nav.contains(doc.activeElement));
      if (y < lastY - 6 || y < 320) nav.classList.remove('hide');
      lastY = y; ticking = false;
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    onScroll();
    nav.addEventListener('focusin', function () { nav.classList.remove('hide'); });
    $$('.pager a, .row').forEach(function (a) { a.addEventListener('focus', function () { nav.classList.remove('hide'); }); });
  });

  /* current section highlight (home) */
  safe('sections', function () {
    var links = $$('.menu a[href*="#"]');
    if (!links.length || !('IntersectionObserver' in window)) return;
    var map = {};
    links.forEach(function (a) { var id = a.getAttribute('href').split('#')[1]; if (id && doc.getElementById(id)) map[id] = a; });
    var so = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { links.forEach(function (l) { l.removeAttribute('aria-current'); }); map[e.target.id].setAttribute('aria-current', 'true'); } });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { so.observe(doc.getElementById(id)); });
  });

  /* ---------- reveal on scroll ---------- */
  safe('reveal', function () {
    var rv = $$('[data-reveal]');
    if ('IntersectionObserver' in window && !reduce) {
      var ro = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
      rv.forEach(function (el) { ro.observe(el); });
    } else rv.forEach(function (el) { el.classList.add('in'); });
  });

  /* ---------- hero loop: starts after load, never blocks the first paint ---------- */
  safe('hero', function () {
    var hv = $('.hero-media video');
    if (!hv || reduce || saveData) return;
    var start = function () {
      hv.preload = 'auto';
      hv.addEventListener('error', function () { hv.removeAttribute('src'); hv.load(); hv.classList.remove('on'); });
      hv.addEventListener('canplay', function () { hv.classList.add('on'); hv.play().catch(function () {}); }, { once: true });
      hv.src = (window.innerWidth < 900 && hv.getAttribute('data-src-sm')) || hv.getAttribute('data-src');   /* phones get the lighter copy */
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) { es.forEach(function (e) { if (!hv.classList.contains('on')) return; if (e.isIntersecting) hv.play().catch(function () {}); else hv.pause(); }); }).observe(hv);
      }
      doc.addEventListener('visibilitychange', function () { if (doc.hidden) hv.pause(); else if (hv.classList.contains('on')) hv.play().catch(function () {}); });
    };
    if (doc.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
  });

  /* ---------- work list: floating preview that follows the cursor (fine pointers only) ---------- */
  var list = $('.work-list'), peek = $('.peek');
  safe('peek', function () {
    if (!list || !peek || !window.matchMedia('(hover: hover) and (pointer: fine) and (min-width: 901px)').matches) return;
    var imgs = {}, tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, active = null, loaded = false;
    function loadAll() {
      if (loaded) return; loaded = true;
      $$('.row', list).forEach(function (row) {
        var im = new Image(); im.alt = ''; im.decoding = 'async'; im.src = row.getAttribute('data-peek');
        peek.appendChild(im); imgs[row.getAttribute('data-slug')] = im;
      });
    }
    function loop() {
      cx += (tx - cx) * 0.16; cy += (ty - cy) * 0.16;
      var x = Math.min(cx, window.innerWidth - peek.offsetWidth - 16);
      peek.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0)';
      raf = (Math.abs(tx - cx) > 0.4 || Math.abs(ty - cy) > 0.4) ? requestAnimationFrame(loop) : 0;
    }
    function hide() { peek.classList.remove('on'); }
    list.addEventListener('pointerenter', loadAll);
    $$('.row', list).forEach(function (row) {
      row.addEventListener('pointerenter', function (e) {
        loadAll(); if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        if (active) active.classList.remove('on');
        active = imgs[row.getAttribute('data-slug')]; if (active) active.classList.add('on'); peek.classList.add('on');
        if (!raf) raf = requestAnimationFrame(loop);
      });
    });
    list.addEventListener('pointermove', function (e) { tx = e.clientX + 28; ty = e.clientY - peek.offsetHeight / 2; if (active) peek.classList.add('on'); if (!raf) raf = requestAnimationFrame(loop); }, { passive: true });
    list.addEventListener('pointerleave', function () { hide(); if (active) { active.classList.remove('on'); active = null; } });
    /* scrolling moves rows under a still cursor: hide the preview until the pointer moves again */
    window.addEventListener('scroll', hide, { passive: true });
  });

  /* ---------- page transitions ---------- */
  var vtOK = 'onpagereveal' in window;
  safe('transitions', function () {
    /* The arrival side ('pagereveal') is handled by a tiny inline script in the page head so it is never missed. */
    if (reduce) return;
    if (vtOK) {
      /* leaving the home page: name the image the visitor clicked so it can morph into the project header */
      if (list) $$('.row', list).forEach(function (row) {
        row.addEventListener('click', function () {
          try { sessionStorage.setItem('vt-slug', row.getAttribute('data-slug')); } catch (x) {}
          var t = $('.thumb', row), el = t && t.offsetParent !== null ? t : (peek && peek.classList.contains('on') ? peek : null);
          if (el) el.style.viewTransitionName = 'project-hero';
        });
      });
      window.addEventListener('pageshow', function (e) { if (e.persisted) $$('.thumb, .peek').forEach(function (n) { n.style.viewTransitionName = ''; }); });
    } else {
      /* fallback for browsers without cross-document View Transitions: a short fade out, then the new page fades in (CSS) */
      root.classList.add('no-vt');
      doc.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href]');
        if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        if (a.target && a.target !== '_self' || a.hasAttribute('download') || a.origin !== location.origin) return;
        if (a.pathname === location.pathname && a.search === location.search) return;   /* same page or hash jump */
        e.preventDefault(); root.classList.add('leaving');
        setTimeout(function () { location.href = a.href; }, 240);
      });
      window.addEventListener('pageshow', function () { root.classList.remove('leaving'); });
    }
  });

  /* ---------- video player ---------- */
  var ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4.2v16H6zM13.8 4H18v16h-4.2z"/></svg>',
    mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.6l4.9 4.2V5.3L7.6 9.5zM15.5 9.2l1.4-1.4 2.1 2.1 2.1-2.1 1.4 1.4-2.1 2.1 2.1 2.1-1.4 1.4-2.1-2.1-2.1 2.1-1.4-1.4 2.1-2.1z"/></svg>',
    vol: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.6l4.9 4.2V5.3L7.6 9.5zM15 8.2a5 5 0 0 1 0 7.6l-1.2-1.4a3.2 3.2 0 0 0 0-4.8zM17.6 5.6a8.6 8.6 0 0 1 0 12.8l-1.3-1.4a6.7 6.7 0 0 0 0-10z"/></svg>',
    fs: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z"/></svg>',
    fsx: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h2v6H4V8h4zM14 4h2v4h4v2h-6zM4 14h6v6H8v-4H4zM14 14h6v2h-4v4h-2z"/></svg>',
    step: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5v15l9-7.5zM16 4h3v16h-3z"/></svg>'
  };
  var players = [], playerSeq = 0;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isSources(o) { return o && typeof o === 'object' && typeof o.hd === 'string'; }

  function initPlayer(el) {
    var v = $('video', el);
    if (!v) return;
    /* download deterrents: casual saving only, they cannot stop a determined person */
    v.setAttribute('controlsList', 'nodownload noremoteplayback'); v.disablePictureInPicture = true; v.setAttribute('disableRemotePlayback', ''); v.draggable = false;
    var nativeSrc = v.getAttribute('src') || '';
    var broken = false;
    /* if anything in the custom player throws, fall back to the browser's own controls */
    function degrade(err) {
      if (broken) return; broken = true;
      if (window.console) console.error('[portfolio] custom player disabled', err);
      var ui = $('.ui', el); if (ui && ui.parentNode) ui.parentNode.removeChild(ui);
      players = players.filter(function (p) { return p.el !== el; });
      el.removeAttribute('tabindex'); el.removeAttribute('role');
      v.controls = true; v.removeAttribute('data-custom');
      if (nativeSrc && !v.getAttribute('src')) v.setAttribute('src', nativeSrc);
    }
    function guard(fn) { return function () { if (broken) return; try { return fn.apply(this, arguments); } catch (err) { degrade(err); } }; }
    try { buildPlayer(); } catch (err) { degrade(err); }

    function buildPlayer() {
      var fps = +el.getAttribute('data-fps') || 24;
      var raw = parseJSON(el.getAttribute('data-sources'), null, 'data-sources');
      var src = isSources(raw) ? raw : null;
      var hasQ = !!(src && typeof src.sd === 'string');
      var tools = (el.getAttribute('data-tools') || '').split(',');
      var chapters = parseJSON(el.getAttribute('data-chapters'), [], 'data-chapters');
      chapters = (Array.isArray(chapters) ? chapters : []).filter(function (c) { return c && isFinite(c.t) && typeof c.label === 'string'; }).sort(function (a, b) { return a.t - b.t; });
      var audio = el.getAttribute('data-audio') === '1';
      var label = el.getAttribute('data-label') || 'video';
      var quality = hasQ && (window.innerWidth < 900 || saveData) ? 'sd' : 'hd';
      var urlFor = function (qq) { return src ? (src[qq] || src.hd) : (el.getAttribute('data-src') || nativeSrc); };
      if (!urlFor(quality)) throw new Error('no video source');
      if (!v.id) v.id = 'pv' + (++playerSeq);

      v.removeAttribute('src'); v.removeAttribute('controls'); v.controls = false; v.setAttribute('data-custom', '');
      v.muted = !audio; v.setAttribute('playsinline', ''); v.loop = false;
      el.setAttribute('tabindex', '0'); el.setAttribute('role', 'group'); el.setAttribute('aria-label', label + ' player');

      var has = function (t) { return tools.indexOf(t) > -1; };
      var ui = doc.createElement('div'); ui.className = 'ui';
      ui.innerHTML =
        '<button class="big" type="button" aria-label="Play ' + label + '" aria-controls="' + v.id + '"><i>' + ICON.play + '</i></button>' +
        '<span class="badge" aria-hidden="true">' + (el.getAttribute('data-badge') || '') + '</span><span class="toast" role="status" aria-live="polite"></span>' +
        '<div class="err" role="alert" hidden><p></p><div><button class="retry" type="button">Try again</button></div></div>' +
        '<div class="bar"><div class="track" role="slider" tabindex="0" aria-label="Seek" aria-controls="' + v.id + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="buf"></div><div class="fill"></div><div class="knob"></div></div>' +
        '<div class="ctl"><button class="pp" type="button" aria-label="Play" aria-controls="' + v.id + '">' + ICON.play + '</button>' +
        (has('step') ? '<button class="stp" type="button" aria-label="Next frame" aria-controls="' + v.id + '" title="Next frame (.)">' + ICON.step + '</button>' : '') +
        '<span class="tc" title="minutes : seconds : frames"><span class="cur">00:00:00</span> <b>/ <span class="dur">00:00:00</span></b></span><span class="sp"></span>' +
        (has('speed') ? '<button class="txt spd" type="button" aria-label="Playback speed 1×" title="Speed (S)">1×</button>' : '') +
        (has('loop') ? '<button class="txt lp" type="button" aria-pressed="false" aria-label="Loop" title="Loop (L)">LOOP</button>' : '') +
        (has('quality') && hasQ ? '<button class="txt q" type="button" title="Quality"></button>' : '') +
        (audio ? '<button class="mt" type="button" aria-label="Mute" aria-pressed="false" title="Mute (M)">' + ICON.vol + '</button><input class="vol" type="range" min="0" max="1" step="0.05" value="1" aria-label="Volume" aria-controls="' + v.id + '" title="Volume (up and down arrows)">' : '') +
        '<button class="fsb" type="button" aria-label="Fullscreen" title="Fullscreen (F)">' + ICON.fs + '</button></div></div>';
      el.appendChild(ui);

      var big = $('.big', el), pp = $('.pp', el), track = $('.track', el), fill = $('.fill', el), buf = $('.buf', el), knob = $('.knob', el);
      var cur = $('.cur', el), dur = $('.dur', el), toast = $('.toast', el), fsb = $('.fsb', el), errBox = $('.err', el), errMsg = $('.err p', el);
      var q = $('.q', el), spd = $('.spd', el), lp = $('.lp', el), stp = $('.stp', el), mt = $('.mt', el);
      var started = false, idleT = 0, toastT = 0, dragging = false, switching = false, pendingSeek = null, pendingFrac = null, rafId = 0, chBtns = [];
      function qLabel() { if (q) { q.textContent = quality === 'hd' ? 'HD' : 'SD'; q.setAttribute('aria-label', 'Video quality: ' + (quality === 'hd' ? '1080p' : '720p') + '. Switch to ' + (quality === 'hd' ? '720p' : '1080p')); } }
      qLabel();

      function tc(t) { t = Math.max(0, t || 0); var s = Math.floor(t); var f = Math.min(fps - 1, Math.floor((t - s) * fps + 1e-6)); return pad(Math.floor(s / 60)) + ':' + pad(s % 60) + ':' + pad(f); }
      function say(msg) { toast.textContent = msg; toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { toast.classList.remove('on'); }, 1400); }
      function showError(msg) { errMsg.textContent = msg; errBox.hidden = false; el.classList.remove('loading'); el.classList.add('has-error'); }
      function hideError() { errBox.hidden = true; el.classList.remove('has-error'); }
      function load() { if (!v.getAttribute('src')) { hideError(); v.preload = 'auto'; v.src = urlFor(quality); el.classList.add('loading'); } }
      function paint() {
        var d = v.duration || 0, p = d ? Math.min(1, v.currentTime / d) : 0;
        fill.style.width = (p * 100) + '%'; knob.style.left = (p * 100) + '%';
        cur.textContent = tc(v.currentTime); track.setAttribute('aria-valuenow', Math.round(p * 100));
        track.setAttribute('aria-valuetext', tc(v.currentTime) + ' of ' + tc(d));
        if (d && v.buffered && v.buffered.length) buf.style.width = (v.buffered.end(v.buffered.length - 1) / d * 100) + '%';
        if (chapters.length) markChapter();
      }
      function markChapter() {
        var i = 0; for (var k = 0; k < chapters.length; k++) if (v.currentTime >= chapters[k].t - 0.05) i = k;
        chBtns.forEach(function (b, k) { b.classList.toggle('on', k === i); if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      }
      function tick() { paint(); rafId = (!v.paused && !v.ended) ? requestAnimationFrame(tick) : 0; }
      function play() {
        load(); started = true; el.classList.add('played');
        players.forEach(function (p) { if (p.el !== el) p.pause(); });
        var pr = v.play(); if (pr && pr.catch) pr.catch(function () { /* interrupted by a new load or a pause: not an error */ });
      }
      function pause() { v.pause(); }
      function togglePlay() { if (v.paused || v.ended) { if (v.ended) v.currentTime = 0; play(); } else pause(); }
      function seek(t) {
        load();
        if (!isFinite(v.duration) || !v.duration) { pendingSeek = Math.max(0, t); return; }
        v.currentTime = Math.max(0, Math.min(v.duration, t)); paint();
      }
      function seekFraction(p) {
        load();
        if (!isFinite(v.duration) || !v.duration) { pendingSeek = null; pendingFrac = p; return; }
        seek(p * v.duration);
      }
      function wake() { el.classList.remove('idle'); clearTimeout(idleT); if (!v.paused) idleT = setTimeout(function () { el.classList.add('idle'); }, 2600); }

      /* ----- media events ----- */
      big.addEventListener('click', guard(function () { play(); wake(); }));
      pp.addEventListener('click', guard(togglePlay));
      v.addEventListener('click', guard(function () { if (started) { togglePlay(); wake(); } }));
      v.addEventListener('dblclick', guard(function () { fsb.click(); }));
      v.addEventListener('play', guard(function () { el.classList.add('playing'); pp.innerHTML = ICON.pause; pp.setAttribute('aria-label', 'Pause'); if (!rafId) rafId = requestAnimationFrame(tick); wake(); }));
      v.addEventListener('pause', guard(function () { el.classList.remove('playing', 'idle'); if (!switching) { pp.innerHTML = ICON.play; pp.setAttribute('aria-label', 'Play'); } paint(); }));
      v.addEventListener('ended', guard(function () { el.classList.remove('playing', 'idle'); if (v.loop) return; el.classList.remove('played'); pp.innerHTML = ICON.play; pp.setAttribute('aria-label', 'Play'); }));
      v.addEventListener('loadedmetadata', guard(function () {
        dur.textContent = tc(v.duration); el.classList.remove('loading'); hideError();
        if (pendingFrac !== null) { pendingSeek = pendingFrac * v.duration; pendingFrac = null; }
        if (pendingSeek !== null) { var t = pendingSeek; pendingSeek = null; v.currentTime = Math.min(t, v.duration); }
        paint(); drawMarks();
      }));
      v.addEventListener('canplay', guard(function () { el.classList.remove('loading'); }));
      v.addEventListener('playing', guard(function () { el.classList.remove('loading'); }));
      v.addEventListener('waiting', guard(function () { if (started && !switching) el.classList.add('loading'); }));
      v.addEventListener('progress', guard(paint));
      v.addEventListener('timeupdate', guard(function () { if (!rafId) paint(); }));
      v.addEventListener('seeked', guard(paint));
      v.addEventListener('error', guard(function () {
        if (switching || !v.getAttribute('src')) return;      /* a failed quality switch is handled by switchQuality */
        var code = v.error && v.error.code;
        showError(code === 4 ? 'This video could not be loaded, or its format is not supported by your browser.' : code === 2 ? 'The connection dropped while loading the video.' : 'The video could not be loaded.');
        el.classList.remove('playing');
      }));
      $('.retry', el).addEventListener('click', guard(function () {
        var t = v.currentTime || 0; hideError(); el.classList.add('loading'); pendingSeek = t > 0.1 ? t : null;
        v.src = urlFor(quality); v.load(); if (started) play();
      }));
      el.addEventListener('pointermove', guard(wake)); el.addEventListener('focusin', guard(wake));

      /* ----- seek bar: drag state is always reset (pointerup, pointercancel, lost capture, window blur) ----- */
      function fracFromEvent(e) { var r = track.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1))); }
      function endDrag(e) {
        dragging = false; track.classList.remove('drag');
        if (e && e.pointerId !== undefined) { try { if (track.hasPointerCapture(e.pointerId)) track.releasePointerCapture(e.pointerId); } catch (x) {} }
      }
      track.addEventListener('pointerdown', guard(function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        dragging = true; track.classList.add('drag');
        try { track.setPointerCapture(e.pointerId); } catch (x) {}
        seekFraction(fracFromEvent(e));
      }));
      track.addEventListener('pointermove', guard(function (e) { if (dragging) seekFraction(fracFromEvent(e)); }));
      track.addEventListener('pointerup', guard(endDrag));
      track.addEventListener('pointercancel', guard(endDrag));
      track.addEventListener('lostpointercapture', guard(endDrag));
      window.addEventListener('blur', guard(function () { if (dragging) endDrag(); }));
      track.addEventListener('keydown', guard(function (e) {
        var k = e.key, t = v.currentTime, d = v.duration || 0, to = null;
        if (k === 'ArrowLeft' || k === 'ArrowDown') to = t - 5; else if (k === 'ArrowRight' || k === 'ArrowUp') to = t + 5;
        else if (k === 'PageDown') to = t - d * 0.1; else if (k === 'PageUp') to = t + d * 0.1;
        else if (k === 'Home') to = 0; else if (k === 'End') to = d;
        if (to === null) return;
        e.preventDefault(); e.stopPropagation(); seek(to);
      }));
      function drawMarks() {
        $$('.mk', track).forEach(function (m) { m.parentNode.removeChild(m); });
        if (!v.duration) return;
        chapters.forEach(function (c, i) { if (i === 0) return; var m = doc.createElement('i'); m.className = 'mk'; m.style.left = (c.t / v.duration * 100) + '%'; track.appendChild(m); });
      }

      /* ----- tools ----- */
      var speeds = [1, 0.5, 0.25], si = 0;
      if (spd) spd.addEventListener('click', guard(function () { si = (si + 1) % speeds.length; v.playbackRate = speeds[si]; spd.textContent = speeds[si] + '×'; spd.setAttribute('aria-label', 'Playback speed ' + speeds[si] + '×'); say(speeds[si] + '× speed'); }));
      if (lp) lp.addEventListener('click', guard(function () { v.loop = !v.loop; lp.setAttribute('aria-pressed', String(v.loop)); say(v.loop ? 'Loop on' : 'Loop off'); }));
      function step(dir) { pause(); load(); if (!v.duration) return; v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + dir / fps)); say('Frame ' + Math.round(v.currentTime * fps)); }
      if (stp) stp.addEventListener('click', guard(function () { step(1); }));
      var vol = $('.vol', el);
      function syncVolume() {
        var level = v.muted ? 0 : v.volume;
        if (mt) { mt.innerHTML = v.muted || v.volume === 0 ? ICON.mute : ICON.vol; mt.setAttribute('aria-label', v.muted ? 'Unmute' : 'Mute'); mt.setAttribute('aria-pressed', String(v.muted)); }
        if (vol) { vol.value = level; vol.style.setProperty('--v', (level * 100) + '%'); vol.setAttribute('aria-valuetext', Math.round(level * 100) + '%'); }
      }
      function setVolume(x) { v.volume = Math.max(0, Math.min(1, x)); v.muted = v.volume === 0; syncVolume(); say('Volume ' + Math.round(v.volume * 100) + '%'); }
      if (mt) mt.addEventListener('click', guard(function () { if (v.muted && v.volume === 0) v.volume = 0.5; v.muted = !v.muted; syncVolume(); }));
      if (vol) { vol.addEventListener('input', guard(function () { v.volume = +vol.value; v.muted = v.volume === 0; syncVolume(); })); syncVolume(); }
      v.addEventListener('volumechange', guard(syncVolume));

      /* HD/SD switch: same position, same play/pause state, same speed. A failed switch keeps the current quality. */
      function switchQuality() {
        if (!q || switching) return;
        var next = quality === 'hd' ? 'sd' : 'hd', nextUrl = urlFor(next);
        if (!v.getAttribute('src')) { quality = next; qLabel(); say(next === 'hd' ? '1080p' : '720p'); return; }   /* nothing loaded yet */
        var t = v.currentTime, wasPlaying = !v.paused && !v.ended, rate = v.playbackRate, loop = v.loop, prevUrl = v.getAttribute('src'), prevQ = quality;
        switching = true; q.disabled = true; el.classList.add('loading');
        function cleanup() { v.removeEventListener('loadedmetadata', onMeta); v.removeEventListener('error', onErr); }
        function finish(resume) {
          switching = false; q.disabled = false; el.classList.remove('loading'); v.playbackRate = rate; v.loop = loop; paint();
          if (resume) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); } else { pp.innerHTML = ICON.play; pp.setAttribute('aria-label', 'Play'); el.classList.remove('playing'); }
        }
        function restore(url, resumeAt, resume, msg) {
          v.addEventListener('loadedmetadata', function again() {
            v.removeEventListener('loadedmetadata', again);
            v.addEventListener('seeked', function done() { v.removeEventListener('seeked', done); finish(resume); });
            v.currentTime = Math.min(resumeAt, v.duration || resumeAt);
          });
          v.src = url; say(msg);
        }
        function onMeta() {
          cleanup();
          var target = Math.min(t, v.duration || t);
          var onSeeked = function () { v.removeEventListener('seeked', onSeeked); quality = next; qLabel(); say(next === 'hd' ? '1080p' : '720p'); finish(wasPlaying); };
          v.addEventListener('seeked', onSeeked);
          v.currentTime = target;
        }
        function onErr() { cleanup(); switching = true; quality = prevQ; qLabel(); restore(prevUrl, t, wasPlaying, 'Could not switch quality'); }
        v.addEventListener('loadedmetadata', onMeta); v.addEventListener('error', onErr);
        v.src = nextUrl;
      }
      if (q) q.addEventListener('click', guard(switchQuality));

      /* fullscreen (iOS Safari only allows it on the video element) */
      function isFs() { return doc.fullscreenElement === el || doc.webkitFullscreenElement === el; }
      fsb.addEventListener('click', guard(function () {
        if (isFs()) { (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); return; }
        if (el.requestFullscreen) { var r = el.requestFullscreen(); if (r && r.catch) r.catch(function () {}); }
        else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
        else if (v.webkitEnterFullscreen) { load(); v.webkitEnterFullscreen(); }
      }));
      function fsChange() { var f = isFs(); el.classList.toggle('is-fs', f); fsb.innerHTML = f ? ICON.fsx : ICON.fs; fsb.setAttribute('aria-label', f ? 'Exit fullscreen' : 'Fullscreen'); }
      doc.addEventListener('fullscreenchange', guard(fsChange)); doc.addEventListener('webkitfullscreenchange', guard(fsChange));

      /* ----- keyboard: shortcuts work when the player itself or the seek bar has focus; f and m also from the buttons ----- */
      el.addEventListener('keydown', guard(function (e) {
        var onPlayer = e.target === el || e.target === track;
        var k = e.key, used = true;
        if (!onPlayer && k !== 'f' && k !== 'm') return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (k === ' ' || k === 'k') togglePlay();
        else if (k === 'ArrowLeft') seek(v.currentTime - 5);
        else if (k === 'ArrowRight') seek(v.currentTime + 5);
        else if (k === ',') step(-1); else if (k === '.') step(1);
        else if (k === 'f') fsb.click(); else if (k === 'm' && mt) mt.click();
        else if (k === 's' && spd) spd.click(); else if (k === 'l' && lp) lp.click();
        else if (k === 'Home') seek(0);
        else if (audio && e.target === el && k === 'ArrowUp') setVolume((v.muted ? 0 : v.volume) + 0.1);
        else if (audio && e.target === el && k === 'ArrowDown') setVolume((v.muted ? 0 : v.volume) - 0.1);
        else used = false;
        if (used) { e.preventDefault(); wake(); }
      }));

      /* chapter list next to the player */
      var scope = el.closest('[data-chapter-scope]');
      if (scope) {
        chBtns = $$('[data-t]', scope);
        chBtns.forEach(function (b) {
          b.setAttribute('aria-controls', v.id);
          b.addEventListener('click', guard(function () { var t = +b.getAttribute('data-t'); if (isFinite(t)) { seek(t); play(); wake(); } el.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }); }));
        });
        markChapter();
      }
      players.push({ el: el, pause: function () { if (!broken) v.pause(); }, play: play });
      /* pause playback that is scrolled out of view */
      if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting && !isFs() && !v.paused && !switching) pause(); }); }, { threshold: 0.1 }).observe(el);
    }
  }
  /* no context menu or dragging on videos (hides 'Save video as'): deterrent only */
  safe('protect', function () {
    doc.addEventListener('contextmenu', function (e) { if (e.target && e.target.closest && e.target.closest('video, .player')) e.preventDefault(); });
    doc.addEventListener('dragstart', function (e) { if (e.target && e.target.closest && e.target.closest('video, .player')) e.preventDefault(); });
  });
  safe('players', function () { $$('[data-player]').forEach(function (p) { safe('player', function () { initPlayer(p); }); }); });
  window.addEventListener('pagehide', function () { players.forEach(function (p) { p.pause(); }); });

  /* ---------- lightbox ---------- */
  safe('lightbox', function () {
    var shots = $$('[data-full]');
    if (!shots.length) return;
    var lb = doc.createElement('div'); lb.className = 'lb'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Image viewer');
    lb.innerHTML = '<img alt=""><p class="msg" role="status"></p><button class="x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button><button class="pv" type="button" aria-label="Previous image"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l-8 8 8 8"/></svg></button><button class="nx" type="button" aria-label="Next image"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4l8 8-8 8"/></svg></button><p class="cap"></p>';
    doc.body.appendChild(lb);
    var li = $('img', lb), cap = $('.cap', lb), msg = $('.msg', lb), idx = 0, opener = null;
    li.addEventListener('load', function () { lb.classList.remove('broken'); msg.textContent = ''; });
    li.addEventListener('error', function () { lb.classList.add('broken'); msg.textContent = 'This image could not be loaded.'; });
    function show(i) {
      idx = (i + shots.length) % shots.length; var s = shots[idx];
      lb.classList.remove('broken'); msg.textContent = '';
      li.alt = s.getAttribute('data-alt') || ''; li.src = s.getAttribute('data-full'); cap.textContent = s.getAttribute('data-alt') || '';
      var n = new Image(); n.src = shots[(idx + 1) % shots.length].getAttribute('data-full');
    }
    function open(i) {
      if (lbOpen) return;
      lbOpen = true; opener = doc.activeElement; show(i); lb.classList.add('open');
      lockScroll('lightbox'); setInert('lightbox', [$('header.nav'), $('main'), $('footer'), $('.skip')]);
      $('.x', lb).focus();
    }
    function close() {
      if (!lbOpen) return;
      lbOpen = false; lb.classList.remove('open'); unlockScroll('lightbox'); setInert('lightbox', null);
      if (opener && doc.contains(opener) && opener.focus) opener.focus({ preventScroll: true });
    }
    shots.forEach(function (s, i) { s.addEventListener('click', function () { open(i); }); });
    $('.x', lb).addEventListener('click', close); $('.pv', lb).addEventListener('click', function () { show(idx - 1); }); $('.nx', lb).addEventListener('click', function () { show(idx + 1); });
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    doc.addEventListener('keydown', function (e) {
      if (!lbOpen) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowLeft') show(idx - 1); else if (e.key === 'ArrowRight') show(idx + 1);
      else if (e.key === 'Tab') { var f = $$('button', lb), a = doc.activeElement; if (e.shiftKey && a === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
    });
    var sx = 0, sy = 0;
    lb.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    lb.addEventListener('touchend', function (e) { var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(idx + (dx < 0 ? 1 : -1)); });
  });
})();
