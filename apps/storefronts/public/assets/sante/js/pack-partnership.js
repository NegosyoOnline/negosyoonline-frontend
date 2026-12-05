/* Partner HQ (/dashboard/partnership/), after TWCinc app/static/dashboard/subscriber/js/partnership.js: the menu items (with a
   #prospects | #team | #academy | #media | #legacy | #settings deep link), the search and stage chips over the rows the page already drew,
   and Copy for the referral link with a toast. No data is fetched and nothing is written as HTML: text and attributes only. */
(function () {
  /* the Partnership page and the owner's store pages draw the same frame (hero, menu, body): the referral Copy and the toast work on all of them; the menu switches the body in place on the Partnership page only */
  var root = document.querySelector(".phq");
  if (!root) return;
  var NAMES = ["prospects", "team", "academy", "media", "legacy", "settings"];
  /* Legacy Distributor (ClickUp z8uq9mq99c): its section is on the page only for the one allowed account, so #legacy elsewhere falls to Prospects; its screen mounts when the item opens and unmounts when another opens */
  var legacyOn = false;
  function legacy(on) {
    var m = window.NOStoreDistributors, panel = root.querySelector("#phq-legacy-panel");
    if (!m || !panel || typeof m.mount !== "function") return;
    if (on && !legacyOn) { legacyOn = true; try { m.mount(panel, { D: window.NOOwner }); } catch (e) { legacyOn = false; } }
    else if (!on && legacyOn) { legacyOn = false; try { m.unmount(); } catch (e) { /* a module's own failure never breaks the page */ } }
  }

  /* a phone: the hero would fill the first screen, so the chosen body is brought into view (on a store page, on a #tab address and when a menu item is tapped); a plain /dashboard/partnership/ keeps the hero on top */
  var bodyCol = root.querySelector(".phq-body");
  function toBody() {
    if (!bodyCol || !window.matchMedia || !window.matchMedia("(max-width: 899px)").matches) return;
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    try { bodyCol.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" }); } catch (e) { bodyCol.scrollIntoView(); }
  }
  function show(name) {
    if (NAMES.indexOf(name) === -1 || !root.querySelector('[data-phq-sec="' + name + '"]')) name = "prospects";
    root.querySelectorAll("[data-phq-sec]").forEach(function (s) { s.hidden = s.getAttribute("data-phq-sec") !== name; });
    root.querySelectorAll("button[data-phq-tab]").forEach(function (t) {
      var on = t.getAttribute("data-phq-tab") === name;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    legacy(name === "legacy");
  }
  root.querySelectorAll("button[data-phq-tab]").forEach(function (t) {
    t.addEventListener("click", function () {
      var name = t.getAttribute("data-phq-tab");
      show(name);
      toBody();
      try { history.replaceState(null, "", "#" + name); } catch {}
    });
  });
  /* a bare /dashboard/partnership/ (no #section, no query) lands on Referral Links (Coach Ed, 2026-12-06, REFLINKS-DEFAULT-LANDING). The server cannot see the #hash, so this is done here, and #prospects, #team, #academy, #media, #settings and the Media filters (?...#media) are untouched. */
  if (root.querySelector("[data-phq-sec]") && !location.hash && !location.search) { location.replace("/dashboard/partnership/referral-links/"); return; }
  if (root.querySelector("[data-phq-sec]")) {
    show(location.hash.replace("#", ""));
    if (NAMES.indexOf(location.hash.replace("#", "")) !== -1) toBody();
    window.addEventListener("hashchange", function () { show(location.hash.replace("#", "")); });
  } else toBody();

  /* search + chips: each table filters its own rows */
  ["prospects", "team"].forEach(function (key) {
    var body = root.querySelector("[data-phq-body='" + key + "']");
    if (!body) return;
    var search = root.querySelector("[data-phq-search='" + key + "']");
    var chips = root.querySelector("[data-phq-chips='" + key + "']");
    var none = root.querySelector("[data-phq-none='" + key + "']");
    var attr = key === "prospects" ? "data-stage" : "data-type";
    var chip = "";
    function apply() {
      var q = search ? search.value.trim().toLowerCase() : "";
      var shown = 0;
      body.querySelectorAll("[data-phq-row]").forEach(function (r) {
        var ok = (!chip || r.getAttribute(attr) === chip) && (!q || (r.getAttribute("data-text") || "").indexOf(q) !== -1);
        r.hidden = !ok;
        if (ok) shown += 1;
      });
      if (none) none.hidden = shown !== 0;
    }
    if (search) search.addEventListener("input", apply);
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
  /* Share (Referral Links): the phone's share sheet where there is one, else the link is copied. Closing the sheet is not an error. */
  root.querySelectorAll("[data-phq-share]").forEach(function (b) {
    b.addEventListener("click", function () {
      var url = b.getAttribute("data-phq-share") || "";
      if (navigator.share) {
        navigator.share({ title: b.getAttribute("data-phq-title") || "Santé", url: url }).catch(function (e) {
          if (!e || e.name !== "AbortError") copy(url, b.getAttribute("data-phq-msg") || "Copied.");
        });
      } else copy(url, b.getAttribute("data-phq-msg") || "Copied.");
    });
  });
})();
