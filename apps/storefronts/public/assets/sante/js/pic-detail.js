/* The Product Information Center pages (ClickUp z8uq9mq1uk), this storefront's own file; the policy allows no inline script.
   The server draws every panel, so this only switches them: the tabs (and the links that name a tab), the URL's ?tab= and the browser's
   back and forward, the gallery's thumbnails, Share, the Download Resources dialog and the Copy Response buttons.
   With no script the tabs are plain links to ?tab=<id>. No product text is ever written as HTML here: only attributes and textContent. */
(function () {
  var page = document.querySelector("[data-md-page='pic-detail']");

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      ok ? resolve() : reject(new Error("copy"));
    });
  }

  /* Copy Response (the talking guide, Customer Q&A, marketing captions) */
  document.querySelectorAll("[data-pic-copy]").forEach(function (btn) {
    var label = btn.lastChild && btn.lastChild.nodeType === 3 ? btn.lastChild : null;
    btn.addEventListener("click", function () {
      var box = btn.closest("li") || btn.parentNode;
      var src = box && box.querySelector("[data-pic-copy-src]");
      if (!src) return;
      var original = label ? label.nodeValue : "";
      function say(t) { if (label) { label.nodeValue = t; setTimeout(function () { label.nodeValue = original; }, 1800); } }
      copyText(src.textContent || "").then(function () { say("Copied"); }, function () { say("Copy failed"); });
    });
  });

  if (!page) return;

  /* Tabs */
  var tabs = Array.prototype.slice.call(page.querySelectorAll("[role='tab']"));
  var panels = {};
  page.querySelectorAll("[data-pic-panel]").forEach(function (p) { panels[p.getAttribute("data-pic-panel")] = p; });
  function ids() { return tabs.map(function (t) { return t.getAttribute("data-pic-tab"); }); }
  function show(id) {
    if (ids().indexOf(id) < 0) id = "overview";
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-pic-tab") === id;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.setAttribute("tabindex", on ? "0" : "-1");
    });
    Object.keys(panels).forEach(function (k) { panels[k].hidden = k !== id; });
    return id;
  }
  function urlFor(id) {
    var u = new URL(window.location.href);
    if (id === "overview") u.searchParams.delete("tab"); else u.searchParams.set("tab", id);
    return u.pathname + (u.search || "") + u.hash;
  }
  function go(id, focus) {
    id = show(id);
    var next = urlFor(id);
    if (next !== window.location.pathname + window.location.search + window.location.hash) {
      try { window.history.pushState({ tab: id }, "", next); } catch (e) { /* the address stays; the tab still switches */ }
    }
    if (focus) { var t = page.querySelector("#pic-tab-" + id); if (t) t.focus(); }
    var bar = page.querySelector(".pic-tabbar");
    if (bar && !focus && bar.getBoundingClientRect().top < 0) bar.scrollIntoView({ block: "start" });
  }
  page.querySelectorAll("[data-pic-tab]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0) return;
      e.preventDefault();
      go(a.getAttribute("data-pic-tab") || "overview", a.getAttribute("role") === "tab");
    });
  });
  var list = page.querySelector("[data-pic-tabs]");
  if (list) {
    list.addEventListener("keydown", function (e) {
      var order = ids();
      var cur = order.indexOf(document.activeElement && document.activeElement.getAttribute("data-pic-tab"));
      if (cur < 0) return;
      var next = e.key === "ArrowRight" ? cur + 1 : e.key === "ArrowLeft" ? cur - 1 : e.key === "Home" ? 0 : e.key === "End" ? order.length - 1 : -1;
      if (next < 0) return;
      e.preventDefault();
      go(order[(next + order.length) % order.length], true);
    });
  }
  window.addEventListener("popstate", function () {
    show(new URL(window.location.href).searchParams.get("tab") || "overview");
  });
  /* keep the selected tab in view in the scrolling bar */
  var sel = page.querySelector("[role='tab'][aria-selected='true']");
  if (sel && list) {
    var lr = list.getBoundingClientRect(), sr = sel.getBoundingClientRect();
    if (sr.right > lr.right || sr.left < lr.left) list.scrollLeft += sr.left - lr.left - 16;
  }
  if (sel && sel.scrollIntoView && list && list.scrollWidth > list.clientWidth) list.scrollLeft = Math.max(0, sel.offsetLeft - 16);

  /* Gallery */
  var g = page.querySelector("[data-pic-gallery]");
  if (g) {
    var main = g.querySelector("[data-pic-main]");
    var thumbs = g.querySelectorAll(".pic-thumb");
    thumbs.forEach(function (b) {
      b.addEventListener("click", function () {
        if (main) { main.setAttribute("src", b.getAttribute("data-src") || ""); main.setAttribute("alt", b.getAttribute("data-alt") || ""); }
        thumbs.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      });
    });
  }

  /* Share: this page's address (members only, so no public link); the phone's own share sheet where there is one */
  var share = page.querySelector("[data-pic-share]");
  var msg = page.querySelector("[data-pic-share-msg]");
  function note(t) { if (msg) { msg.textContent = t; setTimeout(function () { msg.textContent = ""; }, 2500); } }
  if (share) {
    share.addEventListener("click", function () {
      var u = new URL(window.location.href); u.search = ""; u.hash = "";
      var url = u.toString();
      var title = (page.querySelector("h1") || {}).textContent || document.title;
      if (navigator.share) {
        navigator.share({ title: title, url: url }).catch(function (err) { if (!err || err.name !== "AbortError") copyText(url).then(function () { note("Link copied"); }, function () { note("Could not copy the link"); }); });
        return;
      }
      copyText(url).then(function () { note("Link copied"); }, function () { note("Could not copy the link"); });
    });
  }

  /* Download Resources dialog */
  var dlg = page.querySelector("[data-pic-dialog]");
  var open = page.querySelector("[data-pic-dl]");
  if (dlg && open && typeof dlg.showModal === "function") {
    open.addEventListener("click", function () { dlg.showModal(); });
    var close = dlg.querySelector("[data-pic-dl-close]");
    if (close) close.addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("close", function () { open.focus(); });
  } else if (open) {
    open.hidden = true;
  }
})();
