/* Distributor SMS Marketing pages (ClickUp z8uq9mn1rd): opens the screen the page carries. /dashboard/sms/ (data-tab "", "bulk" or "schedule")
   opens the SMS Marketing screen of sms-inbox.js; /dashboard/contacts/ opens the Contacts screen of sms-contacts.js. No inline script is allowed,
   so the choice is read from the page's own attributes. Plain ES5. */
(function () {
  var inbox = document.getElementById("view-inbox");
  if (inbox && window.NOInbox) window.NOInbox.show("sms", inbox.getAttribute("data-tab") || "");
  var contacts = document.getElementById("view-contacts");
  if (contacts && window.NOContacts) window.NOContacts.show();
})();
