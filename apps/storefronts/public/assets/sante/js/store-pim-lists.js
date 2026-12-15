/* The list screen the Products (PIM) pages share (ClickUp z8uq9mq1ta, PIM-A): a heading, a search, filters (house dropdowns), a table that
   becomes cards on a phone (the rtable markup), "Load more", optional row selection for bulk assignment, and the empty and failed states.
   NOPim.lists.make({title, sub, search, filters, columns, load(params) -> Promise<res>, open(row), newLabel, onNew, bulk}) -> {el, reload()}
     filters: [{key, label, choices: [[value, words], ...]}], the first choice being "All".
     columns: [{label, cell(row, td)}]   cell fills td with text or nodes (textContent only).
     bulk: {label, run(ids)}   adds a checkbox per row and an action button over the selection. */
(function () {
  var F = window.NOFin, pim = window.NOPim, kit = pim.kit, el = F.el;

  function make(o) {
    var root = el("div", "view pim-list"), head = el("div", "head-row"), tb = el("div", ""), h1 = el("h1", "", o.title), sub = el("p", "view-sub", o.sub || ""), acts = el("div", "pim-head-acts");
    var card = el("section", "dash-card"), form = el("form", "range-row sub-search pim-filters"), qf = el("div", "field"), ql = el("label", "", "Search"), q = el("input", "input"), go = el("button", "no-btn no-btn-primary", "Search");
    var wrap = el("section", "dash-card list-card rtable-wrap"), scroll = el("div", "sub-scroll"), table = el("table", "rtable pim-table"), thead = el("thead"), tbody = el("tbody");
    var loading = el("p", "dash-copy fin-note", "Loading…"), empty = el("p", "dash-copy fin-note"), err = el("div", "fin-row"), errMsg = el("p", "field-err", "The list could not be loaded."), retry = el("button", "no-btn no-btn-ghost", "Try again");
    var more = el("button", "no-btn no-btn-ghost", "Load more"), moreRow = el("div", "list-foot"), selected = {}, cursor = null, run = 0, values = {}, bulkBtn = null, rowsNow = [];
    var qid = kit.nextId("pim-q");
    tb.appendChild(h1); if (o.sub) tb.appendChild(sub); head.appendChild(tb);
    if (o.onNew) { var nb = el("button", "no-btn no-btn-primary", o.newLabel || "New"); nb.setAttribute("type", "button"); nb.addEventListener("click", o.onNew); acts.appendChild(nb); }
    if (o.bulk) {
      bulkBtn = el("button", "no-btn no-btn-ghost", o.bulk.label); bulkBtn.setAttribute("type", "button"); bulkBtn.disabled = true;
      bulkBtn.addEventListener("click", function () { o.bulk.run(Object.keys(selected)); });
      acts.appendChild(bulkBtn);
    }
    head.appendChild(acts);
    q.setAttribute("id", qid); q.setAttribute("type", "search"); q.setAttribute("maxlength", "100"); q.setAttribute("autocomplete", "off"); q.setAttribute("placeholder", o.search || "Search");
    ql.setAttribute("for", qid); qf.appendChild(ql); qf.appendChild(q); form.appendChild(qf); form.setAttribute("novalidate", "novalidate");
    (o.filters || []).forEach(function (fl) {
      var f = el("div", "field"), l = el("label", "", fl.label), s = el("select"), id = kit.nextId("pim-flt"), wrapSel = el("div", "");
      s.setAttribute("id", id); l.setAttribute("for", id);
      fl.choices.forEach(function (c) { var op = el("option", "", c[1]); op.setAttribute("value", c[0]); s.appendChild(op); });
      wrapSel.appendChild(s); f.appendChild(l); f.appendChild(wrapSel); form.appendChild(f); values[fl.key] = "";
      F.combo(s, fl.label, fl.choices, "", function (v) { values[fl.key] = v; reload(); });
    });
    go.setAttribute("type", "submit"); form.appendChild(go); card.appendChild(form);

    var hr = el("tr");
    if (o.bulk) { var th0 = el("th"); th0.appendChild(el("span", "sr-only", "Select")); hr.appendChild(th0); }
    o.columns.forEach(function (c) { hr.appendChild(el("th", "", c.label)); });
    thead.appendChild(hr); table.appendChild(thead); table.appendChild(tbody); scroll.appendChild(table); wrap.appendChild(scroll);
    err.appendChild(errMsg); err.appendChild(retry); moreRow.appendChild(more);
    [loading, empty, err, wrap, moreRow].forEach(function (n) { n.hidden = true; });
    root.appendChild(head); root.appendChild(card); root.appendChild(loading); root.appendChild(err); root.appendChild(wrap); root.appendChild(empty); root.appendChild(moreRow);

    function paintBulk() { if (bulkBtn) { var n = Object.keys(selected).length; bulkBtn.disabled = !n; bulkBtn.textContent = o.bulk.label + (n ? " (" + n + ")" : ""); } }
    function rowEl(r) {
      var tr = el("tr");
      if (o.bulk) {
        var td0 = el("td", "pim-sel"), cb = el("input"), lab = r.name || r.title || r.id;
        td0.setAttribute("data-label", "Select"); cb.setAttribute("type", "checkbox"); cb.setAttribute("aria-label", "Select " + lab); cb.checked = !!selected[r.id];
        cb.addEventListener("change", function () { if (cb.checked) selected[r.id] = true; else delete selected[r.id]; paintBulk(); });
        td0.appendChild(cb); tr.appendChild(td0);
      }
      o.columns.forEach(function (c) { var td = el("td"); td.setAttribute("data-label", c.label); c.cell(r, td); tr.appendChild(td); });
      return tr;
    }
    function load(more2) {
      var mine = ++run, params = Object.assign({}, values, { q: q.value.trim() });
      if (more2 && cursor) params.cursor = cursor;
      if (!more2) { tbody.textContent = ""; rowsNow = []; wrap.hidden = true; empty.hidden = true; moreRow.hidden = true; err.hidden = true; loading.hidden = false; cursor = null; selected = {}; paintBulk(); }
      more.disabled = true;
      return o.load(params).then(function (res) {
        if (mine !== run) return;
        loading.hidden = true; more.disabled = false;
        if (!res.ok) { if (F.left(res)) return; err.hidden = false; return; }
        res.data.rows.forEach(function (r) { rowsNow.push(r); tbody.appendChild(rowEl(r)); });
        cursor = res.data.next; moreRow.hidden = !cursor;
        wrap.hidden = !rowsNow.length; empty.hidden = rowsNow.length > 0;
        empty.textContent = q.value.trim() || Object.keys(values).some(function (k) { return values[k]; }) ? "Nothing matches that search." : (o.empty || "Nothing here yet.");
      });
    }
    function reload() { return load(false); }
    form.addEventListener("submit", function (e) { e.preventDefault(); reload(); });
    retry.addEventListener("click", reload);
    more.addEventListener("click", function () { load(true); });
    return { el: root, reload: reload, rows: function () { return rowsNow; }, tbody: tbody, search: q };
  }

  /* An "Open" button that names its row for a screen reader. */
  function openButton(label, fn) {
    var b = el("button", "no-btn no-btn-ghost", "Open");
    b.setAttribute("type", "button"); b.setAttribute("aria-label", "Open " + label); b.addEventListener("click", fn);
    return b;
  }

  pim.lists = { make: make, openButton: openButton };
})();
