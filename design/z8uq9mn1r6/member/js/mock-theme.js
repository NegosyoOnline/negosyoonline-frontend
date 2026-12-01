/* Mockup helper only: ?theme=dark or ?theme=light sets the member theme the way the Light/Dark switch does (localStorage "no-member-theme"),
   before pack-member-bar.js paints. Not part of the app. */
(function () {
  try {
    var t = new URLSearchParams(location.search).get("theme");
    if (t === "dark" || t === "light") localStorage.setItem("no-member-theme", t);
  } catch (e) { /* storage blocked: the page keeps its theme */ }
})();
