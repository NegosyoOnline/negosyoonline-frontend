/* Partner HQ (/dashboard/partnership/), after TWCinc app/static/dashboard/subscriber/js/partnership.js: the menu items (with a
   #academy | #prospects | #team | #media deep link; the Command Center page, /dashboard/command-center/, uses the same menu code with its own sections and #legacy), the search and stage chips over the rows the page already drew,
   and Copy for the referral link with a toast. No data is fetched and nothing is written as HTML: text and attributes only. */
(function () {
  /* the Partnership page and the owner's store pages draw the same frame (hero, menu, body): the referral Copy and the toast work on all of them; the menu switches the body in place on the Partnership page only */
  var root = document.querySelector(".phq");
  if (!root) return;
  /* the item a bare address, an unknown #hash or an item this page no longer has opens: the page's own data-phq-default (Academy on the Partnership page; on the Command Center, Legacy Subscribers for the one allowed account, else Overview) */
  var DEFAULT = root.getAttribute("data-phq-default") || "";
  /* Legacy Subscribers moved from the Partnership menu to the Command Center (store owner only): an old Partnership #legacy address goes there, where the Command Center decides what to show */
  if (root.getAttribute("data-phq-cc") === "1" && location.hash === "#legacy" && !root.querySelector('[data-phq-sec="legacy"]')) { location.replace("/dashboard/command-center/#legacy"); return; }
  /* Legacy Subscribers (ClickUp z8uq9mq99c): its section is on the Command Center only for the one allowed account, so #legacy elsewhere falls to the default; its screen mounts when the item opens and unmounts when another opens */
  var legacyOn = false;
  function legacy(on) {
    var m = window.NOStoreDistributors, panel = root.querySelector("#phq-legacy-panel");
    if (!m || !panel || typeof m.mount !== "function") return;
    if (on && !legacyOn) { legacyOn = true; try { m.mount(panel, { D: window.NOOwner }); } catch (e) { legacyOn = false; } }
    else if (!on && legacyOn) { legacyOn = false; try { m.unmount(); } catch (e) { /* a module's own failure never breaks the page */ } }
  }

  /* Orders (ORDERS-MENU, z8uq9mwhfr): the store owner's Orders screen, drawn by store-pack-orders.js into the item's own markup; it starts when the item opens and is stopped when another opens (its dialogs closed, its pictures freed) */
  var ordersOn = false;
  function orders(on) {
    var m = window.NOPackOrders;
    if (!m || !root.querySelector('[data-phq-sec="orders"]')) return;
    if (on && !ordersOn) { ordersOn = true; try { m.show(); } catch (e) { ordersOn = false; } }
    else if (!on && ordersOn) { ordersOn = false; try { m.hide(); } catch (e) { /* a module's own failure never breaks the page */ } }
  }

  /* The Command Center's other items (steps 2b-2f): a section with data-cc-mount names a global module; it mounts into #phq-KEY-panel when the item opens and unmounts when another opens, like Legacy Subscribers above */
  var mounted = {};
  function ccMount(name) {
    root.querySelectorAll("[data-cc-mount]").forEach(function (sec) {
      var key = sec.getAttribute("data-phq-sec"), m = window[sec.getAttribute("data-cc-mount")], panel = sec.querySelector("#phq-" + key + "-panel");
      if (!m || !panel) return;
      if (key === name && !mounted[key] && typeof m.mount === "function") { mounted[key] = true; try { m.mount(panel, { D: window.NOOwner }); } catch (e) { mounted[key] = false; } }
      else if (key !== name && mounted[key]) { mounted[key] = false; try { if (typeof m.unmount === "function") m.unmount(); } catch (e) { /* a module's own failure never breaks the page */ } }
    });
  }

  /* a phone: the hero would fill the first screen, so the chosen body is brought into view (on a store page, on a #tab address and when a menu item is tapped); a plain /dashboard/partnership/ keeps the hero on top */
  var bodyCol = root.querySelector(".phq-body");
  function toBody() {
    if (!bodyCol || !window.matchMedia || !window.matchMedia("(max-width: 899px)").matches) return;
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try { bodyCol.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" }); } catch (e) { bodyCol.scrollIntoView(); }
  }
  function show(name) {
    if (!name || !root.querySelector('[data-phq-sec="' + name + '"]')) name = DEFAULT;
    root.querySelectorAll("[data-phq-sec]").forEach(function (s) { s.hidden = s.getAttribute("data-phq-sec") !== name; });
    root.querySelectorAll("button[data-phq-tab]").forEach(function (t) {
      var on = t.getAttribute("data-phq-tab") === name;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    legacy(name === "legacy");
    orders(name === "orders");
    ccMount(name);
  }
  root.querySelectorAll("button[data-phq-tab]").forEach(function (t) {
    t.addEventListener("click", function () {
      var name = t.getAttribute("data-phq-tab");
      show(name);
      toBody();
      try { history.replaceState(null, "", "#" + name); } catch {}
    });
  });
  /* a bare address (no #section) opens the default item (Coach Ed, 2026-12-15: Academy is the Partnership default; this replaces the Referral Links landing). The server cannot see the #hash, so this is done here. */
  if (root.querySelector("[data-phq-sec]")) {
    var known = function (h) { return !!h && !!root.querySelector('[data-phq-sec="' + h + '"]'); };
    show(location.hash.replace("#", ""));
    if (known(location.hash.replace("#", ""))) toBody();
    window.addEventListener("hashchange", function () { show(location.hash.replace("#", "")); });
  } else toBody();

  /* The house dropdown for the member's funnel filter: the same box as the owner's list (owner-dash.js combo(), itself from dash products.js), which this
     page does not load. It is a filter with a real default over a short list, so it is read-only: no typing filter, no phone keyboard; it opens on a click,
     Enter, Space or an arrow key. The native select stays in the page, hidden, as the source of truth. Opening it selects nothing. textContent only. */
  function mk(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function combo(select, label) {
    var wrap = mk("div", "ib-combo"), box = mk("div", "ib-combo-box"), panel = mk("div", "ib-combo-panel"), rows = [], active = -1;
    var input = mk("input", "ib-combo-input");
    input.type = "text"; input.readOnly = true; input.setAttribute("inputmode", "none"); input.setAttribute("role", "combobox"); input.setAttribute("aria-label", label);
    input.setAttribute("aria-expanded", "false"); input.setAttribute("aria-controls", select.id + "-list");
    panel.id = select.id + "-list"; panel.setAttribute("role", "listbox");
    select.parentNode.insertBefore(wrap, select);
    select.classList.add("ib-combo-native"); select.setAttribute("tabindex", "-1"); select.setAttribute("aria-hidden", "true");
    wrap.appendChild(select); box.appendChild(input); box.appendChild(mk("span", "ib-combo-caret")); wrap.appendChild(box); wrap.appendChild(panel);
    function opts() { return Array.prototype.slice.call(select.children); }
    function chosen() {
      var all = opts(), t = all.length ? all[0].textContent : "";
      for (var i = 0; i < all.length; i++) if (all[i].value === select.value) { t = all[i].textContent; break; }
      return t;
    }
    /* the closed control shows the START of the chosen text (an ellipsis after it), never its tail: reset the scroll after a pick, on shut and on blur */
    function home() { try { if (document.activeElement === input) input.setSelectionRange(0, 0); } catch (e) {} input.scrollLeft = 0; }
    function isOpen() { return wrap.classList.contains("is-open"); }
    function mark(i) {
      active = i;
      rows.forEach(function (r, n) { r.classList.toggle("is-active", n === i); });
      if (i >= 0) input.setAttribute("aria-activedescendant", rows[i].id); else input.removeAttribute("aria-activedescendant");
    }
    function draw() {
      panel.textContent = ""; rows = [];
      opts().forEach(function (op) {
        var on = op.value === select.value, row = mk("div", "ib-combo-opt" + (on ? " is-selected" : ""), op.textContent);
        row.id = select.id + "-opt-" + rows.length; row.setAttribute("role", "option"); row.setAttribute("aria-selected", String(on));
        row.addEventListener("click", function () { select.value = op.value; input.value = chosen(); select.dispatchEvent(new Event("change", { bubbles: true })); shut(); input.focus(); home(); });
        rows.push(row); panel.appendChild(row);
      });
      mark(-1);
    }
    function place() {
      var r = box.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 160 && r.top > below;
      panel.style.left = r.left + "px"; panel.style.width = r.width + "px";
      panel.style.maxHeight = Math.max(120, Math.min(320, (up ? r.top : below) - 16)) + "px";
      panel.style.top = up ? "auto" : (r.bottom + 6) + "px";
      panel.style.bottom = up ? (window.innerHeight - r.top + 6) + "px" : "auto";
    }
    function onScroll(e) { if (!panel.contains(e.target)) shut(); }
    function onDoc(e) { if (!wrap.contains(e.target)) shut(); }
    function show() {
      if (isOpen()) return;
      wrap.classList.add("is-open"); input.setAttribute("aria-expanded", "true");
      draw(); place();
      window.addEventListener("resize", place); document.addEventListener("scroll", onScroll, true); document.addEventListener("click", onDoc);
    }
    function shut() {
      wrap.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); input.value = chosen(); home(); mark(-1);
      window.removeEventListener("resize", place); document.removeEventListener("scroll", onScroll, true); document.removeEventListener("click", onDoc);
    }
    box.addEventListener("click", function () { show(); input.focus(); });
    select.addEventListener("change", function () { input.value = chosen(); home(); });
    input.addEventListener("blur", home);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Tab") { shut(); return; }
      if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); shut(); return; }
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (active >= 0) rows[active].click(); else if (isOpen()) shut(); else show(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (!isOpen()) { show(); return; }
      var d = e.key === "ArrowDown" ? 1 : -1, n = rows.length;
      if (n) mark(active < 0 ? (d > 0 ? 0 : n - 1) : (active + d + n) % n);
    });
    input.value = chosen();
  }

  /* search + chips (+ the funnel on Prospects): each table filters its own rows */
  ["prospects", "team"].forEach(function (key) {
    var body = root.querySelector("[data-phq-body='" + key + "']");
    /* a list with no rows yet has no table body; its filters are still wired (the funnel must be the house dropdown, never the native menu) */
    var search = root.querySelector("[data-phq-search='" + key + "']");
    var chips = root.querySelector("[data-phq-chips='" + key + "']");
    var none = root.querySelector("[data-phq-none='" + key + "']");
    var attr = key === "prospects" ? "data-stage" : "data-type";
    var chip = "", funnel = "";
    var fsel = root.querySelector("[data-phq-funnel='" + key + "']");
    function apply() {
      var q = search ? search.value.trim().toLowerCase() : "";
      var shown = 0;
      if (body) body.querySelectorAll("[data-phq-row]").forEach(function (r) {
        var ok = (!chip || r.getAttribute(attr) === chip) && (!funnel || r.getAttribute("data-funnel") === funnel) && (!q || (r.getAttribute("data-text") || "").indexOf(q) !== -1);
        r.hidden = !ok;
        if (ok) shown += 1;
      });
      if (none) none.hidden = shown !== 0;
    }
    if (search) search.addEventListener("input", apply);
    if (fsel) {
      combo(fsel, "Funnel");
      fsel.addEventListener("change", function () { funnel = fsel.value; apply(); });
    }
    if (chips) chips.querySelectorAll(".chip, .jr-pr-chip").forEach(function (c) {
      c.addEventListener("click", function () {
        chips.querySelectorAll(".chip, .jr-pr-chip").forEach(function (o) { o.classList.remove("on", "is-on"); o.setAttribute("aria-pressed", "false"); });
        c.classList.add("on", "is-on"); c.setAttribute("aria-pressed", "true");
        chip = c.getAttribute("data-stage") || "";
        apply();
      });
    });
  });

  /* copy + toast: the shared Santé toast (js/sante-toast.js) */
  function say(msg) { if (window.NOToast) window.NOToast(msg); }
  function copy(text, msg) {
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch {}
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(fallback);
    else fallback();
    say(msg);
  }
  root.querySelectorAll("[data-phq-copy]").forEach(function (b) {
    b.addEventListener("click", function () { copy(b.getAttribute("data-phq-copy") || "", b.getAttribute("data-phq-msg") || "Copied."); });
  });
})();

/* The unread count bubbles of the Partnership menu (PARTNERSHIP-UI item 4, ClickUp z8uq9mqbcd; EMAIL-MARKETING-LOCAL-FEEDBACK-1, Coach Ed 2026-12-11). The menu is drawn by the server on every
   Partnership page, so the counts are read here, once per page load (and then every 60 s while the tab is visible, on the Inbox page only), from the unread-count source: GET inquiries/unread/?channel=sms|email.
   - The owner's Inbox item (data-phq store-inbox-tab) carries the TOTAL: texts plus emails, on every Partnership page. The owner's SMS Marketing item carries NO bubble: the text inbox lives
     under Inbox. A refused read (the email count may answer 4xx until the backend has it, or the email switch is off) counts as 0; a failed one (offline, 5xx) keeps the last count.
   - A distributor's own SMS Marketing item (data-phq sms-tab) keeps its text count, read once from the member's own SMS proxy; the SMS page itself is skipped (its script draws and refreshes it).
   - window.NOPartnerUnread { get, set(channel, n), refresh } is the one place the counts live: the Inbox page (store-inbox.js, store-inbox-hub.js) reads and feeds it, so the menu bubble and
     the platform tab bubbles always agree (Messenger joins the counts and the sum only after enable("messenger"): called here when an unread answer says messenger_available, which the server sends only while Messenger is on, and by the Inbox page where that tab is open); a change is announced as the "no-unread" event on the document. The same .sec-count badge as Academy and Media Library; no bubble at 0; 99+ above 99. */
(function () {
  function cap(n) { return n > 99 ? "99+" : String(n); }
  function paint(a, n, name) {
    var b = a.querySelector(".sec-count");
    if (n <= 0) { if (b) b.hidden = true; a.removeAttribute && a.removeAttribute("aria-label"); return; }
    if (!b) {
      b = document.createElement("span"); b.className = "sec-count tnum";
      a.appendChild(document.createTextNode(" ")); a.appendChild(b);
    }
    b.hidden = false; b.textContent = cap(n);
    a.setAttribute("aria-label", name + ", " + n + " unread");
  }
  function pick(sel, val) {
    var all = document.querySelectorAll(sel) || [];
    return Array.prototype.filter.call(all, function (a) { return a.getAttribute("data-phq") === val; });
  }

  /* the distributor's own SMS Marketing item */
  Array.prototype.forEach.call(pick('a[data-phq="sms-tab"]', "sms-tab"), function (a) {
    if (a.getAttribute("aria-current") === "page") return;
    fetch("/dashboard/sms/api/inquiries/unread/?channel=sms", { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var n = d && typeof d.count === "number" && isFinite(d.count) ? Math.floor(d.count) : 0;
        if (n > 0) paint(a, n, "SMS Marketing");
      })
      .catch(function () {});
  });

  /* the owner's Inbox item: texts plus emails */
  var inbox = pick('a[data-phq="store-inbox-tab"]', "store-inbox-tab");
  if (!inbox.length) return;
  var counts = { sms: 0, email: 0 }, seq = 0, mseq = 0, timer = null; /* mseq: a newer Messenger number than a read still on its way */
  function all() { var o = { sms: counts.sms, email: counts.email }; if ("messenger" in counts) o.messenger = counts.messenger; return o; }
  function announce() {
    inbox.forEach(function (a) { paint(a, counts.sms + counts.email + (counts.messenger || 0), "Inbox"); });
    try { if (typeof CustomEvent === "function" && document.dispatchEvent) document.dispatchEvent(new CustomEvent("no-unread", { detail: all() })); } catch (e) { /* a listener's own failure never breaks the menu */ }
  }
  function clean(n) { return typeof n === "number" && isFinite(n) ? Math.max(0, Math.floor(n)) : 0; }
  function read(channel) {
    return fetch("/dashboard/store/api/inquiries/unread/?channel=" + channel, { credentials: "same-origin", headers: { Accept: "application/json" } })
      .then(function (r) {
        if (r.ok) return r.json().then(function (d) {
          if (d && d.messenger_available === true) window.NOPartnerUnread.enable("messenger");
          return clean(d && d.count);
        }, function () { return null; });
        return r.status >= 400 && r.status < 500 && r.status !== 401 && r.status !== 429 ? 0 : null; /* refused: 0; anything else: keep the last count */
      })
      .catch(function () { return null; });
  }
  function refresh() {
    var mine = ++seq, names = Object.keys(counts);
    if ("messenger" in counts) mseq++;
    return Promise.all(names.map(read)).then(function (r) {
      if (mine !== seq) return;
      names.forEach(function (name, i) { if (r[i] !== null) counts[name] = r[i]; });
      announce();
    });
  }
  function hidden() { return typeof document.hidden === "boolean" && document.hidden; }
  /* the 60 s re-read runs only on the Inbox page (where the tab bubbles are); every other page reads once, as before */
  var live = inbox.some(function (a) { return a.getAttribute("aria-current") === "page"; });
  function arm() {
    if (!live || typeof setTimeout !== "function") return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(function () { timer = null; if (hidden()) return; refresh().then(arm, arm); }, 60000);
  }
  window.NOPartnerUnread = {
    get: all,
    enable: function (channel) {
      if (channel !== "messenger" || "messenger" in counts) return;
      counts.messenger = 0;
      /* only the Messenger count is read; the 60 s re-read (Inbox page) includes it from then on */
      var mine = ++mseq;
      read("messenger").then(function (n) { if (n === null || mine !== mseq) return; counts.messenger = n; announce(); });
    },
    set: function (channel, n) {
      if (!Object.prototype.hasOwnProperty.call(counts, channel)) return;
      seq++; /* a read still on its way is older than this */
      if (channel === "messenger") mseq++;
      counts[channel] = clean(n); announce();
    },
    refresh: refresh
  };
  refresh().then(arm, arm);
  if (document.addEventListener) document.addEventListener("visibilitychange", function () { if (hidden()) { if (timer !== null) { clearTimeout(timer); timer = null; } } else refresh().then(arm, arm); });
})();
