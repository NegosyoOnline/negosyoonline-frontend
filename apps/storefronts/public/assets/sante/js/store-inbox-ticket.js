/* The Facebook return of the combined Inbox (ClickUp z8uq9n1kk7). The connect flow comes back to the Inbox page with #messenger_ticket=<one-use ticket>
   or #messenger_error=<code>. This is the page's FIRST script: it takes the value and removes the fragment before any other script can read the address.
   The value is held in memory only, for one reader (the Messenger settings screen, take()): never stored, never logged, never put in an address. Plain ES5. */
(function () {
  var held = null;
  function read() {
    var m = /^#messenger_(ticket|error)=([^&]*)/.exec(window.location.hash || "");
    if (!m) return false;
    var value = m[2];
    try { value = decodeURIComponent(value); } catch (e) { /* as it is */ }
    held = {}; held[m[1]] = value;
    try { window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search); } catch (e2) { window.location.hash = ""; }
    return true;
  }
  read();
  /* the same page already open: a fragment change is not a new load */
  window.addEventListener("hashchange", function () { if (read()) window.document.dispatchEvent(new Event("no-messenger-return")); });
  window.NOMessengerReturn = { take: function () { var v = held; held = null; return v; } };
})();
