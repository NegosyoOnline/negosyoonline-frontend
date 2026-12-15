/* The member dashboard bar's script (this storefront's own file; the policy allows no inline script). It is loaded in the head so the
   saved theme is set before the page paints, then it runs the two dropdowns, the Light/Dark switch and the notification bell.
   Theme: localStorage "no-member-theme" = "dark" | "light"; a browser that blocks storage keeps the light theme for the page.
   Bell: /dashboard/notifications/ (list and count), .../read/ (one) and .../read-all/ (all), same origin, no token in the page. */
(function () {
  var KEY = "no-member-theme";
  var root = document.documentElement;
  function saved() { try { return window.localStorage.getItem(KEY); } catch (e) { return null; } }
  function save(v) { try { window.localStorage.setItem(KEY, v); } catch (e) { /* storage blocked: the choice lasts for this page */ } }
  function apply(v) { if (v === "dark") { root.setAttribute("data-theme", "dark"); } else { root.removeAttribute("data-theme"); } }
  apply(saved());

  function ready(fn) { if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", fn); } else { fn(); } }

  /* The "Earn with Santé" menu: the button opens the list; Esc closes it and returns focus to the button; a click elsewhere closes it. */
  ready(function () {
    var earn = document.querySelector("[data-pdn-earn]");
    if (!earn) { return; }
    var btn = earn.querySelector("[data-pdn-earn-btn]"), pop = earn.querySelector("[data-pdn-earn-pop]");
    function set(open) { pop.hidden = !open; btn.setAttribute("aria-expanded", open ? "true" : "false"); }
    btn.addEventListener("click", function () { set(pop.hidden); });
    document.addEventListener("click", function (e) { if (!pop.hidden && !earn.contains(e.target)) { set(false); } }, true);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !pop.hidden) { set(false); btn.focus(); }
    });
    earn.addEventListener("focusout", function (e) { if (!pop.hidden && e.relatedTarget && !earn.contains(e.relatedTarget)) { set(false); } });
  });


  /* The More sheet of the bottom navigation (phones and tablets): the More button opens it; Esc, the close button and a tap on the backdrop close it
     and return focus to the button; Tab stays inside it while it is open; the page behind does not scroll. */
  ready(function () {
    var sheet = document.querySelector("[data-mbn-sheet]"), btn = document.querySelector("[data-mbn-more]");
    if (!sheet || !btn) { return; }
    var root2 = document.documentElement;
    function focusables() { return Array.prototype.slice.call(sheet.querySelectorAll("a[href], button:not([disabled])")); }
    function set(open) {
      sheet.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) { root2.classList.add("mbn-lock"); var f = focusables(); if (f.length) { f[0].focus(); } }
      else { root2.classList.remove("mbn-lock"); }
    }
    btn.addEventListener("click", function () { set(sheet.hidden); });
    sheet.addEventListener("click", function (e) { if (e.target.closest && e.target.closest("[data-mbn-close]")) { set(false); btn.focus(); } });
    document.addEventListener("keydown", function (e) {
      if (sheet.hidden) { return; }
      if (e.key === "Escape") { set(false); btn.focus(); return; }
      if (e.key === "Tab") {
        var f = focusables(); if (!f.length) { return; }
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    window.addEventListener("resize", function () { if (!sheet.hidden && window.innerWidth > 1024) { set(false); } });
  });

  ready(function () {
    var user = document.querySelector("[data-pdn-user]");
    var bell = document.querySelector("[data-pdn-bell]");
    /* An affiliate's bar has no bell: the name menu (theme switch, Logout) must still open, so only the user is required. */
    if (!user) { return; }
    var userBtn = user.querySelector("[data-pdn-user-btn]"), userPop = user.querySelector("[data-pdn-user-pop]");
    var bellBtn = bell ? bell.querySelector("[data-pdn-bell-btn]") : null, bellPop = bell ? bell.querySelector("[data-pdn-bell-pop]") : null;

    function setOpen(btn, pop, open) { pop.hidden = !open; btn.setAttribute("aria-expanded", open ? "true" : "false"); }
    function closeAll() { setOpen(userBtn, userPop, false); if (bell) { setOpen(bellBtn, bellPop, false); } }
    userBtn.addEventListener("click", function (e) { e.stopPropagation(); var o = userPop.hidden; closeAll(); setOpen(userBtn, userPop, o); });
    document.addEventListener("click", function (e) { if (!user.contains(e.target) && !(bell && bell.contains(e.target))) { closeAll(); } });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && (!userPop.hidden || (bell && !bellPop.hidden))) { var btn = userPop.hidden ? bellBtn : userBtn; closeAll(); btn.focus(); }
    });

    var seg = user.querySelector("[data-pdn-theme]");
    if (seg) {
      seg.addEventListener("click", function () {
        var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
        apply(next); save(next);
      });
    }

    function initBell() {
      bellBtn.addEventListener("click", function (e) { e.stopPropagation(); var o = bellPop.hidden; closeAll(); setOpen(bellBtn, bellPop, o); if (o) { load(); } });
      var badge = bell.querySelector("[data-pdn-badge]"), list = bell.querySelector("[data-pdn-bell-list]");
      var empty = bell.querySelector("[data-pdn-bell-empty]"), readAll = bell.querySelector("[data-pdn-readall]");

      function count(n) {
        n = Number(n) || 0;
        badge.hidden = n < 1;
        badge.textContent = n > 99 ? "99+" : String(n);
        bellBtn.setAttribute("aria-label", n > 0 ? "Notifications, " + n + " unread" : "Notifications");
      }
      function post(url, body) {
        return window.fetch(url, {
          method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(body || {})
        }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
      }
      function target(url) { return typeof url === "string" && /^\/(?![\/\\])/.test(url) ? url : ""; }
      function when(iso) {
        var d = new Date(iso);
        return isNaN(d.getTime()) ? "" : d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      }
      function draw(items) {
        list.textContent = "";
        items.forEach(function (n) {
          var li = document.createElement("li"), b = document.createElement("button");
          b.type = "button";
          b.className = "pdn-bell-item" + (n.read_at ? "" : " is-unread");
          b.appendChild(document.createTextNode(n.title));
          var small = document.createElement("small");
          small.textContent = when(n.created_at);
          b.appendChild(small);
          b.addEventListener("click", function () {
            var go = target(n.url);
            var done = function (r) { if (r) { count(r.unread_count); } if (go) { window.location.assign(go); } };
            if (n.read_at) { done(null); } else { post("/dashboard/notifications/read/", { id: n.id }).then(done); }
          });
          li.appendChild(b);
          list.appendChild(li);
        });
        empty.hidden = items.length > 0;
        readAll.hidden = items.length === 0;
      }
      function load() {
        window.fetch("/dashboard/notifications/", { credentials: "same-origin", headers: { Accept: "application/json" } })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) { if (d && Array.isArray(d.notifications)) { draw(d.notifications); count(d.unread_count); } })
          .catch(function () { /* the bell stays as it was */ });
      }
      readAll.addEventListener("click", function () {
        post("/dashboard/notifications/read-all/").then(function (r) { if (r) { count(r.unread_count); load(); } });
      });
      load();
    }
    if (bell) { initBell(); }
  });
})();

/* MENU-INSTANT (the member menu feels instant). Two parts, both only for taps on the menu's own links:
   1. Tap feedback: a pressed tint on the tapped item and a thin top progress bar, shown at once (the look is in pack-member-bar.css, top block "menu tap feedback").
   2. Soft navigation: hovering or touching a menu link fetches that page's HTML into PAGE MEMORY (once per link per page view, no polling, never stored in a cache, never
      written anywhere); the click then swaps the page's content in without a full reload. The server's HTML stays Cache-Control: no-store.
      ANY problem (a redirect, a non-HTML or odd answer, a page script that was already run here, a stylesheet or script that fails, a timeout, a thrown error) falls back to the
      normal browser navigation, which is exactly what the link did before. Back and Forward after a soft navigation reload the entry the browser landed on. */
(function () {
  "use strict";
  if (typeof location === "undefined" || typeof URL === "undefined" || !window.addEventListener) { return; } // not a real page (nothing to do)
  var NAV = "#pdn a[href], #mbn a[href], .mbn-sheet a[href]";
  /* Pages that may be swapped in place (path only). Anything else keeps the feedback but navigates normally. */
  var SOFT = ["/dashboard/", "/dashboard/products/", "/dashboard/store-orders/", "/dashboard/sales/", "/dashboard/shop/", "/dashboard/shop/orders/",
    "/dashboard/partnership/", "/dashboard/partnership/referral-links/", "/dashboard/purchases/", "/dashboard/account/", "/dashboard/help/", "/dashboard/affiliate/", "/dashboard/command-center/"];
  /* The shell's own scripts: on every page, never re-run by a swap. */
  var SHELL = /\/js\/(pack-nav-toggle|pack-member-bar|sante-toast|pwa|app-loader|chat-widget)\.js(\?|$)/;
  var PREFETCH_FRESH_MS = 30000; // a prefetched page is used only if the tap comes within this long
  var WAIT_MS = 6000;            // a tap waits at most this long for the page, then navigates normally
  var HOVER_MS = 65;             // mouse hover intent before a prefetch starts
  var bar = null, pressed = null, pressTimer = 0;
  var cache = {};                // absolute href -> { at, promise } (page memory only; one prefetch per link per page view)
  var swapped = false, shown = location.pathname + location.search; // the address whose page is on screen

  function link(el) { return el && el.closest ? el.closest(NAV) : null; }
  function target(a) {
    try {
      var u = new URL(a.getAttribute("href"), location.href);
      if (u.origin !== location.origin || u.pathname.indexOf("/dashboard/") !== 0) { return null; }
      if (a.target && a.target !== "_self") { return null; }
      if (a.hasAttribute("download")) { return null; }
      return u;
    } catch (e) { return null; }
  }
  function soft(u) { return SOFT.indexOf(u.pathname) !== -1 && u.href !== location.href && !(u.pathname === location.pathname && u.search === location.search); }

  /* ---- 1. tap feedback ---- */
  function barOn() {
    if (!bar) { bar = document.createElement("div"); bar.id = "no-nav-bar"; bar.setAttribute("aria-hidden", "true"); }
    bar.className = "";
    if (!bar.parentNode) { document.body.appendChild(bar); }
    void bar.offsetWidth;
    bar.className = "nnb-go";
  }
  function barOff() { if (bar && bar.parentNode) { bar.parentNode.removeChild(bar); } bar = null; }
  function barDone() {
    var b = bar; if (!b) { return; }
    b.className = "nnb-done";
    window.setTimeout(function () { if (b.parentNode) { b.parentNode.removeChild(b); } if (bar === b) { bar = null; } }, 350);
  }
  function unpress() { if (pressed) { pressed.classList.remove("is-pressed"); pressed = null; } window.clearTimeout(pressTimer); }
  function press(a) { unpress(); pressed = a; a.classList.add("is-pressed"); barOn(); pressTimer = window.setTimeout(function () { unpress(); barOff(); }, 1500); } // a press with no click (a drag, a long press) clears itself
  function settle() { unpress(); }

  /* ---- 2. soft navigation ---- */
  function prefetch(u) {
    var key = u.href, hit = cache[key];
    if (hit) { return hit.promise; }
    if (navigator.connection && navigator.connection.saveData) { return null; }
    var p = window.fetch(key, { credentials: "same-origin", cache: "no-store", redirect: "follow", headers: { Accept: "text/html" } }).then(function (r) {
      var type = r.headers.get("content-type") || "";
      if (!r.ok || r.redirected || type.indexOf("text/html") !== 0 || new URL(r.url).pathname !== u.pathname) { return null; } // a redirect or anything unexpected: the normal navigation handles it
      return r.text();
    }).catch(function () { return null; });
    cache[key] = { at: Date.now(), promise: p };
    return p;
  }
  function absolute(src) { try { return new URL(src, location.href).href; } catch (e) { return src; } }
  function pageScripts(doc) {
    return Array.prototype.filter.call(doc.querySelectorAll("script[src]"), function (s) { return !SHELL.test(s.getAttribute("src")) && !s.hasAttribute("data-chat-widget"); });
  }
  function styleHrefs(root) {
    return Array.prototype.map.call(root.querySelectorAll('link[rel="stylesheet"]'), function (l) { return absolute(l.getAttribute("href")); });
  }
  function loadStyle(href) {
    return new Promise(function (resolve, reject) {
      var l = document.createElement("link"); l.rel = "stylesheet"; l.href = href;
      l.onload = function () { resolve(l); }; l.onerror = function () { reject(new Error("style")); };
      document.head.appendChild(l);
      window.setTimeout(function () { reject(new Error("style timeout")); }, 5000);
    });
  }
  function syncNav(doc) {
    ["#pdn", "#mbn"].forEach(function (sel) {
      var now = document.querySelector(sel), next = doc.querySelector(sel);
      if (!now || !next) { if (now || next) { throw new Error("nav shape"); } return; }
      var a = now.querySelectorAll("a, button"), b = next.querySelectorAll("a, button");
      if (a.length !== b.length) { throw new Error("nav shape"); }
      for (var i = 0; i < a.length; i++) {
        if (b[i].hasAttribute("aria-current")) { a[i].setAttribute("aria-current", b[i].getAttribute("aria-current")); } else { a[i].removeAttribute("aria-current"); }
        var keep = a[i].classList.contains("is-pressed");
        if (a[i].className !== b[i].className) { a[i].className = b[i].className; }
        if (keep) { a[i].classList.remove("is-pressed"); }
      }
    });
  }
  /* Runs the new page scripts as a fresh load would: in order, with their DOMContentLoaded and load handlers called once afterwards. */
  function runScripts(list) {
    var caught = [], docAdd = document.addEventListener, winAdd = window.addEventListener;
    document.addEventListener = function (t, fn, o) { if (t === "DOMContentLoaded" && typeof fn === "function") { caught.push(fn); } else { docAdd.call(document, t, fn, o); } };
    window.addEventListener = function (t, fn, o) { if (t === "load" && typeof fn === "function") { caught.push(fn); } else { winAdd.call(window, t, fn, o); } };
    function restore() { document.addEventListener = docAdd; window.addEventListener = winAdd; }
    return list.reduce(function (chain, s) {
      return chain.then(function () {
        return new Promise(function (resolve, reject) {
          var n = document.createElement("script"); n.async = false; n.src = s.getAttribute("src");
          n.onload = function () { resolve(); }; n.onerror = function () { reject(new Error("script")); };
          document.body.appendChild(n);
          window.setTimeout(function () { reject(new Error("script timeout")); }, 8000);
        });
      });
    }, Promise.resolve()).then(function () { restore(); caught.forEach(function (fn) { try { fn.call(document, new Event("DOMContentLoaded")); } catch (e) { /* that page script's own error: the page is still usable */ } }); }, function (e) { restore(); throw e; });
  }
  function swap(u, html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var main = doc.querySelector(".shell > main.main"), here = document.querySelector(".shell > main.main"), wrap = doc.querySelector(".e4"), now = document.querySelector(".e4");
    if (!main || !here || !wrap || !now || !doc.querySelector("#pdn")) { throw new Error("shape"); }
    var have = Array.prototype.map.call(document.querySelectorAll("script[src]"), function (s) { return absolute(s.getAttribute("src")); });
    var fresh = pageScripts(doc);
    for (var i = 0; i < fresh.length; i++) { if (have.indexOf(absolute(fresh[i].getAttribute("src"))) !== -1) { throw new Error("script already run"); } } // its set-up cannot be redone safely: normal navigation
    var wanted = styleHrefs(doc.head), current = styleHrefs(document.head);
    var add = wanted.filter(function (h) { return current.indexOf(h) === -1; });
    return Promise.all(add.map(loadStyle)).then(function () {
      syncNav(doc);
      document.title = doc.title;
      now.className = wrap.className;
      here.replaceWith(document.importNode(main, true));
      var foot = document.querySelector("[data-mfoot-desk]"), nfoot = doc.querySelector("[data-mfoot-desk]");
      if (foot && nfoot) { foot.replaceWith(document.importNode(nfoot, true)); }
      Array.prototype.forEach.call(document.head.querySelectorAll('link[rel="stylesheet"]'), function (l) { if (wanted.indexOf(absolute(l.getAttribute("href"))) === -1) { l.remove(); } });
      history.pushState({ nnb: 1 }, "", u.href);
      swapped = true; shown = u.pathname + u.search;
      window.scrollTo(0, 0);
      return runScripts(fresh);
    }).then(function () { return true; });
  }
  function go(u) {
    var p = prefetch(u);
    if (!p) { return Promise.resolve(false); }
    var limit = new Promise(function (resolve) { window.setTimeout(function () { resolve(null); }, WAIT_MS); });
    return Promise.race([p, limit]).then(function (html) {
      var hit = cache[u.href]; delete cache[u.href]; // used once: never kept
      if (!html || !hit || Date.now() - hit.at > PREFETCH_FRESH_MS + WAIT_MS) { return false; }
      return swap(u, html);
    });
  }

  document.addEventListener("pointerdown", function (e) {
    var a = link(e.target); if (!a || e.button > 0 || !target(a)) { return; }
    press(a);
    var u = target(a); if (u && soft(u)) { prefetch(u); }
  }, true);
  document.addEventListener("pointercancel", function () { unpress(); barOff(); }, true);
  document.addEventListener("pointerover", function (e) {
    if (e.pointerType !== "mouse") { return; }
    var a = link(e.target); if (!a) { return; }
    var u = target(a); if (!u || !soft(u) || cache[u.href]) { return; }
    window.clearTimeout(a._nnb);
    a._nnb = window.setTimeout(function () { prefetch(u); }, HOVER_MS);
  }, true);
  document.addEventListener("pointerout", function (e) { var a = link(e.target); if (a) { window.clearTimeout(a._nnb); } }, true);

  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) { return; }
    var a = link(e.target); if (!a) { return; }
    var u = target(a); if (!u) { return; }
    if (pressed !== a) { press(a); }
    window.clearTimeout(pressTimer);
    if (!soft(u) || !window.fetch || !window.DOMParser || !window.history || !history.pushState) { return; } // normal navigation, with the feedback already showing
    e.preventDefault();
    go(u).then(function (done) { if (done) { unpress(); barDone(); } else { location.assign(u.href); } }, function () { location.assign(u.href); });
  }, true);

  window.addEventListener("popstate", function () { if (swapped && location.pathname + location.search !== shown) { location.reload(); } }); // Back or Forward over a soft navigation: load the entry the browser landed on
  window.addEventListener("pageshow", function () { settle(); barOff(); });
})();
