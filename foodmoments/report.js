// The report page: the token is the part of the URL after the # (a browser never sends it to the web
// server). One button fetches the PDF from the gateway and opens it here, so the address stays ours.
// The texts are in the page. Nothing here talks to anyone but our own gateway, nothing is kept.
(function () {
  "use strict";
  var card = document.getElementById("rp");
  if (!card) { return; }
  var api = card.getAttribute("data-api");
  var token = (location.hash || "").replace(/^#/, "");
  var button = document.getElementById("rp-go");
  var error = document.getElementById("rp-error");
  var label = button.textContent;
  var busyText = document.getElementById("rp-busy").textContent;

  function show(name) {
    card.setAttribute("data-now", name);
    var states = card.querySelectorAll(".un-state");
    for (var i = 0; i < states.length; i++) { states[i].hidden = states[i].getAttribute("data-state") !== name; }
  }
  function idle() { button.disabled = false; button.textContent = label; }

  if (!/^[A-Za-z0-9_-]{22,64}$/.test(token) || !window.fetch) { show("bad"); return; }
  show("ask");

  // Switching language keeps the token: the switcher's links carry the same #.
  var langs = document.querySelectorAll(".langs a");
  for (var i = 0; i < langs.length; i++) { langs[i].setAttribute("href", langs[i].getAttribute("href").split("#")[0] + "#" + token); }

  button.addEventListener("click", function () {
    button.disabled = true;
    button.textContent = busyText;
    error.hidden = true;
    fetch(api + "/api/report/file/" + encodeURIComponent(token) + "?page", {
      credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store",
    }).then(function (res) {
      if (res.status === 404) { show("bad"); return null; }
      if (!res.ok) { throw new Error("status"); }
      return res.blob();
    }).then(function (pdf) {
      idle();
      if (!pdf) { return; }
      location.assign(URL.createObjectURL(new Blob([pdf], { type: "application/pdf" })));
    }).catch(function () {
      idle();
      error.hidden = false;
    });
  });
})();
