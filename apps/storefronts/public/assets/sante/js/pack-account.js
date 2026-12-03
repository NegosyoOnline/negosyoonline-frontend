/* This storefront's own file: the member Account Settings page (ClickUp z8uq9mpgyw), after TWCinc's account-settings.js.
   Opens and closes the modals (every one is a <dialog> holding a server-posted form, so this file only shows them), opens the one a
   post left open, marks a submit busy, and runs the photo: pick a file, crop a square in a canvas (drag, zoom), and post it as a
   JPEG file in the photo form's `image` field. No library, no inline script. */
(function () {
  "use strict";
  var root = document.querySelector("[data-ac]");
  if (!root) return;
  var MAX = 5 * 1024 * 1024, OUT = 512, VIEW = 280;
  var TYPES = ["image/jpeg", "image/png", "image/webp"];

  function dialogOf(name) { return document.getElementById("ac-dlg-" + name); }
  function show(dlg) {
    if (!dlg) return;
    if (typeof dlg.showModal !== "function") { dlg.setAttribute("open", ""); return; }
    if (dlg.open) dlg.close(); // a server-rendered open dialog is reopened as a modal (showModal on an open dialog throws)
    dlg.showModal();
    var box = dlg.querySelector(".otp-box");
    if (box) box.focus();
    else { var f = dlg.querySelector("input:not([type=hidden]),select,button.btn"); if (f && f.tagName !== "SELECT") f.focus(); }
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("[data-ac-open],[data-ac-close],[data-ac-file]") : null;
    if (!t) return;
    if (t.hasAttribute("data-ac-close")) { var d = t.closest("dialog"); if (d) d.close(); return; }
    if (t.hasAttribute("data-ac-file")) { var file = document.getElementById("ac-file"); if (file) file.click(); return; }
    var name = t.getAttribute("data-ac-open");
    if (!dialogOf(name)) return;
    e.preventDefault();
    show(dialogOf(name));
  });
  document.querySelectorAll("dialog[data-ac-dlg]").forEach(function (dlg) {
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); }); // the backdrop
  });
  document.querySelectorAll("dialog[data-ac-auto]").forEach(show);

  document.querySelectorAll("form").forEach(function (form) {
    form.addEventListener("submit", function () {
      var b = form.querySelector("[data-ac-busy]");
      if (!b || b.getAttribute("aria-busy") === "true") return;
      setTimeout(function () { b.setAttribute("aria-busy", "true"); }, 0);
    });
  });

  /* ---- photo ---- */
  var input = document.getElementById("ac-file"), canvas = document.getElementById("ac-crop");
  if (!input || !canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d"), zoom = document.getElementById("ac-zoom"), err = document.getElementById("ac-photo-err");
  var form = document.getElementById("ac-photo-form"), dlg = dialogOf("photo");
  var img = null, scale = 1, minScale = 1, ox = 0, oy = 0, drag = null;

  function say(text) {
    err.textContent = text; err.hidden = !text;
    var b = form.querySelector("[data-ac-busy]"); if (text && b) setTimeout(function () { b.removeAttribute("aria-busy"); }, 0);
  }
  function clamp() {
    var w = img.width * scale, h = img.height * scale;
    ox = Math.min(0, Math.max(VIEW - w, ox));
    oy = Math.min(0, Math.max(VIEW - h, oy));
  }
  function draw() {
    ctx.clearRect(0, 0, VIEW, VIEW);
    ctx.drawImage(img, ox, oy, img.width * scale, img.height * scale);
  }
  function setScale(next) {
    var cx = (VIEW / 2 - ox) / scale, cy = (VIEW / 2 - oy) / scale; // keep the centre where it is
    scale = next;
    ox = VIEW / 2 - cx * scale; oy = VIEW / 2 - cy * scale;
    clamp(); draw();
  }

  input.addEventListener("change", function () {
    var f = input.files && input.files[0];
    input.value = "";
    if (!f) return;
    say("");
    show(dlg);
    if (TYPES.indexOf(f.type) === -1) { img = null; say("Choose a JPEG, PNG or WebP photo."); ctx.clearRect(0, 0, VIEW, VIEW); return; }
    if (f.size > MAX) { img = null; say("That photo is over 5 MB. Choose a smaller one."); ctx.clearRect(0, 0, VIEW, VIEW); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var image = new Image();
      image.onload = function () {
        img = image;
        minScale = Math.max(VIEW / image.width, VIEW / image.height);
        scale = minScale;
        ox = (VIEW - image.width * scale) / 2; oy = (VIEW - image.height * scale) / 2;
        zoom.value = "1";
        draw();
      };
      image.onerror = function () { img = null; say("We could not read that photo. Try another."); };
      image.src = reader.result;
    };
    reader.onerror = function () { say("We could not read that photo. Try another."); };
    reader.readAsDataURL(f);
  });

  zoom.addEventListener("input", function () { if (img) setScale(minScale * parseFloat(zoom.value)); });
  function point(e) { var r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * VIEW / r.width, y: (e.clientY - r.top) * VIEW / r.height }; }
  canvas.addEventListener("pointerdown", function (e) {
    if (!img) return;
    var p = point(e); drag = { x: p.x, y: p.y, ox: ox, oy: oy };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* not supported */ }
  });
  canvas.addEventListener("pointermove", function (e) {
    if (!drag) return;
    var p = point(e); ox = drag.ox + (p.x - drag.x); oy = drag.oy + (p.y - drag.y); clamp(); draw();
  });
  function end() { drag = null; }
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);

  /* The cropped square is posted as a real file in the form's `image` field (multipart), not as text. */
  var sending = false;
  form.addEventListener("submit", function (e) {
    if (sending) return;
    e.preventDefault();
    if (!img) { say("Choose a photo first."); return; }
    var out = document.createElement("canvas");
    out.width = OUT; out.height = OUT;
    var k = OUT / VIEW, c = out.getContext("2d");
    c.fillStyle = "#fff"; c.fillRect(0, 0, OUT, OUT);
    c.drawImage(img, ox * k, oy * k, img.width * scale * k, img.height * scale * k);
    out.toBlob(function (blob) {
      var target = document.getElementById("ac-photo-image");
      try {
        if (!blob) throw new Error("no blob");
        var dt = new DataTransfer();
        dt.items.add(new File([blob], "photo.jpg", { type: "image/jpeg" }));
        target.files = dt.files;
      } catch { say("We could not prepare that photo. Try another."); return; }
      sending = true;
      form.submit();
    }, "image/jpeg", 0.9);
  });
})();
