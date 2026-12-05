// The unsubscribe page: the token is the part of the URL after the # (a browser never sends it to
// the web server). One button POSTs it to the gateway as a mail client's one-click would — a simple
// cross-origin request, so no preflight — then the page says it is done, naming the list the gateway
// says the token was on (the newsletter or the family & friends list), or a generic line. The texts are in the page;
// this file holds none. Nothing here talks to anyone but our own gateway, nothing is kept.
(function () {
  "use strict";
  var card = document.getElementById("un");
  if (!card) { return; }
  var api = card.getAttribute("data-api");
  var token = (location.hash || "").replace(/^#/, "");
  var button = document.getElementById("un-go");
  var error = document.getElementById("un-error");
  var label = button.textContent;
  var busyText = document.getElementById("un-busy").textContent;

  function show(name) {
    card.setAttribute("data-now", name);
    var states = card.querySelectorAll(".un-state");
    for (var i = 0; i < states.length; i++) { states[i].hidden = states[i].getAttribute("data-state") !== name; }
    return card.querySelector('.un-state[data-state="' + name + '"] h1');
  }

  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token) || !window.fetch) { show("bad"); return; }
  show("ask");

  // Switching language keeps the token: the switcher's links carry the same #.
  var langs = document.querySelectorAll(".langs a");
  for (var i = 0; i < langs.length; i++) { langs[i].setAttribute("href", langs[i].getAttribute("href").split("#")[0] + "#" + token); }

  button.addEventListener("click", function () {
    button.disabled = true;
    button.textContent = busyText;
    error.hidden = true;
    fetch(api + "/api/newsletter/unsubscribe?t=" + encodeURIComponent(token), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "Accept": "application/json" },
      body: "List-Unsubscribe=One-Click",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    }).then(function (res) {
      if (!res.ok) { throw new Error("status"); }
      return res.json().catch(function () { return {}; });
    }).then(function (body) {
      // Done: the token leaves the address bar and the history; a reload shows the calm message.
      if (history.replaceState) { history.replaceState(null, "", location.pathname + location.search); }
      for (var i = 0; i < langs.length; i++) { langs[i].setAttribute("href", langs[i].getAttribute("href").split("#")[0]); }
      // Which list was left: only "newsletter" or "friends" pick a line; anything else is generic.
      var list = body && (body.list === "newsletter" || body.list === "friends") ? body.list : "any";
      var lines = card.querySelectorAll('.un-state[data-state="done"] [data-list]');
      for (var j = 0; j < lines.length; j++) { lines[j].hidden = (" " + lines[j].getAttribute("data-list") + " ").indexOf(" " + list + " ") < 0; }
      show("done");
      var h = card.querySelector('.un-state[data-state="done"] h1:not([hidden])');
      if (h) { h.focus(); }
    }).catch(function () {
      button.disabled = false;
      button.textContent = label;
      error.hidden = false;
    });
  });
})();
