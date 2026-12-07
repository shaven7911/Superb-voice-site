/* Superb Voice website chat. A live demo of the website chat agent.
   Leave ENABLED_FOR_EVERYONE false until the relay is deployed and Shawn wants
   every visitor to see the bubble. Visiting with ?chat=1 turns it on for this
   browser (localStorage sv_chat=1). ?chat=0 turns it off again.
   RELAY_URL is the only place the Twilio Function URL belongs. */
(function () {
  var ENABLED_FOR_EVERYONE = false;
  var RELAY_URL = "https://superb-voice-chat-2906-prod.twil.io/chat";

  var GATE_KEY = "sv_chat";
  var THREAD_KEY = "sv_chat_thread";
  var PHONE_DISPLAY = "(346) 215-1025";
  var PHONE_TEL = "+13462151025";
  var GREETING = "Hi, I'm the Superb Voice assistant. I can answer a few questions about the voice agent, the website chat agent, or custom tools, then help set up a time for a callback.";
  var MAX_CHARS = 500;
  var MAX_USER_TURNS = 20;

  var params = new URLSearchParams(window.location.search);
  if (params.get("chat") === "1") {
    try { localStorage.setItem(GATE_KEY, "1"); } catch (e) { /* private mode */ }
  } else if (params.get("chat") === "0") {
    try { localStorage.removeItem(GATE_KEY); } catch (e) { /* private mode */ }
  }

  var gatedOn = false;
  try { gatedOn = localStorage.getItem(GATE_KEY) === "1"; } catch (e) { gatedOn = false; }
  if (!ENABLED_FOR_EVERYONE && !gatedOn) return;

  var root = document.createElement("div");
  root.className = "sv-chat";
  root.innerHTML =
    '<button type="button" class="sv-chat-launcher" aria-expanded="false" aria-controls="sv-chat-panel" aria-label="Open chat">' +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' +
    '</button>' +
    '<section class="sv-chat-panel" id="sv-chat-panel" role="dialog" aria-modal="true" aria-labelledby="sv-chat-title" aria-hidden="true" hidden>' +
      '<header class="sv-chat-head">' +
        '<div>' +
          '<h2 id="sv-chat-title">Superb Voice</h2>' +
          '<p class="sv-chat-ai">AI assistant</p>' +
        '</div>' +
        '<button type="button" class="sv-chat-close" aria-label="Close chat">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
        '</button>' +
      '</header>' +
      '<div class="sv-chat-log" role="log" aria-live="polite" aria-relevant="additions" tabindex="0"></div>' +
      '<p class="sv-chat-fallback" hidden>Can\'t reach the assistant right now. Call <a href="tel:+13462151025">(346) 215-1025</a>.</p>' +
      '<form class="sv-chat-form">' +
        '<label class="sv-chat-hp" aria-hidden="true">Company website<input type="text" name="company_website" tabindex="-1" autocomplete="off"></label>' +
        '<label class="sr-only" for="sv-chat-input">Message</label>' +
        '<textarea id="sv-chat-input" maxlength="500" rows="1" placeholder="Ask a question"></textarea>' +
        '<button type="submit" class="sv-chat-send">Send</button>' +
      '</form>' +
    '</section>';
  document.body.appendChild(root);

  var launcher = root.querySelector(".sv-chat-launcher");
  var panel = root.querySelector(".sv-chat-panel");
  var closeBtn = root.querySelector(".sv-chat-close");
  var log = root.querySelector(".sv-chat-log");
  var form = root.querySelector(".sv-chat-form");
  var input = root.querySelector("#sv-chat-input");
  var honeypot = root.querySelector('input[name="company_website"]');
  var fallback = root.querySelector(".sv-chat-fallback");
  var sendBtn = root.querySelector(".sv-chat-send");
  var lastFocus = launcher;
  var busy = false;

  function loadThread() {
    try {
      var saved = JSON.parse(sessionStorage.getItem(THREAD_KEY) || "null");
      if (saved && Array.isArray(saved.messages) && saved.messages.length) return saved;
    } catch (e) { /* start fresh */ }
    return {
      conversationId: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()),
      openedAt: Date.now(),
      leadSent: false,
      messages: [{ role: "assistant", content: GREETING }]
    };
  }

  var thread = loadThread();

  function saveThread() {
    try { sessionStorage.setItem(THREAD_KEY, JSON.stringify(thread)); } catch (e) { /* ignore */ }
  }
  saveThread();

  function userTurns() {
    return thread.messages.filter(function (m) { return m.role === "user"; }).length;
  }

  function addBubble(role, text, isCall) {
    var item = document.createElement("div");
    item.className = "sv-chat-msg sv-chat-" + (role === "user" ? "user" : "bot");
    var who = document.createElement("span");
    who.className = "sv-chat-who";
    who.textContent = role === "user" ? "You" : "Assistant";
    var body = document.createElement("p");
    body.textContent = text;
    item.appendChild(who);
    item.appendChild(body);
    if (isCall) {
      var call = document.createElement("p");
      var link = document.createElement("a");
      link.href = "tel:" + PHONE_TEL;
      link.textContent = "Call " + PHONE_DISPLAY;
      call.appendChild(link);
      item.appendChild(call);
    }
    log.appendChild(item);
    log.scrollTop = log.scrollHeight;
  }

  thread.messages.forEach(function (m) { addBubble(m.role, m.content, false); });

  function showFallback() {
    fallback.hidden = false;
  }

  function setOpen(open) {
    panel.hidden = !open;
    panel.setAttribute("aria-hidden", open ? "false" : "true");
    launcher.setAttribute("aria-expanded", open ? "true" : "false");
    launcher.setAttribute("aria-label", open ? "Close chat" : "Open chat");
    if (open) {
      lastFocus = document.activeElement || launcher;
      input.focus();
    } else if (lastFocus && lastFocus.focus) {
      lastFocus.focus();
    }
  }

  function focusable() {
    return Array.prototype.slice.call(panel.querySelectorAll("button, textarea, a[href]")).filter(function (el) {
      return !el.disabled && el.tabIndex !== -1 && el.offsetParent !== null;
    });
  }

  launcher.addEventListener("click", function () { setOpen(panel.hidden); });
  closeBtn.addEventListener("click", function () { setOpen(false); });

  document.addEventListener("keydown", function (e) {
    if (panel.hidden) return;
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key !== "Tab") return;
    var items = focusable();
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true }));
    }
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) return;
    var text = input.value.trim();
    if (!text) return;
    if (text.length > MAX_CHARS) {
      addBubble("assistant", "Please keep that under " + MAX_CHARS + " characters.");
      return;
    }
    if (userTurns() >= MAX_USER_TURNS) {
      addBubble("assistant", "I've shared what I can here. Call " + PHONE_DISPLAY + " and the team can set up a time to talk.", true);
      input.value = "";
      return;
    }
    thread.messages.push({ role: "user", content: text });
    saveThread();
    addBubble("user", text, false);
    input.value = "";
    busy = true;
    sendBtn.disabled = true;

    var payload = {
      messages: thread.messages.map(function (m) { return { role: m.role, content: m.content }; }),
      conversationId: thread.conversationId,
      leadSent: !!thread.leadSent,
      openedAt: thread.openedAt,
      company_website: honeypot.value || ""
    };

    // Omit credentials. Twilio's preflight sends Access-Control-Allow-Origin: *
    // together with allow-credentials, and a credentialed request cannot use *.
    fetch(RELAY_URL, {
      method: "POST",
      credentials: "omit",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().then(function (data) { return { ok: res.ok, data: data }; }).catch(function () {
        return { ok: false, data: {} };
      });
    }).then(function (result) {
      if (!result.ok || !result.data || typeof result.data.reply !== "string") {
        showFallback();
        addBubble("assistant", "Sorry, I can't reach the assistant right now. Call " + PHONE_DISPLAY + " and we can set up a time for a callback.", true);
        return;
      }
      thread.messages.push({ role: "assistant", content: result.data.reply });
      if (result.data.leadCaptured) thread.leadSent = true;
      saveThread();
      addBubble("assistant", result.data.reply, !!result.data.showCall);
      if (result.data.showCall) showFallback();
    }).catch(function () {
      showFallback();
      addBubble("assistant", "Sorry, I can't reach the assistant right now. Call " + PHONE_DISPLAY + " and we can set up a time for a callback.", true);
    }).then(function () {
      busy = false;
      sendBtn.disabled = false;
      input.focus();
    });
  });
})();
