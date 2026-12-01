/* Mockup helper only: ?theme=dark or ?theme=light stores the dash theme choice (localStorage "no_dash_theme") before theme.js paints. Not part of the app. */
(function () {
  try {
    var t = new URLSearchParams(location.search).get("theme");
    if (t === "dark" || t === "light") localStorage.setItem("no_dash_theme", t);
  } catch (e) { /* storage blocked: the dash opens in dark */ }
})();
