/* 12.12 Membership Upgrade countdown (ClickUp z8uq9mrcv8). ES5, no inline code. Ticks the four blocks from the server's clock (data-server-now, an offset: a refresh never resets it) and reloads once
   at the phase instant so the server says what is true then. Loads no cart or checkout code. */
(function () {
  "use strict";
  var root = document.getElementById("up12");
  if (!root) return;
  var target = Date.parse(root.getAttribute("data-target") || "");
  var offset = Date.parse(root.getAttribute("data-server-now") || "") - Date.now();
  if (isNaN(target) || isNaN(offset)) return;
  var cells = { d: root.querySelector("[data-up-d]"), h: root.querySelector("[data-up-h]"), m: root.querySelector("[data-up-m]"), s: root.querySelector("[data-up-s]") };
  if (!cells.s) return;
  function two(n) { return n < 10 ? "0" + n : String(n); }
  var done = false;
  function tick() {
    if (done) return;
    var left = Math.max(0, Math.floor((target - (Date.now() + offset)) / 1000));
    cells.d.textContent = two(Math.floor(left / 86400)); cells.h.textContent = two(Math.floor((left % 86400) / 3600));
    cells.m.textContent = two(Math.floor((left % 3600) / 60)); cells.s.textContent = two(left % 60);
    if (left <= 0) {
      done = true;
      var last = 0;
      try { last = Number(window.sessionStorage.getItem("no_up12_reload") || 0); window.sessionStorage.setItem("no_up12_reload", String(Date.now())); } catch (e) { last = 0; }
      if (Date.now() - last > 15000) setTimeout(function () { window.location.reload(); }, 1200);
    }
  }
  tick(); setInterval(tick, 1000); document.addEventListener("visibilitychange", tick);
})();
