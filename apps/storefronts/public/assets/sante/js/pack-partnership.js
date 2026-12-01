/* Partner HQ (/dashboard/partnership/), after TWCinc app/static/dashboard/subscriber/js/partnership.js: the section tabs (with a
   #prospects | #team | #academy | #media | #settings deep link), the search and stage chips over the rows the page already drew,
   and Copy for the referral link with a toast. No data is fetched and nothing is written as HTML: text and attributes only. */
(function () {
  var root = document.querySelector("[data-md-page='partnership']");
  if (!root) return;
  var NAMES = ["prospects", "team", "academy", "media", "settings"];

  function show(name) {
    if (NAMES.indexOf(name) === -1) name = "prospects";
    root.querySelectorAll("[data-phq-sec]").forEach(function (s) { s.hidden = s.getAttribute("data-phq-sec") !== name; });
    root.querySelectorAll("button[data-phq-tab]").forEach(function (t) {
      var on = t.getAttribute("data-phq-tab") === name;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
  }
  /* the tab row scrolls sideways on a phone: the active tab is brought into view (row only, never the page) and a fade shows on the side that has more */
  var row = root.querySelector("[data-phq-tabs]");
  function fades() {
    if (!row) return;
    row.classList.toggle("more-l", row.scrollLeft > 4);
    row.classList.toggle("more-r", row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
  }
  function reveal() {
    if (!row) return;
    var on = row.querySelector(".sec-tab.active");
    if (on) row.scrollLeft = Math.max(0, on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2);
    fades();
  }
  if (row) { row.addEventListener("scroll", fades, { passive: true }); window.addEventListener("resize", fades); }
  root.querySelectorAll("button[data-phq-tab]").forEach(function (t) {
    t.addEventListener("click", function () {
      var name = t.getAttribute("data-phq-tab");
      show(name);
      reveal();
      try { history.replaceState(null, "", "#" + name); } catch {}
    });
  });
  show(location.hash.replace("#", ""));
  reveal();
  window.addEventListener("hashchange", function () { show(location.hash.replace("#", "")); reveal(); });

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
    if (chips) chips.querySelectorAll(".chip").forEach(function (c) {
      c.addEventListener("click", function () {
        chips.querySelectorAll(".chip").forEach(function (o) { o.classList.remove("on"); });
        c.classList.add("on");
        chip = c.getAttribute("data-stage") || "";
        apply();
      });
    });
  });

  /* copy + toast */
  var toast = document.getElementById("phq-toast");
  var timer;
  function say(msg) {
    if (!toast) return;
    document.getElementById("phq-toast-msg").textContent = msg;
    toast.classList.add("show");
    clearTimeout(timer);
    timer = setTimeout(function () { toast.classList.remove("show"); }, 2400);
  }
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
