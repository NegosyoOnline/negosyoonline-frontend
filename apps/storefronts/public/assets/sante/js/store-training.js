/* The store owner's Training in the Command Center (ClickUp z8uq9m92fv, step 2b), a Command Center module: window.NOStoreTraining = { mount(panel, { D }), unmount() }, mounted into #phq-training-panel on /dashboard/command-center/#training. The owner takes the store's own courses as a learner:
   the course list with progress and where to pick up, a course (modules, lessons, locked until the one before is done), a lesson (the video,
   and its watch progress) and the next live training. It is the member Training (views/sante/training.ts) drawn by script inside the Command Center, through
   window.NOOwner (owner-dash.js) and the proxy /dashboard/store/api/training/... (allow-list: src/lib/member-owner.ts; Django: apps/members/api_owner_training.py,
   owner only). The look is the member Training sheet (the tr-* classes of pack-member-bar.css). The screen is kept in the module (list, course, lesson), never in the address hash, which the Command Center owns. Every string from an answer reaches the page through textContent only; the video frame is an allow-listed
   embed address only (the same rule as views/sante/training.ts embedUrl). Plain ES5. NOStoreTraining.util holds the pure helpers (tests/store-training.test.ts). */
(function () {
  var D = null, PANEL = null, cur = { view: "list" };
  var ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  var YT = { "www.youtube.com": 1, "youtube.com": 1, "www.youtube-nocookie.com": 1, "youtube-nocookie.com": 1 };
  var NOPE = "We could not load Training. Please try again.";
  var token = 0, watch = null;

  function byId(id) { return document.getElementById(id); }
  function h(tag, cls, text) { return D.el(tag, cls ? { "class": cls } : {}, text); }
  function add(parent) { for (var i = 1; i < arguments.length; i++) { if (arguments[i]) parent.appendChild(arguments[i]); } return parent; }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); return node; }
  function plural(n, one) { return n + " " + one + (n === 1 ? "" : "s"); }
  function msg(res) { var m = res && res.data && res.data.message; return typeof m === "string" && m ? m : NOPE; }
  function gradient(i) { return "tr-g" + ((i % 4) + 1); }

  /* ---------- pure helpers ---------- */

  /* The embed address the player may frame, or "": https, no port, user or fragment, YouTube, Vimeo or Bunny Stream embed paths only (apps/training/services.py video_url_ok). */
  function embedUrl(value) {
    var u;
    try { u = new URL(String(value || "")); } catch (e) { return ""; }
    if (u.protocol !== "https:" || u.port || u.username || u.password || u.hash) return "";
    var host = u.hostname.toLowerCase(), p = u.pathname, ok;
    if (YT[host]) ok = /^\/embed\/[A-Za-z0-9_-]{11}$/.test(p);
    else if (host === "player.vimeo.com") ok = /^\/video\/[0-9]{1,15}$/.test(p);
    else if (host === "iframe.mediadelivery.net") ok = /^\/(embed|play)\/[0-9]{1,10}\/[A-Za-z0-9-]{8,64}$/.test(p);
    else ok = false;
    return ok ? "https://" + host + p : "";
  }
  /* What a lesson frames: a Stream lesson its ready embed, a legacy lesson its allow-listed link, else "". */
  function playerSrc(l) {
    var v = l && l.video;
    if (v && v.kind === "stream") return v.status === "ready" ? embedUrl(v.embed_url) : "";
    return embedUrl(v && v.kind === "legacy" && v.embed_url ? v.embed_url : l && l.video_url);
  }
  /* The screen the address hash asks for: {view: "list"} | {view: "course", id} | {view: "lesson", id}; anything else is the list. */
  function route(hash) {
    var m = /^#\/(course|lesson)\/([A-Za-z0-9_-]{1,64})$/.exec(String(hash || ""));
    return m ? { view: m[1], id: m[2] } : { view: "list" };
  }
  /* The lesson a course opens at: the API's next lesson, else the first open one not done, else the first; "" when none. */
  function resumeLesson(c) {
    var all = [];
    ((c && c.modules) || []).forEach(function (m) { all = all.concat(m.lessons || []); });
    if (c && c.next_lesson && c.next_lesson.id) return c.next_lesson.id;
    for (var i = 0; i < all.length; i++) if (!all[i].completed && !all[i].locked) return all[i].id;
    return all.length ? all[0].id : "";
  }
  var DAY = new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", weekday: "short", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", hour12: true });
  function liveWhen(iso) { var t = Date.parse(iso); return isNaN(t) ? "" : DAY.format(new Date(t)) + " (Philippine time)"; }
  function minutesText(n) {
    if (!(n > 0)) return "";
    var hr = Math.floor(n / 60), m = n % 60;
    return hr === 0 ? m + " min" : m === 0 ? hr + " hr" : hr + " hr " + m + " min";
  }

  /* ---------- drawing ---------- */

  function root() { return PANEL ? PANEL.querySelector("[data-tr-root]") : null; }
  function say(text) { var l = PANEL && PANEL.querySelector("[data-tr-live]"); if (l) l.textContent = text; }
  function link(label, hash, cls) {
    var a = h("a", cls, label), r = route(hash);
    a.setAttribute("href", "#"); a.setAttribute("data-go", hash);
    a.addEventListener("click", function (e) { e.preventDefault(); go(r); });
    return a;
  }
  function go(r) { cur = r; show(); if (PANEL && PANEL.scrollIntoView) PANEL.scrollIntoView(); }
  function bar(percent, label) {
    var b = h("div", "tr-bar"), i = h("i");
    b.setAttribute("role", "progressbar"); b.setAttribute("aria-label", label); b.setAttribute("aria-valuemin", "0"); b.setAttribute("aria-valuemax", "100"); b.setAttribute("aria-valuenow", String(percent));
    i.style.width = Math.max(0, Math.min(100, percent)) + "%";
    return add(b, i);
  }
  function fail(text) {
    var r = clear(root());
    add(r, add(h("section", "md-card"), h("p", "", text)));
    r.removeAttribute("aria-busy");
  }
  function safeImage(url) { return typeof url === "string" && /^https:\/\/[^\s"'<>]+$/.test(url) ? url : ""; }
  function thumb(c, i, chip) {
    var t = h("div", "tr-thumb " + gradient(i)), src = safeImage(c.image_url);
    if (src) { var img = h("img"); img.setAttribute("src", src); img.setAttribute("alt", ""); img.setAttribute("loading", "lazy"); t.appendChild(img); }
    else t.appendChild(h("span", "tr-thumb-title", c.title));
    if (chip) t.appendChild(chip);
    return t;
  }

  function liveCard(live) {
    if (!live) return null;
    var s = h("section", "tr-bcb"), tx = h("div", "tr-bcb-tx"), when = liveWhen(live.starts_at), len = minutesText(live.duration_minutes);
    s.setAttribute("data-tr", "live");
    add(tx, h("div", "tr-eyebrow", "Next live training"), h("h2", "", live.title));
    if (when) tx.appendChild(h("p", "tr-when", when + (len ? " · " + len : "")));
    if (live.description) tx.appendChild(h("p", "tr-bcb-desc", live.description));
    add(s, tx);
    if (typeof live.join_url === "string" && /^https:\/\/[^\s"'<>]+$/.test(live.join_url)) {
      var a = h("a", "tr-btn tr-btn-gold", "Join");
      a.setAttribute("href", live.join_url); a.setAttribute("rel", "noopener noreferrer"); a.setAttribute("target", "_blank");
      s.appendChild(a);
    }
    return s;
  }
  function resumeCard(resume, courses) {
    if (!resume) return null;
    var course = null, index = 0;
    courses.forEach(function (c, i) { if (c.id === resume.course.id) { course = c; index = i; } });
    var s = h("section", "tr-card tr-resume"), tx = h("div", "tr-resume-tx");
    s.setAttribute("data-tr", "resume");
    add(tx, h("div", "tr-eyebrow tr-eyebrow-gold", "Pick up where you left off"), h("h2", "", resume.course.title), h("p", "tr-meta", "Next: " + resume.title));
    if (course) add(tx, bar(course.percent, "Course progress"), h("p", "tr-meta", course.percent + "% complete · " + course.completed_lessons + " of " + plural(course.total_lessons, "lesson")));
    add(s, thumb(course || { title: resume.course.title }, index), tx, link("Continue", "#/lesson/" + encodeURIComponent(resume.id), "tr-btn tr-btn-go"));
    return s;
  }
  function courseCard(c, i) {
    var done = c.total_lessons > 0 && c.percent >= 100;
    var chip = h("span", "tr-chip" + (c.coming_soon ? " tr-chip-soon" : done ? " tr-chip-done" : ""), c.coming_soon ? "Coming Soon" : done ? "✓ Completed" : plural(c.total_lessons, "lesson"));
    var card = h(c.coming_soon ? "div" : "a", "tr-card tr-cc" + (c.coming_soon ? " tr-card-off" : "")), body = h("div", "tr-cc-bd");
    card.setAttribute("data-course", c.id);
    if (!c.coming_soon) { card.setAttribute("href", "#"); card.addEventListener("click", function (e) { e.preventDefault(); go({ view: "course", id: c.id }); }); }
    add(body, h("h3", "tr-card-title", c.title));
    if (c.description) body.appendChild(h("p", "tr-card-desc", c.description));
    if (!c.coming_soon) {
      var prog = add(h("div", "tr-prog"), bar(c.percent, c.title + " progress"), h("b", "", c.percent + "%"));
      add(body, prog, h("p", "tr-meta", (c.module_count > 0 ? plural(c.module_count, "module") + " · " : "") + c.completed_lessons + "/" + plural(c.total_lessons, "lesson")),
        h("span", "tr-btn tr-btn-go tr-btn-full", done ? "Review Course" : c.percent > 0 ? "Continue" : "Start Course"));
    }
    return add(card, thumb(c, i, chip), body);
  }

  function showList(my) {
    Promise.all([D.call("GET", "/training/courses/"), D.call("GET", "/training/live/")]).then(function (rs) {
      if (my !== token) return;
      if (!rs[0].ok) { fail(rs[0].status === 404 ? "Training is not available yet." : msg(rs[0])); return; }
      var d = rs[0].data, courses = Array.isArray(d.courses) ? d.courses : [], live = rs[1].ok && rs[1].data ? rs[1].data.live : null;
      var r = clear(root()), page = h("div", "pd md-plain tr-page");
      add(page, add(h("header", "tr-ph"), h("h1", "", "Training"), h("p", "", "Courses and live trainings to help you learn and grow.")), liveCard(live), resumeCard(d.resume || null, courses));
      var sect = h("section"), head = h("div", "tr-sect");
      add(head, h("h2", "tr-h2", "All Courses"), h("span", "", plural(courses.length, "course")));
      add(sect, head);
      if (courses.length) sect.appendChild(add.apply(null, [h("div", "tr-grid")].concat(courses.map(courseCard))));
      else sect.appendChild(add(h("section", "md-card"), h("p", "", "No courses yet. They will appear here.")));
      add(r, add(page, sect)); r.removeAttribute("aria-busy"); say("Training");
    });
  }

  function lessonRow(l, courseId, current, next) {
    var state = l.completed ? "done" : l.locked ? "lock" : "open", cur = l.id === current;
    var row = h(l.locked ? "div" : "a", "tr-ls tr-ls-" + state + (cur ? " tr-ls-cur" : ""));
    row.setAttribute("data-lesson", l.id);
    if (!l.locked) { row.setAttribute("href", "#"); row.addEventListener("click", function (e) { e.preventDefault(); go({ view: "lesson", id: l.id }); }); }
    var ic = h("span", "tr-ic", l.completed ? "✓" : l.locked ? "\u{1F512}" : "▶");
    ic.setAttribute("aria-hidden", "true");
    if (l.locked) row.appendChild(h("span", "sr-only", "Locked: "));
    else if (l.completed) row.appendChild(h("span", "sr-only", "Completed: "));
    add(row, ic, h("span", "tr-lt", l.title));
    if (cur) row.appendChild(h("span", "tr-now", "Now"));
    else if (l.id === next && !l.completed) row.appendChild(h("span", "tr-now", "Up next"));
    if (l.duration) row.appendChild(h("span", "tr-ld", l.duration));
    if (cur) row.setAttribute("aria-current", "page");
    return row;
  }

  function showCourse(my, id) {
    D.call("GET", "/training/courses/" + encodeURIComponent(id) + "/").then(function (res) {
      if (my !== token) return;
      if (!res.ok) { fail(res.status === 404 ? "We can’t find that course." : msg(res)); return; }
      var c = res.data, nextId = c.next_lesson ? c.next_lesson.id : "", r = clear(root()), page = h("div", "pd md-plain tr-page");
      var hero = h("section", "tr-hero"), tx = h("div", "tr-hero-tx"), prog = h("div", "tr-hero-prog");
      add(prog, bar(c.percent, "Course progress"), add(h("p", "tr-hero-meta"), h("b", "", c.percent + "% complete"), document.createTextNode(" · " + c.completed_lessons + " of " + plural(c.total_lessons, "lesson"))));
      add(tx, h("div", "tr-eyebrow", "Course"), h("h1", "", c.title));
      if (c.description) tx.appendChild(h("p", "tr-hero-desc", c.description));
      tx.appendChild(prog);
      if (c.next_lesson) tx.appendChild(add(h("p"), link((c.completed_lessons > 0 ? "Continue" : "Start") + ": " + c.next_lesson.title, "#/lesson/" + encodeURIComponent(c.next_lesson.id), "tr-btn tr-btn-gold")));
      add(hero, tx);
      add(page, link("← Back to Training", "#/", "tr-crumb"), hero);
      var mods = Array.isArray(c.modules) ? c.modules : [], openAt = 0;
      mods.forEach(function (m, i) { if ((m.lessons || []).some(function (l) { return l.id === nextId; }) && !openAt) openAt = i; });
      if (!mods.length) page.appendChild(add(h("section", "md-card"), h("p", "", "No lessons here yet.")));
      mods.forEach(function (m, i) {
        var full = m.total_lessons > 0 && m.completed_lessons >= m.total_lessons, det = h("details", "tr-mod" + (full ? " tr-mod-done" : ""));
        if (i === openAt) det.setAttribute("open", "");
        var sum = h("summary", "tr-mod-h"), n = h("span", "tr-mod-n", full ? "✓" : String(m.module_number || i + 1)), mt = h("span", "tr-mod-tx");
        add(mt, h("h2", "", "Module " + (m.module_number || i + 1) + ": " + m.title), h("span", "tr-mod-s", plural(m.total_lessons, "lesson")));
        add(sum, n, mt, h("span", "tr-count" + (full ? " tr-count-full" : ""), m.completed_lessons + " / " + m.total_lessons + (full ? " ✓" : "")));
        var body = h("div", "tr-mod-b");
        (m.lessons || []).forEach(function (l) { body.appendChild(lessonRow(l, c.id, "", nextId)); });
        add(page, add(det, sum, body));
      });
      add(r, page); r.removeAttribute("aria-busy"); say(c.title);
    });
  }

  /* ---------- a lesson and its watch progress ---------- */

  /* Posts how far the video has been watched, at each 10 percent step and at the end (the furthest point only; the server keeps the highest and completes the lesson at 90). */
  function startWatch(lessonId, iframe, onDone) {
    var best = 0, sent = 0, busy = false, ended = false, endSent = false, finished = false, dead = false;
    function post(percent, isEnd) {
      var body = { percent: percent };
      if (isEnd) body.ended = true;
      return D.call("POST", "/training/lessons/" + encodeURIComponent(lessonId) + "/watch/", body).then(function (r) { return r.ok ? r.data || {} : null; });
    }
    function flush() {
      if (busy || dead) return;
      var step = best >= 100 ? 100 : Math.floor(best / 10) * 10, needEnd = ended && !endSent;
      if (!needEnd && (step < 10 || step <= sent)) return;
      busy = true;
      post(step, needEnd).then(function (d) {
        busy = false;
        if (!d) return;
        if (step > sent) sent = step;
        if (needEnd) endSent = true;
        if (d.completed === true && !finished) { finished = true; if (!dead) onDone(d); }
        flush();
      });
    }
    function reached(p) { if (p > best) { best = Math.min(100, p); flush(); } }
    var s = document.createElement("script");
    s.src = "/assets/sante/js/player.min.js?v=48c4f991";
    s.onload = function () {
      if (typeof playerjs === "undefined" || !playerjs.Player) return;
      var player = new playerjs.Player(iframe), duration = 0, bound = false;
      function bind() {
        if (bound) return; bound = true;
        player.on("timeupdate", function (d) { var dur = (d && d.duration) || duration, sec = d && d.seconds; if (dur && typeof sec === "number") reached(sec / dur * 100); });
        player.on("ended", function () { ended = true; if (best < 100) best = 100; flush(); });
      }
      player.on("ready", function () { player.getDuration(function (d) { duration = d; }); bind(); });
      setTimeout(bind, 1200);
    };
    document.head.appendChild(s);
    return function stop() { dead = true; if (s.parentNode) s.parentNode.removeChild(s); };
  }

  function showLesson(my, id) {
    D.call("GET", "/training/lessons/" + encodeURIComponent(id) + "/").then(function (res) {
      if (my !== token) return;
      if (res.status === 409) { fail("Finish the lesson before this one first."); return; }
      if (!res.ok) { fail(res.status === 404 ? "We can’t find that lesson." : msg(res)); return; }
      var l = res.data, r = clear(root()), page = h("div", "pd md-plain tr-page"), src = playerSrc(l), stage = h("div", "tr-player");
      if (src) {
        var f = h("iframe");
        f.setAttribute("src", src); f.setAttribute("title", l.title); f.setAttribute("loading", "lazy"); f.setAttribute("allowfullscreen", "");
        f.setAttribute("allow", "fullscreen; picture-in-picture; encrypted-media"); f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
        f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        stage.appendChild(f);
        if (l.video && l.video.kind === "stream") watch = startWatch(l.id, f, function (d) { onCompleted(my, l, d); });
      } else { stage.className = "tr-player tr-player-msg"; stage.appendChild(h("p", "", "The video for this lesson is not available yet.")); }
      var side = h("div", "tr-plist"), done = (l.lessons || []).filter(function (x) { return x.completed; }).length;
      add(side, h("p", "tr-meta", done + " of " + plural((l.lessons || []).length, "lesson") + " complete"));
      (l.lessons || []).forEach(function (x) { side.appendChild(lessonRow(x, l.course.id, l.id, l.next_lesson ? l.next_lesson.id : "")); });
      var nav = h("div", "tr-lnav");
      nav.setAttribute("id", "tr-lnav");
      if (l.previous_lesson) nav.appendChild(link("← Previous", "#/lesson/" + encodeURIComponent(l.previous_lesson.id), "tr-btn"));
      if (l.completed) nav.appendChild(h("span", "tr-done", "✓ Completed"));
      if (l.next_lesson) nav.appendChild(nextButton(l.next_lesson.id, l.completed && !l.next_lesson_locked));
      add(page, link("← " + l.course.title, "#/course/" + encodeURIComponent(l.course.id), "tr-crumb"), h("h1", "", l.title), stage, nav);
      if (l.description) page.appendChild(h("p", "tr-hero-desc", l.description));
      add(page, side);
      add(r, page); r.removeAttribute("aria-busy"); say(l.title);
    });
  }
  function nextButton(nextId, open) {
    var b = open ? link("Next Lesson →", "#/lesson/" + encodeURIComponent(nextId), "tr-btn tr-btn-go") : h("span", "tr-btn tr-btn-off", "Next Lesson →");
    b.setAttribute("id", "tr-next-lesson"); b.setAttribute("data-next-id", nextId);
    if (!open) b.setAttribute("aria-disabled", "true");
    return b;
  }
  /* The server completed the lesson by watching: tick it, and turn Next Lesson on, without a reload. */
  function onCompleted(my, l, d) {
    if (my !== token) return;
    var nav = byId("tr-lnav"), next = byId("tr-next-lesson");
    if (nav && !nav.querySelector(".tr-done")) { var chip = h("span", "tr-done", "✓ Completed"); nav.insertBefore(chip, next); }
    if (d.next_unlocked === true && next) {
      var id = typeof d.next_lesson_id === "string" && ID_RE.test(d.next_lesson_id) ? d.next_lesson_id : next.getAttribute("data-next-id");
      if (id && next.tagName !== "A") nav.replaceChild(nextButton(id, true), next);
    }
    var row = document.querySelector('.tr-plist [data-lesson="' + l.id + '"]');
    if (row) { row.className = "tr-ls tr-ls-done tr-ls-cur"; }
  }

  function show() {
    token += 1;
    if (watch) { watch(); watch = null; }
    var my = token, r = cur, box = root();
    if (!box) return;
    box.setAttribute("aria-busy", "true");
    if (r.view === "course") showCourse(my, r.id);
    else if (r.view === "lesson") showLesson(my, r.id);
    else showList(my);
  }
  window.NOStoreTraining = {
    mount: function (panel, ctx) {
      D = (ctx && ctx.D) || window.NOOwner; PANEL = panel; cur = route(ctx && ctx.hash); /* ctx.hash (optional): "#/course/<id>" or "#/lesson/<id>" opens that screen */
      clear(panel);
      var box = h("div", "sms-app so-training");
      box.setAttribute("id", "pp-dash-store-training");
      var rootEl = h("div"); rootEl.setAttribute("data-tr-root", ""); rootEl.setAttribute("aria-busy", "true");
      rootEl.appendChild(h("p", "sms-boot", "Loading\u2026"));
      var live = h("div", "bl-sr"); live.setAttribute("data-tr-live", ""); live.setAttribute("aria-live", "polite");
      add(panel, add(box, rootEl, live));
      show();
    },
    unmount: function () { token += 1; if (watch) { watch(); watch = null; } if (PANEL) clear(PANEL); PANEL = null; },
    util: { embedUrl: embedUrl, playerSrc: playerSrc, route: route, resumeLesson: resumeLesson, liveWhen: liveWhen, minutesText: minutesText }
  };
})();
