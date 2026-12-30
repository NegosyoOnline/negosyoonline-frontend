/* Messenger settings inside the TWCako dashboard (ClickUp z8uq9n1kk7; plan MESSENGER-SETTINGS-PLAN.md): the words, order and controls of the NegosyoOnline screen
   (apps/dash inbox-settings.js, its Facebook Messenger card), over the owner routes inquiries/messenger/ through this storefront's proxy.
   - Connect asks start/ and opens its url only when it begins with https://www.facebook.com/.
   - Facebook returns to this page with a ticket or an error code (js/store-inbox-ticket.js holds it in memory). The ticket is sent ONCE, to finish/: never
     stored, never logged, never put in an address, and not sent again after any answer or no answer.
   Every word from an answer (the Page names too) reaches the page through textContent only. Plain ES5. */
(function () {
  var D = window.NOOwner;
  var BASE = "/sites/me/inquiries/messenger/";
  var FACEBOOK = "https://www.facebook.com/";
  /* One plain line for each return code of the Facebook callback and each connect error (inbox-settings.js). */
  var MSG_ERR = {
    cancelled: "The Facebook connection was cancelled. Nothing was changed.",
    state_invalid: "That connection attempt expired. Please press Connect Facebook Page and try again.",
    provider_down: "Facebook did not answer just now. Please try again in a moment.",
    no_pages: "We found no Facebook Page that you manage. Make sure you are an admin of the Page, then try again.",
    permission_missing: "Messenger needs all the permissions it asks for. Please connect again and allow them.",
    not_in_pick_list: "That Page is not in your list. Please choose one from the list.",
    page_taken: "That Facebook Page is already connected to another site.",
    pick_expired: "The Page list expired. Please press Connect Facebook Page to start again."
  };
  var FAILED = "We could not connect your Facebook Page. Please try again.";
  var S = null;

  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function say(text) { var l = document.getElementById("ib-live"); if (l) l.textContent = text; }
  function errText(code) { return Object.prototype.hasOwnProperty.call(MSG_ERR, code) ? MSG_ERR[code] : FAILED; }
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function btn(label, kind, fn) {
    var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost"), label);
    b.setAttribute("type", "button");
    b.addEventListener("click", function () { fn(b); });
    return b;
  }
  function busy(b, on) { if (!b) return; if (on) { b.setAttribute("aria-busy", "true"); b.disabled = true; } else { b.removeAttribute("aria-busy"); b.disabled = false; } }
  function focusOn(node) { if (node && node.focus) node.focus(); }
  function call(method, path, body) { return D.call(method, BASE + path, body || null); }
  var UNSET = { status: "unset", page_name: null, page_id: null };

  /* The read limit: one wait at a time, however often Try again is pressed. */
  function stopWait() { if (S && S.wait) clearTimeout(S.wait); if (S) S.wait = null; }
  function later(fn) { var mine = S; stopWait(); mine.wait = setTimeout(function () { mine.wait = null; if (S === mine) fn(); }, 60000); }
  /* S.view: "loading" | "closed" (not open for this store) | "down" (could not load) | "card" */
  function load() {
    var mine = S;
    stopWait();
    mine.view = "loading"; draw();
    call("GET", "connection/").then(function (res) {
      if (S !== mine || res.status === 401) return;
      if (res.status === 404) { mine.view = "closed"; draw(); return; }
      if (!res.ok || !res.data || typeof res.data.status !== "string") { mine.view = "down"; mine.why = res.status === 403 || res.status === 429 ? msgOf(res, "") : ""; draw();
        if (res.status === 429) later(function () { if (mine.view === "down") load(); }); /* the read limit: asked again later */
        return; }
      mine.conn = res.data; mine.view = "card";
      if (mine.items) { draw(); return; }
      if (res.data.status !== "active" && res.data.pick_pending === true) { loadPages(); return; }
      draw();
    });
  }
  function loadPages() {
    var mine = S;
    call("GET", "pages/").then(function (res) {
      if (S !== mine || res.status === 401) return;
      mine.limit = ""; /* the limit's own words stay only until the list has answered */
      if (res.data && res.data.code === "pick_expired") mine.err = MSG_ERR.pick_expired;
      else if (res.status === 429) { mine.limit = msgOf(res, "We could not load your Facebook Pages. Please try again."); later(function () { if (!mine.items) loadPages(); }); }
      else if (!res.ok || !res.data || !Array.isArray(res.data.items)) mine.err = "We could not load your Facebook Pages. Please try again.";
      else mine.items = pagesOf(res.data.items);
      draw();
    });
  }
  function pagesOf(items) { return items.filter(function (p) { return p && typeof p.id === "string"; }); }
  /* The one use of the ticket. */
  function finish(ticket) {
    var mine = S;
    mine.view = "loading"; draw();
    call("POST", "finish/", { ticket: ticket }).then(function (res) {
      if (S !== mine || res.status === 401) return;
      if (res.ok && res.data && Array.isArray(res.data.items)) mine.items = pagesOf(res.data.items);
      else mine.err = res.status === 409 || res.status === 403 ? msgOf(res, FAILED) : FAILED;
      load();
    });
  }
  function connectStart(b) {
    var mine = S;
    busy(b, true);
    call("POST", "start/", {}).then(function (res) {
      if (S !== mine || res.status === 401) return;
      var url = res.ok && res.data ? res.data.url : "";
      if (typeof url === "string" && url.indexOf(FACEBOOK) === 0) { window.location.assign(url); return; }
      busy(b, false);
      mine.err = res.status === 409 || res.status === 403 ? msgOf(res, FAILED) : FAILED;
      draw(); focusOn(mine.primary);
    });
  }
  function connectPage(b, id) {
    if (!id) return;
    var mine = S;
    busy(b, true);
    call("POST", "connect/", { page_id: id }).then(function (res) {
      if (S !== mine || res.status === 401) return;
      if (res.ok && res.data && typeof res.data.status === "string") {
        mine.conn = res.data; mine.items = null; mine.pickId = ""; mine.err = "";
        draw(); say("Your Facebook Page is connected."); focusOn(mine.primary);
        return;
      }
      var code = res.data && res.data.code;
      mine.err = errText(code);
      if (code === "pick_expired") { mine.items = null; mine.pickId = ""; mine.conn = UNSET; }
      draw(); focusOn(mine.primary);
    });
  }
  function disconnect() {
    var mine = S;
    call("POST", "disconnect/", {}).then(function (res) {
      if (S !== mine || res.status === 401) return;
      mine.asking = false;
      if (!res.ok) { draw(); if (D.toast) D.toast("That did not work", msgOf(res, "We could not disconnect the Page. Please try again."), "error"); focusOn(mine.primary); return; }
      mine.conn = UNSET; mine.items = null; mine.err = "";
      draw(); say("Your Facebook Page is disconnected."); focusOn(mine.primary);
    });
  }

  function card(chip) {
    var c = h("section", "ss-card"); c.setAttribute("aria-label", "Facebook Messenger");
    var head = h("div", "ss-head");
    add(head, h("h2", "ss-h2", "Facebook Messenger"), chip ? h("span", "chip chip-" + chip[0], chip[1]) : null);
    c.appendChild(head);
    return c;
  }
  function lead(text) { return h("p", "ss-lead", text); }
  function draw() {
    if (!S) return;
    var root = clear(S.root), wrap = h("div", "ib-wrap ss-wrap cb-msgr"), conn = S.conn || UNSET, st = conn.status, c;
    wrap.setAttribute("id", "ib-wrap");
    S.primary = null;
    if (S.view === "loading") { c = card(null); c.setAttribute("aria-busy", "true"); c.appendChild(lead("Loading…")); }
    else if (S.view === "closed") { c = card(null); c.appendChild(lead("It is not open for this store right now. Nothing is wrong with your account.")); }
    else if (S.view === "down") {
      c = card(null);
      add(c, errLine(), lead(S.why || "We could not load your Facebook Messenger connection. Nothing was changed."), (S.primary = btn("Try again", "ghost", function () { load(); })));
    } else {
      var picking = !!S.items && st !== "active";
      c = card(st === "active" ? ["ok", "Connected"] : st === "invalid" ? ["warn", "Needs reconnecting"] : picking ? null : ["neutral", "Not connected"]);
      add(c, errLine());
      /* a reconnect that came back from Facebook shows the list even while the old connection still reads as active */
      if (S.items) pickerPart(c, S.items);
      else if (st === "active") {
        var name = lead("Connected Page: "); name.appendChild(h("b", "", conn.page_name || conn.page_id || "Your Facebook Page"));
        S.primary = btn("Disconnect", "ghost", function () { S.asking = true; draw(); });
        add(c, name, h("p", "ss-meta", "Messages sent to this Page show in your Inbox as Facebook Messenger."), S.primary);
      } else {
        S.primary = btn(st === "invalid" ? "Reconnect" : "Connect Facebook Page", "primary", connectStart);
        add(c, lead(st === "invalid" ? "The connection to " + (conn.page_name || "your Facebook Page") + " stopped working. Connect it again to receive and answer Messenger messages."
          : "Connect your Facebook Page to receive and answer Messenger messages in your Inbox."), S.primary);
      }
    }
    wrap.appendChild(c); root.appendChild(wrap);
    if (S.combo) { S.combo(); S.combo = null; }
    if (S.asking) ask(root);
  }
  function errLine() {
    if (!S.err && !S.limit) return null;
    var p = h("p", "ss-error", S.err || S.limit); p.setAttribute("role", "alert");
    return p;
  }
  function pickerPart(c, pages) {
    c.appendChild(lead("Choose the Facebook Page to connect."));
    var row = h("div", "cb-pick"), cell = h("div"), sel = D.el("select", { "class": "ib-input", id: "cb-page" });
    sel.appendChild(D.el("option", { value: "" }, "Facebook Page"));
    pages.forEach(function (p) { sel.appendChild(D.el("option", { value: p.id }, p.name || p.id)); });
    sel.value = S.pickId;
    var go = btn("Connect", "primary", function (b) { connectPage(b, sel.value); }); go.disabled = !sel.value;
    S.primary = go;
    sel.addEventListener("change", function () { S.pickId = sel.value; go.disabled = !sel.value; });
    add(cell, sel); add(row, cell, go); c.appendChild(row);
    if (!pages.length) c.appendChild(h("p", "ss-meta", "No Pages were found."));
    /* the house dropdown, once the select is in the page */
    S.combo = function () { var combo = window.NOStoreInbox && window.NOStoreInbox.combo; if (combo) combo(sel, "Facebook Page", { blankEmpty: true }); };
  }
  /* The NegosyoOnline screen asks inside the card; here it is a centred popup, like the other TWCako confirms. */
  function ask(root) {
    var ov = h("div", "ss-overlay"), dlg = h("div", "ss-dialog"), title = h("h2", "ss-h2", "Disconnect this Page?");
    title.setAttribute("id", "cb-m-q");
    dlg.setAttribute("role", "dialog"); dlg.setAttribute("aria-modal", "true"); dlg.setAttribute("aria-labelledby", "cb-m-q");
    function keep() { S.asking = false; draw(); focusOn(S.primary); }
    var yes = btn("Disconnect", "ghost", function (b) { busy(b, true); busy(no, true); disconnect(); });
    yes.classList.add("pm-danger");
    var no = btn("Keep connected", "ghost", keep);
    add(dlg, title, lead("New Messenger messages will stop arriving in your Inbox. Your past conversations stay."), yes, no);
    dlg.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); keep(); return; }
      if (e.key === "Tab") { e.preventDefault(); focusOn(document.activeElement === yes ? no : yes); }
    });
    ov.addEventListener("click", function (e) { if (e.target === ov) keep(); });
    ov.appendChild(dlg); root.appendChild(ov); focusOn(no);
  }

  function show(root, ret) {
    S = { root: root, view: "loading", conn: null, items: null, pickId: "", err: "", limit: "", wait: null, why: "", asking: false, primary: null, combo: null };
    if (ret && typeof ret.ticket === "string" && ret.ticket) { finish(ret.ticket); return; }
    if (ret && typeof ret.error === "string") S.err = errText(ret.error);
    load();
  }
  function hide() { stopWait(); S = null; }

  (window.NOInboxScreenList = window.NOInboxScreenList || {})["messenger-settings"] = { channel: "messenger", look: "so-sms", show: show, hide: hide };
})();
