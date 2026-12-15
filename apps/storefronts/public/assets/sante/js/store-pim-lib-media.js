/* The media library of the Products (PIM) pages (ClickUp z8uq9mq1td, PIM-B; spec 21.2 and 16.4): browse, upload and alt text.
   NOPim.screens.lib_media is {list(ctx), edit(ctx, id)}; a file is opened in a dialog, so the hash is not used. It also sets
   NOPim.openMedia(done, current), the hook PIM-A's media slot (kit.mediaPicker) calls: a dialog that searches the library, picks a
   file, or uploads a new one and picks that. The library holds only the file's name, type, size and alt text on this page: a
   private file's address is never shown or fetched here. Every value is set as text. Contract S v2: an image or PDF is uploaded as a form
   (file, name, alt, restricted); a video is a Bunny Stream embed-link row {kind: "video", url (iframe.mediadelivery.net/embed/...), name, alt}; no video file upload. A thumbnail is fetched
   through the API and shown as a blob: URL (pim-lib-thumbs.js), because the CSP allows no other image origin. */
(function () {
  var F = window.NOFin, pim = window.NOPim, kit = pim.kit, api = pim.api, libs = pim.libs, el = F.el;
  var screens = pim.screens = pim.screens || {};
  var KIND_CHOICES = [["", "All types"]].concat(libs.MEDIA_KINDS);
  var BUNNY_PREFIX = "https://iframe.mediadelivery.net/embed/";
  var VIDEO_HINT = "Paste the Bunny Stream embed link of the video (iframe.mediadelivery.net/embed/…; a /play/ link is saved as /embed/).";
  var ACCEPT = "image/*,application/pdf";

  function sizeWords(n) {
    if (n == null || n === "") return "—";
    n = Number(n);
    if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
    return Math.max(1, Math.round(n / 1024)) + " KB";
  }
  function isImage(r) { return r.kind === "image"; }
  function mediaSearch(q) { return api.list("media", { q: q || "" }); }

  /* A dialog to upload one file: the file, its name and its alt text (required for an image). done(record) after it is saved. */
  function uploadDialog(done) {
    var errAll = el("p", "field-err"), fileInput = el("input"), restrictedCtl, altCtl, nameCtl, altRow, nameRow, go, dlg, fileErr = el("p", "field-err");
    errAll.hidden = true; errAll.setAttribute("role", "alert"); fileErr.hidden = true; fileErr.setAttribute("role", "alert");
    fileInput.setAttribute("type", "file"); fileInput.setAttribute("accept", ACCEPT); fileInput.setAttribute("id", kit.nextId("pim-file"));
    dlg = kit.dialog({ title: "Upload to the media library", build: function (body, foot, d) {
      var lab = el("label", "", "File *"), fld = el("div", "field pim-field");
      lab.setAttribute("for", fileInput.id); fld.appendChild(lab); fld.appendChild(el("p", "hint", "An image or a PDF. For a video, use Add a video.")); fld.appendChild(fileInput); fld.appendChild(fileErr); body.appendChild(fld);
      nameCtl = pim.controls.make({ key: "name", label: "Name", type: "text", max: 160 }, {});
      altCtl = pim.controls.make({ key: "alt", label: "Alt text", type: "text", max: 160 }, {});
      nameRow = kit.fieldRow("Name", nameCtl, { help: "Leave empty to use the file's name." });
      altRow = kit.fieldRow("Alt text", altCtl, { help: "Describes an image for a person who cannot see it. Required for an image.", required: false });
      restrictedCtl = pim.controls.make({ key: "restricted", label: "Restricted", type: "bool", checkLabel: "Restricted: only signed-in staff can open this file" }, {});
      body.appendChild(nameRow.el); body.appendChild(altRow.el); body.appendChild(kit.fieldRow("Restricted", restrictedCtl, { help: "Restricted files are kept in the private store." }).el); body.appendChild(errAll);
      go = el("button", "no-btn no-btn-primary", "Upload"); go.setAttribute("type", "button");
      var cancel = kit.btn("Cancel", ""); cancel.addEventListener("click", function () { d.close(true); });
      go.addEventListener("click", function () {
        var f = fileInput.files && fileInput.files[0], bad = false, image = f && /^image\//.test(f.type || "");
        errAll.hidden = true; fileErr.hidden = true; nameRow.error(""); altRow.error("");
        if (!f) { fileErr.textContent = "Choose a file."; fileErr.hidden = false; bad = true; }
        if (altRow.validate()) bad = true;
        if (image && !altCtl.get().trim()) { altRow.error("Alt text is required for an image."); bad = true; }
        if (nameRow.validate()) bad = true;
        if (bad) return;
        var form = new FormData();
        form.append("file", f); form.append("alt", altCtl.get().trim()); form.append("restricted", restrictedCtl.get() ? "true" : "false"); form.append("name", nameCtl.get().trim() || f.name || "");
        go.disabled = true;
        api.rec.upload(form).then(function (res) {
          go.disabled = false;
          if (!res.ok) {
            if (F.left(res)) return;
            Object.keys(res.fields || {}).forEach(function (k) { if (k === "alt") altRow.error(String(res.fields[k])); else if (k === "name") nameRow.error(String(res.fields[k])); else if (k === "file") { fileErr.textContent = String(res.fields[k]); fileErr.hidden = false; } });
            errAll.textContent = res.message || "The file could not be uploaded."; errAll.hidden = false; return;
          }
          d.close(false); if (done) done(res.data);
        });
      });
      foot.appendChild(cancel); foot.appendChild(go);
    } });
    return dlg;
  }

  /* A dialog to add a video as a link: {kind: "video", url, name, alt}. done(record) after it is saved. */
  function videoDialog(done) {
    return kit.dialog({ title: "Paste a Bunny Stream link", build: function (body, foot, d) {
      var errAll = el("p", "field-err");
      errAll.hidden = true; errAll.setAttribute("role", "alert");
      var form = pim.libForm.make({ fields: [{ key: "url", label: "Bunny Stream embed link", type: "url", required: true, max: 400 },
        { key: "name", label: "Name", type: "text", required: true, max: 160 }, { key: "alt", label: "Description", type: "text", max: 160, help: "Describes the video for a person who cannot see it." }], rec: {} });
      body.appendChild(el("p", "dash-copy", VIDEO_HINT));
      ["url", "name", "alt"].forEach(function (k) { body.appendChild(form.rows[k].el); });
      body.appendChild(errAll);
      var go = el("button", "no-btn no-btn-primary", "Add video"), cancel = kit.btn("Cancel", "");
      go.setAttribute("type", "button");
      cancel.addEventListener("click", function () { d.close(true); });
      go.addEventListener("click", function () {
        errAll.hidden = true;
        if (form.validate()) return;
        /* BUNNY-ONLY-VIDEO (Coach Ed, 2026-11-21): only a Bunny Stream embed link; the API checks it too and names `url` */
        if (!/^https:\/\/iframe\.mediadelivery\.net\/(embed|play)\//.test(form.values().url)) { form.errors({ url: "Use a Bunny Stream embed link: " + BUNNY_PREFIX + "…" }); return; }
        go.disabled = true;
        api.rec.addVideo(form.values()).then(function (res) {
          go.disabled = false;
          if (!res.ok) { if (F.left(res)) return; if (form.errors(res.fields)) return; errAll.textContent = res.message || "The video could not be added."; errAll.hidden = false; return; }
          d.close(false); if (done) done(res.data);
        });
      });
      foot.appendChild(cancel); foot.appendChild(go);
    } });
  }

  /* A dialog to rename a file and set its alt text. */
  function editDialog(rec, done) {
    var errAll = el("p", "field-err");
    errAll.hidden = true; errAll.setAttribute("role", "alert");
    return kit.dialog({ title: "Media details", build: function (body, foot, d) {
      var form = pim.libForm.make({ fields: [{ key: "name", label: "Name", type: "text", required: true, max: 160 },
        { key: "alt", label: "Alt text", type: "text", max: 160, help: "Describes an image for a person who cannot see it." }], rec: rec });
      body.appendChild(el("p", "dash-copy", (libs.wordsOf(libs.MEDIA_KINDS, rec.kind) || "File") + ", " + sizeWords(rec.size)));
      Object.keys(form.rows).forEach(function (k) { body.appendChild(form.rows[k].el); });
      body.appendChild(errAll);
      var go = el("button", "no-btn no-btn-primary", "Save"), cancel = kit.btn("Cancel", "");
      go.setAttribute("type", "button");
      cancel.addEventListener("click", function () { d.close(true); });
      go.addEventListener("click", function () {
        errAll.hidden = true;
        if (form.validate()) return;
        var v = form.values();
        if (isImage(rec) && !v.alt) { form.rows.alt.error("Alt text is required for an image."); return; }
        go.disabled = true;
        api.rec.save("media", rec.id, v).then(function (res) {
          go.disabled = false;
          if (!res.ok) { if (F.left(res)) return; form.errors(res.fields); errAll.textContent = res.message || "That could not be saved."; errAll.hidden = false; return; }
          d.close(false); if (done) done(res.data);
        });
      });
      foot.appendChild(cancel); foot.appendChild(go);
    } });
  }

  screens.lib_media = {
    list: function (ctx) {
      var l;
      l = pim.lists.make({ title: "Media library", sub: "Images, videos and documents the products and resources use. Every image needs alt text.", search: "Search the media library", newLabel: "Upload file", empty: "The media library is empty.",
        onNew: function () { uploadDialog(function () { l.reload(); kit.announce("Uploaded"); }); },
        filters: [{ key: "kind", label: "Type", choices: KIND_CHOICES }],
        load: function (p) { return api.list("media", { q: p.q, kind: p.kind }); },
        columns: [
          { label: "Preview", cell: function (r, td) { var tb = el("span", "pim-thumb"); td.appendChild(tb); pim.thumbs.page.into(tb, r); } },
          { label: "Name", cell: function (r, td) { var b = el("div", ""); b.appendChild(el("strong", "", r.name || r.id)); if (r.kind === "video" && r.url) b.appendChild(el("span", "small", r.url)); if (window.NOPimVideo) window.NOPimVideo.tag(r, b); td.appendChild(b); } },
          { label: "Type", cell: function (r, td) { td.textContent = libs.wordsOf(libs.MEDIA_KINDS, r.kind) || "—"; } },
          { label: "Alt text", cell: function (r, td) { if (r.alt) td.textContent = r.alt; else if (isImage(r)) td.appendChild(el("span", "chip chip-warn", "Missing")); else td.textContent = "—"; } },
          { label: "Size", cell: function (r, td) { td.textContent = sizeWords(r.size); } },
          { label: "", cell: function (r, td) { td.appendChild(pim.lists.openButton(r.name || r.id, function () { editDialog(r, function () { l.reload(); kit.announce("Saved"); }); })); } }
        ] });
      var vb = el("button", "no-btn no-btn-ghost", "Add a video"); vb.setAttribute("type", "button");
      vb.addEventListener("click", function () { (window.NOPimVideo ? window.NOPimVideo.dialog : videoDialog)(function () { l.reload(); kit.announce("Video added"); }); });
      l.el.children[0].children[1].insertBefore(vb, l.el.children[0].children[1].firstChild);
      ctx.mount.appendChild(l.el); l.reload();
    },
    edit: function (ctx) { screens.lib_media.list(ctx); }
  };

  /* The hook of PIM-A's media slot: search the library, pick, or upload and pick. done({id, name}). */
  pim.openMedia = function (done, current, kind) {
    var q = el("input", "input"), results = el("div", "pim-media-results"), token = 0, d, scope = pim.thumbs.make();
    q.setAttribute("type", "search"); q.setAttribute("placeholder", "Search the media library"); q.setAttribute("aria-label", "Search the media library");
    function run() {
      var mine = ++token;
      (kind ? api.list("media", { q: q.value.trim(), kind: kind }) : mediaSearch(q.value.trim())).then(function (res) {
        if (mine !== token) return;
        scope.release(); results.textContent = "";
        if (!res.ok) { results.appendChild(el("p", "field-err", "The library could not be loaded.")); return; }
        res.data.rows.forEach(function (r) {
          var b = el("button", "pim-media-opt" + (current && current.id === r.id ? " is-selected" : ""));
          b.setAttribute("type", "button");
          var tb = el("span", "pim-thumb"); b.appendChild(tb); scope.into(tb, r);
          b.appendChild(el("strong", "", r.name || r.id));
          b.appendChild(el("span", "small", (libs.wordsOf(libs.MEDIA_KINDS, r.kind) || "File") + (isImage(r) && !r.alt ? ", alt text missing" : "")));
          b.addEventListener("click", function () { d.close(true); done({ id: r.id, key: r.key, kind: r.kind, name: r.name || r.id }); });
          results.appendChild(b);
        });
        if (!results.children.length) results.appendChild(el("p", "dash-copy", "Nothing in the library matches."));
      });
    }
    d = kit.dialog({ title: "Media library", onClose: function () { scope.release(); }, build: function (body, foot) {
      body.appendChild(q); body.appendChild(results);
      var up = el("button", "no-btn no-btn-ghost", "Upload a new file"), cancel = kit.btn("Cancel", "");
      up.setAttribute("type", "button");
      up.addEventListener("click", function () { d.close(true); uploadDialog(function (rec) { done({ id: rec.id, name: rec.name || rec.id }); }); });
      cancel.addEventListener("click", function () { d.close(true); });
      foot.appendChild(cancel); foot.appendChild(up);
    } });
    q.addEventListener("input", run); run(); q.focus();
  };
  pim.media = { videoDialog: videoDialog, uploadDialog: uploadDialog, editDialog: editDialog, sizeWords: sizeWords };
})();
