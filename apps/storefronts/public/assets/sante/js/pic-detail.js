/* The Product Information Center pages (ClickUp z8uq9mq1uk), this storefront's own file; the policy allows no inline script.
   The server draws every panel, so this only switches them: the tabs (and the links that name a tab), the URL's ?tab= and the browser's
   back and forward, the gallery's thumbnails (photos and videos), the video tiles' in-place player, Share, the Download Resources dialog and the Copy Response buttons.
   Variant selectors (PIC display groups, ClickUp z8uq9mqc4d): each option is a plain link to that item's own page; a click fetches that page (same origin, same session),
   swaps the hero and the panels for the fetched ones and pushes its address; Back and forward restore. A failed fetch just follows the link.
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
  function bindCopy(root) {
  root.querySelectorAll("[data-pic-copy]").forEach(function (btn) {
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
  }
  if (!page) { bindCopy(document); return; }
  var ui = null, token = 0, curPath = window.location.pathname, cspHandler = null;

  function bind() {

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
  ui = { show: show };
  /* keep the selected tab in view in the scrolling bar */
  var sel = page.querySelector("[role='tab'][aria-selected='true']");
  if (sel && list) {
    var lr = list.getBoundingClientRect(), sr = sel.getBoundingClientRect();
    if (sr.right > lr.right || sr.left < lr.left) list.scrollLeft += sr.left - lr.left - 16;
  }
  if (sel && sel.scrollIntoView && list && list.scrollWidth > list.clientWidth) list.scrollLeft = Math.max(0, sel.offsetLeft - 16);

  /* Videos: every tile plays the Academy's Bunny Stream embed in place on click (the player loads only then, and never autoplays). A video that cannot
     be framed (the policy refuses it, or the frame errors) is dropped, never left as an empty box: its tile or row goes, then its thumbnail, and the
     whole education section when no video is left. */
  function mount(frame) {
    var embed = frame.getAttribute("data-embed");
    if (!embed || frame.querySelector("iframe")) return false;
    var f = document.createElement("iframe");
    f.className = "pic-video-iframe";
    f.src = embed;
    f.title = frame.getAttribute("data-title") || "Video";
    f.setAttribute("allow", "fullscreen; picture-in-picture; encrypted-media");
    f.setAttribute("allowfullscreen", "");
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
    f.addEventListener("error", function () { drop(frame); });
    frame.appendChild(f);
    frame.classList.add("is-playing");
    f.focus();
    return true;
  }
  function unmount(frame) {
    var f = frame.querySelector("iframe");
    if (f) { f.remove(); frame.classList.remove("is-playing"); }
  }
  function drop(frame) {
    var stage = frame.closest("[data-pic-svideo]");
    if (stage) {
      var idx = stage.getAttribute("data-pic-svideo");
      var thumb = page.querySelector(".pic-thumb[data-video='" + idx + "']");
      var li = thumb && thumb.closest("li");
      stage.remove();
      if (li) li.remove();
      var first = page.querySelector(".pic-thumb[data-src]");
      if (first) first.click(); else if (page.querySelector("[data-pic-main]")) page.querySelector("[data-pic-main]").hidden = false;
      return;
    }
    var block = frame.closest(".pic-video");
    var item = block && block.closest("li");
    var section = frame.closest(".pic-edu");
    if (item && item.parentNode && item.parentNode.classList.contains("pic-edu-list")) {
      var list = item.parentNode;
      item.remove();
      if (!list.children.length) { var more = section && section.querySelector(".pic-edu-more"); if (more) more.remove(); list.remove(); }
    } else if (block) {
      block.remove();
    }
    if (section && !section.querySelector(".pic-video")) section.remove();
  }
  page.querySelectorAll("[data-pic-vframe]").forEach(function (frame) {
    var link = frame.querySelector("[data-pic-play]");
    if (!link) return;
    link.addEventListener("click", function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0) return;
      if (mount(frame)) e.preventDefault();
    });
  });
  if (cspHandler) document.removeEventListener("securitypolicyviolation", cspHandler);
  cspHandler = function (e) {
    if (!/^(frame|child)-src/.test(e.violatedDirective || "")) return;
    page.querySelectorAll("[data-pic-vframe] iframe").forEach(function (f) { drop(f.parentNode); });
  };
  document.addEventListener("securitypolicyviolation", cspHandler);

  /* Gallery: photos swap the stage image; a video thumbnail shows that video's tile in the stage (and stops any playing one) */
  var g = page.querySelector("[data-pic-gallery]");
  if (g) {
    var main = g.querySelector("[data-pic-main]");
    var thumbs = g.querySelectorAll(".pic-thumb");
    var svideos = g.querySelectorAll("[data-pic-svideo]");
    function showStage(video) {
      svideos.forEach(function (v) {
        var on = video !== null && v.getAttribute("data-pic-svideo") === video;
        v.hidden = !on;
        if (!on) { var fr = v.querySelector("[data-pic-vframe]"); if (fr) unmount(fr); }
      });
      if (main) main.hidden = video !== null;
    }
    thumbs.forEach(function (b) {
      b.addEventListener("click", function () {
        var video = b.getAttribute("data-video");
        showStage(video);
        if (video === null && main) { main.setAttribute("src", b.getAttribute("data-src") || ""); main.setAttribute("alt", b.getAttribute("data-alt") || ""); }
        thumbs.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      });
    });
  }

  /* Share: this page's address (members only, so no public link); the phone's own share sheet where there is one */
  var share = page.querySelector("[data-pic-share]");
  var msg = page.querySelector("[data-pic-share-msg]");
  function note(t) { if (window.NOToast) { window.NOToast(t, "", /^Could not/.test(t) ? "error" : ""); return; } if (msg) { msg.textContent = t; setTimeout(function () { msg.textContent = ""; }, 2500); } }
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

  /* Variant selectors: one tab stop per group (the selected option), the other options reached with the arrow keys */
  bindCopy(page);
  page.querySelectorAll("[data-pic-vgroup]").forEach(function (grp) {
    var opts = Array.prototype.slice.call(grp.querySelectorAll("a[data-pic-variant]"));
    var on = opts.filter(function (o) { return o.getAttribute("aria-checked") === "true"; })[0] || opts[0];
    opts.forEach(function (o) { o.setAttribute("tabindex", o === on ? "0" : "-1"); });
  });
  }
  bind();

  /* Swap the page for the fetched one: the hero (photo, Product at a Glance, middle column, order link) and every panel come from that item's own page, so they always agree. */
  function swapTo(href, push, groupIndex) {
    var my = ++token;
    page.classList.add("is-swapping");
    page.setAttribute("aria-busy", "true");
    fetch(href, { credentials: "same-origin", headers: { Accept: "text/html" } }).then(function (r) {
      if (!r.ok || !/text\/html/.test(r.headers.get("content-type") || "")) throw new Error("status");
      return r.text();
    }).then(function (text) {
      if (my !== token) return;
      var doc = new DOMParser().parseFromString(text, "text/html");
      var next = doc.querySelector("[data-md-page='pic-detail']");
      if (!next || !next.querySelector(".pic-hero")) throw new Error("page");
      var nodes = Array.prototype.map.call(next.childNodes, function (n) { return document.importNode(n, true); });
      page.replaceChildren.apply(page, nodes);
      page.setAttribute("data-pic-slug", next.getAttribute("data-pic-slug") || "");
      if (doc.title) document.title = doc.title;
      var u = new URL(href, window.location.href);
      var sel = next.querySelector("[role='tab'][aria-selected='true']");
      var id = (sel && sel.getAttribute("data-pic-tab")) || "overview";
      u.search = id === "overview" ? "" : "?tab=" + encodeURIComponent(id);
      var final = u.pathname + u.search + u.hash;
      if (push) { try { window.history.pushState({ slug: page.getAttribute("data-pic-slug") }, "", final); } catch { /* the address stays */ } }
      else if (final !== window.location.pathname + window.location.search + window.location.hash) { try { window.history.replaceState(window.history.state, "", final); } catch { /* ignore */ } }
      curPath = u.pathname;
      bind();
      var groups = page.querySelectorAll("[data-pic-vgroup]");
      var on = groups[groupIndex] && groups[groupIndex].querySelector("a[aria-checked='true']");
      if (on) on.focus();
    }).catch(function () {
      if (my === token) window.location.assign(href);
    }).then(function () {
      if (my === token) { page.classList.remove("is-swapping"); page.removeAttribute("aria-busy"); }
    });
  }
  page.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-pic-variant]");
    if (!a || !page.contains(a)) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0) return;
    e.preventDefault();
    if (a.getAttribute("aria-checked") === "true") return;
    var grp = a.closest("[data-pic-vgroup]");
    var idx = Array.prototype.indexOf.call(page.querySelectorAll("[data-pic-vgroup]"), grp);
    var u = new URL(a.href, window.location.href);
    var t = new URL(window.location.href).searchParams.get("tab");
    u.search = t ? "?tab=" + encodeURIComponent(t) : "";
    swapTo(u.pathname + u.search, true, idx);
  });
  page.addEventListener("keydown", function (e) {
    var a = e.target.closest && e.target.closest("a[data-pic-variant]");
    if (!a) return;
    if (e.key === " ") { e.preventDefault(); a.click(); return; }
    var step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    var opts = Array.prototype.slice.call(a.closest("[data-pic-vgroup]").querySelectorAll("a[data-pic-variant]"));
    if (opts.length < 2) return;
    e.preventDefault();
    var to = opts[(opts.indexOf(a) + step + opts.length) % opts.length];
    to.click(); /* a radio group selects as it moves; the swap puts the focus back on the newly selected option */
  });
  window.addEventListener("popstate", function () {
    var u = new URL(window.location.href);
    if (u.pathname !== curPath) { swapTo(u.pathname + u.search, false, -1); return; }
    if (ui) ui.show(u.searchParams.get("tab") || "overview");
  });
})();
