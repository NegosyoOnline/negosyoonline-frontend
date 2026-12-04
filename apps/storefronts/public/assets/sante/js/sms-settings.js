/* The distributor's SMS Marketing > Settings tab (ClickUp z8uq9mpxgr, PARTNER-UI-UPDATE-1-FIX-2 G4). The dash's Settings tab has the store's text switch and the store's own
   Android phone; a distributor has neither: their texts go out on the Santé store's line and only the Santé store's owner switches texts on or off. So this tab shows only what the
   distributor's route says, read-only: GET inquiries/sms/status/ (through the shim, as sms-inbox.js reads it): whether the line is ready and its phone online, whether
   customers' answers can arrive, the distributor's own room and the line's room for today, the sending window and whether the member's own mobile number is verified.
   Same card look as the owner's Settings (pack-store-sms.css). Plain ES5. Every word that came from the API reaches the page through textContent only. */
(function () {
  var run = 0;

  function whole(n) { try { return Number(n).toLocaleString("en-PH"); } catch (e) { return String(n); } }
  function num(x) { return typeof x === "number" && isFinite(x) ? x : null; }
  function roomOf(x) { return x && typeof x === "object" && num(x.left_today) !== null && num(x.daily_limit) !== null ? x : null; }
  function roomLine(r) { return whole(Math.max(0, r.left_today)) + " of " + whole(r.daily_limit) + " left today"; }
  /* The state the card shows, [colour, words]: the status of the line for this distributor. */
  function stateOf(st) {
    if (!st || typeof st !== "object") return ["neutral", "Not known"];
    if (st.line_ready === false) return ["warn", "Not ready"];
    if (st.phone_online === false) return ["warn", "Offline"];
    if (st.line_ready === true) return ["ok", "Ready"];
    return ["neutral", "Not known"];
  }
  /* The facts to list, [[label, value]]; a fact the answer does not carry is left out. */
  function facts(st) {
    var out = [], you = roomOf(st && st.you), site = roomOf(st && st.site), w = st && st.window;
    if (st && st.line_ready === false) out.push(["Why texts are held", typeof st.blocked_message === "string" && st.blocked_message ? st.blocked_message : "Texts can't be sent right now."]);
    if (st && typeof st.phone_online === "boolean") out.push(["Santé line phone", st.phone_online ? "Online" : "Offline"]);
    if (st && typeof st.incoming_ready === "boolean") out.push(["Replies arriving", st.incoming_ready ? "On" : "Off"]);
    if (you) out.push(["Your texts", roomLine(you)]);
    if (site) out.push(["Santé line", roomLine(site)]);
    if (w && typeof w.start === "string" && typeof w.end === "string") out.push(["Sending window", w.start + " to " + w.end + " Manila time" + (st.in_window === true ? " (open now)" : st.in_window === false ? " (closed now)" : "")]);
    if (st && typeof st.mobile_verified === "boolean") out.push(["Your mobile number", st.mobile_verified ? "Verified" : "Not verified"]);
    return out;
  }

  function show(host, ui) {
    var mine = ++run, D = ui.D, h = ui.h, add = ui.add;
    ui.clear(host);
    var card = h("section", "ss-card"); card.setAttribute("aria-label", "Your texting line");
    var head = h("div", "ss-head"); head.appendChild(h("h2", "ss-h2", "Your texting line"));
    var chip = h("span", "chip chip-neutral", "Loading"); head.appendChild(chip); card.appendChild(head);
    card.appendChild(h("p", "ss-lead", "Your texts go out on the Santé store's line, so there is no phone or app to set up here. The store decides whether texts are on."));
    var body = h("div", "ss-facts-host"); card.appendChild(body); host.appendChild(card);
    D.call("GET", "/sites/" + ui.site + "/inquiries/sms/status/", null, true).then(function (res) {
      if (mine !== run || res.status === 401) return;
      ui.clear(body);
      if (res.status === 404) { chip.className = "chip chip-neutral"; chip.textContent = "Not available"; body.appendChild(h("p", "ss-meta", "SMS Marketing is not open for you right now. Nothing is wrong with your account.")); return; }
      if (!res.ok || !res.data || typeof res.data !== "object") {
        chip.className = "chip chip-neutral"; chip.textContent = "Not known";
        body.appendChild(h("p", "ss-meta", "We could not read your texting line. Please try again."));
        body.appendChild(ui.btn("Try again", "ghost", function () { show(host, ui); }));
        return;
      }
      var s = stateOf(res.data); chip.className = "chip chip-" + s[0]; chip.textContent = s[1];
      var dl = h("dl", "ss-facts");
      facts(res.data).forEach(function (f) { add(dl, add(h("div", "ss-fact"), h("dt", "", f[0]), h("dd", "", f[1]))); });
      if (dl.firstChild) body.appendChild(dl);
      var acts = h("div", "ss-actions"); acts.appendChild(ui.btn("Refresh", "ghost", function (b) { ui.busy(b, true); show(host, ui); })); body.appendChild(acts);
    });
  }
  function hide(host) { run++; if (host) { while (host.firstChild) host.removeChild(host.firstChild); } }

  window.NOSmsSettings = { show: show, hide: hide, util: { stateOf: stateOf, facts: facts, roomLine: roomLine } };
})();
