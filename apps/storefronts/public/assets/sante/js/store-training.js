/* The store owner's Academy editor in the Command Center (called Training until ClickUp z8uq9mvgjp) (ClickUp z8uq9m92fv, step 2b), ported from apps/dash/public/assets/js/training.js: the course
   list (Courses, Archive), the course editor (modules, lessons, order, on/off, pictures, the lesson video upload) and the live
   trainings. It is a Command Center module: window.NOStoreTraining = { mount(panel, { D }), unmount() }, mounted into #phq-training-panel on
   /dashboard/command-center/#training. The calls keep the dash's own paths ("/sites/<id>/training/..."); window.NOOwner (owner-dash.js) drops the site part and
   the proxy /dashboard/store/api/ passes them on to the owner routes (apps/members/api_owner_training.py), which run the dash's own training services for the
   owner's own store. The pages of the dash (courses, a course, live) are screens of this one module: its links are handled here, never by the address bar,
   which the Command Center owns. Pictures are multipart posts through the same proxy. A lesson's video goes from the browser to Bunny Stream with the signed
   upload the API gives (tus.js), exactly as in the dash. Every status and string from the API reaches the page through textContent or D.el only.
   The classes are te-* (the dash's te-*), so they never meet the member Academy sheet. Plain ES5.
   The course editor (Edit on a course) follows the TWCinc University catalog, adapted (ClickUp z8uq9mwy3v, ACADEMY-LIKE-TWC-CATALOG): from twcinc app/founder_hq/templates/founder_hq/_uni_catalog.html,
   _uni_catalog_tree.html and _uni_modals.html, app/static/dashboard/headquarters/js/university.js and css/university.css. No access tier; only a course is archived. */
(function () {
  var D = null, PANEL = null, QS = "";
  var token = 0, S = null, VIDEOS = {}; /* VIDEOS: lesson id -> the upload this page is running (phase, pct, error, abort, timer, paint, rowNote) */
  var TITLE_MAX = 120, LESSON_TITLE_MAX = 160, DESC_MAX = 5000, LESSON_DESC_MAX = 10000, DUR_MAX = 20, URL_MAX = 500;
  var PIC_MAX = 2 * 1024 * 1024, PIC_TYPES = ["image/jpeg", "image/png", "image/webp"];
  var LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/, ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
    var MANILA = 8 * 3600000; /* UTC+8, no daylight saving */

  function byId(id) { return PANEL ? PANEL.querySelector("#" + id) : null; }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function say(text) { var l = byId("te-live"); if (l) l.textContent = text; }
  function msgOf(res, fallback) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : fallback; }
  function root() { return byId("te-root"); }
  function base() { return "/sites/" + S.site + "/training/"; }
  function btn(label, kind, fn) {
    var b = h("button", "no-btn " + (kind === "primary" ? "no-btn-primary" : "no-btn-ghost") + (kind === "danger" ? " te-danger" : ""), label);
    b.setAttribute("type", "button");
    if (fn) b.addEventListener("click", function () { fn(b); });
    return b;
  }
  function busy(b, on) { if (!b) return; if (on) { b.setAttribute("aria-busy", "true"); b.disabled = true; } else { b.removeAttribute("aria-busy"); b.disabled = false; } }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : many); }

  /* ---------- pure helpers ---------- */

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  /* "2026-11-20T09:30" typed in Philippine time -> "2026-11-20T01:30:00.000Z"; "" -> null; anything else -> undefined (not a time). */
  function toIso(local) {
    var v = String(local || "").trim();
    if (!v) return null;
    var m = LOCAL_RE.exec(v);
    if (!m) return undefined;
    var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - MANILA;
    if (isNaN(t)) return undefined;
    var iso = new Date(t).toISOString();
    return toLocal(iso) === v ? iso : undefined; /* a day that rolled over (month 13, hour 99) is not a time */
  }
  function toLocal(iso) {
    var t = iso ? new Date(iso).getTime() : NaN;
    if (isNaN(t)) return "";
    var d = new Date(t + MANILA);
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()) + "T" + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes());
  }
  function whenText(iso) {
    var t = iso ? new Date(iso) : null;
    if (!t || isNaN(t.getTime())) return "";
    return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true }).format(t) + " (Philippine time)";
  }
  function pictureError(file) {
    if (!file) return "";
    if (PIC_TYPES.indexOf(file.type) < 0) return "Use a JPEG, PNG or WebP picture.";
    if (file.size > PIC_MAX) return "The picture is over 2 MB. Choose a smaller one.";
    return "";
  }
  /* ---------- lesson video: pure helpers ---------- */

  var FAIL = "Could not upload. Try again.";
  /* The API's video block for a lesson: {kind: "stream" | "legacy" | "none", status, embed_url, needs_video}, or null from an older answer. */
  function videoOf(l) { return l && l.video && typeof l.video === "object" ? l.video : null; }
  function hasVideo(l) { var v = videoOf(l); return v ? v.kind !== "none" : !!(l && l.video_url); }
  function needsVideo(l) { var v = videoOf(l); return !!(v ? v.needs_video : l && l.needs_video); }
  var VIDEO_NEEDED = "Lessons without a video show Coming soon to members until you add one.";
  var VIDEO_REQUIRED = "Video required. Members see Coming soon until you upload one.";
  /* The lessons of a course tree that have no ready video: [{id, module, title}]. */
  function missingVideos(c) {
    var out = [];
    ((c && c.modules) || []).forEach(function (m) { (m.lessons || []).forEach(function (l) { if (needsVideo(l)) out.push({ id: l.id, module: m.id, title: l.title }); }); });
    return out;
  }
  function localHost(h) { return h === "localhost" || h === "127.0.0.1" || /\.negosyotest\.com$/.test(h); }
  /* An address the page may frame or send to: https, or plain http on this computer's own preview names; never a login in it. The CSP still decides. */
  function hostOk(url) {
    var m = /^(https?):\/\/([^\s\/?#@]+)(?:[\/?#]|$)/i.exec(String(url || ""));
    if (!m) return false;
    var host = m[2].toLowerCase().replace(/:\d+$/, "");
    return m[1].toLowerCase() === "https" || localHost(host);
  }
  function embedOk(url) { return typeof url === "string" && url.length <= 600 && hostOk(url); }
  /* The upload block of POST .../video/upload/, or false when it cannot be used. */
  function uploadOk(u) {
    return !!u && typeof u === "object" && hostOk(u.endpoint) && u.video_id != null && String(u.video_id) !== "" && u.library_id != null && String(u.library_id) !== ""
      && typeof u.signature === "string" && u.signature !== "" && u.expires != null && String(u.expires) !== "";
  }

  function hasErrors(errors) { for (var k in errors) { if (Object.prototype.hasOwnProperty.call(errors, k)) return true; } return false; }
  function textErr(value, name, max, required) {
    var v = String(value || "").trim();
    if (required && !v) return "Enter " + name + ".";
    if (v.length > max) return "Keep it to " + max + " characters.";
    return "";
  }
  /* The forms' values as the API body, or {errors: {field: text}}. Text is sent trimmed. */
  function buildCourse(v) {
    var errors = {}, title = String(v.title || "").trim(), description = String(v.description || "").trim();
    var e = textErr(title, "a title", TITLE_MAX, true); if (e) errors.title = e;
    e = textErr(description, "", DESC_MAX, false); if (e) errors.description = e;
    if (hasErrors(errors)) return { errors: errors };
    var body = { title: title, description: description, active: !!v.active };
    if (v.always_open !== undefined) body.always_open = !!v.always_open;
    return { body: body };
  }
  function buildModule(v) {
    var title = String(v.title || "").trim(), e = textErr(title, "a title", TITLE_MAX, true);
    if (e) return { errors: { title: e } };
    var body = { title: title };
    if (v.active !== undefined) body.active = !!v.active;
    return { body: body };
  }
  function buildLesson(v) {
    var errors = {}, title = String(v.title || "").trim(), duration = String(v.duration || "").trim(), description = String(v.description || "").trim();
    var e = textErr(title, "a title", LESSON_TITLE_MAX, true);
    if (e) errors.title = e;
    e = textErr(duration, "", DUR_MAX, false); if (e) errors.duration = e;
    e = textErr(description, "", LESSON_DESC_MAX, false); if (e) errors.description = e;
    if (hasErrors(errors)) return { errors: errors };
    return { body: { title: title, duration: duration, description: description, active: !!v.active } }; /* never video_url: the video is uploaded, not typed */
  }
  function buildLive(v) {
    var errors = {}, title = String(v.title || "").trim(), description = String(v.description || "").trim(), join = String(v.join_url || "").trim();
    var starts = toIso(v.starts), mins = String(v.minutes || "").trim(), n = mins === "" ? null : (/^\d{1,4}$/.test(mins) ? parseInt(mins, 10) : NaN);
    var e = textErr(title, "a title", TITLE_MAX, true); if (e) errors.title = e;
    e = textErr(description, "", DESC_MAX, false); if (e) errors.description = e;
    if (!starts) errors.starts_at = starts === null ? "Enter the date and time." : "Enter a date and time.";
    if (n !== null && (isNaN(n) || n < 1 || n > 1440)) errors.duration_minutes = "Use a whole number of minutes from 1 to 1440.";
    if (join) { if (join.length > URL_MAX) errors.join_url = "Keep the link to " + URL_MAX + " characters."; else if (!/^https:\/\/[^\s\/]+/.test(join)) errors.join_url = "Use an https link."; }
    if (hasErrors(errors)) return { errors: errors };
    var body = { title: title, starts_at: starts, description: description, join_url: join || null, active: !!v.active };
    if (n !== null) body.duration_minutes = n;
    return { body: body };
  }
  /* Moves item `id` one place up (-1) or down (+1) inside the visible ids, leaving the hidden ones where they are; returns the whole list of
     ids in the new order, or null when it cannot move. */
  function moved(all, visible, id, dir) {
    var at = visible.indexOf(id), to = at + dir;
    if (at < 0 || to < 0 || to >= visible.length) return null;
    var a = all.indexOf(visible[at]), b = all.indexOf(visible[to]);
    if (a < 0 || b < 0) return null;
    var out = all.slice(); out[a] = visible[to]; out[b] = visible[at];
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
  function courseChip(c) { return c.archived_at ? ["neutral", "Archived"] : c.active ? ["ok", "On"] : ["neutral", "Off"]; }
  function liveChip(l, now) {
    if (!l.active) return ["neutral", "Off"];
    var end = new Date(l.starts_at).getTime() + (l.duration_minutes || 60) * 60000;
    return end <= now.getTime() ? ["neutral", "Ended"] : ["ok", "Upcoming"];
  }
  function tabOf(search) { return /[?&]tab=archive(&|#|$)/.test(search == null ? QS : search) ? "archive" : "courses"; }
  function queryId(search) { var m = /[?&]id=([^&#]*)/.exec(search == null ? QS : search); return m && ID_RE.test(m[1]) ? m[1] : ""; }

  /* ---------- load ---------- */

  function siteQuery() { return ""; }
  function href(path, extra) {
    var q = [];
    if (extra) q.push(extra);
    if (S && S.site && siteQuery()) q.push(siteQuery());
    return path + (q.length ? "?" + q.join("&") : "");
  }
  function link(label, to, cls) {
    var a = D.el("a", { "class": cls || "te-link", href: to }, label);
    return a;
  }
  /* A link of the dash ("/training/", "/training/?tab=archive", "/training/live/", "/training/course/?id=<id>") opens that screen of this module. */
  function go(to) {
    var m = /^\/training\/(live\/|course\/)?(?:\?([^#]*))?$/.exec(String(to));
    if (!m) return;
    QS = m[2] ? "?" + m[2] : "";
    show(m[1] === "live/" ? "training-live" : m[1] === "course/" ? "training-course" : "training");
    if (PANEL && PANEL.scrollIntoView) { try { PANEL.scrollIntoView(); } catch (e) { /* ignore */ } }
  }
  /* A picture goes as a multipart post to the proxy (the shim's call() is JSON only). */
  function send(method, path, form) {
    var rest = D.util.restOf(path);
    if (rest === null) return Promise.resolve({ ok: false, status: 404, data: {} });
    return fetch(D.url(path), { method: method, credentials: "same-origin", headers: { Accept: "application/json" }, body: form })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (data) { if (r.status === 401) location.replace("/"); return { ok: r.ok, status: r.status, data: D.util.flatten(data) }; }); })
      .catch(function () { return { ok: false, status: 0, data: { message: "We could not reach the server. Please check your connection and try again." } }; });
  }

  function show(view) {
    var mine = ++token, r = clear(root());
    if (S && S.sc) S.sc.stop();
    stopVideos();
    S = { view: view, site: null, courses: [], live: [], course: null, tab: tabOf(), editing: "", confirm: "", adding: "", lesson: null, modal: null, ask: null, open: null, refocus: "" };
    r.setAttribute("aria-busy", "true");
    add(r, h("p", "te-meta", "Loading…"));
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (mine !== token || res.status === 401) return;
      var sites = res.ok ? D.sitesOf(res) : [];
      if (!res.ok) { failedPanel(); return; }
      if (!sites.length) { unavailable(); return; }
      S.site = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      read(mine);
    });
  }
  function hide(view) { token++; lockPage(false); if (S && S.sc) S.sc.stop(); stopVideos(); S = null; say(""); var r = root(); if (r) clear(r); }
  function read(mine) {
    var view = S.view, path;
    if (view === "training") path = base() + "courses/";
    else if (view === "training-live") path = base() + "live/";
    else {
      var id = queryId();
      if (!id) { missingCourse(); return; }
      S.courseId = id; path = base() + "courses/" + id + "/";
    }
    D.call("GET", path, null, true).then(function (res) {
      if (mine !== token || !S || res.status === 401) return;
      if (res.status === 404) { if (view === "training-course") { missingCourse(); return; } unavailable(); return; }
      if (!res.ok) { failedPanel(res.status === 403 ? msgOf(res, "") : ""); return; }
      var d = res.data || {};
      if (view === "training") S.courses = Array.isArray(d.courses) ? d.courses : [];
      else if (view === "training-live") S.live = Array.isArray(d.live) ? d.live : [];
      else { S.course = d; if (!Array.isArray(S.course.modules)) S.course.modules = []; }
      render(); setNav(true);
      if (view === "training") sharedList(mine);
      if (view === "training-course") { resumeVideos(mine); }
    });
  }
  /* "From <source store>": what the content source offers, and the Share switch when this site is the source (shared-content.js). */
  function sharedList(mine) {
    if (!window.NOShared || S.sc) return;
    S.sc = window.NOShared.create({ kind: "course", site: S.site, changed: function () { reloadCourses(); } });
    S.sc.load(function () { if (mine === token && S) render(); });
  }
  function reloadCourses() {
    var mine = token;
    D.call("GET", base() + "courses/", null, true).then(function (res) {
      if (mine !== token || !S || res.status === 401 || !res.ok) return;
      S.courses = Array.isArray(res.data && res.data.courses) ? res.data.courses : S.courses; render();
    });
  }
  function setNav(on) { Array.prototype.forEach.call(document.querySelectorAll("[data-training-nav]"), function (n) { n.hidden = !on; }); }
  /* The links stay hidden until the API shows the Academy is open for this site (a 404 means members are off or it is not a Santé site). */
  function probe() {
    D.call("GET", "/sites/", null, true).then(function (res) {
      if (res.status === 401) return;
      var sites = res.ok ? D.sitesOf(res) : [];
      if (!sites.length) return;
      var site = D.siteFromQuery(sites.map(function (s) { return s.id; }));
      D.call("GET", "/sites/" + site + "/training/courses/", null, true).then(function (r) { if (r.ok) setNav(true); });
    });
  }

  function card(id, title, chip, action) {
    var s = h("section", "te-card"); s.setAttribute("aria-labelledby", "te-h-" + id);
    var t = h("h2", "te-h2", title); t.setAttribute("id", "te-h-" + id);
    add(s, add(h("div", "te-head"), t, chip ? h("span", "chip chip-" + chip[0], chip[1]) : null, action || null)); /* action: the card's CTA at the right end of the header */
    return s;
  }
  function failedPanel(extra) {
    var r = clear(root()); r.removeAttribute("aria-busy");
    var s = card("err", "We couldn’t load Academy");
    s.setAttribute("role", "alert");
    var view = S ? S.view : "training";
    add(s, h("p", "te-lead", extra || "Check your connection and try again. Nothing was changed."), btn("Try again", "ghost", function () { show(view); }));
    r.appendChild(s);
    setNav(false);
  }
  function unavailable() {
    var r = clear(root()); r.removeAttribute("aria-busy");
    r.appendChild(add(card("off", "Academy is not available yet"), h("p", "te-lead", "It is not open for this site right now. Nothing is wrong with your account.")));
    setNav(false);
  }
  function missingCourse() {
    var r = clear(root()); r.removeAttribute("aria-busy");
    r.appendChild(add(card("gone", "We can’t find that course"), h("p", "te-lead", "It may have been deleted."), link("Back to your courses", href("/training/"), "no-btn no-btn-ghost")));
  }

  /* The three linked tabs: Courses, Archive and Live trainings. */
  function tabs(active) {
    var nav = h("nav", "te-tabs"); nav.setAttribute("aria-label", "Academy");
    [["courses", "Courses", href("/training/")], ["archive", "Archive", href("/training/", "tab=archive")], ["live", "Live trainings", href("/training/live/")]].forEach(function (t) {
      var a = D.el("a", { "class": "te-tab", href: t[2] }, t[1]);
      if (t[0] === active) a.setAttribute("aria-current", "page");
      nav.appendChild(a);
    });
    return nav;
  }
  function render() {
    var r = clear(root()); r.removeAttribute("aria-busy");
    if (S.view === "training") renderCourses(r);
    else if (S.view === "training-live") renderLive(r);
    else renderCourse(r);
  }

  /* ---------- field helpers ---------- */

  function field(id, label, input, hint) {
    var w = h("div", "te-field"), lab = h("label", "te-label", label), err = h("p", "te-error");
    lab.setAttribute("for", id); input.setAttribute("id", id); err.setAttribute("id", id + "-err"); err.hidden = true;
    input.trErr = err;
    var tip = hint ? h("p", "te-hint", hint) : null;
    if (tip) { tip.setAttribute("id", id + "-hint"); input.setAttribute("aria-describedby", id + "-hint"); input.setAttribute("data-hint", id + "-hint"); }
    return add(w, lab, input, tip, err);
  }
  function markBad(input, text) {
    var err = input.trErr; if (!err) return;
    err.textContent = text; err.hidden = false;
    input.classList.add("te-invalid"); input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", (input.getAttribute("data-hint") ? input.getAttribute("data-hint") + " " : "") + err.id);
  }
  function markOk(input) {
    var err = input.trErr;
    if (err) { err.hidden = true; err.textContent = ""; }
    input.classList.remove("te-invalid"); input.removeAttribute("aria-invalid");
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
  function input(cls, type, name, max) {
    var a = { "class": "te-input" + (cls ? " " + cls : ""), type: type, name: name, autocomplete: "off" };
    if (max) a.maxlength = String(max);
    return D.el("input", a);
  }
  function textarea(name, max, rows) { return D.el("textarea", { "class": "te-input te-textarea", name: name, rows: String(rows || 4), maxlength: String(max) }); }
  function checkbox(id, label, on) {
    var box = D.el("input", { type: "checkbox", name: id, id: id }); box.checked = !!on;
    var lab = h("label", "te-label", label); lab.setAttribute("for", id);
    return { box: box, wrap: add(h("div", "te-field te-check"), box, lab) };
  }
  function fileInput() { return D.el("input", { "class": "te-input", type: "file", name: "file", accept: "image/jpeg,image/png,image/webp" }); }
  function httpsPic(url) { return typeof url === "string" && /^https:\/\//.test(url) ? url : ""; }
  function thumb(url) {
    var u = httpsPic(url);
    return u ? D.el("img", { "class": "te-thumb", src: u, alt: "", width: "96", height: "96", loading: "lazy" }) : null;
  }
  /* The picture step after a row is saved: upload the chosen file, or remove the attached one. done(latest row or null, sentence on failure). */
  function picture(path, chosen, removing, mine, done) {
    if (!chosen && !removing) { done(null, ""); return; }
    var req;
    if (chosen) { var form = new FormData(); form.append("file", chosen); req = send("POST", path, form); }
    else req = D.call("DELETE", path, null, true);
    req.then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (res.ok) { done(res.data, ""); return; }
      var code = res.data && res.data.code;
      var text = res.status === 503 || code === "image_store_not_configured" ? "Picture upload is not set up yet. It was saved without the picture."
        : res.status === 502 || code === "image_not_saved" ? "The picture was not saved. Please try again."
        : (res.data && res.data.fields && res.data.fields.file ? String(Array.isArray(res.data.fields.file) ? res.data.fields.file[0] : res.data.fields.file) : msgOf(res, "The picture was not saved. Please try again."));
      done(null, text);
    });
  }
  function pictureControls(s, label, current, idPrefix) {
    var file = fileInput(), state = { remove: false };
    if (httpsPic(current)) {
      var img = thumb(current), note = h("p", "te-meta", "A picture is attached."), rm;
      rm = btn("Remove picture", "ghost", function () { state.remove = true; note.textContent = "The picture will be removed when you save."; rm.disabled = true; });
      s.appendChild(add(h("div", "te-field te-pic"), img, add(h("div", "te-pic-side"), note, rm)));
    }
    s.appendChild(field(idPrefix + "-file", httpsPic(current) ? "Replace " + label : label[0].toUpperCase() + label.slice(1), file, "Optional. JPEG, PNG or WebP, up to 2 MB."));
    return { file: file, state: state };
  }
  function apiFields(res) { return res && res.data && res.data.fields ? res.data.fields : null; }

  /* ---------- /training/: the course list ---------- */

  function renderCourses(r) {
    var archived = S.tab === "archive", rows = S.courses.filter(function (c) { return archived === !!c.archived_at; });
    r.appendChild(tabs(archived ? "archive" : "courses"));
    if (S.adding === "course" && !archived) r.appendChild(newCourseCard());
    var s = card("list", archived ? "Archive" : "Courses");
    add(s, h("p", "te-lead", archived ? "Archived courses are hidden from your members. Restore one to bring it back, switched off." : "Your members learn from the courses that are On, in this order. Open a course to add its modules and lessons."));
    if (!archived && S.adding !== "course") s.appendChild(add(h("div", "te-actions"), btn("New course", "primary", function () { S.adding = "course"; S.confirm = ""; render(); })));
    if (!rows.length) s.appendChild(h("p", "te-meta", archived ? "No archived courses." : "No courses yet."));
    else {
      var ul = h("ul", "te-list"), ids = rows.map(function (c) { return c.id; });
      rows.forEach(function (c, i) { ul.appendChild(courseRow(c, i, rows.length, ids)); });
      s.appendChild(ul);
    }
    r.appendChild(s);
    if (S.sc && !archived) r.appendChild(S.sc.el);
  }
  function courseRow(c, i, n, visible) {
    var li = h("li", "te-row"), st = courseChip(c), nl = c.lesson_count || 0, ml = c.module_count || 0;
    li.setAttribute("data-course", c.id);
    var main = add(h("div", "te-row-main"), add(h("div", "te-row-head"), h("span", "chip chip-" + st[0], st[1])), h("h3", "te-row-title", c.title));
    main.appendChild(h("p", "te-meta", plural(ml, "module", "modules") + " · " + plural(nl, "lesson", "lessons") + (nl && c.active_lesson_count !== nl ? " (" + c.active_lesson_count + " on)" : "")));
    if (c.copied_from && !c.active && !c.archived_at) main.appendChild(h("p", "te-meta te-review", "Review and publish"));
    if (S.sc && S.sc.isSource() && !c.archived_at) main.appendChild(window.NOShared.shareSwitch("te-share-" + c.id, c.shared, function (on, box) {
      var mine = token; box.disabled = true;
      D.call("PATCH", base() + "courses/" + c.id + "/", { shared: on }, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        if (!res.ok) { box.disabled = false; box.checked = !on; D.toast("That did not work", msgOf(res, "We could not change the course. Please try again."), "error"); return; }
        S.courses = upsert(S.courses, res.data); render();
      });
    }));
    var acts = h("div", "te-row-actions");
    add(acts, link("Edit", href("/training/course/", "id=" + c.id), "no-btn no-btn-ghost"));
    if (!c.archived_at) {
      var up = btn("Up", "ghost", function (b) { reorderCourse(b, c.id, -1, visible); }), dn = btn("Down", "ghost", function (b) { reorderCourse(b, c.id, 1, visible); });
      up.setAttribute("aria-label", "Move " + c.title + " up"); dn.setAttribute("aria-label", "Move " + c.title + " down");
      up.disabled = i === 0; dn.disabled = i === n - 1;
      add(acts, up, dn, btn(c.active ? "Turn off" : "Turn on", "ghost", function (b) { patchCourse(b, c, { active: !c.active }, c.active ? "The course is off." : "The course is on."); }));
      add(acts, btn("Archive", "ghost", function (b) { patchCourse(b, c, { archived: true }, "The course was archived."); }));
    } else add(acts, btn("Restore", "ghost", function (b) { patchCourse(b, c, { archived: false }, "The course was restored. It is off until you turn it on."); }));
    add(acts, btn(S.confirm === c.id ? "Confirm delete" : "Delete", "danger", function (b) { removeCourse(b, c); }));
    var img = thumb(c.image_url);
    if (img) li.appendChild(img);
    return add(li, main, acts);
  }
  function newCourseCard() {
    var s = card("new", "New course"), title = input("", "text", "title", TITLE_MAX), f = { title: title };
    add(s, field("te-new-title", "Title", title, "You add the modules and lessons on the next page."));
    add(s, add(h("div", "te-actions"), btn("Create course", "primary", function (b) {
      var built = buildCourse({ title: title.value, description: "", active: false });
      if (built.errors) { showFields(f, built.errors); return; }
      showFields(f, {});
      var mine = token; busy(b, true);
      D.call("POST", base() + "courses/", { title: built.body.title }, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        busy(b, false);
        if (!res.ok) { if (res.status === 404) { unavailable(); return; } if (!showFields(f, apiFields(res))) D.toast("That did not work", msgOf(res, "We could not create the course. Please try again."), "error"); return; }
        D.toast("Course created", "Add its modules and lessons, then turn it on."); go(href("/training/course/", "id=" + res.data.id));
      });
    }), btn("Cancel", "ghost", function () { S.adding = ""; render(); })));
    return s;
  }
  function patchCourse(b, c, body, done) {
    var mine = token; busy(b, true);
    D.call("PATCH", base() + "courses/" + c.id + "/", body, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { busy(b, false); D.toast("That did not work", msgOf(res, "We could not change the course. Please try again."), "error"); return; }
      S.courses = upsert(S.courses, res.data); S.confirm = ""; render(); say(done);
      D.toast("Saved", done);
    });
  }
  function reorderCourse(b, id, dir, visible) {
    var ids = moved(S.courses.map(function (c) { return c.id; }), visible, id, dir);
    if (!ids) return;
    var mine = token; busy(b, true);
    D.call("POST", base() + "courses/reorder/", { ids: ids }, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { busy(b, false); D.toast("That did not work", msgOf(res, "We could not move the course. Please try again."), "error"); return; }
      S.courses = res.data && Array.isArray(res.data.courses) ? res.data.courses : byIds(S.courses, ids); render(); say("Course moved.");
    });
  }
  function removeCourse(b, c) {
    if (S.confirm !== c.id) { S.confirm = c.id; render(); return; }
    var mine = token; busy(b, true);
    D.call("DELETE", base() + "courses/" + c.id + "/", null, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { busy(b, false); D.toast("That did not work", msgOf(res, "We could not delete the course. Please try again."), "error"); return; }
      S.courses = S.courses.filter(function (x) { return x.id !== c.id; }); S.confirm = ""; render();
      D.toast("Deleted", "The course, its modules and lessons were deleted."); say("Course deleted.");
    });
  }

  /* ---------- /training/course/?id=: the course editor (TWCinc University catalog layout, ClickUp z8uq9mwy3v) ---------- */
  /* Adapted from TWCinc founder_hq/_uni_catalog_tree.html, _uni_modals.html, headquarters/js/university.js and university.css: a navy header with the
     course actions, collapsible module rows and numbered lesson rows, icon buttons (add lesson, edit, hide or show, delete), drag handles. There is no
     access tier and no archive on a module or a lesson: only the course is archived. Edit, add and delete open centred popups. */

  var ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.1 2.1 0 013 3L12 15l-4 1 1-4z"/>',
    hide: '<path d="M17.9 17.9A10.1 10.1 0 0112 20C5 20 1 12 1 12a18.5 18.5 0 015.1-5.9M9.9 4.2A10.1 10.1 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.2 3.2M1 1l22 22"/>',
    show: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
    trash: '<path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>',
    chev: '<path d="M9 6l6 6-6 6"/>'
  };
  /* A fixed, built-in drawing (never API text), so it is set as markup. */
  function icon(name) {
    var s = h("span", "te-ico"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" aria-hidden="true" focusable="false">' + ICONS[name] + "</svg>";
    return s;
  }
  function ibtn(name, label, fn, cls) {
    var b = h("button", "te-ibtn" + (cls ? " " + cls : ""));
    b.setAttribute("type", "button"); b.setAttribute("aria-label", label); b.setAttribute("title", label);
    b.appendChild(icon(name));
    if (fn) b.addEventListener("click", function () { fn(b); });
    return b;
  }
  function pill(kind, text) { return h("span", "te-pill te-pill-" + kind, text); }
  function lessonCount(c) { var n = 0; (c.modules || []).forEach(function (m) { n += (m.lessons || []).length; }); return n; }
  function mergeRow(list, row) {
    var out = [], found = false;
    list.forEach(function (y) {
      if (y.id !== row.id) { out.push(y); return; }
      var z = {}, k; for (k in y) { if (Object.prototype.hasOwnProperty.call(y, k)) z[k] = y[k]; }
      for (k in row) { if (Object.prototype.hasOwnProperty.call(row, k)) z[k] = row[k]; }
      out.push(z); found = true;
    });
    if (!found) out.push(row);
    return out;
  }
  /* `ids` with `dragId` taken out and put before (or after) `targetId`; null when nothing moves. */
  function placed(ids, dragId, targetId, after) {
    var from = ids.indexOf(dragId), to = ids.indexOf(targetId);
    if (from < 0 || to < 0 || dragId === targetId) return null;
    var out = ids.filter(function (x) { return x !== dragId; }), at = out.indexOf(targetId) + (after ? 1 : 0);
    out.splice(at, 0, dragId);
    return out.join("|") === ids.join("|") ? null : out;
  }

  function renderCourse(r) {
    var c = S.course;
    if (!S.open) { S.open = {}; if (c.modules[0]) S.open[c.modules[0].id] = true; }
    r.appendChild(link("← Your courses", href("/training/"), "te-back"));
    var box = h("section", "te-ed"); box.setAttribute("aria-labelledby", "te-ed-h");
    add(box, editorHead(c), editorBody(c));
    r.appendChild(box);
    var pop = S.ask ? askModal() : S.lesson ? lessonModal(c) : S.modal && S.modal.kind === "module" ? moduleModal(c) : S.modal && S.modal.kind === "course" ? courseModal(c) : null;
    if (pop) r.appendChild(pop);
    lockPage(!!pop);
    if (S.refocus) { var g = byId(S.refocus); S.refocus = ""; if (g && g.focus) g.focus({ preventScroll: true }); }
  }
  /* A video the API says is still processing (the page was reloaded, or another tab uploaded it) is followed until it is ready. */
  function resumeVideos(mine) {
    S.course.modules.forEach(function (m) { (m.lessons || []).forEach(function (l) {
      var v = videoOf(l); if (!v || v.kind !== "stream" || v.status !== "processing") return;
      var st = vstate(l.id); st.phase = "processing"; changed(l.id); pollVideo(l.id, mine);
    }); });
    if (S.course.modules.some(function (m) { return (m.lessons || []).some(function (l) { return !!VIDEOS[l.id]; }); })) render();
  }
  function editorHead(c) {
    var head = h("div", "te-ed-head"), lead = h("div", "te-ed-lead"), t = h("h2", "te-ed-title", c.title);
    t.setAttribute("id", "te-ed-h");
    var mc = (c.modules || []).length, sub = h("div", "te-ed-sub");
    add(sub, h("span", "te-ed-count", plural(mc, "module", "modules") + " · " + plural(lessonCount(c), "lesson", "lessons")),
      c.archived_at ? pill("neutral", "Archived") : c.active ? pill("ok", "Visible") : pill("warn", "Hidden"));
    add(lead, t, sub);
    var acts = h("div", "te-ed-actions");
    add(acts, btn("Edit course", "ghost", function () { S.modal = { kind: "course" }; render(); }));
    if (!c.archived_at) add(acts, btn(c.active ? "Hide" : "Show", "ghost", function (b) { courseState(b, { active: !c.active }, c.active ? "The course is hidden from members." : "The course is shown to members."); }));
    add(acts, c.archived_at ? btn("Unarchive", "ghost", function (b) { courseState(b, { archived: false }, "The course was restored. It is hidden until you show it."); })
      : btn("Archive", "ghost", function (b) { courseState(b, { archived: true }, "The course was archived."); }));
    var del = ibtn("trash", "Delete course", function () { askDeleteCourse(c); }, "te-ibtn-light");
    add(acts, del);
    return add(head, lead, acts);
  }
  function courseState(b, body, done) {
    var mine = token; busy(b, true);
    D.call("PATCH", base() + "courses/" + S.course.id + "/", body, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { busy(b, false); D.toast("That did not work", msgOf(res, "We could not change the course. Please try again."), "error"); return; }
      keepCourse(res.data); render(); say(done); D.toast("Saved", done);
    });
  }
  function editorBody(c) {
    var body = h("div", "te-ed-body"), mods = c.modules;
    if (!mods.length) {
      var empty = h("div", "te-empty");
      add(empty, h("p", "te-meta", "No modules yet. Add the first one to start building this course."), add(h("div", "te-actions"), addModuleButton("primary")));
      return add(body, empty);
    }
    add(body, add(h("div", "te-ed-bar"), h("p", "te-lead", "Members go through the lessons in this order, and each lesson unlocks after the one before it. Drag the handles to reorder."), addModuleButton("primary")));
    var tree = h("div", "te-tree"), ids = mods.map(function (m) { return m.id; });
    mods.forEach(function (m, i) { tree.appendChild(moduleRow(m, i, ids)); });
    return add(body, tree);
  }
  function addModuleButton(cls) { return btn("Add module", cls || "ghost", function () { S.modal = { kind: "module", id: "" }; render(); }); }

  /* The drag handle: a real button (arrow keys move the row) and the grip the mouse drags. */
  function grip(label, id, onKey) {
    var g = h("button", "te-grip", "\u283F"); g.setAttribute("type", "button"); g.setAttribute("id", "te-grip-" + id);
    g.setAttribute("aria-label", "Reorder " + label + ". Drag, or use the up and down arrow keys."); g.setAttribute("title", "Drag to reorder");
    g.addEventListener("keydown", function (e) {
      var k = e && e.key, dir = k === "ArrowUp" ? -1 : k === "ArrowDown" ? 1 : 0;
      if (!dir) return;
      if (e.preventDefault) e.preventDefault();
      onKey(dir);
    });
    return g;
  }
  var DRAG = null; /* {kind, parent, id} while a row is dragged */
  function dragRow(el, kind, parent, id, ids, apply) {
    el.setAttribute("draggable", "true"); el.setAttribute("data-drag", kind);
    el.addEventListener("dragstart", function (e) {
      if (e.stopPropagation) e.stopPropagation();
      DRAG = { kind: kind, parent: parent, id: id };
      if (e.dataTransfer) { try { e.dataTransfer.setData("text/plain", id); e.dataTransfer.effectAllowed = "move"; } catch (x) { /* ignore */ } }
      el.classList.add("te-dragging");
    });
    el.addEventListener("dragend", function () { DRAG = null; el.classList.remove("te-dragging"); clearMarks(); });
    function side(e) { var r = el.getBoundingClientRect ? el.getBoundingClientRect() : null; return !!r && e.clientY > r.top + r.height / 2; }
    el.addEventListener("dragover", function (e) {
      if (!DRAG || DRAG.kind !== kind || DRAG.parent !== parent || DRAG.id === id) return;
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      clearMarks(); el.classList.add(side(e) ? "te-drop-after" : "te-drop-before");
    });
    el.addEventListener("drop", function (e) {
      if (!DRAG || DRAG.kind !== kind || DRAG.parent !== parent) return;
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      var next = placed(ids, DRAG.id, id, side(e)); DRAG = null; clearMarks();
      if (next) apply(next, null);
    });
  }
  function clearMarks() {
    if (!PANEL || !PANEL.querySelectorAll) return;
    Array.prototype.forEach.call(PANEL.querySelectorAll(".te-drop-before, .te-drop-after"), function (n) { n.classList.remove("te-drop-before"); n.classList.remove("te-drop-after"); });
  }

  function moduleRow(m, i, ids) {
    var open = !!S.open[m.id], box = h("section", "te-cmod" + (open ? " te-cmod-open" : "") + (m.active ? "" : " te-cmod-off"));
    box.setAttribute("data-module", m.id); box.setAttribute("aria-label", "Module: " + m.title);
    var head = h("div", "te-cmod-head");
    var tg = h("button", "te-cmod-toggle"); tg.setAttribute("type", "button"); tg.setAttribute("aria-expanded", open ? "true" : "false"); tg.setAttribute("id", "te-mt-" + m.id);
    if (open) tg.setAttribute("aria-controls", "te-ml-" + m.id);
    var chev = icon("chev"); chev.classList.add("te-chev");
    var tx = h("span", "te-cmod-text"); add(tx, h("b", "te-cmod-title", m.title), h("small", "te-cmod-sub", plural(m.lessons.length, "lesson", "lessons")));
    add(tg, chev, tx);
    tg.addEventListener("click", function () { S.open[m.id] = !open; render(); });
    var acts = h("span", "te-cmod-actions");
    add(acts, ibtn("plus", "Add lesson to " + m.title, function () { S.open[m.id] = true; S.lesson = { module: m.id, id: "" }; render(); }),
      ibtn("edit", "Edit " + m.title, function () { S.modal = { kind: "module", id: m.id }; render(); }),
      ibtn(m.active ? "hide" : "show", (m.active ? "Hide " : "Show ") + m.title, function (b) { toggleModule(b, m); }),
      ibtn("trash", "Delete " + m.title, function () { askDeleteModule(m); }, "te-ibtn-danger"));
    add(head, grip(m.title, m.id, function (dir) { var next = moved(ids, ids, m.id, dir); if (next) { S.refocus = "te-grip-" + m.id; saveModuleOrder(next); } }), tg, m.active ? null : pill("warn", "Hidden"), acts);
    box.appendChild(head);
    dragRow(box, "module", "", m.id, ids, saveModuleOrder);
    if (open) {
      var ul = h("div", "te-clessons"); ul.setAttribute("id", "te-ml-" + m.id);
      var lids = m.lessons.map(function (l) { return l.id; });
      if (!m.lessons.length) ul.appendChild(h("div", "te-clesson te-clesson-empty", "No lessons in this module yet."));
      m.lessons.forEach(function (l, j) { ul.appendChild(lessonRow(m, l, j, lids)); });
      box.appendChild(ul);
    }
    return box;
  }
  function lessonRow(m, l, j, lids) {
    var row = h("div", "te-clesson" + (l.active ? "" : " te-clesson-off")); row.setAttribute("data-lesson", l.id);
    var vs = VIDEOS[l.id], busyNow = !!vs && (vs.phase === "uploading" || vs.phase === "processing");
    var tx = h("span", "te-clesson-text"), bits = [l.duration || "", busyNow ? "" : needsVideo(l) ? "Video required" : hasVideo(l) ? "" : "No video"].filter(Boolean);
    add(tx, h("span", "te-clesson-title", l.title));
    if (bits.length || busyNow) {
      var meta = h("small", "te-clesson-meta", bits.join(" · ") + (busyNow && bits.length ? " · " : ""));
      if (busyNow) { var note = h("span", "te-vnote", videoLine(vs)); note.setAttribute("role", "status"); vs.rowNote = note; meta.appendChild(note); }
      tx.appendChild(meta);
    }
    var acts = h("span", "te-clesson-actions");
    add(acts, ibtn("edit", "Edit " + l.title, function () { S.lesson = { module: m.id, id: l.id }; render(); }),
      ibtn(l.active ? "hide" : "show", (l.active ? "Hide " : "Show ") + l.title, function (b) { toggleLesson(b, m, l); }),
      ibtn("trash", "Delete " + l.title, function () { askDeleteLesson(m, l); }, "te-ibtn-danger"));
    add(row, grip(l.title, l.id, function (dir) { var next = moved(lids, lids, l.id, dir); if (next) { S.refocus = "te-grip-" + l.id; saveLessonOrder(m, next); } }),
      h("span", "te-lnum", String(j + 1)), tx, l.active ? null : pill("warn", "Hidden"),
      l.has_progress === true ? pill("warn", "Has learner progress") : null, acts);
    dragRow(row, "lesson", m.id, l.id, lids, function (next) { saveLessonOrder(m, next); });
    return row;
  }
  function saveModuleOrder(next) {
    var mine = token;
    D.call("POST", base() + "courses/" + S.course.id + "/modules/reorder/", { ids: next }, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { D.toast("That did not work", msgOf(res, "We could not move the module. Please try again."), "error"); return; }
      var old = S.course.modules;
      S.course.modules = res.data && Array.isArray(res.data.modules) ? res.data.modules : byIds(old, next);
      S.course.modules.forEach(function (m) { if (!Array.isArray(m.lessons)) m.lessons = []; });
      render(); say("Module moved.");
    });
  }
  function saveLessonOrder(m, next) {
    var mine = token;
    D.call("POST", base() + "modules/" + m.id + "/lessons/reorder/", { ids: next }, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { D.toast("That did not work", msgOf(res, "We could not move the lesson. Please try again."), "error"); return; }
      m.lessons = res.data && Array.isArray(res.data.lessons) ? res.data.lessons : byIds(m.lessons, next); render(); say("Lesson moved.");
    });
  }
  function toggleModule(b, m) {
    var mine = token; busy(b, true);
    D.call("PATCH", base() + "modules/" + m.id + "/", { active: !m.active }, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { busy(b, false); D.toast("That did not work", msgOf(res, "We could not change the module. Please try again."), "error"); return; }
      m.active = res.data && typeof res.data.active === "boolean" ? res.data.active : !m.active; render(); say(m.active ? "Module shown." : "Module hidden.");
    });
  }
  function toggleLesson(b, m, l) {
    var mine = token; busy(b, true);
    D.call("PATCH", base() + "lessons/" + l.id + "/", { active: !l.active }, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { busy(b, false); D.toast("That did not work", msgOf(res, "We could not change the lesson. Please try again."), "error"); return; }
      l.active = res.data && typeof res.data.active === "boolean" ? res.data.active : !l.active; render(); say(l.active ? "Lesson shown." : "Lesson hidden.");
    });
  }

  /* ---------- popups: centred both ways at every width, the page behind locked, no autofocus ---------- */
  function lockPage(on) {
    var b = typeof document !== "undefined" ? document.body : null;
    if (b && b.classList) { if (on) b.classList.add("te-lock"); else b.classList.remove("te-lock"); }
  }
  function dialog(titleText, close, wide) {
    var back = h("div", "te-modal-back"), box = h("div", "te-modal" + (wide ? " te-modal-wide" : ""));
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "te-modal-h"); box.setAttribute("tabindex", "-1");
    if (titleText) { var hd = h("h2", "te-h2", titleText); hd.setAttribute("id", "te-modal-h"); box.appendChild(hd); }
    /* a click on the backdrop closes nothing: only the buttons (Escape stays) */
    back.addEventListener("keydown", function (e) { if (e && e.key === "Escape") close(); });
    back.appendChild(box);
    return { back: back, box: box };
  }
  function closeModal() { S.modal = null; render(); }
  function moduleModal(c) {
    var m = null; c.modules.forEach(function (x) { if (x.id === S.modal.id) m = x; });
    var d = dialog(m ? "Edit module" : "Add module", closeModal), title = input("", "text", "title", TITLE_MAX), f = { title: title };
    if (m) title.value = m.title || "";
    add(d.box, field("te-newmod", "Module title", title, m ? "" : "Example: Getting started."), add(h("div", "te-actions"), btn(m ? "Save module" : "Add module", "primary", function (b) {
      var built = buildModule({ title: title.value });
      if (built.errors) { showFields(f, built.errors); return; }
      showFields(f, {});
      var mine = token; busy(b, true);
      D.call(m ? "PATCH" : "POST", m ? base() + "modules/" + m.id + "/" : base() + "courses/" + c.id + "/modules/", built.body, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        busy(b, false);
        if (!res.ok) { if (!showFields(f, apiFields(res))) D.toast("That did not work", msgOf(res, m ? "We could not save the module. Please try again." : "We could not add the module. Please try again."), "error"); return; }
        if (m) { m.title = res.data.title; S.modal = null; render(); D.toast("Saved", "The module was updated."); say("Module saved."); return; }
        var nm = res.data; if (!Array.isArray(nm.lessons)) nm.lessons = [];
        S.course.modules = upsert(S.course.modules, nm); S.open[nm.id] = true; S.modal = null; render(); say("Module added.");
      });
    }), btn("Cancel", "ghost", closeModal)));
    return d.back;
  }
  function courseModal(c) {
    var d = dialog("Edit course", closeModal);
    var title = input("", "text", "title", TITLE_MAX); title.value = c.title || "";
    var desc = textarea("description", DESC_MAX, 4); desc.value = c.description || "";
    var open = checkbox("te-always-open", "Always open (how-to videos)", c.always_open);
    add(d.box, field("te-title", "Title", title), field("te-description", "Description", desc, "Optional. Plain text; line breaks are kept."), open.wrap, h("p", "te-meta", "Members can open it any time; lessons are not locked in order."));
    var pic = pictureControls(d.box, "cover picture", c.image_url, "te-cover");
    var f = { title: title, description: desc, file: pic.file };
    d.box.appendChild(add(h("div", "te-actions"), btn("Save course", "primary", function (b) {
      var built = buildCourse({ title: title.value, description: desc.value, active: c.active, always_open: open.box.checked });
      var chosen = pic.file.files && pic.file.files[0] ? pic.file.files[0] : null, errors = built.errors || {}, pe = pictureError(chosen);
      if (pe) errors.file = pe;
      if (built.errors || pe) { showFields(f, errors); return; }
      showFields(f, {});
      var mine = token, body = built.body; busy(b, true);
      delete body.active; /* Hide and Show in the header own the switch; saving the details never changes it */
      D.call("PATCH", base() + "courses/" + c.id + "/", body, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        if (!res.ok) {
          busy(b, false);
          if (res.status === 404) { missingCourse(); return; }
          if (!showFields(f, apiFields(res))) D.toast("That did not work", msgOf(res, "We could not save. Please try again."), "error"); return;
        }
        keepCourse(res.data);
        picture(base() + "courses/" + c.id + "/image/", chosen, pic.state.remove && !chosen, mine, function (final, failed) {
          busy(b, false);
          if (final) keepCourse(final);
          if (failed) { S.modal = { kind: "course" }; render(); var box = byId("te-cover-file"); if (box) { markBad(box, failed); box.focus(); } D.toast("Saved, but the picture was not added", failed, "error"); return; }
          S.modal = null; render(); D.toast("Saved", "The course was updated."); say("Course saved.");
        });
      });
    }), btn("Cancel", "ghost", closeModal)));
    return d.back;
  }
  function lessonModal(c) {
    var m = null, l = null;
    c.modules.forEach(function (x) { if (x.id === S.lesson.module) { m = x; (x.lessons || []).forEach(function (y) { if (y.id === S.lesson.id) l = y; }); } });
    if (!m) { S.lesson = null; return null; }
    function close() { S.lesson = null; render(); }
    var d = dialog("", close, true), form = lessonForm(m, l);
    var hd = form.querySelector ? form.querySelector(".te-lesson-title") : null; if (hd) hd.setAttribute("id", "te-modal-h");
    d.box.appendChild(form);
    return d.back;
  }
  function moduleOf(c, lessonId) {
    var found = "";
    ((c && c.modules) || []).forEach(function (m) { (m.lessons || []).forEach(function (l) { if (l.id === lessonId) found = m.id; }); });
    return found;
  }
  function keepCourse(row) { /* the course row has no modules; keep the tree */
    var modules = S.course.modules; S.course = row; S.course.modules = modules;
  }
  /* The delete confirmation popup: names what goes, and says it cannot be undone. */
  function ask(title, text, run) { S.ask = { title: title, text: text, run: run }; render(); }
  function askModal() {
    var a = S.ask;
    function close() { S.ask = null; render(); }
    var d = dialog(a.title, close);
    add(d.box, h("p", "te-meta te-warn", a.text), add(h("div", "te-actions"), btn("Confirm delete", "danger", function (b) { a.run(b); }), btn("Cancel", "ghost", close)));
    return d.back;
  }
  function askDeleteCourse(c) {
    ask("Delete course", "This deletes the course, its " + plural(c.modules.length, "module", "modules") + " and " + plural(lessonCount(c), "lesson", "lessons") + ". It cannot be undone.", function (b) {
      var mine = token; busy(b, true);
      D.call("DELETE", base() + "courses/" + c.id + "/", null, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        if (!res.ok) { busy(b, false); S.ask = null; render(); D.toast("That did not work", msgOf(res, "We could not delete the course. Please try again."), "error"); return; }
        D.toast("Deleted", "The course, its modules and lessons were deleted."); go(href("/training/"));
      });
    });
  }
  function askDeleteModule(m) {
    ask("Delete module", "This deletes the module and its " + plural(m.lessons.length, "lesson", "lessons") + ". It cannot be undone.", function (b) {
      var mine = token; busy(b, true);
      D.call("DELETE", base() + "modules/" + m.id + "/", null, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        if (!res.ok) { busy(b, false); S.ask = null; render(); D.toast("That did not work", msgOf(res, "We could not delete the module. Please try again."), "error"); return; }
        S.course.modules = S.course.modules.filter(function (x) { return x.id !== m.id; }); S.ask = null; render();
        D.toast("Deleted", "The module and its lessons were deleted."); say("Module deleted.");
      });
    });
  }
  function askDeleteLesson(m, l) {
    ask("Delete lesson", "This deletes the lesson “" + l.title + "”. It cannot be undone.", function (b) {
      var mine = token; busy(b, true);
      D.call("DELETE", base() + "lessons/" + l.id + "/", null, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        if (!res.ok) { busy(b, false); S.ask = null; render(); D.toast("That did not work", msgOf(res, "We could not delete the lesson. Please try again."), "error"); return; }
        m.lessons = m.lessons.filter(function (x) { return x.id !== l.id; }); S.ask = null; render();
        D.toast("Deleted", "The lesson was deleted."); say("Lesson deleted.");
      });
    });
  }
  /* ---------- lesson video: upload to Bunny Stream, wait until it is ready, preview ---------- */

  var POLL_MS = 3000, POLL_MISSES = 5;
  function vstate(id) { return VIDEOS[id] || (VIDEOS[id] = { phase: "", pct: 0, error: "", abort: null, timer: 0, paint: null, rowNote: null, misses: 0 }); }
  function stopVideos() {
    Object.keys(VIDEOS).forEach(function (k) { var v = VIDEOS[k]; if (v.abort) { try { v.abort(); } catch (e) { /* ignore */ } } if (v.timer) clearTimeout(v.timer); });
    VIDEOS = {};
  }
  function lessonById(id) {
    var found = null;
    if (S && S.course) S.course.modules.forEach(function (m) { (m.lessons || []).forEach(function (x) { if (x.id === id) found = x; }); });
    return found;
  }
  function videoLine(st) { return st.phase === "uploading" ? "Uploading… " + st.pct + "%" : st.phase === "processing" ? "Processing…" : ""; }
  function changed(id) {
    var st = VIDEOS[id]; if (!st) return;
    if (st.paint) st.paint();
    if (st.rowNote) st.rowNote.textContent = videoLine(st);
  }
  function settled(id) { /* the upload ended (ready or failed): a row nobody is editing is redrawn with its new state */
    changed(id);
    if (S && S.view === "training-course" && !S.lesson) render();
  }
  function failVideo(id, text) {
    var st = vstate(id); st.phase = "failed"; st.error = text || FAIL; st.abort = null; st.pct = 0; settled(id);
  }
  function pollVideo(id, mine) {
    var st = vstate(id);
    st.timer = setTimeout(function () {
      st.timer = 0;
      if (mine !== token || !S) return;
      D.call("GET", base() + "lessons/" + id + "/video/", null, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        var d = res.data, v = res.ok && d ? (d.video && typeof d.video === "object" ? d.video : d.kind ? d : null) : null, l = lessonById(id);
        if (v) {
          st.misses = 0; if (l) l.video = v;
          if (v.status === "ready") { st.phase = ""; st.pct = 0; st.error = ""; settled(id); return; }
          if (v.status === "failed") { failVideo(id, FAIL); return; }
        } else if (++st.misses >= POLL_MISSES) { failVideo(id, FAIL); return; }
        pollVideo(id, mine);
      });
    }, POLL_MS);
  }
  function startUpload(id, file, mine) {
    var st = vstate(id);
    if (!file || !file.type || file.type.indexOf("video/") !== 0 || !window.NOTus) { failVideo(id, FAIL); return; }
    st.phase = "uploading"; st.pct = 0; st.error = ""; st.misses = 0; changed(id);
    D.call("POST", base() + "lessons/" + id + "/video/upload/", {}, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      var d = res.data, up = d && d.upload;
      if (!res.ok) { failVideo(id, msgOf(res, FAIL)); return; }
      if (!uploadOk(up)) { failVideo(id, FAIL); return; }
      var l = lessonById(id); if (l && d.video && typeof d.video === "object") l.video = d.video;
      var t = window.NOTus.upload(file, {
        endpoint: up.endpoint,
        headers: { AuthorizationSignature: up.signature, AuthorizationExpire: up.expires, VideoId: up.video_id, LibraryId: up.library_id },
        metadata: { filetype: file.type, title: file.name || "video" },
        onProgress: function (p) { if (mine === token && S && st.phase === "uploading") { st.pct = p; changed(id); } }
      });
      st.abort = t.abort;
      t.promise.then(function () {
        st.abort = null;
        if (mine !== token || !S) return;
        st.phase = "processing"; changed(id); pollVideo(id, mine);
      }, function () { st.abort = null; if (mine !== token || !S) return; failVideo(id, FAIL); });
    });
  }
  /* The video part of the lesson form: what the lesson has now (a preview of a ready video, the legacy link), the state of an upload, and the
     Upload video button. `id` is "" for a lesson not saved yet: the chosen file waits and goes up right after the first save (pending()). */
  function videoField(id) {
    var wrap = h("div", "te-field te-video-field"), body = h("div", "te-video-body"), chosen = null;
    var input = D.el("input", { "class": "te-input", type: "file", name: "video", accept: "video/*" });
    input.hidden = true; input.setAttribute("tabindex", "-1"); input.setAttribute("aria-hidden", "true");
    var fp = null;
    function paint() {
      var l = id ? lessonById(id) : null, v = videoOf(l), st = id ? VIDEOS[id] : null, active = !!st && (st.phase === "uploading" || st.phase === "processing");
      var none = !l || !hasVideo(l);
      if (fp) { fp.destroy(); fp = null; }
      clear(body);
      var head = h("p", "te-label", none ? "Add your video" : "Replace with your own video"); head.setAttribute("id", "te-lv-h");
      body.appendChild(head);
      if (l && needsVideo(l)) body.appendChild(h("p", "te-meta te-vreq", VIDEO_REQUIRED));
      if (v && v.kind === "stream" && v.status === "ready" && embedOk(v.embed_url)) {
        /* The funnel's player (js/funnel-player.js, the bunny() helper of pack-landing.js): muted autoplay with the green play button on top; the button
           restarts it from 0:00 with sound. It is a preview: nothing is posted anywhere. Without that script (an old page) the plain frame is drawn. */
        var FP = window.NOFunnelPlayer;
        if (FP && FP.preview) {
          var pv = D.el("div", { "class": "te-video te-fp", "data-fp": "1", "data-fp-src": v.embed_url, "data-fp-title": l.title });
          pv.appendChild(D.el("button", { "class": "pp-reel-play te-fp-play", type: "button", "data-fp-play": "1", "aria-label": "Play video with sound", hidden: "" }));
          body.appendChild(pv); fp = FP.preview(pv);
        } else {
          var fr = D.el("iframe", { "class": "te-video", src: v.embed_url, title: l.title, allowfullscreen: "" });
          fr.setAttribute("loading", "lazy"); fr.setAttribute("referrerpolicy", "strict-origin-when-cross-origin"); fr.setAttribute("allow", "fullscreen; picture-in-picture; encrypted-media");
          body.appendChild(fr);
        }
      } else if (l && (v ? v.kind === "legacy" : l.video_url) && l.video_url) body.appendChild(h("p", "te-meta te-video-link", l.video_url));
      if (st && active) { var note = h("p", "te-meta te-vnote", videoLine(st)); note.setAttribute("role", "status"); body.appendChild(note); }
      else if (st && st.phase === "failed") { var er = h("p", "te-error", st.error || FAIL); er.setAttribute("role", "alert"); body.appendChild(er); }
      else if (!id && chosen) body.appendChild(h("p", "te-meta", chosen.name || ""));
      var pick = btn("Upload video", "ghost", function () { if (input.click) input.click(); });
      pick.setAttribute("aria-describedby", "te-lv-h"); pick.disabled = active; if (active) pick.setAttribute("aria-busy", "true");
      body.appendChild(add(h("div", "te-actions"), pick));
    }
    input.addEventListener("change", function () {
      var f = input.files && input.files[0] ? input.files[0] : null;
      if (!f) return;
      if (id) { var mine = token; input.value = ""; startUpload(id, f, mine); }
      else if (f.type && f.type.indexOf("video/") === 0) { chosen = f; paint(); }
      else { chosen = null; paint(); }
    });
    if (id) vstate(id).paint = paint;
    paint(); add(wrap, body, input);
    return { node: wrap, pending: function () { return chosen; } };
  }

  function lessonForm(m, l) {
    var s = h("div", "te-form");
    s.appendChild(h("h4", "te-lesson-title", l ? "Edit lesson" : "New lesson"));
    var title = input("", "text", "title", LESSON_TITLE_MAX); title.value = l ? l.title : "";
    var vf = videoField(l ? l.id : "");
    var dur = input("", "text", "duration", DUR_MAX); dur.value = l ? l.duration || "" : "";
    var desc = textarea("description", LESSON_DESC_MAX, 5); desc.value = l ? l.description || "" : "";
    var on = checkbox("te-lon", "Show to members", l ? l.active : true);
    add(s, field("te-lt", "Title", title), vf.node, field("te-ld", "Duration", dur, "Optional. Shown as typed, for example 6:30."), field("te-ldesc", "Description", desc, "Optional. Plain text; line breaks are kept."), on.wrap);
    var f = { title: title, duration: dur, description: desc };
    add(s, add(h("div", "te-actions"), btn("Save lesson", "primary", function (b) {
      var built = buildLesson({ title: title.value, duration: dur.value, description: desc.value, active: on.box.checked });
      if (built.errors) { showFields(f, built.errors); return; }
      showFields(f, {});
      var mine = token; busy(b, true);
      D.call(l ? "PATCH" : "POST", l ? base() + "lessons/" + l.id + "/" : base() + "modules/" + m.id + "/lessons/", built.body, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        if (!res.ok) { busy(b, false); if (!showFields(f, apiFields(res))) D.toast("That did not work", msgOf(res, "We could not save the lesson. Please try again."), "error"); return; }
        var saved = res.data, waiting = l ? null : vf.pending(); /* a video chosen before the lesson existed goes up now, and the form stays open to show it */
        m.lessons = mergeRow(m.lessons, saved); /* keep fields the save answer may not carry (has_progress) */
        busy(b, false);
        if (waiting) { S.lesson = { module: m.id, id: saved.id }; render(); startUpload(saved.id, waiting, mine); D.toast("Saved", "The lesson was added."); say("Lesson saved."); return; }
        S.lesson = null; render(); D.toast("Saved", l ? "The lesson was updated." : "The lesson was added."); say("Lesson saved.");
      });
    }), btn("Cancel", "ghost", function () { S.lesson = null; render(); })));
    return s;
  }

  /* ---------- /training/live/: live trainings ---------- */

  function renderLive(r) {
    r.appendChild(tabs("live"));
    if (S.editing) r.appendChild(liveForm(S.editing === "new" ? null : findLive(S.editing)));
    var s = card("live", "Live trainings");
    add(s, h("p", "te-lead", "Your members see the next live training that has not ended on their Academy page. A new one that is on rings their bell."));
    if (!S.editing) s.appendChild(add(h("div", "te-actions"), btn("New live training", "primary", function () { S.editing = "new"; S.confirm = ""; render(); })));
    if (!S.live.length) s.appendChild(h("p", "te-meta", "No live trainings yet."));
    else {
      var ul = h("ul", "te-list"), now = new Date();
      S.live.slice().sort(function (a, b) { return new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime(); }).forEach(function (l) { ul.appendChild(liveRow(l, now)); });
      s.appendChild(ul);
    }
    r.appendChild(s);
  }
  function findLive(id) { for (var i = 0; i < S.live.length; i++) { if (S.live[i].id === id) return S.live[i]; } return null; }
  function liveRow(l, now) {
    var li = h("li", "te-row"), st = liveChip(l, now);
    li.setAttribute("data-live", l.id);
    var main = add(h("div", "te-row-main"), add(h("div", "te-row-head"), h("span", "chip chip-" + st[0], st[1])), h("h3", "te-row-title", l.title));
    main.appendChild(h("p", "te-meta", whenText(l.starts_at) + " · " + plural(l.duration_minutes || 60, "minute", "minutes")));
    var acts = h("div", "te-row-actions");
    add(acts, btn("Edit", "ghost", function () { S.editing = l.id; S.confirm = ""; render(); }),
      btn(S.confirm === l.id ? "Confirm delete" : "Delete", "danger", function (b) { removeLive(b, l); }));
    var img = thumb(l.thumbnail_url); if (img) li.appendChild(img);
    return add(li, main, acts);
  }
  function liveForm(l) {
    var s = card("liveform", l ? "Edit live training" : "New live training");
    var title = input("", "text", "title", TITLE_MAX); title.value = l ? l.title : "";
    var starts = input("", "datetime-local", "starts_at"); starts.value = l ? toLocal(l.starts_at) : "";
    var mins = input("", "number", "duration_minutes"); mins.setAttribute("min", "1"); mins.setAttribute("max", "1440"); mins.setAttribute("inputmode", "numeric"); mins.value = l ? String(l.duration_minutes || 60) : "60";
    var join = input("", "url", "join_url", URL_MAX); join.value = l && l.join_url ? l.join_url : "";
    var desc = textarea("description", DESC_MAX, 4); desc.value = l ? l.description || "" : "";
    var on = checkbox("tl-active", "Show to members", l ? l.active : true);
    add(s, field("tl-title", "Title", title), field("tl-starts", "Starts (Philippine time)", starts), field("tl-mins", "Length in minutes", mins), field("tl-join", "Join link", join, "Optional. The https link your members open to join, such as a Zoom or Google Meet link."), field("tl-desc", "Description", desc, "Optional. Plain text; line breaks are kept."), on.wrap);
    var pic = pictureControls(s, "thumbnail", l ? l.thumbnail_url : "", "tl-pic");
    var f = { title: title, starts_at: starts, duration_minutes: mins, join_url: join, description: desc, file: pic.file };
    add(s, add(h("div", "te-actions"), btn("Save", "primary", function (b) {
      var built = buildLive({ title: title.value, starts: starts.value, minutes: mins.value, join_url: join.value, description: desc.value, active: on.box.checked });
      var chosen = pic.file.files && pic.file.files[0] ? pic.file.files[0] : null, errors = built.errors || {}, pe = pictureError(chosen);
      if (pe) errors.file = pe;
      if (built.errors || pe) { showFields(f, errors); return; }
      showFields(f, {});
      var mine = token; busy(b, true);
      D.call(l ? "PATCH" : "POST", l ? base() + "live/" + l.id + "/" : base() + "live/", built.body, true).then(function (res) {
        if (res.status === 401 || mine !== token || !S) return;
        if (!res.ok) { busy(b, false); if (res.status === 404) { unavailable(); return; } if (!showFields(f, apiFields(res))) D.toast("That did not work", msgOf(res, "We could not save. Please try again."), "error"); return; }
        var saved = res.data; S.live = upsert(S.live, saved);
        picture(base() + "live/" + saved.id + "/thumbnail/", chosen, pic.state.remove && !chosen, mine, function (final, failed) {
          busy(b, false);
          if (final) S.live = upsert(S.live, final);
          if (failed) {
            S.editing = saved.id; render();
            var box = byId("tl-pic-file"); if (box) { markBad(box, failed); box.focus(); }
            D.toast("Saved, but the picture was not added", failed, "error"); return;
          }
          S.editing = ""; render(); D.toast("Saved", l ? "The live training was updated." : "The live training was added."); say("Saved.");
        });
      });
    }), btn("Cancel", "ghost", function () { S.editing = ""; render(); })));
    return s;
  }
  function removeLive(b, l) {
    if (S.confirm !== l.id) { S.confirm = l.id; render(); return; }
    var mine = token; busy(b, true);
    D.call("DELETE", base() + "live/" + l.id + "/", null, true).then(function (res) {
      if (res.status === 401 || mine !== token || !S) return;
      if (!res.ok) { busy(b, false); D.toast("That did not work", msgOf(res, "We could not delete the live training. Please try again."), "error"); return; }
      S.live = S.live.filter(function (x) { return x.id !== l.id; }); S.confirm = ""; render();
      D.toast("Deleted", "The live training was deleted."); say("Live training deleted.");
    });
  }

  /* A click on a dash link of this module opens that screen here (a new tab, a modified click or a right click keeps the address). */
  function onClick(e) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var n = e.target;
    while (n && n !== PANEL && !(n.tagName === "A" && /^\/training\//.test(n.getAttribute("href") || ""))) n = n.parentNode;
    if (!n || n === PANEL) return;
    e.preventDefault(); go(n.getAttribute("href"));
  }
  var UTIL = { toIso: toIso, toLocal: toLocal, whenText: whenText, pictureError: pictureError, videoOf: videoOf, hasVideo: hasVideo, needsVideo: needsVideo,
    buildCourse: buildCourse, buildModule: buildModule, buildLesson: buildLesson, buildLive: buildLive, moved: moved, upsert: upsert, courseChip: courseChip,
    liveChip: liveChip, tabOf: tabOf, queryId: queryId, ID_RE: ID_RE, placed: placed, mergeRow: mergeRow };
  window.NOStoreTraining = {
    mount: function (panel, ctx) {
      D = (ctx && ctx.D) || window.NOOwner; PANEL = panel; QS = ""; S = null;
      clear(panel);
      var box = h("div", "te-root"); box.setAttribute("id", "te-root"); box.setAttribute("aria-busy", "true");
      var live = h("div", "bl-sr"); live.setAttribute("id", "te-live"); live.setAttribute("aria-live", "polite");
      add(panel, box, live);
      panel.addEventListener("click", onClick);
      show("training");
    },
    unmount: function () {
      token++; if (S && S.sc) S.sc.stop(); stopVideos(); S = null;
      if (PANEL) { PANEL.removeEventListener("click", onClick); clear(PANEL); }
      PANEL = null;
    },
    util: UTIL
  };
})();
