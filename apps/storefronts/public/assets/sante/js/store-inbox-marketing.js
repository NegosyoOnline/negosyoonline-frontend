/* The SMS and Email Marketing screens inside the combined Inbox (ClickUp z8uq9n1kk7): the screens of store-sms.js and store-email.js, registered for
   js/store-inbox-screens.js. They draw into the same #ib-root; their Bulk | Schedule | Setting tab row is not drawn here (no #ss-tabs): the header icons stand for it. Plain ES5. */
(function () {
  var list = window.NOInboxScreenList = window.NOInboxScreenList || {};
  /* store-sms.js keeps its popups (pair, rotate, the one-time token) beside the screen, not in it */
  function popups() { var slot = document.getElementById("ss-dialog"); if (slot) while (slot.firstChild) slot.removeChild(slot.firstChild); }
  function screen(channel, module, tab, after) {
    return { channel: channel, look: "so-" + channel, show: function () { if (window[module]) window[module].show(tab); }, hide: function () { if (window[module]) window[module].hide(); if (after) after(); } };
  }
  ["bulk", "schedule", "settings"].forEach(function (tab) {
    list["sms-" + tab] = screen("sms", "NOStoreSms", tab, popups);
    list["email-" + tab] = screen("email", "NOStoreEmail", tab);
  });
})();
