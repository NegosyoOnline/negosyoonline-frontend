/* Activation cards (ClickUp z8uq9n2utk, ruling ACTIVATION-CARD-IN-REGISTRATION): the card box of the Registration card (drawn for store-registrations.js) and the
   "Activation cards" pop-up of the Package orders screen. Reads the registration row's "activation_card" block {state: held|none|used, card_id, id_number, pin, free_left, needed, pin_unreadable};
   with no block (the switch is off, or an older API) nothing is drawn. The PIN is only text on the page: never in an address, storage, title, attribute, log or toast,
   and it is gone when the pop-up that shows it closes. API strings reach the page through textContent or D.el only. Plain ES5. */
(function () {
  var D = window.NOOwner;
  var C = { busy: false, slots: {} };
  var CARDS = "/sites/me/pack/activation-cards/";
  var STALE = "This card changed. It was reloaded, try again.";
  var NOT_NEEDED = "No activation card is needed for this buyer.";
  var UNREADABLE = "The PIN cannot be read. Do not use this card. Tell support.";
  var CSV_MAX = 1200000; /* the proxy takes 1,300,000 characters; 5,000 rows fit well under this */

  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function btn(label, cls, fn) { var b = h("button", "no-btn " + cls, label); b.setAttribute("type", "button"); if (fn) b.addEventListener("click", function () { fn(b); }); return b; }
  function str(v) { return typeof v === "string" ? v : ""; }
  function num(v) { return typeof v === "number" && isFinite(v) ? String(v) : "0"; }
  function msg(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  /* Django words a refusal in "fields" (the card file: fields.csv names the rows; never a value): that first, else the message */
  function why(res, fallback) {
    var f = res && res.data && res.data.fields, k = f && Object.keys(f)[0], v = k ? [].concat(f[k])[0] : "";
    return typeof v === "string" && v ? v : msg(res, fallback);
  }
  function cardPath(row, tail) { return "/sites/me/pack/registrations/" + encodeURIComponent(row.id) + "/card/" + tail; }
  function since(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try { return new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric" }).format(d); } catch (e) { return ""; }
  }

  /* No card held and the buyer needs one. An answer without "needed" (an older API) means needed; a held or used card is always shown. */
  function wanted(ac) { return !!ac && ac.state === "none" && ac.needed !== false; }

  /* The held card's PIN cannot be read: the card must not be used (said only by a one-registration answer) */
  function unreadable(ac) { return !!ac && ac.state === "held" && ac.pin_unreadable === true; }

  /* After a card write: back to the pop-up the card was in, or read the order again where the card is. */
  function after(hooks) { if (hooks && hooks.back) hooks.back(); else if (hooks && hooks.reload) hooks.reload(); }

  /* One card write. A "stale" 409 means another card is held now: say so and read again. */
  function send(path, body, done, fail) {
    if (C.busy) return;
    C.busy = true;
    D.call("POST", path, body, true).then(function (r) {
      C.busy = false;
      if (r.status === 401) return;
      if (r.ok) { done(r); return; }
      if (r.status === 409 && r.data && r.data.code === "stale") { D.toast(STALE, "", "error"); done(null); return; }
      fail(r);
    });
  }

  /* A centred confirm pop-up (the Orders screen's own shell): X or Esc leaves everything as it is. */
  function confirmPop(shell, opener, o) {
    var sx = shell(opener);
    sx.title(o.title, true);
    sx.dlg.classList.add("ac-pop");
    var go = btn(o.label, "no-btn-primary", function () {
      go.setAttribute("aria-busy", "true");
      send(o.path, o.body, function (r) {
        sx.close(false);
        if (r) D.toast(o.done);
        o.after();
      }, function (r) { go.removeAttribute("aria-busy"); D.toast("That did not work", why(r, "We could not save this. Please try again."), "error"); });
    });
    add(sx.dlg, h("p", "", o.text), add(h("div", "po-actions"), go));
  }

  /* ---- the box on the Registration card ---- */
  function fact(dl, k, v, copy) {
    var dd = h("dd", "rg-val");
    add(dd, h("span", "rg-v", v), copy(k, v));
    add(dl, h("dt", "", k), dd);
  }
  function draw(entry) {
    var slot = clear(entry.slot), row = entry.row, hooks = entry.hooks, ac = row.activation_card, working = row.status === "in_registration";
    if (!ac) return;
    var box = h("div", "ac");
    if (ac.state === "used") {
      if (!str(ac.id_number)) return;
      add(box, h("h4", "", "Card used: " + ac.id_number));
    } else if (ac.state === "held") {
      var dl = h("dl", "rg-facts"), pin = working ? str(ac.pin) : ""; /* a PIN only while the buyer is being registered */
      fact(dl, "ID number", str(ac.id_number), entry.copy);
      if (pin && !unreadable(ac)) fact(dl, "PIN", pin, entry.copy);
      var bad = null;
      if (working && unreadable(ac)) { bad = h("p", "ac-note ac-bad", UNREADABLE); bad.setAttribute("role", "alert"); }
      add(box, h("h4", "", "Activation card for this buyer"), dl, bad, h("p", "ac-note", "Held for " + row.name + ". No one else will get this card."));
      var links = h("div", "ac-links"), shell = hooks && hooks.shell;
      if (shell && working) links.appendChild(btn("This card does not work", "ac-link", function (b) {
        confirmPop(shell, b, { title: "This card does not work?", text: "Card " + str(ac.id_number) + " is set aside" + (unreadable(ac) || ac.needed === false ? "." : " and the next free card is held for " + row.name + "."), label: "Yes, set it aside", done: "Card set aside",
          path: cardPath(row, "not-working/"), body: { card_id: ac.card_id, confirm: true }, after: function () { after(hooks); } });
      }));
      if (shell) links.appendChild(btn("Put this card back", "ac-link", function (b) {
        confirmPop(shell, b, { title: "Put this card back?", text: "Only if this card was NOT typed at Santé. Card " + str(ac.id_number) + " becomes free again.", label: "Yes, put it back", done: "Card put back",
          path: cardPath(row, "put-back/"), body: { card_id: ac.card_id, confirm: true }, after: function () { after(hooks); } });
      }));
      box.appendChild(links);
    } else {
      if (ac.state !== "none") return;
      if (!wanted(ac)) { if (row.status === "registered") return; add(box, h("p", "ac-note ac-none", NOT_NEEDED)); } /* the line only until the buyer is registered */
      else if (!working) return; /* before Start there is nothing to show: Start holds the card */
      else add(box, h("h4", "", "Activation card for this buyer"));
      if (!wanted(ac)) { /* the one line is all there is */ }
      else if (ac.free_left === 0) add(box, h("p", "ac-note", "No free card left. Load more cards, or register without one."));
      else {
        add(box, h("p", "ac-note", "No card is held for " + row.name + " yet."), btn("Get a card", "no-btn-primary ac-get", function (b) {
          b.setAttribute("aria-busy", "true");
          send(cardPath(row, ""), {}, function () { after(hooks); }, function (r) {
            if (r.status === 409 && r.data && r.data.code === "card_not_needed") { D.toast(NOT_NEEDED); after(hooks); return; }
            b.removeAttribute("aria-busy"); D.toast("That did not work", why(r, "We could not get a card. Please try again."), "error");
          });
        }));
      }
    }
    slot.appendChild(box);
  }
  /* The slot at the top of the Registration card; null when the API sent no block. copy(label, text) is the card's own Copy button. */
  function box(row, hooks, copy) {
    if (!row.activation_card) return null;
    var entry = { slot: h("div", "ac-slot"), row: row, hooks: hooks, copy: copy };
    (C.slots[row.id] = C.slots[row.id] || []).push(entry);
    draw(entry);
    return entry.slot;
  }
  /* After Start the box is drawn at the top of the card while the screen is still down at the button: bring it into view. In a pop-up the view is the pop-up below its sticky head;
     in Show details it is the window, below the member site's top bar (.pdn) and above its bottom menu (.mbn, nothing where it is hidden). Both are measured, their heights change with the width.
     Instant, because Start opens another tab and a smooth scroll can stall on a page in the background. Focus stays. A slot that is hidden or off the page measures as nothing. */
  function popOf(entry) { return entry.slot.closest && entry.slot.closest(".po-dialog"); }
  function sizeOf(node) { return node && node.getBoundingClientRect ? node.getBoundingClientRect() : null; }
  function reveal(entry) {
    var ac = entry.row.activation_card, box = entry.slot.firstChild, r = sizeOf(box), dlg = popOf(entry), top, bottom, margin;
    if (!(ac.state === "held" || wanted(ac)) || !r || !r.height || !box.scrollIntoView) return;
    if (dlg) {
      var area = dlg.getBoundingClientRect(), head = sizeOf(dlg.querySelector(".po-dhead"));
      top = head ? head.bottom : area.top; bottom = area.bottom; margin = top - area.top;
    } else {
      var bar = sizeOf(document.querySelector(".pdn")), menu = sizeOf(document.querySelector(".mbn"));
      margin = top = bar ? bar.height : 0; bottom = menu && menu.height ? menu.top : window.innerHeight;
    }
    if (r.top >= top && r.bottom <= bottom) return;
    box.style.scrollMarginTop = (margin + 8) + "px";
    box.scrollIntoView({ block: "start", behavior: "instant" });
  }
  /* Draw every box of this row again (after Start, from its answer, without a reload), then show one: the pop-up's if the row has one on the page (the page behind it stays put). */
  function refresh(row) {
    var all = C.slots[row.id] || [];
    all.forEach(draw);
    var popped = all.filter(function (entry) { var r = popOf(entry) && sizeOf(entry.slot.firstChild); return !!(r && r.height); });
    (popped.length ? popped : all).forEach(reveal);
  }

  /* ---- the "Activation cards" pop-up ---- */
  /* true when the store has activation cards switched on (the list answers 200); anything else hides the button */
  function available() { return D.call("GET", CARDS, null, true).then(function (r) { return r.status === 200; }); }

  function open(shell, opener) {
    var sx = shell(opener).wide(), stamp = 0;
    function reopen() { open(shell, opener); }
    function head() { sx.title("Activation cards", true); sx.dlg.classList.add("ac-pop"); return sx.dlg; }
    function live() { return sx.dlg.parentNode !== null; }
    function error(text) { var p = h("p", "po-error", text); p.setAttribute("role", "alert"); return p; }

    function main() {
      var mine = ++stamp;
      add(head(), h("p", "po-sub", "Loading…"));
      D.call("GET", CARDS, null, true).then(function (r) {
        if (mine !== stamp || !live() || r.status === 401) return;
        var dlg = head();
        if (!r.ok) { add(dlg, error(msg(r, "We could not load the cards. Please try again.")), add(h("div", "po-actions"), btn("Try again", "no-btn-primary", main))); return; }
        var d = r.data || {}, n = d.counts || {}, grid = h("div", "ac-counts");
        [["Free", n.free], ["Held", n.held], ["Used", n.used], ["Not working", n.not_working]].forEach(function (x) {
          add(grid, add(h("div", "ac-count"), h("strong", "", num(x[1])), h("span", "", x[0])));
        });
        add(dlg, grid, add(h("div", "po-actions"), btn("Load cards", "no-btn-primary", load)));
        var held = (Array.isArray(d.held) ? d.held : []).filter(function (c) { return c && c.needs_decision === true; });
        if (held.length) {
          add(dlg, h("h3", "ac-h", "Held cards to check"), list(held, "Put this card back", function (c, b) {
            confirmPop(shell, b, { title: "Put this card back?", text: "Only if this card was NOT typed at Santé. Card " + str(c.id_number) + " becomes free again.", label: "Yes, put it back", done: "Card put back",
              path: cardPath({ id: str(c.member_id) }, "put-back/"), body: { card_id: c.card_id, confirm: true }, after: reopen });
          }));
        }
        var bad = Array.isArray(d.not_working) ? d.not_working : [];
        if (bad.length) {
          add(dlg, h("h3", "ac-h", "Cards that did not work"), list(bad, "Put back", function (c, b) {
            confirmPop(shell, b, { title: "Put this card back?", text: "Card " + str(c.id_number) + " becomes free again and can be given to a buyer.", label: "Yes, put it back", done: "Card put back",
              path: CARDS + encodeURIComponent(c.card_id) + "/restore/", body: { confirm: true }, after: reopen });
          }));
        }
      });
    }
    function list(rows, label, act) {
      var ul = h("ul", "ac-list");
      rows.forEach(function (c) {
        var who = [str(c.buyer_name), str(c.order_number) ? "Order " + c.order_number : "", since(c.since) ? "Since " + since(c.since) : ""].filter(Boolean).join(" · ");
        add(ul, add(h("li"), add(h("div", "ac-who"), h("strong", "", str(c.id_number)), h("span", "", who)), btn(label, "no-btn-ghost", function (b) { act(c, b); })));
      });
      return ul;
    }

    /* Load cards: pick the file, see counts only, confirm. The text is kept only in this function and sent twice (preview, then load). */
    function load() {
      var csv = "", busy = false, seq = 0; /* seq: only the newest count answer is drawn */
      stamp++;
      var dlg = head(), out = h("div", "ac-load"), pick = D.el("input", { type: "file", id: "ac-file", accept: ".csv,text/csv", "class": "ac-file" }), lab = h("label", "no-btn no-btn-ghost ac-pick", "Choose the card file");
      lab.setAttribute("for", "ac-file");
      add(dlg, h("p", "", "Choose your card list (a .csv file with ID, PIN, Package and Status). Nothing is saved until you press Confirm."), pick, lab, out);
      function fail(text) { add(clear(out), error(text)); }
      pick.addEventListener("change", function () {
        var f = pick.files && pick.files[0];
        pick.value = ""; /* the same file can be chosen again */
        if (!f || busy) return;
        if (!/\.csv$/i.test(f.name || "")) return fail("Choose a .csv file.");
        if (f.size > CSV_MAX) return fail("That file is too large.");
        seq++; busy = true; add(clear(out), h("p", "po-sub", "Checking the file…"));
        f.text().then(function (text) {
          if (JSON.stringify(text).length > CSV_MAX) { busy = false; return fail("That file is too large."); }
          csv = text;
          D.call("POST", CARDS + "load/", { csv: csv, confirm: false }, true).then(function (r) {
            busy = false;
            if (!live() || r.status === 401) return;
            if (!r.ok) { csv = ""; return fail(why(r, "We could not read that file. Please try again.")); }
            preview(r.data || {});
          });
        }, function () { busy = false; fail("We could not read that file. Please try again."); });
      });
      function counts(d) {
        var dl = h("dl", "po-facts");
        [["New cards to add", d.added], ["Of these, free", d.free], ["Of these, already used", d.used], ["Already loaded (left as they are)", d.already_loaded]].forEach(function (x) {
          if (typeof x[1] === "number") add(dl, h("dt", "", x[0]), h("dd", "", String(x[1])));
        });
        return dl;
      }
      function preview(d) {
        var values = (Array.isArray(d.packages) ? d.packages : []).filter(function (v) { return typeof v === "string"; }), chosen = [], boxes = [], sending = false;
        var several = values.length > 1, ready = !several; /* ready: the counts on screen are for what Confirm would load */
        var numbers = h("div", "ac-numbers"), note = h("div");
        function picked() { return values.filter(function (v) { return chosen.indexOf(v) >= 0; }); }
        function able(on) { ready = on; go.disabled = !on; if (on) go.removeAttribute("disabled"); else go.setAttribute("disabled", "disabled"); }
        function show(x) { clear(numbers).appendChild(counts(x)); }
        function ask() { add(clear(numbers), h("p", "po-sub", "Tick a package to see the counts.")); }
        /* a tick changed: the counts for the ticked packages are asked again (nothing is saved); a late older answer is dropped */
        function recount() {
          var mine = ++seq;
          able(false); clear(note);
          if (!chosen.length) { ask(); return; }
          add(clear(numbers), h("p", "po-sub", "Counting…"));
          D.call("POST", CARDS + "load/", { csv: csv, confirm: false, packages: picked() }, true).then(function (r) {
            if (mine !== seq || !live() || r.status === 401) return;
            if (!r.ok) { clear(numbers); note.appendChild(error(why(r, "We could not count those cards. Please try again."))); return; }
            show(r.data || {}); able(true);
          });
        }
        clear(out);
        if (several) {
          var fs = h("fieldset", "ac-packs"); fs.appendChild(h("legend", "", "The file has more than one Package. Which ones are for this pack?"));
          values.forEach(function (v) {
            var l = h("label", "ac-check"), i = D.el("input", { type: "checkbox" });
            i.addEventListener("change", function () {
              if (sending) return;
              var at = chosen.indexOf(v);
              if (i.checked && at < 0) chosen.push(v); else if (!i.checked && at >= 0) chosen.splice(at, 1);
              recount();
            });
            boxes.push(i);
            add(fs, add(l, i, h("span", "", v || "(empty)")));
          });
          out.appendChild(fs);
          ask();
        } else show(d);
        function hold(on) { sending = on; boxes.forEach(function (i) { i.disabled = on; }); }
        var go = btn("Confirm", "no-btn-primary", function () {
          if (busy || !ready || !csv) return;
          clear(note);
          busy = true; hold(true); go.setAttribute("aria-busy", "true");
          var body = { csv: csv, confirm: true };
          if (several) body.packages = picked();
          D.call("POST", CARDS + "load/", body, true).then(function (r) {
            busy = false; hold(false); go.removeAttribute("aria-busy");
            if (r.status === 401) return;
            if (!r.ok) { note.appendChild(error(why(r, "We could not load the cards. Please try again."))); return; }
            csv = ""; D.toast("Cards loaded");
            if (live()) main();
          });
        });
        able(ready);
        add(out, numbers, note, add(h("div", "po-actions"), go));
      }
    }
    main();
  }

  window.NOCards = { wanted: wanted, unreadable: unreadable, box: box, refresh: refresh, available: available, open: open, reset: function () { C.busy = false; C.slots = {}; } };
})();
