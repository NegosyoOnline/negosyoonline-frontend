/* Upload a video file in Product Information > Media library (ClickUp z8uq9mqbqk, Coach Ed 2026-12-06: "it must be uploaded in dashboard").
   Dash only (the HQ staff route offers no video upload), so it is not one of the HQ copies in pim/. pim-lib-media.js calls it through
   window.NOPimVideo.dialog(done) (the "Add a video" dialog) and window.NOPimVideo.tag(row, box) (the Processing tag in the list).
   The API (owner route pim/media/video/upload/) makes the video in the store's own Stream library and adds the Media library row; tus.js sends the
   file exactly as the lesson upload does (training.js); then pim/media/{id}/video/status/ is polled every 4 seconds until ready or failed.
   Every string from the API reaches the page through textContent only. Plain ES5. */
(function () {
  var MAX = 2000000000, POLL_MS = 4000, POLL_LIMIT = 450, MISSES = 5;
  var TOO_BIG = "This video is too large to upload.", FAIL = "The video could not be processed. Try again.", RETRY = "The video could not be started. Please try again.";
  var NOT_YET = "Video uploads are not available yet.", CANCELLED = "The upload was cancelled.";
  var jobs = {};

  function pim() { return window.NOPim; }
  function el(tag, cls, text) { return pim().kit.el ? pim().kit.el(tag, cls, text) : window.NOFin.el(tag, cls, text); }
  function call(method, path, body) { return window.NOHq.call(method, path, body); }
  function mediaPath() { return pim().api.ROUTES.media; }
  /* As training.js: https, or plain http on this computer's own preview names (localhost, *.negosyotest.com); never a login in the address. The CSP still decides. */
  function hostOk(url) {
    var m = /^(https?):\/\/([^\s\/?#@]+)(?:[\/?#]|$)/i.exec(String(url || ""));
    if (!m) return false;
    var host = m[2].toLowerCase().replace(/:\d+$/, "");
    return m[1].toLowerCase() === "https" || host === "localhost" || host === "127.0.0.1" || /\.negosyotest\.com$/.test(host);
  }
  function uploadOk(u) {
    return !!u && typeof u === "object" && hostOk(u.endpoint) && u.video_id != null && String(u.video_id) !== ""
      && u.library_id != null && String(u.library_id) !== "" && typeof u.signature === "string" && u.signature !== "" && u.expires != null && String(u.expires) !== "";
  }
  function baseName(n) { return String(n || "").replace(/\.[^.\/\\]*$/, "").trim(); }

  /* ---- the job of one uploaded video: it outlives the dialog, so the list can show its tag while it is processed ---- */
  function wordsOf(j) { return j.phase === "uploading" ? "Uploading" : j.phase === "failed" ? "Failed" : "Processing"; }
  function paint(j) {
    j.tags = j.tags.filter(function (t) { return t.isConnected !== false && document.documentElement.contains(t); });
    j.tags.forEach(function (t) {
      if (j.phase === "ready") { t.remove(); return; }
      t.textContent = wordsOf(j); t.className = "chip chip-warn pim-vid-tag";
    });
    if (j.on) j.on(j);
  }
  function settle(j, phase, error) {
    j.phase = phase; j.error = error || ""; j.abort = null;
    if (j.timer) { clearTimeout(j.timer); j.timer = 0; }
    paint(j);
    if (phase === "ready") { if (pim().wire && pim().wire.loadMedia) pim().wire.loadMedia(true); if (j.refresh) j.refresh(); } /* the list reloads, so Size fills in */
  }
  function poll(j) {
    j.timer = setTimeout(function () {
      j.timer = 0;
      call("GET", mediaPath() + encodeURIComponent(j.id) + "/video/status/").then(function (res) {
        if (res.status === 401) return;
        var s = res.ok && res.data ? res.data.status : "";
        if (s === "ready") { settle(j, "ready"); return; }
        if (s === "failed") { settle(j, "failed", FAIL); return; }
        if (s === "processing") j.misses = 0; else if (++j.misses >= MISSES) { settle(j, "failed", FAIL); return; }
        if (++j.polls >= POLL_LIMIT) { settle(j, "failed", FAIL); return; }
        poll(j);
      });
    }, POLL_MS);
  }
  function send(j, file, up) {
    var t = window.NOTus.upload(file, {
      endpoint: up.endpoint,
      headers: { AuthorizationSignature: up.signature, AuthorizationExpire: up.expires, VideoId: up.video_id, LibraryId: up.library_id },
      metadata: { filetype: file.type, title: file.name || "video" },
      onProgress: function (p) { if (j.phase === "uploading") { j.pct = p; if (j.on) j.on(j); } }
    });
    j.abort = t.abort;
    t.promise.then(function () { j.abort = null; j.phase = "processing"; j.pct = 1; paint(j); poll(j); },
      function (e) { settle(j, "failed", e && e.code === "aborted" ? CANCELLED : "The video could not be uploaded. Try again."); });
  }

  /* The Processing tag of a row that was uploaded in this page session and is not yet known ready. */
  function tag(r, box) {
    var j = r && jobs[r.id];
    if (!j || j.phase === "ready") return;
    var t = el("span", "chip chip-warn pim-vid-tag", wordsOf(j));
    j.tags.push(t); box.appendChild(t);
  }

  /* ---- the "Add a video" dialog ---- */
  function dialog(done) {
    var P = pim(), kit = P.kit, job = null, d;
    var errAll = el("p", "field-err"), fileErr = el("p", "field-err"), fileInput = el("input"), nameTouched = false, nameCtl, altCtl, nameRow, altRow;
    var go = el("button", "no-btn no-btn-primary", "Upload video"), cancel = kit.btn("Cancel", ""), paste = kit.btn("Paste a Bunny Stream link", "");
    var prog = el("div", "pim-vid-prog"), bar = el("div", "pim-vid-bar"), fill = el("span", "pim-vid-fill"), note = el("p", "dash-copy pim-vid-note");
    errAll.hidden = true; errAll.setAttribute("role", "alert"); fileErr.hidden = true; fileErr.setAttribute("role", "alert");
    fileInput.setAttribute("type", "file"); fileInput.setAttribute("accept", "video/*"); fileInput.setAttribute("id", kit.nextId("pim-vfile"));
    fileInput.hidden = true; fileInput.setAttribute("tabindex", "-1"); fileInput.setAttribute("aria-hidden", "true");
    var chooseBtn = kit.btn("Choose a video", ""), fileName = el("span", "pim-vid-file", "No video chosen");
    chooseBtn.setAttribute("type", "button"); chooseBtn.setAttribute("aria-describedby", fileInput.id + "-name"); fileName.setAttribute("id", fileInput.id + "-name"); fileName.setAttribute("aria-live", "polite");
    go.setAttribute("type", "button"); paste.setAttribute("type", "button");
    bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-label", "Upload progress"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", "100"); bar.setAttribute("aria-valuenow", "0");
    bar.appendChild(fill); prog.appendChild(bar); prog.appendChild(note); note.setAttribute("role", "status"); prog.hidden = true;

    function busy(on) { fileInput.disabled = on; chooseBtn.disabled = on; nameCtl.input.disabled = on; altCtl.input.disabled = on; go.disabled = on; paste.disabled = on; }
    function show(j) {
      var pct = Math.max(0, Math.min(100, Math.round((j.pct || 0) * 100)));
      prog.hidden = false;
      bar.hidden = j.phase === "failed" || j.phase === "ready";
      fill.style.width = (j.phase === "processing" ? 100 : pct) + "%"; bar.setAttribute("aria-valuenow", String(j.phase === "processing" ? 100 : pct));
      if (j.phase === "uploading") note.textContent = "Uploading… " + pct + "%";
      else if (j.phase === "processing") note.textContent = "Processing…";
      else if (j.phase === "ready") { note.textContent = "Ready"; cancel.textContent = "Done"; }
      else { note.textContent = j.error || FAIL; cancel.textContent = "Close"; }
      if (j.phase === "ready" || j.phase === "failed") kit.announce(j.phase === "ready" ? "Video ready" : "Video failed");
    }
    function onClose() { if (job) { job.on = null; if (job.phase === "uploading" && job.abort) job.abort(); } }

    d = kit.dialog({ title: "Add a video", onClose: onClose, build: function (body, foot) {
      var lab = el("p", "pim-lab", "Video file *"), fld = el("div", "field pim-field"), pickRow = el("div", "pim-vid-pick");
      pickRow.appendChild(chooseBtn); pickRow.appendChild(fileName); pickRow.appendChild(fileInput);
      chooseBtn.addEventListener("click", function () { fileInput.click(); });
      body.appendChild(el("p", "dash-copy", "Upload a video file from your computer. It is kept in your own video library, ready for your products and pages."));
      fld.appendChild(lab); fld.appendChild(pickRow); fld.appendChild(fileErr); body.appendChild(fld);
      nameCtl = P.controls.make({ key: "name", label: "Name", type: "text", max: 160 }, {});
      altCtl = P.controls.make({ key: "alt", label: "Description", type: "text", max: 160 }, {});
      nameRow = kit.fieldRow("Name", nameCtl, { help: "Leave empty to use the file's name." });
      altRow = kit.fieldRow("Description", altCtl, { help: "Describes the video for a person who cannot see it. Optional.", required: false });
      nameCtl.input.addEventListener("input", function () { nameTouched = true; });
      fileInput.addEventListener("change", function () {
        var f = fileInput.files && fileInput.files[0]; fileErr.hidden = true;
        fileName.textContent = f ? f.name : "No video chosen";
        if (f && (!nameTouched || !nameCtl.get().trim())) { nameCtl.set(baseName(f.name).slice(0, 160)); nameTouched = false; }
      });
      body.appendChild(nameRow.el); body.appendChild(altRow.el); body.appendChild(prog); body.appendChild(errAll);
      var alt = el("div", "pim-vid-alt");
      alt.appendChild(el("p", "hint", "Already have a video on Bunny Stream?")); alt.appendChild(paste); body.appendChild(alt);
      cancel.addEventListener("click", function () { d.close(true); });
      paste.addEventListener("click", function () { d.close(true); if (P.media && P.media.videoDialog) P.media.videoDialog(done); });
      go.addEventListener("click", function () {
        var f = fileInput.files && fileInput.files[0], bad = false;
        errAll.hidden = true; fileErr.hidden = true; nameRow.error(""); altRow.error("");
        if (!f) { fileErr.textContent = "Choose a video file."; fileErr.hidden = false; return; }
        if (!f.type || f.type.indexOf("video/") !== 0) { fileErr.textContent = "Choose a video file."; fileErr.hidden = false; return; }
        if (f.size > MAX) { fileErr.textContent = TOO_BIG; fileErr.hidden = false; return; }
        if (altRow.validate()) bad = true;
        if (nameRow.validate()) bad = true;
        if (bad) return;
        if (!window.NOTus) { errAll.textContent = RETRY; errAll.hidden = false; return; }
        var body2 = { name: nameCtl.get().trim() || baseName(f.name) || "Video", size: f.size };
        if (altCtl.get().trim()) body2.alt = altCtl.get().trim();
        busy(true); prog.hidden = false; bar.hidden = true; note.textContent = "Starting…";
        call("POST", mediaPath() + "video/upload/", body2).then(function (res) {
          if (res.status === 401) return;
          if (!res.ok) {
            busy(false); prog.hidden = true;
            var fl = res.fields || {};
            if (res.code === "video_too_large" || fl.size) { fileErr.textContent = TOO_BIG; fileErr.hidden = false; return; }
            if (fl.name) nameRow.error(String(fl.name));
            if (fl.alt) altRow.error(String(fl.alt));
            errAll.textContent = res.status === 503 ? (res.message || NOT_YET) : res.code === "video_failed" ? (res.message || RETRY) : RETRY;
            if (!fl.name && !fl.alt || res.status === 503) errAll.hidden = false; else errAll.hidden = true;
            return;
          }
          var m = res.data && res.data.media, up = res.data && res.data.upload;
          if (!m || m.id == null || !uploadOk(up)) { busy(false); prog.hidden = true; errAll.textContent = RETRY; errAll.hidden = false; return; }
          job = jobs[m.id] = { id: m.id, phase: "uploading", pct: 0, error: "", abort: null, timer: 0, tags: [], on: show, misses: 0, polls: 0, refresh: function () { if (done) done(m); } };
          cancel.textContent = "Cancel"; show(job);
          if (P.wire && P.wire.loadMedia) P.wire.loadMedia(true);
          if (done) done(m); /* the row is in the library list now */
          send(job, f, up);
        });
      });
      foot.appendChild(cancel); foot.appendChild(go);
    } });
    if (document.activeElement && document.activeElement.blur && d.el.contains(document.activeElement)) document.activeElement.blur(); /* nothing is focused on open */
    return d;
  }

  window.NOPimVideo = { dialog: dialog, tag: tag, MAX: MAX };
})();
