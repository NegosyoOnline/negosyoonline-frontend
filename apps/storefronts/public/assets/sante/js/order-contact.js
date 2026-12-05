/* The "Update" form for a buyer's email and mobile, shown with the contact block of an order (ORDERS-LOCAL-FEEDBACK-5, ClickUp z8uq9mq7zw). The store owner (store-pack-orders.js)
   and the distributor or referring member (member-sales.js) use the same form. It helps a new member who cannot sign in: the owner or the referrer corrects the email address or the
   mobile number the member registered with. Two fields, New email and New mobile (+63, the 10 digits after it, as the address form's mobile); at least one is required. The API
   answers the field messages (422, 409) and the caller shows them under the fields. Plain ES5. Every word reaches the page through textContent only. */
(function () {
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.setAttribute("class", cls); if (text != null) n.textContent = text; return n; }
  function wrap(label, node, id, err, hint) {
    var w = el("div", "po-field"), l = el("label", "", label); l.setAttribute("for", id);
    w.appendChild(l); w.appendChild(node);
    if (hint) w.appendChild(el("p", "po-sub", hint));
    if (err) { var e = el("p", "po-error", err); e.setAttribute("id", id + "-err"); e.setAttribute("role", "alert"); node.classList.add("is-bad"); node.setAttribute("aria-invalid", "true"); node.setAttribute("aria-describedby", id + "-err"); w.appendChild(e); }
    return w;
  }
  function input(id, name, type, ph) { var i = el("input"); i.setAttribute("type", type); i.setAttribute("id", id); i.setAttribute("name", name); if (ph) i.setAttribute("placeholder", ph); return i; }

  /* build({v, errs, idFor}): v the typed values (kept by the caller across repaints: new_email, new_mobile), errs the messages by field, idFor(key) the input ids. */
  function build(o) {
    var v = o.v, errs = o.errs || {}, idFor = o.idFor, root = el("div", "po-contactform");
    var em = input(idFor("new_email"), "new_email", "email", "name@example.com"); em.value = v.new_email || ""; em.setAttribute("autocomplete", "off"); em.setAttribute("maxlength", "254"); em.setAttribute("inputmode", "email");
    em.addEventListener("input", function () { v.new_email = em.value; if (errs.new_email) delete errs.new_email; });
    var mo = input(idFor("new_mobile"), "new_mobile", "tel", "9XX XXX XXXX"); mo.value = v.new_mobile || ""; mo.setAttribute("inputmode", "numeric"); mo.setAttribute("autocomplete", "off");
    /* The house mobile box of Add shipping details (pack-address.js): grouped 9XX XXX XXXX as typed, ten digits at most, a pasted +63 / 63 / 0 dropped. Bound first, so the value read below is the grouped one. */
    if (window.NOAddressPicker && window.NOAddressPicker.bindPhone) window.NOAddressPicker.bindPhone(mo);
    mo.addEventListener("input", function () { v.new_mobile = mo.value; if (errs.new_mobile) delete errs.new_mobile; });
    root.appendChild(wrap("New email", em, idFor("new_email"), errs.new_email));
    var mw = wrap("New mobile", mo, idFor("new_mobile"), errs.new_mobile), ph = el("div", "po-phone");
    mw.insertBefore(ph, mo); ph.appendChild(el("span", "po-phone-prefix", "+63")); ph.appendChild(mo);
    root.appendChild(mw);
    function digits() { return (v.new_mobile || "").replace(/\D/g, ""); }
    return {
      node: root,
      check: function () {
        var e = {}, mail = (v.new_email || "").trim(), d = digits();
        if (!mail && !d) { e.new_email = "Enter a new email, a new mobile, or both."; return e; }
        if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) e.new_email = "Enter a valid email address.";
        if (d && !(d.length === 10 && d.charAt(0) === "9")) e.new_mobile = "Enter the 10-digit mobile number, starting with 9.";
        return e;
      },
      focusBad: function (e) { var k = e.new_email ? "new_email" : e.new_mobile ? "new_mobile" : ""; var n = k ? document.getElementById(idFor(k)) : null; if (n && n.focus) n.focus(); },
      body: function () { var d = digits(); return { new_email: (v.new_email || "").trim(), new_mobile: d ? "0" + d : "" }; }
    };
  }
  /* The API's 422 / 409 answer as messages by field: {new_email, new_mobile} (the shim has joined each list into a sentence). */
  function fieldsOf(r) {
    var f = (r && r.data && r.data.fields) || {}, m = {};
    ["new_email", "new_mobile"].forEach(function (k) { if (typeof f[k] === "string" && f[k]) m[k] = f[k]; });
    return m;
  }
  window.NOOrderContact = { build: build, fieldsOf: fieldsOf };
})();
