/* Store-owner port (ClickUp z8uq9m92fv, Command Center step 2c): the Media Library of the owner's Command Center, from apps/dash media.js through the owner shim
   (window.NOOwner). The owner adds the images and videos the store's members see in their Media Library, and publishes, reorders, edits and deletes them.
   Calls go to /dashboard/store/api/media/... (the shim drops the site; src/lib/member-owner.ts mediaPlan; backend apps/members/api_owner_media.py).
   window.NOStoreMedia = { mount(panelEl, { D }), unmount() }, mounted into #phq-media-panel of /dashboard/command-center/#media.
   Left out of the dash original: the shared-content switch. A video goes the dash's way: a short-lived upload token from the API, then the browser sends the MP4 straight to the media store (Vercel Blob) or, when the API says
   the store has its own library (video_host "bunny"), to Bunny Stream by TUS (js/store-tus.js), then the API is told (attach). The browser only ever holds that token, never a provider key; the Command Center page's CSP allows
   exactly those two upload hosts (next.config.ts).
   An image (and a video's poster) goes the same direct way as a video, up to 10 MB: a short-lived token from the API (media/<id>/image/token), the browser PUTs the file to the media store, then the API is told (media/<id>/image/attach). Every string from the API reaches the page through
   textContent or D.el only. Plain ES5.
   The Upload asset / Edit asset window (ClickUp z8uq9muqth) is ported from TWCinc's HQ Content > Media console: app/founder_hq/templates/founder_hq/_media_modals.html,
   app/static/dashboard/headquarters/js/hq-media.js and css/hq-media.css (commit ac66170): the two-column editor, the Image | Video switch, the "Choose the frame" crop step
   (Cropper.js, the 4:5 / 1:1 / 9:16 / 16:9 table), the current-file strips, the progress bar and the publish gate. It is adapted to our owner API: draft (JSON), image or poster
   (multipart, the cropped file), video (token, PUT or TUS, attach), then publish. */
(function () {
  var D = window.NOOwner;
  var token = 0, S = null, rootEl = null, ABORT = null;
  var MB = 1024 * 1024, IMAGE_MAX = 10 * MB;
  var IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"], VIDEO_TYPE = "video/mp4", VIDEO_MAX = 50 * MB;
  var POLL_MS = 3000, POLL_MAX = 200; /* attach is asked again every 3 s while Bunny encodes, for up to ten minutes */
  var TOO_LARGE = "This video is too large to upload.", NO_STORE = "Files cannot be stored yet: the media store is not set up.";
  var TITLE_MAX = 160, CAPTION_MAX = 5000;
  var CROP_QUALITY = 0.9, DEFAULT_RATIO = "4:5";
  /* THE frame table (TWCinc hq-media.js HQ_RATIOS): n is Cropper's aspectRatio, w and h the exported canvas, label the Frame text. */
  var FRAMES = {
    "4:5": { n: 4 / 5, w: 1080, h: 1350, label: "4:5 Portrait" },
    "1:1": { n: 1, w: 1080, h: 1080, label: "1:1 Square" },
    "9:16": { n: 9 / 16, w: 1080, h: 1920, label: "9:16 Vertical" },
    "16:9": { n: 16 / 9, w: 1920, h: 1080, label: "16:9 Landscape" }
  };
  var MODAL = null, KEYS = null; /* the open window (or null) and its Esc listener */
  var CATEGORIES = [["promo", "Product Promo"], ["ad", "Ad Creative"], ["page", "Page Post"]];
  var PRODUCTS = [["", "None"], ["barley", "Barley"], ["drinks", "Drinks"], ["essentials", "Essentials"], ["beauty", "Beauty"]];
  var RATIOS = [["4:5", "4:5"], ["1:1", "1:1"], ["9:16", "9:16"], ["16:9", "16:9"]];
  var TYPES = [["image", "Image"], ["video", "Video"]];
  var ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function say(text) { var l = byId("ml-live"); if (l) l.textContent = text; }
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function root() { return rootEl; }
  function base() { return "/sites/" + S.site + "/media/"; }
  function btn(label, kind, fn) {
    var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost") + (kind === "danger" ? " ml-danger" : ""), label);
    b.setAttribute("type", "button");
    if (fn) b.addEventListener("click", function () { fn(b); });
    return b;
  }
  function busy(b, on) { if (!b) return; if (on) { b.setAttribute("aria-busy", "true"); b.disabled = true; } else { b.removeAttribute("aria-busy"); b.disabled = false; } }

  /* ---------- pure helpers ---------- */

  function labelOf(list, value) { for (var i = 0; i < list.length; i++) { if (list[i][0] === value) return list[i][1]; } return ""; }
  function has(list, value) { for (var i = 0; i < list.length; i++) { if (list[i][0] === value) return true; } return false; }
  /* An address worth showing as a picture or linking to: https, nothing else. */
  /* Bunny's player for a video in the store's own library: https://iframe.mediadelivery.net/embed/<library>/<video>, nothing else is ever framed. */
  function embedUrl(u) { return typeof u === "string" && /^https:\/\/iframe\.mediadelivery\.net\/embed\/\d{1,12}\/[A-Za-z0-9-]{8,64}$/.test(u) ? u : ""; }
  function httpsUrl(u) { return typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : ""; }
  /* An address the browser may send a file to: https, or http on this computer for the local stand-in. */
  function safeUrl(u) { return typeof u === "string" && /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)[^\s"'<>]+$/.test(u) ? u : ""; }
  /* The file a file input holds, or {error}. The API checks it again. */
  function pick(file, kinds, max, none, wrong, big) {
    if (!file) return { error: none };
    if (file.type && kinds.indexOf(file.type) < 0) return { error: wrong };
    if (typeof file.size === "number" && file.size > max) return { error: big };
    return { file: file };
  }
  function imageCheck(file, what) { return pick(file, IMAGE_TYPES, IMAGE_MAX, "Choose " + what + " first.", "Use a JPEG, PNG or WebP picture.", "The picture is larger than 10 MB. Make it smaller and try again."); }
  /* The original check (type, 50 MB) unless the API says videos go to the store's own Bunny library (video_host "bunny" in the list answer); then the
     type only, and the API judges the size at attach (video_too_large). */
  function videoCheck(file, bunny) { return pick(file, [VIDEO_TYPE], bunny ? Infinity : VIDEO_MAX, "Choose the video first.", "Use an MP4 video.", "The video is larger than 50 MB."); }
  /* The hints say only what is true: the API's own image limit (10 MB, browser to store), a video up to 50 MB on the media store, no size on Bunny (the API judges it at attach). */
  function videoHint() { return "MP4" + (S && S.videoHost === "bunny" ? "" : " up to 50 MB") + ". Encode 1080p H.264 at 6–8 Mbps — a 30-second clip lands around 15–30 MB."; }
  function imageHint() { return "JPG, PNG or WebP up to 10 MB. You choose the 4:5, 1:1, 9:16 or 16:9 frame in the crop step."; }
  function frameOf(r) { return FRAMES[r] ? r : DEFAULT_RATIO; }
  /* The window's gate: title and caption, and for a new asset the cropped picture (an image, or a video's poster) and for a video its MP4. An edit needs no file. */
  function ready(m) {
    if (!m || !String(m.title || "").trim() || !String(m.caption || "").trim()) return false;
    if (m.editing) return true;
    return !!m.image && (m.type !== "video" || !!m.video);
  }
  /* Seconds from a "moov" box (TWCinc probes a <video>; the Command Center page's policy has no media-src for a blob, so the clip's own header is read instead). `hdr` is the box header size. 0 when unreadable. */
  function mvhdSeconds(buf, hdr) {
    var v = new DataView(buf), pos = hdr, len = v.byteLength;
    while (pos + 8 <= len) {
      var size = v.getUint32(pos), type = String.fromCharCode(v.getUint8(pos + 4), v.getUint8(pos + 5), v.getUint8(pos + 6), v.getUint8(pos + 7)), p = pos + 8, scale, dur;
      if (size < 8) return 0;
      if (type === "mvhd") {
        if (p + 32 > len) return 0;
        if (v.getUint8(p) === 1) { scale = v.getUint32(p + 20); dur = v.getUint32(p + 24) * 4294967296 + v.getUint32(p + 28); }
        else { scale = v.getUint32(p + 12); dur = v.getUint32(p + 16); }
        var secs = scale > 0 ? Math.round(dur / scale) : 0;
        return secs > 0 && secs <= 86400 ? secs : 0;
      }
      pos += size;
    }
    return 0;
  }
  function bytesOf(file, start, n) {
    return new Promise(function (ok, no) {
      var part = file.slice(start, start + n);
      if (part.arrayBuffer) { part.arrayBuffer().then(ok, no); return; }
      var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = no; r.readAsArrayBuffer(part);
    });
  }
  /* Walks the MP4's top-level boxes to "moov" and reads its length; resolves 0 when it cannot (a display value, never a gate). */
  function probeDuration(file) {
    function at(pos, n) {
      if (n > 40 || pos + 8 > file.size) return Promise.resolve(0);
      return bytesOf(file, pos, 16).then(function (b) {
        var v = new DataView(b), size = v.getUint32(0), hdr = 8, type = String.fromCharCode(v.getUint8(4), v.getUint8(5), v.getUint8(6), v.getUint8(7));
        if (size === 1 && b.byteLength >= 16) { size = v.getUint32(8) * 4294967296 + v.getUint32(12); hdr = 16; } else if (size === 0) size = file.size - pos;
        if (size < hdr) return 0;
        if (type === "moov") return size > 32 * MB ? 0 : bytesOf(file, pos, size).then(function (m) { return mvhdSeconds(m, hdr); });
        return at(pos + size, n + 1);
      });
    }
    return at(0, 0).catch(function () { return 0; });
  }
  function lengthText(secs) { var n = Math.round(Number(secs) || 0), m = Math.floor(n / 60), s = n % 60; return m + ":" + (s < 10 ? "0" : "") + s; }
  function extOf(u) { var m = /\.([A-Za-z0-9]{2,4})(?:\?|$)/.exec(String(u || "")), e = m ? m[1].toUpperCase() : ""; return e === "JPEG" ? "JPG" : e; }
  function hasErrors(errors) { for (var k in errors) { if (Object.prototype.hasOwnProperty.call(errors, k)) return true; } return false; }
  /* The fields as the API body, or {errors: {field: text}}. Text is sent trimmed. */
  function buildAsset(v) {
    var errors = {}, title = String(v.title || "").trim(), caption = String(v.caption || "").trim(), body;
    if (!title) errors.title = "Enter a title."; else if (title.length > TITLE_MAX) errors.title = "Keep it to " + TITLE_MAX + " characters.";
    if (!caption) errors.caption = "Enter a caption."; else if (caption.length > CAPTION_MAX) errors.caption = "Keep it to " + CAPTION_MAX + " characters.";
    if (!has(CATEGORIES, v.category)) errors.category = "Choose a category.";
    if (!has(PRODUCTS, v.product_category || "")) errors.product_category = "Choose a product.";
    if (!has(RATIOS, v.crop_ratio)) errors.crop_ratio = "Choose a crop ratio.";
    body = { title: title, category: v.category, product_category: v.product_category || null, crop_ratio: v.crop_ratio, caption: caption };
    return hasErrors(errors) ? { errors: errors } : { body: body };
  }
  /* Moves item `id` one place up (-1) or down (+1); returns the whole list of ids in the new order, or null when it cannot move. */
  function moved(ids, id, dir) {
    var at = ids.indexOf(id), to = at + dir;
    if (at < 0 || to < 0 || to >= ids.length) return null;
    var out = ids.slice(); out[at] = ids[to]; out[to] = id;
    return out;
  }
  function upsert(list, x) {
    var out = [], found = false;
    list.forEach(function (y) { if (y.id === x.id) { out.push(x); found = true; } else out.push(y); });
    if (!found) out.push(x);
    return out;
  }
  function byIds(rows, ids) {
    var map = {}; rows.forEach(function (r) { map[r.id] = r; });
    return ids.map(function (i) { return map[i]; }).filter(Boolean);
  }
  function valid(a) { return !!a && typeof a.id === "string" && ID_RE.test(a.id) && typeof a.title === "string"; }
  function pending(a) { return a.asset_type === "video" && !a.file_url && !embedUrl(a.embed_url); }
  function hasVideo(a) { return !!a.file_url || !!embedUrl(a.embed_url); }
  /* The row picture: the public media store (https), or on this computer the local stand-in (loopback http, as safeUrl). The API sends public-store addresses only. */
  function picture(a) { return safeUrl(a.thumb_url) || safeUrl(a.poster_url) || (a.asset_type === "image" ? safeUrl(a.file_url) : ""); }
  function apiFields(res) { return res && res.data && res.data.fields ? res.data.fields : null; }
  function refused(res) {
    if (res.status === 503) return NO_STORE;
    if (res.status === 413) return "The file is too large.";
    return msgOf(res, "That did not work. Please try again.");
  }

  /* ---------- load ---------- */

  function show() {
    var mine = ++token, r = clear(root());
    S = { site: null, videoHost: "", assets: [], confirm: "" };
    r.setAttribute("aria-busy", "true");
    add(r, h("p", "ml-meta", "Loading…"));
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (mine !== token || res.status === 401) return;
      var sites = res.ok ? D.sitesOf(res) : [];
      if (!res.ok) { failedPanel(); return; }
      if (!sites.length) { unavailable(); return; }
      S.site = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      if (!S.site) { unavailable(); return; } /* no site id, so no media request */
      read(mine);
    });
  }
  function read(mine) {
    D.call("GET", base(), null, true).then(function (res) {
      if (mine !== token || !S || res.status === 401) return;
      if (res.status === 404) { unavailable(); return; }
      if (!res.ok) { failedPanel(res.status === 403 ? msgOf(res, "") : ""); return; }
      var d = res.data || {};
      S.assets = Array.isArray(d.assets) ? d.assets.filter(valid) : [];
      S.videoHost = d.video_host === "bunny" ? "bunny" : "";
      render();
    });
  }
  function card(id, title, chip) {
    var s = h("section", "ml-card"); s.setAttribute("aria-labelledby", "ml-h-" + id);
    var t = h("h2", "ml-h2", title); t.setAttribute("id", "ml-h-" + id);
    add(s, add(h("div", "ml-head"), t, chip ? h("span", "chip chip-" + chip[0], chip[1]) : null));
    return s;
  }
  function failedPanel(extra) {
    var r = clear(root()); r.removeAttribute("aria-busy");
    var s = card("err", "We couldn’t load the Media Library");
    s.setAttribute("role", "alert");
    add(s, h("p", "ml-lead", extra || "Check your connection and try again. Nothing was changed."), btn("Try again", "ghost", function () { show(); }));
    r.appendChild(s);
  }
  function unavailable() {
    var r = clear(root()); r.removeAttribute("aria-busy");
    r.appendChild(add(card("off", "The Media Library is not available yet"), h("p", "ml-lead", "It is not open for this site right now. Nothing is wrong with your account.")));
  }

  /* ---------- field helpers ---------- */

  function field(id, label, input, hint, req) {
    var w = h("div", "ml-field"), lab = h("label", "ml-label", label), err = h("p", "ml-error");
    if (req) { lab.appendChild(document.createTextNode(" ")); lab.appendChild(h("span", "ml-req", "*")); }
    lab.setAttribute("for", id); input.setAttribute("id", id); err.setAttribute("id", id + "-err"); err.hidden = true;
    input.mlErr = err;
    var tip = hint ? h("p", "ml-hint", hint) : null;
    if (tip) { tip.setAttribute("id", id + "-hint"); input.setAttribute("aria-describedby", id + "-hint"); input.setAttribute("data-hint", id + "-hint"); }
    add(w, lab, input, tip, err);
    if (input.tagName === "SELECT" && D.combo) D.combo(input, label); /* the house dropdown, never the native one */
    return w;
  }
  function markBad(input, text) {
    var err = input.mlErr; if (!err) return;
    err.textContent = text; err.hidden = false;
    input.classList.add("ml-invalid"); input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", (input.getAttribute("data-hint") ? input.getAttribute("data-hint") + " " : "") + err.id);
  }
  function markOk(input) {
    var err = input.mlErr;
    if (err) { err.hidden = true; err.textContent = ""; }
    input.classList.remove("ml-invalid"); input.removeAttribute("aria-invalid");
    if (input.getAttribute("data-hint")) input.setAttribute("aria-describedby", input.getAttribute("data-hint")); else input.removeAttribute("aria-describedby");
  }
  function showFields(f, errors) {
    var first = null;
    Object.keys(f).forEach(function (k) { markOk(f[k]); });
    Object.keys(errors || {}).forEach(function (k) {
      var box = f[k]; if (box) { var m = errors[k]; markBad(box, String(Array.isArray(m) ? m[0] : m)); if (!first) first = box; }
    });
    if (first) first.focus();
    return !!first;
  }
  function input(type, name, max) {
    var a = { "class": "ml-input", type: type, name: name, autocomplete: "off" };
    if (max) a.maxlength = String(max);
    return D.el("input", a);
  }
  function textarea(name, max) { return D.el("textarea", { "class": "ml-input ml-textarea", name: name, rows: "3", maxlength: String(max) }); }
  function select(name, options, value) {
    var s = D.el("select", { "class": "ml-input", name: name });
    options.forEach(function (o) { var op = D.el("option", { value: o[0] }, o[1]); if (o[0] === value) op.selected = true; s.appendChild(op); });
    s.value = value;
    return s;
  }
  function fileInput(name, accept) { return D.el("input", { "class": "ml-input", type: "file", name: name, accept: accept }); }
  function chosen(box) { return box && box.files && box.files[0] ? box.files[0] : null; }

  /* A file straight to a store address the API named (a video to the media store), with exactly the headers it gave and no cookie.
     progress(percent) as it goes. Resolves {ok, status}; status 0 means it was not sent or no answer was read. */
  function put(method, url, headers, body, progress) {
    return new Promise(function (resolve) {
      var x = new XMLHttpRequest();
      try {
        x.open(method || "PUT", url);
        Object.keys(headers || {}).forEach(function (k) { x.setRequestHeader(k, headers[k]); });
      } catch (e) { resolve({ ok: false, status: 0 }); return; }
      x.upload.onprogress = function (e) { if (e && e.lengthComputable && e.total > 0) progress(Math.min(100, Math.round(e.loaded * 100 / e.total))); };
      x.onload = function () { resolve({ ok: x.status >= 200 && x.status < 300, status: x.status }); };
      x.onerror = x.onabort = x.ontimeout = function () { resolve({ ok: false, status: 0 }); };
      x.send(body);
    });
  }

  /* The upload block of a Bunny token: the TUS endpoint (https, or http on this computer for the local stand-in) and the four signed values. */
  function uploadOk(u) {
    return !!u && typeof u === "object" && !!safeUrl(u.endpoint) && ["library_id", "video_id", "signature", "expires"].every(function (k) { return (typeof u[k] === "string" || typeof u[k] === "number") && String(u[k]); });
  }
  /* Why attach refused: Bunny's too-large answer by its own words, else the field text or the API's message. */
  function attachWhy(att) {
    var f = apiFields(att), code = att.data && att.data.code;
    if (code === "video_too_large") return TOO_LARGE;
    return (f && (f.video_id || f.url)) || (att.status === 502 ? "The uploaded video could not be found. Try again." : refused(att));
  }
  /* A video to the store's own Bunny library: TUS with the signed headers, then attach {video_id} until Bunny has finished (409 video_processing). */
  function sendBunny(id, file, up, line, fail, mine) {
    var FAILED = "The video did not upload. Check the connection and try again.";
    if (!window.NOTus || !uploadOk(up)) return Promise.resolve(fail("That did not work. Please try again."));
    line("Uploading 0%");
    var t = window.NOTus.upload(file, {
      endpoint: up.endpoint,
      headers: { AuthorizationSignature: up.signature, AuthorizationExpire: up.expires, VideoId: up.video_id, LibraryId: up.library_id },
      metadata: { filetype: file.type, title: file.name || "video" },
      onProgress: function (p) { if (mine === token && S) line("Uploading " + p + "%"); }
    });
    ABORT = t.abort;
    function ask(n) {
      return D.call("POST", base() + id + "/video/attach/", { video_id: String(up.video_id) }, true).then(function (att) {
        if (att.status === 401 || mine !== token || !S) return { ok: false, message: "" };
        if (att.ok) { line(""); return { ok: true, asset: att.data }; }
        if (att.status === 409 && att.data && att.data.code === "video_processing") {
          if (n >= POLL_MAX) return fail("The video is taking longer than usual to process. Try again in a few minutes.");
          return new Promise(function (go) { setTimeout(go, POLL_MS); }).then(function () { return mine !== token || !S ? { ok: false, message: "" } : ask(n + 1); });
        }
        return fail(attachWhy(att));
      });
    }
    return t.promise.then(function () {
      ABORT = null;
      if (mine !== token || !S) return { ok: false, message: "" };
      line("Processing…");
      return ask(0);
    }, function () { ABORT = null; return mine !== token || !S ? { ok: false, message: "" } : fail(FAILED); });
  }

  /* The video steps (b) and (c) for an existing video asset. Resolves {ok: true, asset} or {ok: false, message}. line(text) shows the progress ("Uploading 40%"; "" when done). */
  function sendVideo(id, file, line, mine) {
    function fail(message) { line(""); return { ok: false, message: message }; }
    line("Preparing the upload…");
    return D.call("POST", base() + id + "/video/token/", {}, true).then(function (tok) {
      if (tok.status === 401 || mine !== token || !S) return { ok: false, message: "" };
      var d = tok.data, headers;
      if (!tok.ok) return fail(refused(tok));
      if (d && d.host === "bunny") return sendBunny(id, file, d.upload, line, fail, mine);
      headers = d && d.headers && typeof d.headers === "object" ? d.headers : null;
      if (!d || !safeUrl(d.upload_url) || !headers || typeof d.public_url !== "string") return fail("That did not work. Please try again.");
      if (typeof d.max_bytes === "number" && file.size > d.max_bytes) return fail("The video is larger than " + Math.floor(d.max_bytes / MB) + " MB.");
      line("Uploading 0%");
      return put(d.method, d.upload_url, headers, file, function (p) { line("Uploading " + p + "%"); }).then(function (sent) {
        if (mine !== token || !S) return { ok: false, message: "" };
        if (!sent.ok) return fail("The video did not upload. Check the connection and try again.");
        line("Saving…");
        return D.call("POST", base() + id + "/video/attach/", { url: d.public_url }, true).then(function (att) {
          if (att.status === 401 || mine !== token || !S) return { ok: false, message: "" };
          if (att.ok) { line(""); return { ok: true, asset: att.data }; }
          var f = apiFields(att);
          return fail((f && f.url) || refused(att));
        });
      });
    });
  }

  /* ---------- render ---------- */

  /* The list is the page; adding and editing happen in the window (openModal), over it. */
  function render() {
    var r = clear(root()); r.removeAttribute("aria-busy");
    r.appendChild(listCard());
  }

  function listCard() {
    var s = card("list", "Your media"), ids = S.assets.map(function (a) { return a.id; });
    add(s, h("p", "ml-lead", "Your members see the media that is Published, in this order, in the Media Library of their dashboard."));
    s.appendChild(add(h("div", "ml-actions"), btn("Add media", "primary", function () { S.confirm = ""; openModal(null); })));
    if (!S.assets.length) { s.appendChild(h("p", "ml-meta", "No media yet.")); return s; }
    var ul = h("ul", "ml-list");
    S.assets.forEach(function (a, i) { ul.appendChild(row(a, i, ids)); });
    s.appendChild(ul);
    return s;
  }
  function row(a, i, ids) {
    var li = h("li", "ml-row"), isVideo = a.asset_type === "video", open = pending(a), pic = picture(a), hidden = a.active === false;
    li.setAttribute("data-asset", a.id);
    var head = add(h("div", "ml-row-head"), h("span", "chip chip-" + (hidden ? "neutral" : a.published ? "ok" : "neutral"), hidden ? "Hidden" : a.published ? "Published" : "Draft"), h("span", "chip chip-neutral", isVideo ? "Video" : "Image"));
    if (open) head.appendChild(h("span", "chip chip-warn", "No video yet"));
    var detail = [a.category_label || labelOf(CATEGORIES, a.category), a.product_category_label || labelOf(PRODUCTS, a.product_category || "")].filter(Boolean).join(" · ");
    var main = add(h("div", "ml-row-main"), head, h("h3", "ml-row-title", a.title), detail ? h("p", "ml-meta", detail) : null, hidden ? h("p", "ml-meta", "Hidden from members") : null);
    if (a.copied_from && !a.published && !hidden) main.appendChild(h("p", "ml-meta ml-review", "Review and publish"));
    var acts = h("div", "ml-row-actions");
    var up = btn("Up", "ghost", function (b) { reorder(b, a.id, -1, ids); }), dn = btn("Down", "ghost", function (b) { reorder(b, a.id, 1, ids); });
    up.setAttribute("aria-label", "Move " + a.title + " up"); dn.setAttribute("aria-label", "Move " + a.title + " down");
    up.disabled = i === 0; dn.disabled = i === ids.length - 1;
    var pub = btn(a.published ? "Unpublish" : "Publish", "ghost", function (b) { publish(b, a); });
    pub.setAttribute("aria-label", (a.published ? "Unpublish " : "Publish ") + a.title);
    if (!a.published && open) { pub.disabled = true; pub.setAttribute("title", "Upload the video first."); }
    var ed = btn("Edit", "ghost", function () { S.confirm = ""; openModal(a); });
    ed.setAttribute("aria-label", "Edit " + a.title);
    var del = btn(S.confirm === a.id ? "Confirm delete" : "Delete", "danger", function (b) { removeAsset(b, a); });
    del.setAttribute("aria-label", (S.confirm === a.id ? "Confirm delete " : "Delete ") + a.title);
    add(acts, ed, up, dn, pub, del);
    if (pic) li.appendChild(D.el("img", { "class": "ml-thumb", src: pic, alt: "", width: "96", height: "96", loading: "lazy" }));
    add(li, main, acts);
    if (S.confirm === a.id) li.appendChild(h("p", "ml-meta ml-warn", "This deletes “" + a.title + "” and its files. Press Confirm delete to continue."));
    return li;
  }

  /* ---------- actions ---------- */

  function fail(b, res, fallback) { busy(b, false); D.toast("That did not work", msgOf(res, fallback), "error"); }
  function reorder(b, id, dir, ids) {
    var next = moved(ids, id, dir);
    if (!next) return;
    var mine = token; busy(b, true);
    D.call("POST", base() + "reorder/", { ids: next }, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { fail(b, res, "We could not move it. Please try again."); return; }
      S.assets = res.data && Array.isArray(res.data.assets) ? res.data.assets.filter(valid) : byIds(S.assets, next);
      render(); say("Order saved.");
    });
  }
  function publish(b, a) {
    var on = !a.published, mine = token; busy(b, true);
    D.call("POST", base() + a.id + "/" + (on ? "publish/" : "unpublish/"), {}, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { busy(b, false); D.toast("That did not work", res.status === 400 ? "It cannot be published yet. Check its video and fields." : msgOf(res, "Please try again."), "error"); return; }
      if (valid(res.data)) S.assets = upsert(S.assets, res.data);
      S.confirm = ""; render();
      var done = on ? "Published. Members can see it." : "Unpublished. Members no longer see it.";
      D.toast(on ? "Published" : "Unpublished", done); say(done);
    });
  }
  function removeAsset(b, a) {
    if (S.confirm !== a.id) { S.confirm = a.id; render(); return; }
    var mine = token; busy(b, true);
    D.call("DELETE", base() + a.id + "/", null, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok && res.status !== 404) { fail(b, res, "We could not delete it. Please try again."); return; }
      S.assets = S.assets.filter(function (x) { return x.id !== a.id; }); S.confirm = ""; if (MODAL && MODAL.asset && MODAL.asset.id === a.id) closeModal(); render();
      D.toast("Deleted", "The media and its files were deleted."); say("Media deleted.");
    });
  }
  function reload(then) {
    var mine = token;
    D.call("GET", base(), null, true).then(function (res) {
      if (mine !== token || !S || res.status === 401) return;
      if (res.ok && res.data && Array.isArray(res.data.assets)) S.assets = res.data.assets.filter(valid);
      render(); if (then) then();
    });
  }

  /* ---------- the Upload asset / Edit asset window (TWCinc HQ Content > Media editor, ported) ---------- */

  var SVG_NS = "http://www.w3.org/2000/svg";
  var FRAMES_ORDER = ["4:5", "1:1", "9:16", "16:9"];
  var ICONS = {
    x: [["path", { d: "M6 6l12 12M18 6L6 18" }]],
    image: [["rect", { x: "3", y: "3", width: "18", height: "18", rx: "2" }], ["circle", { cx: "8.5", cy: "8.5", r: "1.5" }], ["path", { d: "m21 15-5-5L5 21" }]],
    video: [["path", { d: "m23 7-7 5 7 5V7z" }], ["rect", { x: "1", y: "5", width: "15", height: "14", rx: "2" }]],
    upload: [["path", { d: "M12 16V4M6 10l6-6 6 6" }], ["path", { d: "M4 18v2h16v-2" }]]
  };
  function icon(name) {
    var s = document.createElementNS(SVG_NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "2"); s.setAttribute("aria-hidden", "true");
    ICONS[name].forEach(function (sh) { var n = document.createElementNS(SVG_NS, sh[0]); Object.keys(sh[1]).forEach(function (k) { n.setAttribute(k, sh[1][k]); }); s.appendChild(n); });
    return s;
  }
  function setLabel(lab, text, req) {
    clear(lab); lab.appendChild(document.createTextNode(text));
    if (req) { lab.appendChild(document.createTextNode(" ")); lab.appendChild(h("span", "ml-req", "*")); }
  }
  function setHint(p, text) { if (p) { p.textContent = text || ""; p.hidden = !text; } }

  /* The API bodies. A new asset sends its frame (crop_ratio), the cropped picture's size and, for a video, the length read from the file; an edit sends the frame and size
     only when a new picture was cropped, and the length only when a new clip was chosen. */
  function createBody(body, m) {
    var b = { title: body.title, asset_type: m.type, category: body.category, crop_ratio: body.crop_ratio, caption: body.caption, width: m.width, height: m.height };
    if (body.product_category) b.product_category = body.product_category;
    if (m.type === "video" && m.duration > 0) b.duration_seconds = m.duration;
    return b;
  }
  function patchBody(body, m) {
    var b = { title: body.title, category: body.category, product_category: body.product_category, caption: body.caption };
    if (m.image) { b.crop_ratio = body.crop_ratio; b.width = m.width; b.height = m.height; }
    if (m.video && m.duration > 0) b.duration_seconds = m.duration;
    return b;
  }

  /* An image (or a poster) straight to the media store: token, PUT with exactly the headers the API named, attach {kind, url, width, height}. Resolves like D.call: {ok, status, data}. */
  function sendImage(id, kind, file, dims, line, mine) {
    function fail(message, status) { line(""); return { ok: false, status: status || 0, data: { message: message } }; }
    function stale() { return mine !== token || !S; }
    line("Preparing the upload…");
    return D.call("POST", base() + id + "/image/token/", { kind: kind, content_type: file.type || "image/jpeg" }, true).then(function (tok) {
      if (tok.status === 401 || stale()) return { ok: false, status: 401, data: {} };
      var d = tok.data, headers;
      if (!tok.ok) { line(""); return tok; }
      headers = d && d.headers && typeof d.headers === "object" ? d.headers : null;
      if (!d || !safeUrl(d.upload_url) || !headers || typeof d.public_url !== "string") return fail("That did not work. Please try again.");
      if (typeof d.max_bytes === "number" && file.size > d.max_bytes) return fail("The picture is larger than " + Math.floor(d.max_bytes / MB) + " MB.");
      line("Uploading 0%");
      return put(d.method, d.upload_url, headers, file, function (p) { line("Uploading " + p + "%"); }).then(function (sent) {
        if (stale()) return { ok: false, status: 401, data: {} };
        if (!sent.ok) return fail("The picture did not upload. Check the connection and try again.");
        line("Saving the picture…");
        var body = { kind: kind, url: d.public_url };
        if (kind === "file" && dims && dims.width > 0 && dims.height > 0) { body.width = dims.width; body.height = dims.height; }
        return D.call("POST", base() + id + "/image/attach/", body, true).then(function (att) {
          if (att.status === 401 || stale()) return { ok: false, status: 401, data: {} };
          line("");
          if (!att.ok && att.status === 502) return { ok: false, status: 502, data: { message: "The uploaded picture could not be found. Try again." } };
          return att;
        });
      });
    });
  }

  /* What the window sends, as small steps against the owner API. `x` is the doer (create, patch, image, video, publish, stale), so the order can be checked without a page. */
  function runAdd(x, v) {
    return x.create(v.body).then(function (res) {
      if (x.stale() || res.status === 401) return { stale: true };
      if (!res.ok || !valid(res.data)) return { ok: false, stage: "create", res: res };
      var id = res.data.id, last = res.data;
      function publish(asset) {
        return x.publish(id).then(function (p) {
          if (x.stale() || p.status === 401) return { stale: true };
          if (!p.ok) return { ok: false, stage: "publish", id: id, asset: asset, message: p.status === 400 ? "It cannot be published yet. Check its video and fields." : msgOf(p, "Please try again.") };
          return { ok: true, id: id, asset: valid(p.data) ? p.data : asset };
        });
      }
      return x.image(id, v.kind, v.image, v).then(function (up) {
        if (x.stale() || up.status === 401) return { stale: true };
        if (!up.ok) { var uf = apiFields(up); return { ok: false, stage: "image", id: id, asset: last, message: (uf && (uf.file || uf.url || uf.content_type || uf.width || uf.height)) || refused(up) }; }
        if (valid(up.data)) last = up.data;
        if (v.kind === "file") return publish(last);
        return x.video(id, v.video).then(function (sent) {
          if (x.stale()) return { stale: true };
          if (!sent.ok) return { ok: false, stage: "video", id: id, asset: last, message: sent.message };
          return publish(valid(sent.asset) ? sent.asset : last);
        });
      });
    });
  }
  function runEdit(x, v) {
    return x.patch(v.id, v.body).then(function (res) {
      if (x.stale() || res.status === 401) return { stale: true };
      if (!res.ok) return { ok: false, stage: "patch", res: res };
      var last = valid(res.data) ? res.data : v.asset;
      function video(asset) {
        if (!v.video) return Promise.resolve({ ok: true, id: v.id, asset: asset });
        return x.video(v.id, v.video).then(function (sent) {
          if (x.stale()) return { stale: true };
          if (!sent.ok) return { ok: false, stage: "video", id: v.id, asset: asset, message: sent.message };
          return { ok: true, id: v.id, asset: valid(sent.asset) ? sent.asset : asset };
        });
      }
      if (!v.image) return video(last);
      return x.image(v.id, v.kind, v.image, v).then(function (up) {
        if (x.stale() || up.status === 401) return { stale: true };
        if (!up.ok) { var uf = apiFields(up); return { ok: false, stage: "image", id: v.id, asset: last, message: (uf && (uf.file || uf.url || uf.content_type || uf.width || uf.height)) || refused(up) }; }
        return video(valid(up.data) ? up.data : last);
      });
    });
  }
  function doer(line) {
    var mine = token;
    return {
      stale: function () { return mine !== token || !S; },
      create: function (body) { return D.call("POST", base(), body); },
      patch: function (id, body) { return D.call("PATCH", base() + id + "/", body, true); },
      image: function (id, kind, file, dims) { return sendImage(id, kind, file, dims, line, mine); },
      video: function (id, file) { return sendVideo(id, file, line, mine); },
      publish: function (id) { line("Publishing…"); return D.call("POST", base() + id + "/publish/", {}, true); }
    };
  }

  function stripOf(label) {
    var img = D.el("img", { "class": "ml-current-thumb", alt: "" }), b = h("b", "", label), meta = h("span", "");
    img.hidden = true;
    var strip = add(h("div", "ml-current"), img, add(h("span", "ml-current-txt"), b, meta));
    strip.hidden = true; strip.mlImg = img; strip.mlMeta = meta;
    return strip;
  }
  function paintStrip(strip, meta, thumb) {
    if (!meta) { strip.hidden = true; return; }
    strip.mlMeta.textContent = meta;
    if (thumb) { strip.mlImg.setAttribute("src", thumb); strip.mlImg.hidden = false; } else { strip.mlImg.removeAttribute("src"); strip.mlImg.hidden = true; }
    strip.hidden = false;
  }
  function metaOf(parts) { return parts.filter(Boolean).join(" · "); }
  function dims(a) { return a.width && a.height ? a.width + "×" + a.height : ""; }

  function setPreview(m, url) {
    var u = m.ui;
    if (url) { u.img.setAttribute("src", url); u.box.hidden = false; u.empty.hidden = true; } else { u.img.removeAttribute("src"); u.box.hidden = true; u.empty.hidden = false; }
  }
  function refresh(m) {
    var u = m.ui;
    u.save.disabled = m.busy || !ready({ title: u.f.title.value, caption: u.f.caption.value, editing: m.editing, type: m.type, image: m.image, video: m.video });
  }
  function setBusy(m, on) {
    m.busy = on; busy(m.ui.save, on); m.ui.cancel.disabled = on; m.ui.x.disabled = on; if (m.ui.del) m.ui.del.disabled = on;
    if (!on) refresh(m);
  }
  /* The upload bar: "Uploading 40%" fills it; any other status ("Processing…") names the step. "" hides it. */
  function progress(m, text) {
    var u = m.ui, pct = /^Uploading (\d+)%$/.exec(text || "");
    u.progress.hidden = !text;
    u.progLab.textContent = pct || !text ? "Uploading — don't close this window" : text;
    u.progPct.textContent = pct ? pct[1] + "%" : "";
    u.progFill.style.width = (pct ? pct[1] : 0) + "%";
  }

  /* Everything that depends on the type (and on edit): labels, hints, accept, the poster row, the empty plate. */
  function paintType(m) {
    var u = m.ui, video = m.type === "video", edit = m.editing;
    Array.prototype.forEach.call(u.seg.children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-type") === m.type ? "true" : "false"); });
    u.fileEl.setAttribute("accept", video ? VIDEO_TYPE : IMAGE_TYPES.join(","));
    setLabel(u.fileLab, edit ? (video ? "Update video" : "Update image") : (video ? "Video file" : "File"), !edit);
    setHint(u.fileHint, edit ? "" : (video ? videoHint() : imageHint()));
    u.posterField.hidden = !video;
    setLabel(u.posterLab, edit ? "Update poster" : "Poster image", !edit);
    setHint(u.posterHint, edit ? "" : "This is the card image. It goes through the same crop step as a normal image, and its frame becomes the video's frame.");
    u.emptyLab.textContent = video ? "No poster chosen yet" : "No image chosen yet";
    u.frame.textContent = FRAMES[m.ratio].label;
    refresh(m);
  }
  function setType(m, type) {
    if (m.busy || m.type === type) return;
    m.type = type; m.image = null; m.video = null; m.duration = 0; m.probing = null; m.width = 0; m.height = 0;
    m.ui.fileEl.value = ""; m.ui.posterEl.value = "";
    if (m.url) { URL.revokeObjectURL(m.url); m.url = ""; }
    setPreview(m, "");
    showFields(m.ui.f, {});
    paintType(m);
  }

  function pickImage(m, input, key) {
    var file = chosen(input), c;
    if (!file) return;
    c = imageCheck(file, "the picture");
    input.value = "";
    if (c.error) { var e = {}; e[key] = c.error; showFields(m.ui.f, e); return; }
    markOk(m.ui.f[key]);
    openCrop(m, file, key);
  }
  function pickVideo(m, input) {
    var file = chosen(input), c;
    if (!file) return;
    c = videoCheck(file, S.videoHost === "bunny");
    if (c.error) { input.value = ""; m.video = null; showFields(m.ui.f, { file: c.error }); refresh(m); return; }
    markOk(input);
    m.video = c.file; m.duration = 0;
    m.probing = probeDuration(c.file).then(function (secs) { if (m.video === c.file) m.duration = secs; });
    refresh(m); /* the chosen name stays visible in the native box */
  }

  /* ---- the crop step ("Choose the frame") ---- */
  function paintRatios(c) {
    Array.prototype.forEach.call(c.ratios.children, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-ratio") === c.ratio ? "true" : "false"); });
  }
  function mountCropper(c) {
    if (c.cropper) { c.cropper.destroy(); c.cropper = null; }
    if (!c.loaded || !window.Cropper) return;
    c.cropper = new window.Cropper(c.img, { aspectRatio: FRAMES[c.ratio].n, viewMode: 1, autoCropArea: 1, movable: true, zoomable: true, rotatable: false, scalable: false, background: false, responsive: true });
  }
  function closeCrop(m) {
    var c = m.crop;
    if (c.cropper) { c.cropper.destroy(); c.cropper = null; }
    if (c.url) { URL.revokeObjectURL(c.url); c.url = ""; }
    c.loaded = false; c.img.removeAttribute("src"); c.ov.hidden = true;
  }
  function openCrop(m, file, key) {
    var c = m.crop, e = {};
    if (!window.Cropper || !window.URL || !URL.createObjectURL) { e[key] = "The picture editor did not load. Reload the page and try again."; showFields(m.ui.f, e); return; }
    if (c.url) URL.revokeObjectURL(c.url);
    c.key = key; c.url = URL.createObjectURL(file); c.ratio = m.ratio; c.loaded = false;
    paintRatios(c);
    c.ov.hidden = false;
    c.img.setAttribute("src", c.url);
  }
  /* The cropped file at the frame's export size; a lighter copy when the first is over the 10 MB the API takes. */
  function exportCrop(c, done) {
    var out = FRAMES[c.ratio];
    function at(q, then) { c.cropper.getCroppedCanvas({ width: out.w, height: out.h, fillColor: "#fff", imageSmoothingQuality: "high" }).toBlob(then, "image/jpeg", q); }
    at(CROP_QUALITY, function (blob) {
      if (blob && blob.size > IMAGE_MAX) { at(0.7, done); return; }
      done(blob);
    });
  }
  function applyCrop(m) {
    var c = m.crop, ratio = c.ratio, key = c.key, out = FRAMES[ratio];
    if (!c.cropper) return;
    exportCrop(c, function (blob) {
      closeCrop(m);
      if (MODAL !== m) return;
      if (!blob || blob.size > IMAGE_MAX) { var e = {}; e[key] = blob ? "The cropped picture is larger than 10 MB. Choose a smaller picture." : "That picture could not be cropped. Choose a different one."; showFields(m.ui.f, e); return; }
      markOk(m.ui.f[key]);
      m.image = new File([blob], "media-" + ratio.replace(":", "x") + ".jpg", { type: "image/jpeg" });
      m.ratio = ratio; m.width = out.w; m.height = out.h;
      if (m.url) URL.revokeObjectURL(m.url);
      m.url = URL.createObjectURL(m.image);
      setPreview(m, m.url);
      m.ui.frame.textContent = out.label;
      if (m.type === "image") setHint(m.ui.fileHint, "Image ready — " + out.w + "×" + out.h + ". Pick another file to replace it.");
      refresh(m);
    });
  }
  function buildCrop(m) {
    var ov = h("div", "sms-app ml-root ml-ov ml-ov-crop"), img = D.el("img", { alt: "The picture to crop" }), ratios = h("div", "ml-ratios");
    var c = { ov: ov, img: img, ratios: ratios, cropper: null, url: "", ratio: m.ratio, key: "file", loaded: false };
    ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "ml-crop-title"); ov.hidden = true;
    FRAMES_ORDER.forEach(function (r) {
      var b = h("button", "ml-ratio"); b.setAttribute("type", "button"); b.setAttribute("data-ratio", r); b.setAttribute("aria-pressed", "false");
      add(b, h("span", "ml-ratio-ico"), document.createTextNode(" " + FRAMES[r].label));
      b.addEventListener("click", function () { if (r === c.ratio) return; c.ratio = r; paintRatios(c); mountCropper(c); });
      ratios.appendChild(b);
    });
    img.addEventListener("load", function () { c.loaded = true; mountCropper(c); });
    img.addEventListener("error", function () {
      var e = {};
      if (!c.url) return; /* the source was only cleared */
      closeCrop(m); e[c.key] = "That picture could not be read. Choose a different JPG, PNG or WebP picture."; showFields(m.ui.f, e);
    });
    var x = btn("", "ghost", function () { closeCrop(m); }); x.className = "ml-m-x"; x.setAttribute("aria-label", "Close"); x.appendChild(icon("x"));
    var guard = h("div", "ml-guard");
    FRAMES_ORDER.forEach(function (r) { guard.appendChild(h("b", "", r)); guard.appendChild(document.createTextNode(" exports at " + FRAMES[r].w + "×" + FRAMES[r].h + ". ")); });
    guard.appendChild(document.createTextNode("Switching frames keeps the file you picked."));
    var title = h("h2", "ml-m-title", "Choose the frame"); title.setAttribute("id", "ml-crop-title");
    ov.appendChild(add(h("div", "ml-modal ml-modal-sm"),
      add(h("div", "ml-m-head"), title, x),
      add(h("div", "ml-m-body"), ratios, add(h("div", "ml-crop-stage"), img), guard),
      add(h("div", "ml-m-foot"), btn("Back", "ghost", function () { closeCrop(m); }), btn("Apply crop", "primary", function () { applyCrop(m); }))));
    m.crop = c;
    return ov;
  }

  /* ---- the window ---- */
  function closeModal() {
    var m = MODAL;
    if (KEYS) { document.removeEventListener("keydown", KEYS); KEYS = null; }
    if (!m) return;
    MODAL = null;
    if (m.crop.cropper) m.crop.cropper.destroy();
    [m.url, m.crop.url].forEach(function (u) { if (u) URL.revokeObjectURL(u); });
    [m.ui.ov, m.crop.ov].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    document.body.style.overflow = m.prevOverflow || "";
  }
  /* Esc closes the window, the crop step first. Nothing closes while a save is running. */
  function onKey(e) {
    var m = MODAL;
    if (!m || e.key !== "Escape" || e.defaultPrevented) return;
    if (!m.crop.ov.hidden) { closeCrop(m); return; }
    if (!m.busy) closeModal();
  }

  function openModal(asset) {
    closeModal();
    var edit = !!asset, video = !!asset && asset.asset_type === "video";
    var m = { asset: asset || null, editing: edit, type: video ? "video" : "image", ratio: frameOf(asset && asset.crop_ratio), image: null, video: null, duration: 0, width: 0, height: 0, probing: null, url: "", busy: false, ui: {}, crop: null, prevOverflow: document.body.style.overflow };
    var u = m.ui, ov = h("div", "sms-app ml-root ml-ov");
    u.ov = ov;
    ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-labelledby", "ml-m-title");

    /* head */
    var title = h("h2", "ml-m-title", edit ? "Edit asset" : "Upload asset"); title.setAttribute("id", "ml-m-title");
    u.x = btn("", "ghost", function () { if (!m.busy) closeModal(); }); u.x.className = "ml-m-x"; u.x.setAttribute("aria-label", "Close"); u.x.appendChild(icon("x"));

    /* left column */
    u.seg = h("div", "ml-seg"); u.seg.setAttribute("role", "group"); u.seg.setAttribute("aria-label", "Asset type");
    TYPES.forEach(function (t) {
      var b = h("button", ""); b.setAttribute("type", "button"); b.setAttribute("data-type", t[0]); b.setAttribute("aria-pressed", "false");
      add(b, icon(t[0]), document.createTextNode(" " + t[1]));
      b.addEventListener("click", function () { setType(m, t[0]); });
      u.seg.appendChild(b);
    });
    u.seg.hidden = edit; /* the type is fixed once an asset exists; its file and poster are each replaceable */
    u.img = D.el("img", { alt: "" }); u.box = add(h("div", "ml-preview"), u.img); u.box.hidden = true;
    u.emptyLab = h("span", "", "No image chosen yet");
    u.empty = add(h("div", "ml-preview-empty"), icon("upload"), u.emptyLab);
    u.fileEl = fileInput("file", IMAGE_TYPES.join(","));
    var fileField = field("ml-m-file", "File", u.fileEl, "x", true);
    u.fileLab = fileField.firstChild; u.fileHint = fileField.querySelector(".ml-hint");
    u.curFile = stripOf("Current file"); fileField.insertBefore(u.curFile, u.fileEl);
    u.progFill = D.el("i", {}); u.progLab = h("span", "", "Uploading — don't close this window"); u.progPct = h("span", "", "");
    u.progress = add(h("div", "ml-progress"), add(h("div", "ml-progress-track"), u.progFill), add(h("div", "ml-progress-lab"), u.progLab, u.progPct));
    u.progress.hidden = true; u.progress.setAttribute("role", "status");
    var lcol = add(h("div", "ml-lcol"), u.seg, u.box, u.empty, fileField, u.progress);

    /* right column */
    u.frame = h("p", "ml-static", FRAMES[m.ratio].label);
    var frameField = add(h("div", "ml-field"), h("span", "ml-label", "Frame"), u.frame);
    var titleEl = input("text", "title", TITLE_MAX), cap = textarea("caption", CAPTION_MAX);
    var cat = select("category", CATEGORIES, asset && asset.category ? asset.category : "promo"), prod = select("product_category", PRODUCTS, asset && asset.product_category ? asset.product_category : "");
    var titleField = field("ml-m-title-in", "Title", titleEl, "Becomes the download filename members see.", true);
    var capField = field("ml-m-cap", "Caption", cap, "Members copy this as-is. Keep it compliant — no income promises.", true);
    var catField = field("ml-m-cat", "Category", cat), prodField = field("ml-m-prod", "Product (optional)", prod);
    if (edit) { titleEl.value = asset.title || ""; cap.value = asset.caption || ""; }
    u.posterEl = fileInput("poster", IMAGE_TYPES.join(","));
    u.posterField = field("ml-m-poster", "Poster image", u.posterEl, "x", true);
    u.posterLab = u.posterField.firstChild; u.posterHint = u.posterField.querySelector(".ml-hint");
    u.curPoster = stripOf("Current poster"); u.posterField.insertBefore(u.curPoster, u.posterEl);
    u.warn = h("p", "ml-meta ml-warn", ""); u.warn.hidden = true;
    var rcol = add(h("div", "ml-rcol"), frameField, titleField, capField, add(h("div", "ml-fgrid"), catField, prodField), u.posterField, u.warn);
    u.f = { title: titleEl, caption: cap, category: cat, product_category: prod, file: u.fileEl, poster: u.posterEl };

    /* foot */
    u.cancel = btn("Cancel", "ghost", function () { if (!m.busy) closeModal(); });
    u.save = btn(edit ? "Save changes" : "Publish", "primary", function () { submit(m); });
    u.save.disabled = true;
    var foot = h("div", "ml-m-foot");
    if (edit) {
      u.del = btn("Delete", "danger", function () {
        if (S.confirm !== asset.id) { S.confirm = asset.id; u.del.textContent = "Confirm delete"; u.warn.textContent = "This deletes “" + asset.title + "” and its files. Press Confirm delete to continue."; u.warn.hidden = false; return; }
        removeAsset(u.del, asset);
      });
      u.del.className += " ml-m-del"; foot.appendChild(u.del);
    }
    add(foot, u.cancel, u.save);

    ov.appendChild(add(h("div", "ml-modal ml-modal-lg"), add(h("div", "ml-m-head"), title, u.x), add(h("div", "ml-m-body ml-2col"), lcol, rcol), foot));
    MODAL = m;
    document.body.appendChild(ov);
    document.body.appendChild(buildCrop(m));
    document.body.style.overflow = "hidden";

    /* what is stored now, on an edit */
    if (edit) {
      var pic = picture(asset), poster = safeUrl(asset.poster_url) || pic;
      setPreview(m, pic);
      if (video) {
        paintStrip(u.curFile, hasVideo(asset) ? metaOf(["MP4", asset.duration_seconds ? lengthText(asset.duration_seconds) : ""]) : "No video uploaded yet", "");
        paintStrip(u.curPoster, metaOf([extOf(asset.poster_url), dims(asset)]) || (poster ? "Poster set" : ""), poster);
      } else paintStrip(u.curFile, metaOf([extOf(asset.file_url), dims(asset)]) || "Image set", pic);
    }
    paintType(m);

    /* events */
    [titleEl, cap].forEach(function (n) { n.addEventListener("input", function () { refresh(m); }); });
    u.fileEl.addEventListener("change", function () { if (m.type === "video") pickVideo(m, u.fileEl); else pickImage(m, u.fileEl, "file"); });
    u.posterEl.addEventListener("change", function () { pickImage(m, u.posterEl, "poster"); });
    KEYS = onKey; document.addEventListener("keydown", KEYS);
  }

  /* Publish (a new asset: draft, picture, video, publish) or Save changes (an edit). A step that fails leaves the draft and says which step. */
  function submit(m) {
    var u = m.ui, a = m.asset, f = u.f, kind = m.type === "video" ? "poster" : "file", mine = token;
    if (m.busy || !S) return;
    var built = buildAsset({ title: f.title.value, category: f.category.value, product_category: f.product_category.value, crop_ratio: m.ratio, caption: f.caption.value });
    var errors = built.errors || {};
    if (!m.editing) {
      if (!m.image) errors[kind] = "Choose the picture and crop it first.";
      if (m.type === "video" && !m.video) errors.file = "Choose the MP4 first.";
    }
    if (hasErrors(errors)) { showFields(f, errors); return; }
    showFields(f, {}); u.warn.hidden = true;
    setBusy(m, true);
    Promise.resolve(m.probing).then(function () {
      var x = doer(function (text) { if (MODAL === m) progress(m, text); }), body = built.body;
      if (m.editing) return runEdit(x, { id: a.id, asset: a, body: patchBody(body, m), kind: kind, image: m.image, video: m.video, width: m.width, height: m.height });
      return runAdd(x, { body: createBody(body, m), kind: kind, image: m.image, video: m.video, width: m.width, height: m.height });
    }).then(function (r) {
      if (r.stale || mine !== token || !S || MODAL !== m) return;
      progress(m, ""); setBusy(m, false);
      if (r.ok) {
        if (valid(r.asset)) S.assets = upsert(S.assets, r.asset);
        closeModal(); render();
        var done = m.editing ? "The changes were saved." : "Published. Members can see it.";
        D.toast(m.editing ? "Saved" : "Published", done); say(done);
        return;
      }
      if (r.stage === "create" || r.stage === "patch") {
        if (r.res.status === 404) { closeModal(); if (r.stage === "create") unavailable(); else reload(); return; }
        if (!showFields(f, apiFields(r.res))) D.toast("That did not work", refused(r.res), "error");
        return;
      }
      /* a later step failed: the draft (or the saved edit) stays, the list shows it, and the toast names the step */
      var title = {
        image: m.editing ? "Changes saved, but the picture was not replaced" : "Saved as a draft, but the picture was not added",
        video: m.editing ? "Changes saved, but the video was not replaced" : "Saved as a draft, but the video is not uploaded",
        publish: "Saved as a draft, but it was not published"
      }[r.stage];
      if (valid(r.asset)) S.assets = upsert(S.assets, r.asset);
      closeModal();
      reload(function () { D.toast(title, r.message || "Open it with Edit and try again.", "error"); });
    });
  }

  function mount(panelEl, ctx) {
    unmount();
    if (!panelEl) return;
    D = (ctx && ctx.D) || window.NOOwner;
    rootEl = h("div", "ml-root"); rootEl.setAttribute("id", "ml-root");
    var live = h("div", "bl-sr"); live.setAttribute("id", "ml-live"); live.setAttribute("aria-live", "polite");
    add(panelEl, rootEl, live);
    show();
  }
  function unmount() {
    closeModal();
    token++; if (ABORT) { try { ABORT(); } catch (e) { /* ignore */ } ABORT = null; }
    S = null;
    var live = byId("ml-live");
    [rootEl, live].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    rootEl = null;
  }

  window.NOStoreMedia = { mount: mount, unmount: unmount, util: { buildAsset: buildAsset, imageCheck: imageCheck, videoCheck: videoCheck, moved: moved, upsert: upsert, sendImage: sendImage, arm: function (site) { S = { site: site, videoHost: "", assets: [], confirm: "" }; token = 1; return token; }, ready: ready, createBody: createBody, patchBody: patchBody, runAdd: runAdd, runEdit: runEdit, mvhdSeconds: mvhdSeconds,
    frames: FRAMES, safeUrl: safeUrl, httpsUrl: httpsUrl, embedUrl: embedUrl, hasVideo: hasVideo, pending: pending, picture: picture } };
})();
