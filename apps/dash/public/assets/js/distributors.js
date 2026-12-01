/* Distributors (ClickUp z8uq9mn1t8, parent z8uq9mn1qg; the address is /distributors/): the Santé owner's list of the pre-loaded distributors, who has claimed
   their account and who has not. Reads GET /sites/{id}/members/distributors/?state=all|claimed|unclaimed&q=&page= (apps/members/api_distributors.py): this site only, 20 a page,
   in username order. The counts (Invited, Claimed, Not yet claimed) are always for the whole site; the filter and the search only change the rows. The mobile arrives already
   masked and is shown as it is. No export. The one write (OWN-1b, z8uq9mn6nz, Coach Ed RANK-DESIGN-YES 2026-12-01) is the Rank: a house dropdown per row that saves at once with
   PATCH /sites/{id}/members/distributors/{invite_id}/rank/ {rank: code|null}; on a refusal the old rank comes back and the server's message shows under the box; a row with no
   invite_id shows its rank read-only. Rank is a label only (no commission or payout). While the API answers 404 (not a Santé site, or the members switch is off) the page says it is not
   available yet and its links stay hidden (probe). API strings reach the page through textContent or D.el only. Plain ES5. NODistributors.util holds the pure helpers
   (tests/distributors.test.mjs). */
(function () {
  var D = window.NODash;
  var token = 0, S = null;
  var STATES = [["all", "All"], ["claimed", "Claimed"], ["unclaimed", "Not yet claimed"]];
  var RANKS = [["director", "Director"], ["senior_director", "Senior Director"], ["executive_director", "Executive Director"], ["gold_ed", "Gold ED"], ["platinum_ed", "Platinum ED"], ["diamond_ed", "Diamond ED"]]; /* fallback; the API's `ranks` wins */
  var ICONS = { search: "M11 4a7 7 0 1 0 .01 0zM20 20l-3.5-3.5" };

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function root() { return byId("ds-root"); }
  function say(text) { var l = byId("ds-live"); if (l) l.textContent = text; }
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function setNav(on) { Array.prototype.forEach.call(document.querySelectorAll("[data-distributors-nav]"), function (n) { n.hidden = !on; }); }

  /* ---------- pure helpers ---------- */

  function num(v) { return typeof v === "number" && isFinite(v) && v >= 0 ? Math.floor(v) : 0; }
  function count(v) { return String(num(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function day(iso) {
    var d = new Date(iso), o = {};
    if (!iso || isNaN(d.getTime())) return "";
    try { new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric" }).formatToParts(d).forEach(function (p) { o[p.type] = p.value; }); } catch (e) { return ""; }
    return String(o.month || "").replace(/\.$/, "") + " " + o.day + ", " + o.year;
  }
  function initials(name) {
    var w = String(name || "").trim().split(/\s+/).filter(Boolean);
    return w.length ? (w[0].charAt(0) + (w.length > 1 ? w[1].charAt(0) : "")).toUpperCase() : "?";
  }
  function tone(name) { var n = 0, t = String(name || ""); for (var i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) % 5; return n; }
  function dsPath(site, s) {
    var q = "?state=" + encodeURIComponent(s.state || "all") + "&page=" + (s.page || 1) + (s.q ? "&q=" + encodeURIComponent(s.q) : "");
    return "/sites/" + site + "/members/distributors/" + q;
  }
  function icon(name) {
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("fill", "none"); svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round"); svg.setAttribute("stroke-linejoin", "round"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
    svg.setAttribute("class", "ds-ic"); p.setAttribute("d", ICONS[name] || ""); svg.appendChild(p);
    return svg;
  }

  /* ---------- the Rank dropdown: the house dropdown (products.js combo, scoped to this view) ---------- */

  function combo(select, label, onPick) {
    var wrap = h("div", "ds-combo"), box = h("div", "ds-combo-box"), panel = h("div", "ds-combo-panel"), rows = [], active = -1;
    var input = D.el("input", { "class": "ds-combo-input", type: "text", role: "combobox", autocomplete: "off", spellcheck: "false", "aria-label": label, "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": select.id + "-list" });
    panel.setAttribute("id", select.id + "-list"); panel.setAttribute("role", "listbox");
    select.parentNode.insertBefore(wrap, select);
    select.classList.add("ds-combo-native"); select.setAttribute("tabindex", "-1"); select.setAttribute("aria-hidden", "true");
    add(wrap, select); add(box, input, h("span", "ds-combo-caret")); add(wrap, box, panel);
    function opts() { return Array.prototype.slice.call(select.children); }
    function chosen() {
      /* the empty option ("No rank") is only a placeholder: the box stays empty and shows that text greyed, so there is nothing to delete before choosing */
      var all = opts(), t = "";
      for (var i = 0; i < all.length; i++) if (all[i].value === select.value) { t = all[i].value === "" ? "" : all[i].textContent; break; }
      return t;
    }
    function isOpen() { return wrap.classList.contains("is-open"); }
    function mark(i) {
      active = i;
      rows.forEach(function (r, n) { r.classList.toggle("is-active", n === i); });
      if (i >= 0) input.setAttribute("aria-activedescendant", rows[i].id); else input.removeAttribute("aria-activedescendant");
    }
    function draw(q) {
      clear(panel); rows = [];
      opts().forEach(function (op) {
        if (q && op.textContent.toLowerCase().indexOf(q) < 0) return;
        var on = op.value === select.value;
        var row = h("div", "ds-combo-opt" + (on ? " is-selected" : ""), op.textContent);
        row.setAttribute("id", select.id + "-opt-" + rows.length); row.setAttribute("role", "option"); row.setAttribute("aria-selected", String(on));
        row.addEventListener("click", function () { select.value = op.value; input.value = chosen(); shut(); input.focus(); if (onPick) onPick(op.value); });
        rows.push(row); panel.appendChild(row);
      });
      if (!rows.length) panel.appendChild(h("div", "ds-combo-opt is-disabled", "No matches"));
      mark(-1);
    }
    function place() {
      if (!box.getBoundingClientRect) return;
      var r = box.getBoundingClientRect(), below = window.innerHeight - r.bottom, up = below < 160 && r.top > below;
      panel.style.left = r.left + "px"; panel.style.width = r.width + "px";
      panel.style.maxHeight = Math.max(120, Math.min(320, (up ? r.top : below) - 16)) + "px";
      panel.style.top = up ? "auto" : (r.bottom + 6) + "px";
      panel.style.bottom = up ? (window.innerHeight - r.top + 6) + "px" : "auto";
    }
    function onScroll(e) { if (!panel.contains || !panel.contains(e.target)) shut(); }
    function onDoc(e) { if (!wrap.contains || !wrap.contains(e.target)) shut(); }
    function show() {
      if (isOpen() || select.disabled) return;
      wrap.classList.add("is-open"); input.setAttribute("aria-expanded", "true");
      draw(""); place();
      window.addEventListener("resize", place); document.addEventListener("scroll", onScroll, true); document.addEventListener("click", onDoc);
    }
    function shut() {
      wrap.classList.remove("is-open"); input.setAttribute("aria-expanded", "false"); input.value = chosen(); mark(-1);
      window.removeEventListener("resize", place); document.removeEventListener("scroll", onScroll, true); document.removeEventListener("click", onDoc);
    }
    box.addEventListener("click", function () { show(); input.focus(); });
    input.addEventListener("input", function () { show(); draw(input.value.trim().toLowerCase()); });
    input.addEventListener("keydown", function (e) {
      if (e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && input.value !== "" && input.value === chosen()) input.value = "";
      if (e.key === "Tab") { shut(); return; }
      if (e.key === "Escape" && isOpen()) { e.preventDefault(); e.stopPropagation(); shut(); return; }
      if (e.key === "Enter") { e.preventDefault(); if (active >= 0) rows[active].fire ? rows[active].fire("click") : rows[active].click(); else show(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (!isOpen()) { show(); return; }
      var d = e.key === "ArrowDown" ? 1 : -1, n = rows.length;
      if (n) mark(active < 0 ? (d > 0 ? 0 : n - 1) : (active + d + n) % n);
    });
    if (select.firstChild && select.firstChild.value === "") input.setAttribute("placeholder", select.firstChild.textContent);
    input.value = chosen();
    return { sync: function () { input.value = chosen(); }, busy: function (on) { select.disabled = !!on; wrap.classList.toggle("is-busy", !!on); input.disabled = !!on; input.setAttribute("aria-busy", String(!!on)); } };
  }
  function rankList(d) {
    var list = d && Array.isArray(d.ranks) ? d.ranks.filter(function (x) { return x && typeof x.code === "string" && typeof x.label === "string"; }).map(function (x) { return [x.code, x.label]; }) : [];
    return list.length ? list : RANKS;
  }
  function rankLabel(r, list) {
    if (typeof r.rank_label === "string" && r.rank_label) return r.rank_label;
    for (var i = 0; i < list.length; i++) if (list[i][0] === r.rank) return list[i][1];
    return "";
  }
  function note(cell, text, kind) {
    var n = cell.querySelector ? cell.querySelector(".ds-rank-note") : null;
    if (!n) return;
    if (n.timer) { clearTimeout(n.timer); n.timer = null; }
    n.textContent = text || ""; n.className = "ds-rank-note" + (kind ? " is-" + kind : "");
    n.setAttribute("role", kind === "err" ? "alert" : "status");
    if (kind === "ok") n.timer = setTimeout(function () { n.timer = null; n.textContent = ""; n.className = "ds-rank-note"; }, 2500);
  }
  /* One row's Rank cell: the dropdown that saves at once, or (no invite_id) the label alone. */
  function rankCell(r, list, user) {
    var td = h("td", "ds-c-rank"), cur = typeof r.rank === "string" ? r.rank : "";
    td.setAttribute("data-label", "");
    if (typeof r.invite_id !== "string" || !r.invite_id) {
      add(td, rankLabel(r, list) ? h("span", "chip chip-neutral", rankLabel(r, list)) : h("span", "ds-none", "No rank"));
      return td;
    }
    var sel = D.el("select", { id: "ds-rank-" + r.invite_id, "class": "ds-combo-select" });
    sel.appendChild(D.el("option", { value: "" }, "No rank"));
    list.forEach(function (o) { sel.appendChild(D.el("option", { value: o[0] }, o[1])); });
    sel.value = cur;
    var box = h("div", "ds-rank");
    add(td, add(box, sel), h("span", "ds-rank-note"));
    var ctl = combo(sel, "Rank for " + user, function (v) { save(r, sel, ctl, td, typeof r.rank === "string" ? r.rank : "", v); });
    return td;
  }
  function save(r, sel, ctl, td, prev, next) {
    var mine = token, s = S;
    if (!s || next === prev) return;
    ctl.busy(true); note(td, "Saving…", "wait");
    D.call("PATCH", "/sites/" + s.site + "/members/distributors/" + encodeURIComponent(r.invite_id) + "/rank/", { rank: next || null }, true).then(function (res) {
      if (mine !== token || S !== s || res.status === 401) return;
      ctl.busy(false);
      if (res.ok && res.data && typeof res.data === "object") {
        r.rank = typeof res.data.rank === "string" ? res.data.rank : null; r.rank_label = typeof res.data.rank_label === "string" ? res.data.rank_label : null;
        sel.value = r.rank || ""; ctl.sync(); note(td, "Rank saved", "ok"); say("Rank saved");
      } else {
        sel.value = prev; ctl.sync(); note(td, msgOf(res, "We could not save the rank. Please try again."), "err"); say("The rank was not saved");
      }
    });
  }

  /* ---------- load ---------- */

  function show() {
    var mine = ++token, r = clear(root());
    S = { site: null, state: "all", q: "", page: 1, data: null, status: "loading", req: 0, timer: null };
    r.setAttribute("aria-busy", "true");
    add(r, h("p", "ds-meta", "Loading…"));
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (mine !== token || res.status === 401) return;
      if (!res.ok) { failed(msgOf(res, "")); return; }
      var sites = D.sitesOf(res);
      S.site = sites.length ? D.siteFromQuery(sites.map(function (s) { return s.id; })) : null;
      if (!S.site) { unavailable(); return; }
      var r2 = clear(root()); r2.removeAttribute("aria-busy");
      add(r2, card()); read();
    });
  }
  function hide() { token++; if (S && S.timer) clearTimeout(S.timer); S = null; say(""); var r = root(); if (r) { r.removeAttribute("aria-busy"); clear(r); } }
  /* The links stay hidden until the API shows the list is open for this site (a 404 means not a Santé site, or the members switch is off). */
  function probe() {
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (res.status === 401) return;
      var sites = res.ok ? D.sitesOf(res) : [];
      if (!sites.length) return;
      var site = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      if (!site) return;
      D.call("GET", dsPath(site, { state: "all", page: 1, q: "" }), null, true).then(function (r) { if (r.ok) setNav(true); });
    });
  }

  function plain(title, text, retry) {
    var r = clear(root()); r.removeAttribute("aria-busy");
    var c = h("section", "ds-card ds-note-card"), t = h("h2", "ds-h2", title);
    add(c, t, text ? h("p", "ds-lead", text) : null);
    if (retry) { var b = h("button", "no-btn no-btn-ghost", "Try again"); b.setAttribute("type", "button"); b.addEventListener("click", function () { show(); }); add(c, b); }
    add(r, c); say(title);
  }
  function unavailable() { setNav(false); plain("Distributors are not available yet", "They show for Santé stores once the member accounts are on. There is nothing to set up here for now."); }
  function failed(m) { plain("We could not load the distributors", m || "Please check your connection and try again.", true); }

  /* ---------- the card ---------- */

  function card() {
    var c = h("section", "ds-card ds-main-card"), head = h("div", "ds-head"), txt = h("div", "ds-headtxt"), t = h("h2", "ds-title", "Distributors"), main = h("div", "ds-main");
    c.setAttribute("aria-labelledby", "ds-h-title"); t.setAttribute("id", "ds-h-title");
    add(txt, t, h("p", "ds-sub", "Your invited distributors, and who has claimed their account"));
    var tools = h("div", "ds-tools"), lab = D.el("label", { "for": "ds-q", "class": "ds-sr" }, "Search by username or name");
    var inp = D.el("input", { id: "ds-q", type: "search", "class": "ds-q", placeholder: "Search by username or name", autocomplete: "off", maxlength: "120" });
    inp.addEventListener("input", function () {
      if (!S) return;
      if (S.timer) clearTimeout(S.timer);
      S.timer = setTimeout(function () { if (!S) return; S.timer = null; var v = inp.value.trim(); if (v !== S.q) { S.q = v; S.page = 1; read(); } }, 300);
    });
    add(tools, lab, icon("search"), inp); add(head, txt, tools);
    var tiles = h("div", "ds-tiles"); tiles.setAttribute("id", "ds-tiles"); tiles.setAttribute("role", "group"); tiles.setAttribute("aria-label", "Distributor counts for the whole store");
    var chips = h("div", "ds-chips"); chips.setAttribute("id", "ds-chips"); chips.setAttribute("role", "group"); chips.setAttribute("aria-label", "Filter distributors");
    var body = h("div", "ds-body"); body.setAttribute("id", "ds-body");
    add(main, tiles, chips, body); add(c, head, main);
    drawTiles(); drawChips(); drawBody();
    return c;
  }
  function read() {
    var mine = token, s = S, req = ++s.req;
    s.status = "loading"; drawBody();
    D.call("GET", dsPath(s.site, s), null, true).then(function (res) {
      if (mine !== token || !S || req !== s.req || res.status === 401) return;
      if (res.status === 404) { unavailable(); return; }
      if (!res.ok) { s.status = "error"; s.err = msgOf(res, ""); drawBody(); return; }
      s.data = res.data || {}; s.status = "ok"; setNav(true);
      if (typeof s.data.page === "number" && s.data.page !== s.page) s.page = s.data.page;
      drawTiles(); drawChips(); drawBody(); say("Distributors updated");
    });
  }
  function drawTiles() {
    var box = byId("ds-tiles"); if (!box || !S) return;
    var c = S.data && S.data.counts || null;
    clear(box);
    [["Invited", c && c.invited, "invited"], ["Claimed", c && c.claimed, "claimed"], ["Not yet claimed", c && c.unclaimed, "unclaimed"]].forEach(function (t) {
      var tile = h("div", "ds-tile ds-tile-" + t[2]);
      add(tile, h("span", "ds-tile-n", c ? count(t[1]) : "–"), h("span", "ds-tile-l", t[0]));
      add(box, tile);
    });
  }
  function drawChips() {
    var box = byId("ds-chips"); if (!box || !S) return;
    clear(box);
    STATES.forEach(function (st) {
      var on = S.state === st[0], b = h("button", "ds-chip" + (on ? " is-on" : ""), st[1]);
      b.setAttribute("type", "button"); b.setAttribute("aria-pressed", String(on));
      b.addEventListener("click", function () { if (!S || S.state === st[0]) return; S.state = st[0]; S.page = 1; drawChips(); read(); });
      add(box, b);
    });
  }
  function row(r, list) {
    var tr = h("tr"), name = typeof r.name === "string" ? r.name.trim() : "", user = typeof r.username === "string" ? r.username : "", claimed = !!r.claimed_at;
    var who = h("div", "ds-who"), av = h("span", "ds-av ds-av-" + tone(user), initials(name || user)); av.setAttribute("aria-hidden", "true");
    var id = h("span", "ds-id");
    add(id, h("span", "ds-user", user), h("span", "ds-name" + (name ? "" : " is-blank"), name || "No name"));
    add(who, av, id);
    var st = claimed ? h("span", "chip chip-ok", "Claimed") : h("span", "chip chip-neutral", "Not yet claimed");
    var type = r.membership_type === "member" ? h("span", "chip chip-info", "Member") : h("span", "chip chip-neutral", "Distributor"); /* the claimed Member's type; an unclaimed invite is a Distributor (Coach Ed, 2026-12-01) */
    var when = claimed ? h("span", "", day(r.claimed_at)) : h("span", "ds-none", "–");
    var rankTd = rankCell(r, list, user);
    [["ds-c-who", who], ["ds-c-type", type], ["ds-c-rank", rankTd], ["ds-c-mobile", h("span", "ds-mobile", typeof r.mobile_masked === "string" ? r.mobile_masked : "")], ["ds-c-state", st], ["ds-c-when", when]].forEach(function (x) {
      if (x[0] === "ds-c-rank") { add(tr, x[1]); return; }
      var td = h("td", x[0]); td.setAttribute("data-label", x[0] === "ds-c-who" || x[0] === "ds-c-type" ? "" : x[0] === "ds-c-mobile" ? "Mobile" : x[0] === "ds-c-state" ? "Status" : "Claimed on");
      add(tr, add(td, x[1]));
    });
    return tr;
  }
  function drawBody() {
    var box = byId("ds-body"); if (!box || !S) return;
    var s = S, d = s.data; clear(box);
    if (s.status === "loading" && !d) { add(box, h("p", "ds-meta", "Loading…")); return; }
    if (s.status === "error") {
      var b = h("button", "no-btn no-btn-ghost", "Try again"); b.setAttribute("type", "button"); b.addEventListener("click", function () { read(); });
      add(box, h("p", "ds-state", "We could not load the distributors."), h("p", "ds-hint", s.err || "Please check your connection and try again."), b); return;
    }
    var rows = d && Array.isArray(d.distributors) ? d.distributors.filter(function (r) { return r && typeof r === "object"; }) : [];
    box.setAttribute("aria-busy", s.status === "loading" ? "true" : "false");
    if (!rows.length) {
      var any = d && d.counts && num(d.counts.invited) > 0;
      add(box, h("p", "ds-empty", any ? "No one matches this search or filter." : "No distributors have been invited yet.")); return;
    }
    var t = h("table", "ds-table"), hd = h("thead"), tr = h("tr"), tbd = h("tbody");
    ["Distributor", "Type", "Rank", "Mobile", "Status", "Claimed on"].forEach(function (x) { var th = h("th", "", x); th.setAttribute("scope", "col"); add(tr, th); });
    var list = rankList(d); rows.forEach(function (r) { add(tbd, row(r, list)); });
    add(t, add(hd, tr), tbd); add(box, add(h("div", "ds-scroll"), t));
    var page = num(d.page) || 1, foot = h("div", "ds-foot");
    add(foot, h("span", "ds-count", "Showing " + count(rows.length) + (rows.length === 1 ? " distributor" : " distributors")));
    if (page > 1 || d.has_more) {
      var nav = h("div", "ds-pager"), prev = h("button", "no-btn no-btn-ghost", "Previous"), next = h("button", "no-btn no-btn-ghost", "Next");
      prev.setAttribute("type", "button"); next.setAttribute("type", "button");
      prev.disabled = page <= 1; next.disabled = !d.has_more;
      prev.addEventListener("click", function () { if (s.page > 1) { s.page -= 1; read(); } });
      next.addEventListener("click", function () { if (d.has_more) { s.page += 1; read(); } });
      add(nav, prev, h("span", "ds-page", "Page " + count(page)), next); add(foot, nav);
    }
    add(box, foot);
  }

  window.NODistributors = { show: show, hide: hide, probe: probe, util: { rankList: rankList, initials: initials, dsPath: dsPath, count: count, day: day } };
})();
