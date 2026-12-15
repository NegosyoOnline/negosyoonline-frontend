/* Command Center > Store Settings (ClickUp z8uq9m92fv, step 2d): the store owner's own Settings > Business and Settings > Payments pages of the dash (dash.negosyoonline.com), in one screen with
   the dash's horizontal settings menu (.set-tabs). Mounted by js/pack-partnership.js as window.NOStoreSettings.mount(panel, { D }) into #phq-store-settings-panel when the item opens, and
   unmounted when another opens. The two pages are js/store-settings-business.js and js/store-settings-payments.js (ported from the dash's business.js and payments.js); the calls go through the
   owner shim (D = window.NOOwner) to /dashboard/store/api/settings/... Nothing is stored in the browser. Plain ES5. */
(function () {
  var TABS = [["business", "Business", "NOStoreSettingsBusiness"], ["payments", "Payments", "NOStoreSettingsPayments"]];
  var D = null, panel = null, nav = null, body = null, current = "", links = {};

  function el(tag, attrs, text) { return D.el(tag, attrs || {}, text); }
  function page(key) { for (var i = 0; i < TABS.length; i++) if (TABS[i][0] === key) return window[TABS[i][2]]; return null; }
  function leave() { var m = page(current); current = ""; if (m && typeof m.unmount === "function") { try { m.unmount(); } catch (e) { /* a page's own failure never breaks the screen */ } } }
  function open(key, focus) {
    if (!page(key)) return;
    leave();
    current = key;
    TABS.forEach(function (t) {
      var a = links[t[0]];
      if (!a) return;
      if (t[0] === key) { a.setAttribute("aria-current", "page"); a.setAttribute("aria-selected", "true"); a.setAttribute("tabindex", "0"); }
      else { a.removeAttribute("aria-current"); a.setAttribute("aria-selected", "false"); a.setAttribute("tabindex", "-1"); }
    });
    while (body.firstChild) body.removeChild(body.firstChild);
    page(key).mount(body, D);
    if (focus && links[key]) links[key].focus();
  }
  function mount(panelEl, ctx) {
    unmount();
    if (!panelEl) return;
    D = (ctx && ctx.D) || window.NOOwner;
    panel = panelEl;
    nav = el("nav", { "class": "set-tabs", id: "ss-tabs-nav", "aria-label": "Store Settings", role: "tablist" });
    TABS.forEach(function (t, i) {
      var a = el("a", { href: "#store-settings", role: "tab", "data-ss-tab": t[0], id: "ss-tab-" + t[0], "aria-controls": "ss-body" }, t[1]);
      a.addEventListener("click", function (e) { e.preventDefault(); if (current !== t[0]) open(t[0], true); });
      a.addEventListener("keydown", function (e) {
        var step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        open(TABS[(i + step + TABS.length) % TABS.length][0], true);
      });
      links[t[0]] = a;
      nav.appendChild(a);
    });
    body = el("div", { id: "ss-body", role: "tabpanel", "aria-live": "polite" });
    panel.appendChild(nav); panel.appendChild(body);
    open("business", false);
  }
  function unmount() {
    leave();
    [nav, body].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    nav = body = panel = null; links = {};
  }

  window.NOStoreSettings = { mount: mount, unmount: unmount, util: { tabs: TABS.map(function (t) { return t[0]; }) } };
})();
