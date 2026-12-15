/* The Products (PIM) page shell (ClickUp z8uq9mq1ta, PIM-A): asks who is signed in, draws the section links, and shows the screen for the
   address. One document answers /products/ (the product list, a product editor), /products/families/ and /products/categories/; the record
   open is the address hash (#<id>, or #new), so a reload keeps it. A screen with unsaved changes asks before it is left.
   Later pages of the Products area (the libraries, review and preview) add one line to SECTIONS. The page decides nothing about access:
   it follows the backend's answer (a sign-in or second-step answer moves the person on). */
(function () {
  var H = window.NOHq, F = window.NOFin, pim = window.NOPim, kit = pim.kit, $ = function (id) { return document.getElementById(id === "boot" ? "pim-boot" : id); };
  /* href: the section's address; screen: the key in NOPim.screens; group: "libraries" for the pages of the libraries (PIM-B), which share one
     "Libraries" link in the first row and show their own row below it. */
  var SECTIONS = [
    { href: "/dashboard/command-center/product-information/", label: "Products", screen: "variants" },
    { href: "/dashboard/command-center/product-information/families/", label: "Families", screen: "families" },
    { href: "/dashboard/command-center/product-information/groups/", label: "Display groups", screen: "groups" },
    { href: "/dashboard/command-center/product-information/categories/", label: "Categories", screen: "categories" }
  ];
  (pim.libs ? pim.libs.LIBS : []).forEach(function (lib) {
    SECTIONS.push({ href: "/dashboard/command-center/product-information/libraries/" + lib.path + "/", label: lib.title, screen: "lib_" + lib.key, group: "libraries" });
  });
  if (pim.libs) {
    SECTIONS.push({ href: "/dashboard/command-center/product-information/libraries/media/", label: "Media library", screen: "lib_media", group: "libraries" });
    SECTIONS.push({ href: "/dashboard/command-center/product-information/libraries/links/", label: "Product links", screen: "lib_links", group: "libraries" });
  }
  /* PIM-C: the review queue, and the preview (opened from a variant's editor, so it has no link of its own in the row) */
  SECTIONS.push({ href: "/dashboard/command-center/product-information/review/", label: "Review queue", screen: "review" });
  SECTIONS.push({ href: "/dashboard/command-center/product-information/preview/", label: "Preview", screen: "preview", hidden: true });
  var dirty = false;

  function section() {
    var p = NOPimDash.where().path;
    return SECTIONS.filter(function (s) { return s.href === p; })[0] || SECTIONS[0];
  }
  function hashId() { return String(NOPimDash.where().hash || "").replace(/^#/, ""); }

  function link(s, cur, isGroupLink) {
    var a = F.el("a", "pim-sublink", s.label);
    a.setAttribute("href", s.href);
    if (isGroupLink ? !!cur.group : s === cur) a.setAttribute("aria-current", "page");
    return a;
  }
  function paintSub() {
    var nav = $("pim-sub"), cur = section(), second = $("pim-sub2"), first = true;
    nav.textContent = "";
    SECTIONS.forEach(function (s) {
      if (s.hidden) return;
      if (s.group) {
        if (!first) return;
        first = false;
        nav.appendChild(link({ href: s.href, label: "Libraries" }, cur, true));
        return;
      }
      nav.appendChild(link(s, cur, false));
    });
    nav.hidden = false;
    if (!second) {
      second = F.el("nav", "fin-tabs pim-subnav pim-subnav2");
      second.setAttribute("id", "pim-sub2"); second.setAttribute("aria-label", "Libraries");
      nav.parentNode.insertBefore(second, nav.nextSibling);
    }
    second.textContent = "";
    SECTIONS.forEach(function (s) { if (s.group) second.appendChild(link(s, cur, false)); });
    second.hidden = !cur.group;
  }

  /* Leaves the screen: straight away, or after "Discard changes?" when something is unsaved. replace: no history entry. */
  function go(url, replace) {
    function leave() {
      dirty = false;
      var at = url.indexOf("#"), path = at < 0 ? url : url.slice(0, at), hash = at < 0 ? "" : url.slice(at);
      if (path !== NOPimDash.where().path) { NOPimDash.push(url); show(); return; }
      if (replace) { NOPimDash.push(url, true); show(); } else if (NOPimDash.where().hash === hash || (!hash && !NOPimDash.where().hash)) show(); else { NOPimDash.push(url); show(); }
    }
    if (!dirty || replace) { leave(); return; }
    kit.dialog({ title: "Discard changes?", build: function (body, foot, d) {
      body.appendChild(F.el("p", "dash-copy", "This page has changes that are not saved."));
      var stay = kit.btn("Keep editing", ""), drop = F.el("button", "no-btn no-btn-primary", "Discard changes");
      drop.setAttribute("type", "button");
      stay.addEventListener("click", function () { d.close(true); });
      drop.addEventListener("click", function () { d.close(false); leave(); });
      foot.appendChild(stay); foot.appendChild(drop);
    } });
  }

  function show() {
    var view = $("pim-view"), s = section(), id = hashId(), ctx = { mount: view, go: go, onDirty: function (b) { dirty = !!b; } };
    dirty = false;
    if (pim.thumbs) pim.thumbs.page.release();
    view.textContent = "";
    $("boot").hidden = true; $("v-down").hidden = true;
    paintSub();
    var screen = pim.screens[s.screen];
    if (id) screen.edit(ctx, id); else screen.list(ctx);
    document.title = s.label + " | Product Information | NegosyoOnline";
  }

  function start() {
    $("boot").hidden = false; $("v-down").hidden = true; $("pim-sub").hidden = true;
    api().me().then(function (res) {
      if (!res.ok) {
        if (F.left(res)) return;
        $("boot").hidden = true; $("v-down").hidden = false; return;
      }
      if (window.NOHqShell) window.NOHqShell.signedIn(res.data.email);
      show();
    });
  }
  function api() { return pim.api; }

  window.addEventListener("beforeunload", function (e) { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
  $("retry").addEventListener("click", start);
  pim.app = { go: go, show: show, start: start, dirty: function () { return dirty; }, clean: function () { dirty = false; }, SECTIONS: SECTIONS };
})();
