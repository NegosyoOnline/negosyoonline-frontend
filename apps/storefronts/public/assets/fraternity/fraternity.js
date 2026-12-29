/* Broadsword Clan member portal (ClickUp z8uq9n1f7z). Every page works as plain HTML forms; this adds the busy state, the house
   dropdown, the six-box code, the Show button on a password, the confirm popup, auto-saving switches, the resend countdown and file size checks. */
(function () {
  "use strict";
  var doc = document;
  function all(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }
  function el(tag, attrs) {
    var node = doc.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  /* The house dropdown: a box with a chevron and a panel below it; type to filter. The select stays in the form, hidden. */
  var ids = 0;
  function combo(select) {
    var readOnly = select.hasAttribute("data-nofilter");
    var wrap = el("div", { class: "combo" });
    var box = el("div", { class: "combo-box" });
    var listId = "combo-list-" + ++ids;
    var input = el("input", { type: "text", role: "combobox", "aria-expanded": "false", "aria-controls": listId, "aria-autocomplete": "list", autocomplete: "off", "aria-label": select.getAttribute("data-label") || "" });
    var panel = el("ul", { class: "combo-panel", role: "listbox", id: listId, "aria-label": select.getAttribute("data-label") || "" });
    var options = Array.prototype.map.call(select.options, function (o) { return { value: o.value, label: o.textContent }; });
    var shown = [];
    var active = -1;
    var placeholder = options.length && options[0].value === "" ? options[0].label : "";
    if (select.id) { input.id = select.id; select.removeAttribute("id"); }
    input.placeholder = placeholder;
    if (readOnly) input.readOnly = true;
    panel.hidden = true;
    select.hidden = true;
    select.tabIndex = -1;
    select.parentNode.insertBefore(wrap, select);
    box.appendChild(input);
    box.appendChild(el("span", { class: "combo-chevron", "aria-hidden": "true" }));
    wrap.appendChild(box);
    wrap.appendChild(panel);
    wrap.appendChild(select);

    function label() {
      var chosen = options.filter(function (o) { return o.value === select.value; })[0];
      input.value = chosen && chosen.value !== "" ? chosen.label : "";
      if (!placeholder && chosen) input.value = chosen.label;
      input.setCustomValidity(select.required && select.value === "" ? "Choose one." : "");
    }
    function mark(index) {
      active = index;
      all("li", panel).forEach(function (li, i) { li.classList.toggle("active", i === index); });
      var li = panel.children[index];
      if (li && li.id) { input.setAttribute("aria-activedescendant", li.id); li.scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
    }
    function draw(filter) {
      var q = (filter || "").trim().toLowerCase();
      shown = options.filter(function (o) { return !q || o.label.toLowerCase().indexOf(q) >= 0; });
      panel.textContent = "";
      shown.forEach(function (o, i) {
        var li = el("li", { role: "option", id: listId + "-" + i, "aria-selected": String(o.value === select.value && o.value !== "") });
        li.textContent = o.label;
        li.addEventListener("mousedown", function (e) { e.preventDefault(); });
        li.addEventListener("click", function () { pick(o); });
        panel.appendChild(li);
      });
      if (!shown.length) { var none = el("li", { class: "none" }); none.textContent = "No match"; panel.appendChild(none); }
      mark(-1);
    }
    function open() {
      if (!panel.hidden) return;
      draw("");
      panel.hidden = false;
      wrap.classList.add("open");
      input.setAttribute("aria-expanded", "true");
      if (!readOnly) input.select();
      // On a phone, bring a list that opens past the bottom of the screen into view.
      if (window.matchMedia("(max-width:700px)").matches) requestAnimationFrame(function () { panel.scrollIntoView({ block: "nearest" }); });
    }
    function close() {
      panel.hidden = true;
      wrap.classList.remove("open");
      input.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      label();
    }
    function pick(o) {
      var changed = select.value !== o.value;
      select.value = o.value;
      close();
      if (changed) select.dispatchEvent(new Event("change", { bubbles: true }));
    }
    input.addEventListener("click", function () { if (panel.hidden) open(); else close(); });
    input.addEventListener("input", function () { open(); draw(input.value); });
    input.addEventListener("blur", close);
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        open();
        if (shown.length) mark((active + (e.key === "ArrowDown" ? 1 : shown.length - (active < 0 ? 0 : 1))) % shown.length);
      } else if (e.key === "Enter" && !panel.hidden) {
        e.preventDefault();
        if (shown[active] || shown.length === 1) pick(shown[active] || shown[0]);
      } else if (e.key === "Escape" && !panel.hidden) {
        e.preventDefault();
        close();
      }
    });
    label();
  }

  /* The six-box code step, over the one input the form posts. */
  function codeBoxes(input) {
    var group = el("div", { class: "codeboxes", role: "group", "aria-label": "6-digit code" });
    var boxes = [];
    function sync() { input.value = boxes.map(function (b) { return b.value; }).join(""); }
    function fill(from, text) {
      var digits = text.replace(/\D/g, "").split("");
      for (var i = from; i < 6 && digits.length; i++) boxes[i].value = digits.shift();
      sync();
      boxes[Math.min(5, from + text.replace(/\D/g, "").length)].focus();
    }
    for (var i = 0; i < 6; i++) {
      (function (index) {
        var box = el("input", { type: "text", inputmode: "numeric", maxlength: "6", "aria-label": "Digit " + (index + 1) + " of 6", autocomplete: index ? "off" : "one-time-code" });
        box.addEventListener("input", function () {
          var digits = box.value.replace(/\D/g, "");
          if (digits.length > 1) { box.value = ""; fill(index, digits); return; }
          box.value = digits;
          sync();
          if (digits && index < 5) boxes[index + 1].focus();
        });
        box.addEventListener("keydown", function (e) {
          if (e.key === "Backspace" && !box.value && index) { boxes[index - 1].value = ""; boxes[index - 1].focus(); sync(); e.preventDefault(); }
          if (e.key === "ArrowLeft" && index) boxes[index - 1].focus();
          if (e.key === "ArrowRight" && index < 5) boxes[index + 1].focus();
        });
        box.addEventListener("paste", function (e) { e.preventDefault(); fill(index, e.clipboardData.getData("text")); });
        boxes.push(box);
        group.appendChild(box);
      })(i);
    }
    var label = doc.querySelector('label[for="' + input.id + '"]');
    boxes[0].id = input.id;
    input.id = "";
    input.type = "hidden";
    input.parentNode.insertBefore(group, input);
    if (label) label.htmlFor = boxes[0].id;
  }

  /* Show or hide what is typed in a password box. */
  function reveal(input) {
    var wrap = el("div", { class: "input-wrap" });
    var button = el("button", { type: "button", class: "eye", "aria-controls": input.id, "aria-label": "Show password" });
    button.textContent = "Show";
    function set(show) {
      input.type = show ? "text" : "password";
      button.textContent = show ? "Hide" : "Show";
      button.setAttribute("aria-label", (show ? "Hide" : "Show") + " password");
    }
    button.addEventListener("click", function () { set(input.type === "password"); });
    /* Sent as a password box again, so the browser treats it as one. */
    if (input.form) input.form.addEventListener("submit", function () { set(false); });
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    wrap.appendChild(button);
  }

  /* A centred popup that asks before an action that changes someone's record. */
  function confirmThen(message, run) {
    var dialog = el("dialog", { class: "popup", "aria-label": "Please confirm" });
    var text = el("p");
    var actions = el("div", { class: "actions" });
    var no = el("button", { type: "button", class: "button secondary" });
    var yes = el("button", { type: "button", class: "button" });
    text.textContent = message;
    no.textContent = "Cancel";
    yes.textContent = "Confirm";
    actions.appendChild(no);
    actions.appendChild(yes);
    dialog.appendChild(text);
    dialog.appendChild(actions);
    doc.body.appendChild(dialog);
    dialog.addEventListener("close", function () { dialog.remove(); });
    no.addEventListener("click", function () { dialog.close(); });
    yes.addEventListener("click", function () { dialog.close(); run(); });
    dialog.showModal();
  }

  function busy(button) {
    if (!button) return;
    button.classList.add("busy");
    button.setAttribute("aria-busy", "true");
    /* After the form has been read, so the pressed button's own name and value are still sent. */
    setTimeout(function () { button.disabled = true; }, 0);
  }
  function progress() {
    if (!doc.querySelector(".progress")) doc.body.appendChild(el("div", { class: "progress", "aria-hidden": "true" }));
  }

  doc.addEventListener("submit", function (e) {
    var form = e.target;
    var button = e.submitter || form.querySelector('button[type="submit"]');
    var message = form.getAttribute("data-confirm");
    if (message && !form.confirmed) {
      e.preventDefault();
      confirmThen(message, function () {
        form.confirmed = true;
        if (form.requestSubmit) form.requestSubmit(e.submitter || undefined); else form.submit();
      });
      return;
    }
    if (form.sending) { e.preventDefault(); return; }
    /* A download answers with a file and leaves the page as it is. */
    if (button && button.hasAttribute("data-download")) return;
    form.sending = true;
    busy(button);
    progress();
  });

  doc.addEventListener("click", function (e) {
    var link = e.target.closest ? e.target.closest("a[href]") : null;
    if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || link.target || link.hasAttribute("download")) return;
    var href = link.getAttribute("href");
    if (href.charAt(0) === "/" || href.charAt(0) === "?") progress();
  });

  /* Coming back with the browser's Back button: the page is usable again. */
  window.addEventListener("pageshow", function (e) { if (e.persisted) window.location.reload(); });

  doc.addEventListener("change", function (e) {
    var target = e.target;
    var file = target.type === "file" && target.files && target.files[0];
    var max = Number(target.getAttribute("data-max") || (target.hasAttribute("data-photo") ? 4194304 : 0));
    if (file && max) {
      if (file.size > max) {
        target.value = "";
        confirmNotice("That file is too large. The limit is " + Math.round(max / 1048576) + " MB.");
        return;
      }
      if (target.hasAttribute("data-photo")) target.form.requestSubmit();
    }
    if (target.hasAttribute && target.hasAttribute("data-autosubmit") && target.form) target.form.requestSubmit();
  });

  function confirmNotice(message) {
    var dialog = el("dialog", { class: "popup", "aria-label": "Notice" });
    var text = el("p");
    var actions = el("div", { class: "actions" });
    var ok = el("button", { type: "button", class: "button" });
    text.textContent = message;
    ok.textContent = "OK";
    actions.appendChild(ok);
    dialog.appendChild(text);
    dialog.appendChild(actions);
    doc.body.appendChild(dialog);
    dialog.addEventListener("close", function () { dialog.remove(); });
    ok.addEventListener("click", function () { dialog.close(); });
    dialog.showModal();
  }

  all("button[data-countdown]").forEach(function (button) {
    var left = Number(button.getAttribute("data-countdown"));
    if (!left) return;
    var label = button.textContent;
    button.disabled = true;
    (function tick() {
      if (left <= 0) { button.disabled = false; button.textContent = label; return; }
      button.textContent = label + " (" + left + "s)";
      left -= 1;
      setTimeout(tick, 1000);
    })();
  });

  /* The bottom menu's More popup opens and closes without this file (a popover). Here: focus goes in, stays in while it is open,
     and the browser hands it back to More when it closes. */
  var more = doc.getElementById("more");
  if (more) {
    var focusable = function () { return all("a[href], button:not([tabindex='-1'])", more); };
    more.addEventListener("toggle", function (e) { if (e.newState === "open") focusable()[0].focus(); });
    more.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      var list = focusable(), first = list[0], last = list[list.length - 1];
      if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
    });
    window.addEventListener("resize", function () { if (window.innerWidth > 700 && more.matches(":popover-open")) more.hidePopover(); });
  }

  /* A phone's list filters: the search stays in view, the others fold behind "Filters". */
  all("form[data-fold]").forEach(function (form) {
    var button = form.querySelector(".filter-toggle");
    if (!button) return;
    button.hidden = false;
    form.classList.add("folded");
    button.addEventListener("click", function () {
      var open = !form.classList.toggle("folded");
      button.setAttribute("aria-expanded", String(open));
    });
  });

  /* SMS: the 35 batches are shown only for "Selected batches". */
  all("fieldset[data-when-batches]").forEach(function (group) {
    var form = group.closest("form");
    function set() { var chosen = form.querySelector('input[name="audience"]:checked'); group.hidden = !chosen || chosen.value !== "batches"; }
    form.addEventListener("change", function (e) { if (e.target.name === "audience") set(); });
    set();
  });

  /* A file box as a button with the chosen file's name. */
  all('input[type="file"]:not([data-photo])').forEach(function (input) {
    var wrap = el("div", { class: "file-pick" });
    var label = el("label", { class: "button secondary", for: input.id });
    var name = el("span", { class: "file-name", "aria-live": "polite" });
    label.textContent = "Choose file";
    function show() { name.textContent = input.files && input.files[0] ? input.files[0].name : "No file chosen"; }
    input.parentNode.insertBefore(wrap, input);
    input.classList.add("sr-only");
    wrap.appendChild(input);
    wrap.appendChild(label);
    wrap.appendChild(name);
    input.addEventListener("change", function () { setTimeout(show, 0); });
    show();
  });

  all("select[data-combo]").forEach(combo);
  all("input[data-code]").forEach(codeBoxes);
  all("input[data-password]").forEach(reveal);
  /* The sliding row of admin sections starts where the open one can be seen. */
  all('.tabs[aria-label="Admin"] .active').forEach(function (tab) {
    var row = tab.parentNode;
    row.scrollLeft += tab.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - tab.offsetWidth) / 2;
  });
})();
