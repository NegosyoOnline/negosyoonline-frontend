/* Store-owner port (ClickUp z8uq9m92fv, Command Center step 2c): the Media Library of the owner's Command Center, from apps/dash media.js through the owner shim
   (window.NOOwner). The owner adds the images and videos the store's members see in their Media Library, and publishes, reorders, edits and deletes them.
   Calls go to /dashboard/store/api/media/... (the shim drops the site; src/lib/member-owner.ts mediaPlan; backend apps/members/api_owner_media.py).
   window.NOStoreMedia = { mount(panelEl, { D }), unmount() }, mounted into #phq-media-panel of /dashboard/command-center/#media.
   Left out of the dash original: the shared-content switch, the Bunny (TUS) video upload and the direct-to-Blob video upload (the page's CSP is connect-src 'self', so the browser
   cannot PUT a video to the media store from here: a video is added in the NegosyoOnline dashboard for now, and shows and publishes here once it has its file).
   An image goes up as one multipart request through the proxy, so it is limited to 4 MB here (the dash allows 10 MB). Every string from the API reaches the page through
   textContent or D.el only. Plain ES5. */
(function () {
  var D = window.NOOwner;
  var token = 0, S = null, rootEl = null;
  var MB = 1024 * 1024, IMAGE_MAX = 4 * MB;
  var IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
  var TITLE_MAX = 160, CAPTION_MAX = 5000;
  var CATEGORIES = [["promo", "Product Promo"], ["ad", "Ad Creative"], ["page", "Page Post"]];
  var PRODUCTS = [["", "None"], ["barley", "Barley"], ["drinks", "Drinks"], ["essentials", "Essentials"], ["beauty", "Beauty"]];
  var RATIOS = [["4:5", "4:5"], ["1:1", "1:1"], ["9:16", "9:16"], ["16:9", "16:9"]];
  var TYPES = [["image", "Image"]];
  var NO_STORE = "Files cannot be stored yet: the media store is not set up.";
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
  function imageCheck(file, what) { return pick(file, IMAGE_TYPES, IMAGE_MAX, "Choose " + what + " first.", "Use a JPEG, PNG or WebP picture.", "The picture is larger than 4 MB. Make it smaller and try again."); }
  function whole(text, max) { var v = String(text || "").trim(); if (!/^\d{1,6}$/.test(v)) return null; var n = parseInt(v, 10); return n <= max ? n : null; }
  function hasErrors(errors) { for (var k in errors) { if (Object.prototype.hasOwnProperty.call(errors, k)) return true; } return false; }
  /* The fields as the API body, or {errors: {field: text}}. Text is sent trimmed. */
  function buildAsset(v, editing) {
    var errors = {}, title = String(v.title || "").trim(), caption = String(v.caption || "").trim(), body;
    if (!title) errors.title = "Enter a title."; else if (title.length > TITLE_MAX) errors.title = "Keep it to " + TITLE_MAX + " characters.";
    if (caption.length > CAPTION_MAX) errors.caption = "Keep it to " + CAPTION_MAX + " characters.";
    if (!has(CATEGORIES, v.category)) errors.category = "Choose a category.";
    if (!has(PRODUCTS, v.product_category || "")) errors.product_category = "Choose a product.";
    if (!has(RATIOS, v.crop_ratio)) errors.crop_ratio = "Choose a crop ratio.";
    body = { title: title, category: v.category, product_category: v.product_category || null, crop_ratio: v.crop_ratio, caption: caption };
    if (editing) {
      [["width", 20000], ["height", 20000], ["duration_seconds", 86400]].forEach(function (f) {
        var text = String(v[f[0]] || "").trim(), n;
        if (!text) return;
        n = whole(text, f[1]);
        if (n === null) errors[f[0]] = "Use a whole number."; else body[f[0]] = n;
      });
    }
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
  function picture(a) { return httpsUrl(a.thumb_url) || httpsUrl(a.poster_url) || (a.asset_type === "image" ? httpsUrl(a.file_url) : ""); }
  function apiFields(res) { return res && res.data && res.data.fields ? res.data.fields : null; }
  function refused(res) {
    if (res.status === 503) return NO_STORE;
    if (res.status === 413) return "The file is too large.";
    return msgOf(res, "That did not work. Please try again.");
  }

  /* ---------- load ---------- */

  function show() {
    var mine = ++token, r = clear(root());
    S = { site: null, assets: [], adding: false, editing: "", confirm: "" };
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

  function field(id, label, input, hint) {
    var w = h("div", "ml-field"), lab = h("label", "ml-label", label), err = h("p", "ml-error");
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

  /* ---------- render ---------- */

  function render() {
    var r = clear(root()); r.removeAttribute("aria-busy");
    var editing = S.editing ? findAsset(S.editing) : null;
    if (S.editing && !editing) S.editing = "";
    if (editing) r.appendChild(editCard(editing));
    else if (S.adding) r.appendChild(newCard());
    r.appendChild(listCard());
  }
  function findAsset(id) { return S.assets.filter(function (a) { return a.id === id; })[0] || null; }

  function listCard() {
    var s = card("list", "Your media"), ids = S.assets.map(function (a) { return a.id; });
    add(s, h("p", "ml-lead", "Your members see the media that is Published, in this order, in the Media Library of their dashboard. A new one starts as a draft."));
    if (!S.adding && !S.editing) s.appendChild(add(h("div", "ml-actions"), btn("Add media", "primary", function () { S.adding = true; S.confirm = ""; render(); var t = byId("ml-n-title"); if (t) t.focus(); })));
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
    var ed = btn("Edit", "ghost", function () { S.editing = a.id; S.adding = false; S.confirm = ""; render(); var t = byId("ml-e-title"); if (t) t.focus(); });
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
      S.assets = S.assets.filter(function (x) { return x.id !== a.id; }); S.confirm = ""; if (S.editing === a.id) S.editing = ""; render();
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

  /* The add form: the draft as JSON, then its image as one multipart request. A video is added in the NegosyoOnline dashboard for now (see the header). */
  function newCard() {
    var s = card("new", "Add media"), type = select("asset_type", TYPES, "image"), title = input("text", "title", TITLE_MAX);
    var cat = select("category", CATEGORIES, "promo"), prod = select("product_category", PRODUCTS, ""), ratio = select("crop_ratio", RATIOS, "1:1"), cap = textarea("caption", CAPTION_MAX);
    var file = fileInput("file", IMAGE_TYPES.join(","));
    var f = { title: title, category: cat, product_category: prod, crop_ratio: ratio, caption: cap, file: file };
    add(s, field("ml-n-type", "Type", type, "Videos are added in the NegosyoOnline dashboard for now."), field("ml-n-title", "Title", title), field("ml-n-cat", "Category", cat), field("ml-n-prod", "Product (optional)", prod),
      field("ml-n-ratio", "Crop ratio", ratio), field("ml-n-cap", "Caption (members copy this)", cap), add(h("div", "ml-box"), field("ml-n-file", "Image", file, "JPEG, PNG or WebP, up to 4 MB.")));
    add(s, add(h("div", "ml-actions"), btn("Add media", "primary", function (b) {
      var built = buildAsset({ title: title.value, category: cat.value, product_category: prod.value, crop_ratio: ratio.value, caption: cap.value }, false);
      var errors = built.errors || {}, img = imageCheck(chosen(file), "the image");
      if (img.error) errors.file = img.error;
      if (hasErrors(errors)) { showFields(f, errors); return; }
      showFields(f, {});
      var mine = token, create = { title: built.body.title, asset_type: "image", category: built.body.category, crop_ratio: built.body.crop_ratio, caption: built.body.caption };
      if (built.body.product_category) create.product_category = built.body.product_category;
      busy(b, true);
      D.call("POST", base(), create).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        if (!res.ok || !valid(res.data)) {
          busy(b, false);
          if (res.status === 404) { unavailable(); return; }
          if (!showFields(f, apiFields(res))) D.toast("That did not work", refused(res), "error");
          return;
        }
        var id = res.data.id, form = new FormData();
        S.assets = upsert(S.assets, res.data);
        form.append("kind", "file"); form.append("file", img.file);
        send(base() + id + "/image/", form).then(function (up) {
          if (up.status === 401 || mine !== token || !S) return;
          if (!up.ok) {
            busy(b, false);
            var uf = apiFields(up), why = (uf && uf.file) || refused(up);
            S.adding = false; S.editing = id; reload(function () {
              var box = byId("ml-e-file"); if (box) markBad(box, why);
              D.toast("Saved as a draft, but the picture was not added", why, "error");
            });
            return;
          }
          if (valid(up.data)) S.assets = upsert(S.assets, up.data);
          busy(b, false); S.adding = false; render(); D.toast("Added", "The image was added as a draft."); say("Image added as a draft.");
        });
      });
    }), btn("Cancel", "ghost", function () { S.adding = false; render(); })));
    return s;
  }

  /* The edit form: the fields, then one control for each file (image, poster, thumbnail, video). */
  function editCard(a) {
    var isVideo = a.asset_type === "video", s = card("edit", "Edit: " + a.title, a.active === false ? ["neutral", "Hidden"] : a.published ? ["ok", "Published"] : ["neutral", "Draft"]);
    var title = input("text", "title", TITLE_MAX); title.value = a.title || "";
    var cat = select("category", CATEGORIES, a.category || "promo"), prod = select("product_category", PRODUCTS, a.product_category || ""), ratio = select("crop_ratio", RATIOS, a.crop_ratio || "1:1");
    var cap = textarea("caption", CAPTION_MAX); cap.value = a.caption || "";
    var w = input("text", "width", 5), ht = input("text", "height", 5), dur = input("text", "duration_seconds", 5);
    [w, ht, dur].forEach(function (n) { n.setAttribute("inputmode", "numeric"); });
    w.value = a.width ? String(a.width) : ""; ht.value = a.height ? String(a.height) : ""; dur.value = a.duration_seconds ? String(a.duration_seconds) : "";
    var f = { title: title, category: cat, product_category: prod, crop_ratio: ratio, caption: cap, width: w, height: ht, duration_seconds: dur };
    add(s, field("ml-e-title", "Title", title), field("ml-e-cat", "Category", cat), field("ml-e-prod", "Product (optional)", prod), field("ml-e-ratio", "Crop ratio", ratio),
      field("ml-e-cap", "Caption (members copy this)", cap), field("ml-e-w", "Width in pixels (optional)", w), field("ml-e-ht", "Height in pixels (optional)", ht),
      field("ml-e-dur", "Length in seconds (optional)", dur));
    add(s, add(h("div", "ml-actions"), btn("Save changes", "primary", function (b) {
      var built = buildAsset({ title: title.value, category: cat.value, product_category: prod.value, crop_ratio: ratio.value, caption: cap.value, width: w.value, height: ht.value, duration_seconds: dur.value }, true);
      if (built.errors) { showFields(f, built.errors); return; }
      showFields(f, {});
      var mine = token; busy(b, true);
      D.call("PATCH", base() + a.id + "/", built.body, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        busy(b, false);
        if (!res.ok) { if (res.status === 404) { S.editing = ""; reload(); return; } if (!showFields(f, apiFields(res))) D.toast("That did not work", refused(res), "error"); return; }
        if (valid(res.data)) S.assets = upsert(S.assets, res.data);
        S.editing = ""; render(); D.toast("Saved", "The changes were saved."); say("Changes saved.");
      });
    }), btn("Close", "ghost", function () { S.editing = ""; render(); })));
    /* the files */
    var files = h("div", "ml-files");
    add(files, h("h3", "ml-h3", "Files"));
    var links = h("p", "ml-meta ml-links"), ownThumb = !!httpsUrl(a.thumb_url) && a.thumb_url !== a.poster_url && a.thumb_url !== a.file_url;
    [["Open file", a.file_url], ["Open poster", a.poster_url], ["Open thumbnail", ownThumb ? a.thumb_url : ""]].filter(function (l) { return httpsUrl(l[1]); }).forEach(function (l, i) {
      if (i) links.appendChild(h("span", "", " · "));
      links.appendChild(D.el("a", { "class": "ml-link", href: l[1], target: "_blank", rel: "noopener noreferrer" }, l[0]));
    });
    if (links.firstChild) files.appendChild(links);
    if (!isVideo) files.appendChild(imageControl(a, "file", "e-file", "Replace the image", "Image replaced."));
    else {
      files.appendChild(h("p", "ml-meta", hasVideo(a) ? "A video is attached." : "No video yet. It cannot be published until one is uploaded."));
      if (embedUrl(a.embed_url)) files.appendChild(player(a));
      files.appendChild(videoControl(a));
      files.appendChild(imageControl(a, "poster", "e-poster", "Replace the poster image", "Poster replaced."));
    }
    files.appendChild(imageControl(a, "thumb", "e-thumb", "Thumbnail (optional)", "Thumbnail set.", ownThumb));
    s.appendChild(files);
    return s;
  }
  /* One image for the asset: its file, its poster or its thumbnail. */
  function imageControl(a, kind, id, label, done, clearable) {
    var box = fileInput("file", IMAGE_TYPES.join(",")), w = h("div", "ml-file");
    add(w, field("ml-" + id, label, box, kind === "thumb" ? (clearable ? "A thumbnail is set." : "No thumbnail set. The card uses the image or the poster.") : "JPEG, PNG or WebP, up to 4 MB."));
    var acts = h("div", "ml-actions");
    acts.appendChild(btn("Upload", "ghost", function (b) {
      var p = imageCheck(chosen(box), "a picture");
      if (p.error) { showFields({ file: box }, { file: p.error }); return; }
      showFields({ file: box }, {});
      var form = new FormData(), mine = token; form.append("kind", kind); form.append("file", p.file); busy(b, true);
      send(base() + a.id + "/image/", form).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        busy(b, false);
        if (!res.ok) { var fl = apiFields(res); showFields({ file: box }, { file: (fl && fl.file) || refused(res) }); return; }
        if (valid(res.data)) S.assets = upsert(S.assets, res.data);
        render(); D.toast("Saved", done); say(done);
      });
    }));
    if (kind === "thumb") {
      var clr = btn("Clear thumbnail", "ghost", function (b) {
        var mine = token; busy(b, true);
        D.call("DELETE", base() + a.id + "/image/", null, true).then(function (res) {
          if (res.status === 401 || mine !== token || !S) return;
          if (!res.ok) { fail(b, res, "We could not clear it. Please try again."); return; }
          if (valid(res.data)) S.assets = upsert(S.assets, res.data);
          render(); D.toast("Saved", "The thumbnail was cleared."); say("Thumbnail cleared.");
        });
      });
      clr.disabled = !clearable;
      acts.appendChild(clr);
    }
    w.appendChild(acts);
    return w;
  }
  /* A video in the store's own Bunny library plays in Bunny's player, 16:9, with the asset's title for screen readers. */
  function player(a) {
    var fr = D.el("iframe", { "class": "ml-player", src: embedUrl(a.embed_url), title: a.title, allowfullscreen: "" });
    fr.setAttribute("loading", "lazy"); fr.setAttribute("referrerpolicy", "strict-origin-when-cross-origin"); fr.setAttribute("allow", "fullscreen; picture-in-picture; encrypted-media");
    return fr;
  }
  /* A video cannot be sent from here (see the header): the card says where. */
  function videoControl(a) {
    return h("p", "ml-meta", hasVideo(a) ? "To replace the video, use the NegosyoOnline dashboard." : "To add the video, use the NegosyoOnline dashboard. It can be published once it has its file.");
  }

  /* One multipart POST through the proxy (the J&T upload's way): the cookie is the session, the browser never sees Django. Resolves like D.call. */
  function send(path, form) {
    return fetch(D.url(path), { method: "POST", credentials: "same-origin", headers: { Accept: "application/json" }, body: form })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
          if (r.status === 401) location.replace("/");
          return { ok: r.ok, status: r.status, data: D.util.flatten(data) };
        });
      })
      .catch(function () { return { ok: false, status: 0, data: { message: "We could not reach the server. Please check your connection and try again." } }; });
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
    token++; S = null;
    var live = byId("ml-live");
    [rootEl, live].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); });
    rootEl = null;
  }

  window.NOStoreMedia = { mount: mount, unmount: unmount, util: { buildAsset: buildAsset, imageCheck: imageCheck, moved: moved, upsert: upsert,
    safeUrl: safeUrl, httpsUrl: httpsUrl, embedUrl: embedUrl, hasVideo: hasVideo, pending: pending, picture: picture, whole: whole } };
})();
