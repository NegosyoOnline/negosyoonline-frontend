/* The Facebook return of the combined Inbox (ClickUp z8uq9n1kk7). The connect flow comes back to the Inbox page with #messenger_ticket=<one-use ticket>
   or #messenger_error=<code>. This is the page's FIRST script: it takes the value and removes the fragment before any other script can read the address.
   Only the fragment present when the page loads counts (Facebook's return is always a full load). One added later (another site can do that to a window it
   opened) is removed and nothing else happens. The value is held in memory only, for one reader (the Messenger settings screen, take()): never stored, never
   logged, never put in an address. Plain ES5. */
(function () {
  var held = null;
  function read(keep) {
    var m = /^#messenger_(ticket|error)=([^&]*)/.exec(window.location.hash || "");
    if (!m) return false;
    if (keep) {
      var value = m[2];
      try { value = decodeURIComponent(value); } catch (e) { /* as it is */ }
      held = {}; held[m[1]] = value;
    }
    try { window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search); } catch (e2) { window.location.hash = ""; }
    return true;
  }
  read(true);
  window.addEventListener("hashchange", function () { read(false); });
  window.NOMessengerReturn = { pending: function () { return held !== null; }, take: function () { var v = held; held = null; return v; } };
})();
