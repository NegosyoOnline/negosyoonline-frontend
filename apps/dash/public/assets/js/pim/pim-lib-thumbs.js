/* Media thumbnails for the Products (PIM) pages (ClickUp z8uq9mq1td, PIM-B). HQ's CSP keeps img-src 'self' blob: (apps/hq/README.md), so an image is
   never loaded from a media row's own address. It is fetched through the staff API (NOPim.api.rec.file(id), CONTRACT: media/{id}/file/, the staff-gated
   file route also for public rows), shown from a blob: object URL, and that URL is revoked as soon as it is not shown (the box is drawn again, or its
   scope is released). Only a box that is on screen is fetched (IntersectionObserver; where it is missing the box loads at once).
   NOPim.thumbs.make() -> scope {into(box, row), release()}; NOPim.thumbs.page is the scope of the screen open (pim-app.js releases it when the
   screen changes); a dialog makes its own and releases it when it closes. row: {id, alt, kind?}; a row whose kind is not "image" shows nothing. */
(function () {
  var F = window.NOFin, pim = window.NOPim, el = F.el;

  function make() {
    var live = [], dead = false, io = null;
    function revoke(box) { if (box.__thumbUrl) { URL.revokeObjectURL(box.__thumbUrl); box.__thumbUrl = ""; } }
    function show(box, row) {
      pim.api.rec.file(row.id).then(function (res) {
        if (dead || !box.__thumbWant) return;
        var type = res.blob && res.blob.type;
        if (!res.ok || !res.blob || !/^image\//.test(String(type || ""))) return;
        box.textContent = ""; revoke(box);
        if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return;
        box.__thumbUrl = URL.createObjectURL(res.blob);
        var img = el("img", "pim-thumb-img");
        img.setAttribute("src", box.__thumbUrl); img.setAttribute("alt", String(row.alt || "")); img.setAttribute("decoding", "async");
        box.appendChild(img);
      });
    }
    function into(box, row) {
      revoke(box); box.textContent = ""; box.__thumbWant = false;
      if (!row || !row.id || (row.kind && row.kind !== "image")) return;
      box.__thumbWant = true;
      if (live.indexOf(box) < 0) live.push(box);
      if (typeof IntersectionObserver !== "function") { show(box, row); return; }
      if (!io) io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting && e.target.__thumbRow) { var r = e.target.__thumbRow; e.target.__thumbRow = null; io.unobserve(e.target); show(e.target, r); } });
      });
      box.__thumbRow = row; io.observe(box);
    }
    function release() {
      dead = true; live.forEach(function (b) { b.__thumbWant = false; revoke(b); }); live = [];
      if (io) { io.disconnect(); io = null; }
      dead = false;
    }
    return { into: into, release: release, count: function () { return live.length; } };
  }
  pim.thumbs = { make: make, page: make() };
})();
