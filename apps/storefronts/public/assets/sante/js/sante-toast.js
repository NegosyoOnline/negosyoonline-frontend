/* The one pop-up notification of the Santé dashboard: the NegosyoOnline dashboard toast (apps/dash app.js toast()), a card at the top right with
   a round icon, a title, an optional second line, a close button and a progress bar that runs out in 4.5 seconds. window.NOToast(title, sub, kind):
   kind "error" draws the red one; any other value draws the green success one. Text goes in with textContent only. A new toast sits on top of any
   still showing (the dash does the same). Styles: css/sante-toast.css. */
(function () {
  "use strict";
  var SHOW_MS = 4500, LEAVE_MS = 320;

  function node(tag, cls, text) { var n = document.createElement(tag); if (cls) n.setAttribute("class", cls); if (text) n.textContent = text; return n; }
  function icon(size, width, d) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    var at = { viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": width, "stroke-linecap": "round" };
    for (var k in at) svg.setAttribute(k, at[k]);
    if (size === 20) svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    var p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d); svg.appendChild(p);
    return svg;
  }

  function NOToast(title, sub, kind) {
    if (!document.body) return null;
    var failed = kind === "error";
    var t = node("div", failed ? "toast toast-error" : "toast");
    t.setAttribute("role", "status");
    var ic = node("span", "toast-icon"); ic.setAttribute("aria-hidden", "true");
    ic.appendChild(icon(20, "2.6", failed ? "M12 7v6M12 17h.01" : "M5 12.5l4.5 4.5L19 7.5"));
    var body = node("div", "toast-body");
    body.appendChild(node("p", "toast-title", title == null ? "" : String(title)));
    if (sub) body.appendChild(node("p", "toast-sub", String(sub)));
    var x = node("button", "toast-close"); x.setAttribute("type", "button"); x.setAttribute("aria-label", "Dismiss");
    x.appendChild(icon(16, "2.2", "M6 6l12 12M18 6L6 18"));
    var bar = node("span", "toast-bar"); bar.setAttribute("aria-hidden", "true");
    t.appendChild(ic); t.appendChild(body); t.appendChild(x); t.appendChild(bar);
    document.body.appendChild(t);
    var gone = false;
    function close() { if (gone) return; gone = true; t.classList.remove("show"); setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, LEAVE_MS); }
    x.addEventListener("click", close);
    requestAnimationFrame(function () { t.classList.add("show"); });
    setTimeout(close, SHOW_MS);
    return t;
  }

  window.NOToast = NOToast;
})();
