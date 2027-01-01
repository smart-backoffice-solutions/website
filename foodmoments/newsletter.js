// The newsletter and invitation pages: one form, three steps, no reload. Two separate lists
// (Privacy Policy §12): the newsletter page signs up to the newsletter, the invitation page to the
// family & friends list — the form's data-list says which, and every request names it.
//
// Step 1 sends the address (and on the invitation page the word) to POST /api/newsletter/subscribe;
// a wrong word on the invitation page signs up to nothing and asks for the word again;
// step 2 sends the six-digit code from the email to POST /api/newsletter/confirm; step 3 says it is
// done or, with an offer, shows the code to redeem. The texts come from the page (#nl-msgs and the
// steps' own markup, in the page's language); this file holds none. Nothing here talks to anyone but
// our own gateway, and nothing is kept in the browser.
(function () {
  "use strict";
  var form = document.getElementById("nl");
  if (!form || !window.fetch) { return; }

  var api = form.getAttribute("data-api");
  var lang = form.getAttribute("data-lang");
  var consentVersion = form.getAttribute("data-consent-version");
  var friends = form.getAttribute("data-kind") === "friends";
  // Two lists (Privacy Policy §12): this page signs up to exactly one of them.
  var list = form.getAttribute("data-list") === "friends" ? "friends" : "newsletter";
  var errorBox = document.getElementById("nl-error");
  var statusBox = document.getElementById("nl-status");
  var email = "";
  var step = "1";
  var busy = false;

  // On an iPhone or iPad the redeem link opens the App Store's own sheet; anywhere else (a computer)
  // the guide leads with the code and the manual steps, and the link says where it works.
  var ua = navigator.userAgent || "";
  var appleMobile = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  form.setAttribute("data-device", appleMobile ? "apple-mobile" : "other");

  var msgs = {};
  var items = document.querySelectorAll("#nl-msgs [data-k]");
  for (var i = 0; i < items.length; i++) { msgs[items[i].getAttribute("data-k")] = items[i].textContent; }

  function $(id) { return document.getElementById(id); }
  function stepEl(name) { return form.querySelector('.nl-step[data-step="' + name + '"]'); }

  function show(name) {
    step = name;
    var steps = form.querySelectorAll(".nl-step");
    for (var i = 0; i < steps.length; i++) { steps[i].hidden = steps[i].getAttribute("data-step") !== name; }
    clearError();
    var target = stepEl(name).querySelector("h2, input:not([type=checkbox])");
    if (target) { target.focus(); }
  }

  function clearError() { errorBox.hidden = true; errorBox.textContent = ""; }
  function fail(key) {
    statusBox.textContent = "";
    errorBox.textContent = msgs["e_" + key] || msgs.e_generic;
    // Right under the button of the step in view, where the eye is (owner, 2026-11-14).
    var button = stepEl(step) && stepEl(step).querySelector("button[type=submit], .nl-btn");
    if (button) { button.insertAdjacentElement("afterend", errorBox); }
    errorBox.hidden = false;
  }

  function setBusy(on) {
    busy = on;
    form.setAttribute("aria-busy", on ? "true" : "false");
    var buttons = form.querySelectorAll("button");
    for (var i = 0; i < buttons.length; i++) { buttons[i].disabled = on; }
    statusBox.textContent = on ? msgs.busy : "";
  }

  // The server's answer as { ok, status, body }; a network failure rejects.
  function post(path, payload) {
    return fetch(api + "/api/newsletter/" + path, {
      method: "POST",
      // text/plain keeps this a "simple" request with no preflight: Azure answers OPTIONS itself,
      // without our CORS headers (2026-11-14). The gateway parses the body as JSON either way.
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(payload),
      credentials: "omit",
      referrerPolicy: "no-referrer",
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        return { ok: res.ok, status: res.status, body: body || {} };
      });
    });
  }

  // Every failure maps onto one calm sentence; the cause itself is not the reader's problem.
  function failFrom(res) {
    var code = res.body && (res.body.error || res.body.code);
    if (res.status === 429) { return fail("rate_limited"); }
    if (res.status === 503) { return fail("closed"); }
    if (code && msgs["e_" + code]) { return fail(code); }
    fail("generic");
  }

  function subscribePayload() {
    var payload = { list: list, email: email, language: lang, consent: true, adult: true, consentVersion: consentVersion };
    var word = $("nl-word");
    if (word && word.value.trim()) { payload.invite = word.value.trim(); }
    return payload;
  }

  function subscribe(again) {
    setBusy(true);
    post("subscribe", subscribePayload()).then(function (res) {
      setBusy(false);
      if (!res.ok) { return failFrom(res); }
      // A wrong word signs up to nothing and sends nothing: back to the word, with one line.
      if (friends && res.body.invite === "mismatch") {
        if (step !== "1") { show("1"); }
        fail("invite_mismatch");
        $("nl-word").focus();
        $("nl-word").select();
        return;
      }
      if (again) { clearError(); statusBox.textContent = msgs.resent; return; }
      fillSent();
      $("nl-code").value = "";
      show("2");
    }, function () { setBusy(false); fail("network"); });
  }

  // "We sent a code to {email}": the address goes in as text, never as markup.
  function fillSent() {
    var box = $("nl-sent");
    var parts = box.getAttribute("data-template").split("{email}");
    box.textContent = "";
    box.appendChild(document.createTextNode(parts[0]));
    var b = document.createElement("b");
    b.textContent = email;
    box.appendChild(b);
    box.appendChild(document.createTextNode(parts.slice(1).join("")));
  }

  function confirm() {
    var code = $("nl-code").value.replace(/\D/g, "");
    if (code.length !== 6) { return fail("code_format"); }
    setBusy(true);
    post("confirm", { list: list, email: email, code: code }).then(function (res) {
      setBusy(false);
      if (!res.ok || !res.body.confirmed) { return failFrom(res); }
      var offer = res.body.offer;
      if (friends && offer && typeof offer === "object" && offer.code) { return showOffer(offer); }
      var note = $("nl-offer-note");
      note.hidden = true;
      if (friends && (offer === "already_received" || offer === "unavailable")) {
        note.textContent = msgs[offer];
        note.hidden = false;
      }
      show("3");
    }, function () { setBusy(false); fail("network"); });
  }

  function showOffer(offer) {
    $("nl-offer-code").textContent = offer.code;
    var redeem = $("nl-redeem");
    // Only ever Apple's own redeem page; anything else falls back to it, built from the code.
    var url = typeof offer.redeemUrl === "string" && offer.redeemUrl.indexOf("https://apps.apple.com/") === 0
      ? offer.redeemUrl
      : "https://apps.apple.com/redeem?ctx=offercodes&id=6805942897&code=" + encodeURIComponent(offer.code);
    redeem.href = url;
    // "Redeem on this iPhone" is true only on an iPhone; an iPad gets "on iPhone or iPad", a
    // computer that label plus the sentence that the link works there, not here.
    if (!/iPhone|iPod/.test(ua)) { redeem.textContent = msgs.redeem_btn_other; }
    if (!appleMobile) { $("nl-redeem-note").textContent = msgs.redeem_note_other; }
    show("offer");
  }

  function copyCode(button) {
    var code = $("nl-offer-code").textContent;
    function done() {
      button.textContent = msgs.copied;
      setTimeout(function () { button.textContent = msgs.copy; }, 2500);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(done, function () { selectCode(); });
    } else {
      selectCode();
    }
  }

  // Without the clipboard API the code is at least selected, ready for the system's Copy.
  function selectCode() {
    var range = document.createRange();
    range.selectNodeContents($("nl-offer-code"));
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (busy) { return; }
    if (step === "1") {
      var input = $("nl-email");
      email = input.value.trim();
      if (!email || !input.checkValidity()) { input.focus(); return fail("email_invalid"); }
      // One message for either box (owner, 2026-11-14): both are needed, say so plainly.
      if (!$("nl-consent").checked || !$("nl-adult").checked) {
        ($("nl-adult").checked ? $("nl-consent") : $("nl-adult")).focus();
        return fail("both_boxes");
      }
      subscribe(false);
    } else if (step === "2") {
      confirm();
    }
  });

  form.addEventListener("click", function (event) {
    var button = event.target.closest && event.target.closest("[data-action]");
    if (!button || busy) { return; }
    var action = button.getAttribute("data-action");
    if (action === "resend") { subscribe(true); }
    else if (action === "change") { show("1"); $("nl-email").focus(); }
    else if (action === "copy") { copyCode(button); }
  });
})();
