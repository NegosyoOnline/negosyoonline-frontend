/* The "Add shipping details" form of the store Orders and the member's Sales (ORDERS-ADD-SHIPPING-DETAILS / -WHO, ClickUp z8uq9mq7zw). The same fields and checks as the buyer's
   address step: receiver name, the +63 mobile, then the one "Province, City, Barangay" picker and the ZIP (ruling ADDRESS-SHOPEE-PICKER), street and landmark. The picker, the ZIP lookup
   (/checkout/zip/, which needs only the store host, so the dashboard can reach it), the ZIP pop-up and the mobile grouping all come from pack-address.js (window.NOAddressPicker); the data
   files come from the data-ph-* attributes the page frame carries. Without that script or those attributes the three text inputs and a typed ZIP stand in, as on the buyer's pages.
   Plain ES5. Every word reaches the page through textContent only. */
(function () {
  var FIELDS = [["receiver_name", "Receiver Name", ""], ["receiver_mobile", "Receiver Mobile", "9XX XXX XXXX"], ["line", "Street name, Building, House no.", "e.g. 12 Mabini St, Unit 3B"], ["landmark", "Landmark", "e.g. Near the barangay hall"]];
  var PLACE = [["province", "Province"], ["city", "City / Municipality"], ["barangay", "Barangay"]];
  var ORDER = ["receiver_name", "receiver_mobile", "province", "city", "barangay", "zip", "line", "landmark"];
  var LABEL = { receiver_name: "Receiver Name", receiver_mobile: "Receiver Mobile", province: "Province", city: "City / Municipality", barangay: "Barangay", zip: "ZIP Code", line: "Street name, Building, House no.", landmark: "Landmark" };

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.setAttribute("class", cls); if (text != null) n.textContent = text; return n; }
  function input(id, name, type, ph) {
    var i = el("input"); i.setAttribute("type", type || "text"); i.setAttribute("id", id); i.setAttribute("name", name);
    if (ph) i.setAttribute("placeholder", ph); return i;
  }
  function wrap(label, node, id, err) {
    var w = el("div", "po-field"), l = el("label", "", label); l.setAttribute("for", id);
    w.appendChild(l); w.appendChild(node);
    if (err) { var e = el("p", "po-error", err); e.setAttribute("id", id + "-err"); e.setAttribute("role", "alert"); node.classList.add("is-bad"); node.setAttribute("aria-invalid", "true"); node.setAttribute("aria-describedby", id + "-err"); w.appendChild(e); }
    return w;
  }

  /* build({v, errs, idFor}): v are the typed values (kept by the caller across repaints), errs the messages by field, idFor(key) the input ids. */
  function build(o) {
    var v = o.v, errs = o.errs || {}, idFor = o.idFor, P = window.NOAddressPicker, src = document.querySelector ? document.querySelector("[data-ph-provinces]") : null;
    var root = el("div", "pp-addr po-addrform"), api = null, picker = !!(P && src && src.getAttribute("data-ph-cities") && src.getAttribute("data-ph-barangays"));
    function val(k) { return v[k] || ""; }
    function plain(key, ph, type) { var i = input(idFor(key), key, type, ph); i.value = val(key); i.addEventListener("input", function () { v[key] = i.value; if (errs[key]) delete errs[key]; }); return i; }
    function simple(key) {
      var f = FIELDS.filter(function (x) { return x[0] === key; })[0], inp = plain(key, f[2], key === "receiver_mobile" ? "tel" : "text");
      if (key === "receiver_mobile") inp.setAttribute("inputmode", "numeric");
      var w = wrap(f[1] + " *", inp, idFor(key), errs[key]);
      if (key === "receiver_mobile") { var ph = el("div", "po-phone"); w.insertBefore(ph, inp); ph.appendChild(el("span", "po-phone-prefix", "+63")); ph.appendChild(inp); }
      return w;
    }
    root.appendChild(simple("receiver_name")); root.appendChild(simple("receiver_mobile"));
    var row = el("div", "pp-pick-row"), main = el("div", "pp-pick-main"), mount = el("div"), fb = el("div", "pp-pick-fallback"), eb = el("div"), zf = el("div", "po-field pp-pick-zip");
    main.setAttribute("data-pp-pick", ""); mount.setAttribute("data-pp-pick-mount", ""); fb.setAttribute("data-pp-pick-fallback", ""); eb.setAttribute("data-pp-pick-errors", ""); zf.setAttribute("data-pp-zip-field", "");
    PLACE.forEach(function (p) { fb.appendChild(wrap(p[1] + " *", plain(p[0], ""), idFor(p[0]), errs[p[0]])); });
    PLACE.forEach(function (p) { if (errs[p[0]] && picker) { var e = el("p", "po-error", errs[p[0]]); eb.appendChild(e); } });
    var zi = plain("zip", "e.g. 1300", "text"); zi.setAttribute("inputmode", "numeric"); zi.setAttribute("maxlength", "4"); zi.setAttribute("autocomplete", "postal-code");
    var zl = el("label", "", "ZIP Code *"); zl.setAttribute("for", idFor("zip")); zf.appendChild(zl); zf.appendChild(zi);
    var hint = el("p", "po-sub"); hint.setAttribute("data-pp-zip-hint", ""); zf.appendChild(hint);
    if (errs.zip) { var ze = el("p", "po-error", errs.zip); ze.setAttribute("role", "alert"); zf.appendChild(ze); zi.classList.add("is-bad"); }
    main.appendChild(mount); main.appendChild(fb); main.appendChild(eb); row.appendChild(main); row.appendChild(zf); root.appendChild(row);
    root.appendChild(simple("line")); root.appendChild(simple("landmark"));
    if (picker) {
      ["provinces", "cities", "barangays"].forEach(function (k) { root.setAttribute("data-ph-" + k, src.getAttribute("data-ph-" + k)); });
      root.setAttribute("data-zip-url", src.getAttribute("data-zip-url") || "");
    }
    /* The picker drives the three text inputs and the ZIP; the caller's repaint reads them back from here so a repaint keeps the choice. */
    function read() { ["province", "city", "barangay", "zip", "receiver_name", "receiver_mobile", "line", "landmark"].forEach(function (k) { var n = byName(k); if (n) v[k] = n.value; }); return v; }
    function byName(k) { try { return root.querySelector ? root.querySelector('input[name="' + k + '"]') : null; } catch (e) { return null; } }
    function later() { setTimeout(read, 0); }
    root.addEventListener("click", later); root.addEventListener("input", later); root.addEventListener("change", later);
    if (picker) { try { api = P.init(root) || null; } catch (e) { api = null; } }
    return {
      node: root,
      /* the checks the buyer's form makes; with the picker, the province / city / barangay / ZIP rule is the picker's own (pickerOk) */
      check: function () {
        read();
        var e = {}, g = function (k) { return (v[k] || "").trim(); }, mob = (v.receiver_mobile || "").replace(/\D/g, "");
        ORDER.forEach(function (k) {
          if (api && (k === "province" || k === "city" || k === "barangay" || k === "zip")) return;
          if (!g(k)) e[k] = "Enter the " + LABEL[k].toLowerCase().replace("zip code", "ZIP code") + ".";
        });
        if (g("receiver_mobile") && !(mob.length === 10 && mob.charAt(0) === "9")) e.receiver_mobile = "Enter the 10-digit mobile number, starting with 9.";
        if (g("zip") && !/^\d{4}$/.test(g("zip"))) e.zip = "Enter the 4-digit ZIP code.";
        return e;
      },
      /* false (with the picker's own error or ZIP pop-up showing) when the place or the ZIP is not complete */
      pickerOk: function () { return !api || api.check() !== false; },
      hasPicker: !!api,
      focusBad: function (e) { for (var i = 0; i < ORDER.length; i++) if (e[ORDER[i]]) { var n = byName(ORDER[i]); if (n && n.focus && n.type !== "hidden") n.focus(); return; } },
      body: function () {
        read(); var mob = (v.receiver_mobile || "").replace(/\D/g, "");
        return { receiver_name: (v.receiver_name || "").trim(), receiver_mobile: "0" + mob, line: (v.line || "").trim(), province: (v.province || "").trim(), city: (v.city || "").trim(), barangay: (v.barangay || "").trim(), landmark: (v.landmark || "").trim(), zip: (v.zip || "").trim() };
      }
    };
  }
  /* prefill(v, pre): puts the detail's address_prefill (ClickUp z8uq9mt5z9: receiver name and mobile, street, landmark, province, city, barangay, ZIP) into the typed values v of a form
     that is opening, for the owner to check and save. Only empty values are filled, and only strings are taken. The mobile is shown as the local part after the +63 box (9XX XXX XXXX). */
  function prefill(v, pre) {
    if (!pre || typeof pre !== "object") return v;
    ORDER.forEach(function (k) {
      var x = pre[k];
      if (typeof x !== "string" || !x.trim() || (v[k] || "").trim()) return;
      if (k === "receiver_mobile") {
        var d = x.replace(/\D/g, "");
        if (d.slice(0, 2) === "63") d = d.slice(2); else if (d.charAt(0) === "0") d = d.slice(1);
        d = d.slice(0, 10); x = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 10)].filter(Boolean).join(" ");
      }
      v[k] = x.trim();
    });
    return v;
  }
  window.NOOrderAddress = { build: build, prefill: prefill, FIELDS: ORDER, LABEL: LABEL };
})();
