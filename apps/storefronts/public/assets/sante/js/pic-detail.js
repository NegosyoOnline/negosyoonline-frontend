/* The Product Information Center pages (ClickUp z8uq9mq1uk), this storefront's own file; the policy allows no inline script.
   The server draws every panel, so this only switches them: the tabs (and the links that name a tab), the URL's ?tab= and the browser's
   back and forward, the gallery's thumbnails (photos and videos), the video tiles' in-place player, Share, the Download Resources dialog and the Copy Response buttons.
   Variant selectors (PIC display groups, ClickUp z8uq9mqc4d): each option is a native radio (one per option group, data-href = that item's own page); choosing one fetches that page (same origin, same session),
   swaps the hero and the panels for the fetched ones and pushes its address; Back and forward restore. A failed fetch loads that page the ordinary way.
   With no script the tabs are plain links to ?tab=<id>. No product text is ever written as HTML here: only attributes and textContent. */
(function () {
  var page = document.querySelector("[data-md-page='pic-detail']");

/* Copied verbatim from public/assets/sante/js/pack-landing.js (the membership pack funnel hero video), Coach Ed 2026-12-07 (PRODUCT-VIDEO-SAME-AS-PACK-FUNNEL). */
/* Bunny player.js, shared by the hero video and the reels. Bunny's embed speaks the player.js postMessage protocol, so raw messages go to the
   iframe (targetOrigin = the iframe's own origin, no library) and the "ready" reply is accepted only from that origin and that window.
   restart() is the green play button: from 0:00, with sound, no loop. If the player has not announced "ready" yet the messages could be
   dropped, so the fallback reloads the same URL with muted=false&autoplay=true&loop=false, which also starts at 0:00 with sound. */
var bunny=function(fr){
var origin="",ready=false;
try{origin=new URL(fr.src).origin;}catch{return null;}
var send=function(m,v){
var o={context:"player.js",version:"0.0.11",method:m};
if(v!==undefined){o.value=v;}
try{fr.contentWindow.postMessage(JSON.stringify(o),origin);}catch{}
};
var onMsg=function(e){
if(e.origin!==origin||e.source!==fr.contentWindow){return;}
var d=e.data;
if(typeof d==="string"){try{d=JSON.parse(d);}catch{return;}}
if(d&&d.context==="player.js"&&d.event==="ready"){ready=true;}
};
window.addEventListener("message",onMsg);
var listen=function(){send("addEventListener","ready");};
fr.addEventListener("load",listen);
listen();
return{
restart:function(){
if(ready){
send("setLoop",false);send("setCurrentTime",0);send("unmute");send("setVolume",100);send("play");
}else{
var u=new URL(fr.src);u.searchParams.set("muted","false");u.searchParams.set("autoplay","true");u.searchParams.set("loop","false");
fr.src=u.toString();
}
},
/* added here (not in the funnel): pause() for when the Overview panel is hidden; never resumed automatically */
pause:function(){send("pause");},
destroy:function(){window.removeEventListener("message",onMsg);}
};
};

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
  var players = [];
  var autoPlayers = [];
  var ui = null, token = 0, curPath = window.location.pathname, cspHandler = null;

  function bind() {
  players.forEach(function (b) { b.destroy(); });
  players = []; autoPlayers = [];

  /* Tabs */
  var tabs = Array.prototype.slice.call(page.querySelectorAll("[role='tab']"));
  var panels = {};
  page.querySelectorAll("[data-pic-panel]").forEach(function (p) { panels[p.getAttribute("data-pic-panel")] = p; });
  function ids() { return tabs.map(function (t) { return t.getAttribute("data-pic-tab"); }); }
  function show(id) {
    if (id === "nutrition") id = "ingredients";
    if (ids().indexOf(id) < 0) id = "overview";
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-pic-tab") === id;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.setAttribute("tabindex", on ? "0" : "-1");
      t.classList.toggle("active", on);
    });
    Object.keys(panels).forEach(function (k) {
      panels[k].hidden = k !== id;
      if (k !== id) panels[k].querySelectorAll("[data-pic-vframe]:not([data-pic-auto])").forEach(unmount);
    });
    /* a hidden panel's autoplaying video is paused (player.js "pause"; the iframe stays, and nothing resumes it when the panel is shown again) */
    autoPlayers.forEach(function (a) { var pn = a.frame.closest("[data-pic-panel]"); if (pn && pn.hidden) a.bn.pause(); });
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
    var bar = page.querySelector(".pic-vm");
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
      var next = e.key === "ArrowDown" || e.key === "ArrowRight" ? cur + 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? cur - 1 : e.key === "Home" ? 0 : e.key === "End" ? order.length - 1 : -1;
      if (next < 0) return;
      e.preventDefault();
      go(order[(next + order.length) % order.length], true);
    });
  }
  ui = { show: show };
  /* Videos: every tile plays the Academy's Bunny Stream embed in place on click (the player loads only then, and never autoplays). A video that cannot
     be framed (the policy refuses it, or the frame errors) is dropped, never left as an empty box: its tile or row goes, then its thumbnail, and the
     whole education section when no video is left. */
  function mount(frame) {
    var embed = frame.getAttribute("data-embed");
    if (!embed || frame.querySelector("iframe")) return false;
    var f = document.createElement("iframe");
    f.className = "pic-video-iframe";
    /* the funnel's query (pack-page.ts VIDEO_EMBED_URL) with sound: a click-to-play tile starts at 0:00, no loop, never muted */
    try {
      var eu = new URL(embed);
      [["autoplay", "true"], ["loop", "false"], ["muted", "false"], ["preload", "true"], ["responsive", "true"], ["playsinline", "true"], ["disableIosPlayer", "true"]].forEach(function (kv) { eu.searchParams.set(kv[0], kv[1]); });
      f.src = eu.toString();
    } catch { f.src = embed; }
    f.title = frame.getAttribute("data-title") || "Video";
    f.setAttribute("allow", "accelerometer;gyroscope;autoplay;encrypted-media;picture-in-picture;fullscreen;");
    f.setAttribute("allowfullscreen", "true");
    f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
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
    var media = frame.closest(".pic-media-item");
    if (media) { media.remove(); return; }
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
  /* The Overview video autoplays muted (the iframe is in the page); the green button restarts it from 0:00 with sound, no loop, then goes, so Bunny's controls take over
     (the funnel's hero handler, pack-landing.js). */
  page.querySelectorAll("[data-pic-auto]").forEach(function (frame) {
    var btn = frame.querySelector("[data-pic-restart]");
    var fr = frame.querySelector("iframe");
    var bn = btn && fr ? bunny(fr) : null;
    if (!bn) return;
    players.push(bn);
    autoPlayers.push({ frame: frame, bn: bn });
    btn.addEventListener("click", function () { bn.restart(); btn.hidden = true; btn.remove(); });
  });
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

  /* Health topic popup: Learn More loads that topic's own page (same origin, same session) and shows its sections in the dialog; the nodes are imported, never
     written as HTML. A topic page with no sections (or one that cannot be loaded) shows the topic's summary only. Without script the link opens that page. */
  var tdlg = page.querySelector("[data-pic-topic-dialog]");
  if (tdlg && typeof tdlg.showModal === "function") {
    var tbody = tdlg.querySelector("[data-pic-topic-body]");
    var ttitle = tdlg.querySelector("[data-pic-topic-title]");
    var tcache = {};
    var tlast = null;
    var fill = function (nodes, summary) {
      tbody.replaceChildren();
      if (nodes.length) { nodes.forEach(function (n) { tbody.appendChild(n); }); bindCopy(tbody); }
      else { var sp = document.createElement("p"); sp.textContent = summary; tbody.appendChild(sp); }
    };
    page.querySelectorAll("[data-pic-topic]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0) return;
        e.preventDefault();
        tlast = a;
        var card = a.closest(".pic-topic");
        var name = card && card.querySelector("h3") ? card.querySelector("h3").textContent : "";
        var sum = card && card.querySelector(".pic-topic-bd p") ? card.querySelector(".pic-topic-bd p").textContent : "";
        var href = a.getAttribute("href");
        ttitle.textContent = name;
        tbody.replaceChildren();
        var wait = document.createElement("p"); wait.textContent = "Loading..."; tbody.appendChild(wait);
        tdlg.showModal();
        if (!tcache[href]) {
          tcache[href] = fetch(href, { credentials: "same-origin", headers: { Accept: "text/html" } }).then(function (r) {
            if (!r.ok || !/text\/html/.test(r.headers.get("content-type") || "")) throw new Error("status");
            return r.text();
          }).then(function (text) {
            var doc = new DOMParser().parseFromString(text, "text/html");
            return Array.prototype.slice.call(doc.querySelectorAll("[data-md-page='pic-topic'] section.pic-card"));
          }).catch(function () { return []; });
        }
        tcache[href].then(function (secs) {
          if (!tdlg.open || ttitle.textContent !== name) return;
          fill(secs.map(function (n) { return document.importNode(n, true); }), sum);
        });
      });
    });
    var tclose = tdlg.querySelector("[data-pic-topic-close]");
    if (tclose) tclose.addEventListener("click", function () { tdlg.close(); });
    tdlg.addEventListener("click", function (e) { if (e.target === tdlg) tdlg.close(); });
    tdlg.addEventListener("close", function () { if (tlast) tlast.focus(); });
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

  /* The Media Library's search and Type filter (the Partnership Media Library's design, scoped to this product; the cards are all drawn, this only hides the ones that do not match) */
  var mlib = page.querySelector("[data-pic-mlib]");
  if (mlib) {
    var mtools = mlib.querySelector("[data-pic-mtools]");
    var msearch = mlib.querySelector("[data-pic-msearch]");
    var mnone = mlib.querySelector("[data-pic-mnone]");
    var mtype = mlib.querySelector("select[name='type']");
    var mcards = Array.prototype.slice.call(mlib.querySelectorAll(".ml-card"));
    var applyMedia = function () {
      var q = (msearch ? msearch.value : "").trim().toLowerCase();
      var t = mtype ? mtype.value : "";
      var shown = 0;
      mcards.forEach(function (c) {
        var name = (c.querySelector(".ml-name") || { textContent: "" }).textContent.toLowerCase();
        var ok = (!q || name.indexOf(q) >= 0) && (!t || c.getAttribute("data-type") === t);
        c.hidden = !ok;
        if (ok) shown++;
      });
      if (mnone) mnone.hidden = shown > 0;
    };
    if (mtools) mtools.hidden = false;
    if (msearch) { msearch.addEventListener("input", applyMedia); msearch.addEventListener("keydown", function (e) { if (e.key === "Enter") e.preventDefault(); }); }
    if (mtype) mtype.addEventListener("change", applyMedia);
  }

  /* Variant selectors: native radios (the browser gives Tab into and out of a group and the arrow keys between enabled options) */
  bindCopy(page);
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
      if (window.PKSelect) window.PKSelect.init(page); /* the new panels' dropdowns */
      if (window.NOMediaInit) window.NOMediaInit(); /* and the new Media Library's popup and Copy */
      var groups = page.querySelectorAll("[data-pic-vgroup]");
      var on = groups[groupIndex] && groups[groupIndex].querySelector("input[data-pic-variant]:checked");
      if (on) on.focus();
    }).catch(function () {
      if (my === token) window.location.assign(href);
    }).then(function () {
      if (my === token) { page.classList.remove("is-swapping"); page.removeAttribute("aria-busy"); }
    });
  }
  page.addEventListener("change", function (e) {
    var r = e.target;
    if (!r || !r.matches || !r.matches("input[type='radio'][data-pic-variant]") || !r.checked || !page.contains(r)) return;
    var grp = r.closest("[data-pic-vgroup]");
    var idx = Array.prototype.indexOf.call(page.querySelectorAll("[data-pic-vgroup]"), grp);
    var u = new URL(r.getAttribute("data-href") || "", window.location.href);
    var t = new URL(window.location.href).searchParams.get("tab");
    u.search = t ? "?tab=" + encodeURIComponent(t) : "";
    swapTo(u.pathname + u.search, true, idx);
  });
  window.addEventListener("popstate", function () {
    var u = new URL(window.location.href);
    if (u.pathname !== curPath) { swapTo(u.pathname + u.search, false, -1); return; }
    if (ui) ui.show(u.searchParams.get("tab") || "overview");
  });
})();
