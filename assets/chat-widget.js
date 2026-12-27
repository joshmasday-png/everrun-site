// =====================================================================
// EVERRUN LIVE DEMO CHAT WIDGET
// Self-contained: builds its own DOM (styles in assets/chat-widget.css).
// User and bot text is only ever inserted with textContent, never innerHTML.
// =====================================================================
(function () {
  'use strict';

  var ENDPOINT = 'https://unflurried-fleshlily-joanne.ngrok-free.dev/webhook/agent-webchat';
  var WA_URL = 'https://wa.me/14157386102?text=join%20card%20tulip';
  var SESSION_KEY = 'everrun_chat_session';
  var HISTORY_KEY = 'everrun_chat_history';
  var MAX_HISTORY = 50;
  var MAX_LEN = 500;
  var TIMEOUT_MS = 90000;
  var BUBBLE_GAP_MS = 800;
  var WAIT_NOTE = 'Checking the listings, writing a reply, then double-checking it before sending. Usually 10\u201330 seconds.';
  var WHY_WAIT = "Like a careful agent, it reads the whole chat, looks up the listing details, and a second AI checks every reply for wrong prices or made-up facts before it's sent. Fast enough for buyers, and it never guesses.";

  var GREETING = "Hi! I'm a demo property agent with fictional Singapore and Dubai listings. Ask me anything, like prices, fees or booking a viewing.";
  // Suggestion chips per market. Each one is about a listing in that market's tab.
  var SUGGESTIONS = {
    sg: [
      "I'm a first-time HDB buyer, what's the Sengkang 4-room like?",
      'Which condos do you have under S$1.5M?',
      'What fees do I pay on top of the price in Singapore?',
      'Can I book a viewing this weekend?'
    ],
    dubai: [
      'What can I buy in Dubai with AED 1.1M for rental income?',
      'Which properties qualify for a Dubai Golden Visa?',
      'What fees do I pay on top of the price in Dubai?',
      'Can I book a viewing this weekend?'
    ]
  };

  // The widget follows the market the page is showing (<html data-market>, set from
  // ?market=, else the visitor's saved choice, and by the Singapore | Dubai switch).
  // Anything other than Dubai, including the neutral default, means Singapore.
  function pageMarket() {
    return document.documentElement.getAttribute('data-market') === 'dubai' ? 'dubai' : 'sg';
  }

  // Fictional demo listings (the same ones the demo agent knows about).
  var MARKETS = [
    { key: 'sg', label: '\uD83C\uDDF8\uD83C\uDDEC Singapore' },
    { key: 'dubai', label: '\uD83C\uDDE6\uD83C\uDDEA Dubai' }
  ];
  var LISTINGS = {
    sg: [
      { name: 'Sengkang 4-room HDB', deal: 'sale', detail: 'Anchorvale, high floor, renovated', price: 'S$598,000' },
      { name: 'The Aurelle @ Bishan 2-bed condo', deal: 'sale', detail: '721 sqft', price: 'S$1,480,000' },
      { name: 'Linden Park Residences 3-bed freehold condo', deal: 'sale', detail: 'Holland Road', price: 'S$3,180,000' },
      { name: 'Serangoon Gardens intermediate terrace', deal: 'sale', detail: '2.5-storey, 5 bed', price: 'S$4,680,000' },
      { name: 'Seabright Lofts 1-bed condo', deal: 'rent', detail: 'Tanjong Pagar, furnished', price: 'S$4,300/month' },
      { name: 'Punggol 3-room HDB whole unit', deal: 'rent', detail: 'Punggol Waterway', price: 'S$3,200/month' }
    ],
    dubai: [
      { name: 'Marina Crest Tower 1-bed', deal: 'sale', detail: 'Dubai Marina, marina view', price: 'AED 1,650,000' },
      { name: 'Verdana Gardens 1-bed off-plan', deal: 'sale', detail: 'JVC, handover Q4 2027', price: 'AED 1,100,000' },
      { name: 'Boulevard Heights 2-bed', deal: 'sale', detail: 'Downtown, Burj Khalifa view', price: 'AED 3,100,000' },
      { name: 'Sidra Grove 4-bed villa', deal: 'sale', detail: 'Dubai Hills, private garden', price: 'AED 8,200,000' },
      { name: 'Canal View Residences 1-bed', deal: 'rent', detail: 'Business Bay', price: 'AED 95,000/year' },
      { name: 'Palm Terrace studio', deal: 'rent', detail: 'JVC, furnished', price: 'AED 55,000/year' }
    ]
  };

  // ---- Storage: localStorage when it works, in-memory otherwise ----
  var mem = {};
  var store = {
    get: function (k) {
      try {
        var v = localStorage.getItem(k);
        if (v !== null) return v;
      } catch (e) {}
      return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null;
    },
    set: function (k, v) {
      mem[k] = v;
      try { localStorage.setItem(k, v); } catch (e) {}
    },
    remove: function (k) {
      delete mem[k];
      try { localStorage.removeItem(k); } catch (e) {}
    }
  };

  // ---- Session id: 24 chars of [A-Za-z0-9] ----
  var ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  function newSessionId() {
    var out = '';
    var c = window.crypto || window.msCrypto;
    while (out.length < 24) {
      var bytes;
      if (c && c.getRandomValues) {
        bytes = c.getRandomValues(new Uint8Array(32));
      } else {
        bytes = [];
        for (var j = 0; j < 32; j++) bytes.push(Math.floor(Math.random() * 256));
      }
      for (var i = 0; i < bytes.length && out.length < 24; i++) {
        // 248 = 62 * 4: drop higher bytes so every character is equally likely.
        if (bytes[i] < 248) out += ALPHABET[bytes[i] % 62];
      }
    }
    return out;
  }
  function getSession() {
    var id = store.get(SESSION_KEY);
    if (!id || !/^[A-Za-z0-9]{24}$/.test(id)) {
      id = newSessionId();
      store.set(SESSION_KEY, id);
    }
    return id;
  }

  // ---- History: [{ role: 'user' | 'agent' | 'error', text }] ----
  function loadHistory() {
    try {
      var arr = JSON.parse(store.get(HISTORY_KEY) || '[]');
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (m) {
        return m && (m.role === 'user' || m.role === 'agent' || m.role === 'error') && typeof m.text === 'string';
      }).slice(-MAX_HISTORY);
    } catch (e) { return []; }
  }
  function saveHistory() {
    try { store.set(HISTORY_KEY, JSON.stringify(messages.slice(-MAX_HISTORY))); } catch (e) {}
  }

  // ---- DOM helpers ----
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function icon(paths, size) {
    var s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', size || 20);
    s.setAttribute('height', size || 20);
    s.setAttribute('fill', 'none');
    s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.8');
    s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    paths.forEach(function (d) {
      var p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      s.appendChild(p);
    });
    return s;
  }
  var ICON_CHAT = ['M21 12a8.5 8.5 0 0 1-12.4 7.6L3 21l1.5-5.2A8.5 8.5 0 1 1 21 12z'];
  var ICON_CLOSE = ['M6 6l12 12', 'M18 6L6 18'];
  var ICON_SEND = ['M5 12h14', 'M13 6l6 6-6 6'];

  // ---- Build the widget ----
  var root = el('div', 'ew-root');

  var launch = el('button', 'ew-launch');
  launch.type = 'button';
  launch.setAttribute('aria-haspopup', 'dialog');
  launch.setAttribute('aria-expanded', 'false');
  launch.setAttribute('aria-controls', 'ew-panel');
  launch.appendChild(icon(ICON_CHAT, 20));
  launch.appendChild(el('span', null, 'Try the AI agent'));

  var panel = el('div', 'ew-panel');
  panel.id = 'ew-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-labelledby', 'ew-title');

  var head = el('div', 'ew-head');
  var av = el('span', 'ew-av', 'E');
  av.setAttribute('aria-hidden', 'true');
  var titles = el('div', 'ew-titles');
  var title = el('b', null, 'Everrun demo agent');
  title.id = 'ew-title';
  titles.appendChild(title);
  titles.appendChild(el('small', null, 'Live demo \u00B7 fictional listings'));
  var newBtn = el('button', 'ew-new', 'New chat');
  newBtn.type = 'button';
  var closeBtn = el('button', 'ew-close');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Close chat');
  closeBtn.appendChild(icon(ICON_CLOSE, 18));
  head.appendChild(av);
  head.appendChild(titles);
  head.appendChild(newBtn);
  head.appendChild(closeBtn);

  var log = el('div', 'ew-log');
  log.setAttribute('role', 'log');
  log.setAttribute('aria-live', 'polite');

  var form = el('form', 'ew-form');
  var input = el('textarea', 'ew-input');
  input.rows = 1;
  input.maxLength = MAX_LEN;
  input.placeholder = 'Type your message\u2026';
  input.setAttribute('aria-label', 'Message');
  var sendBtn = el('button', 'ew-send');
  sendBtn.type = 'submit';
  sendBtn.setAttribute('aria-label', 'Send');
  sendBtn.appendChild(icon(ICON_SEND, 18));
  form.appendChild(input);
  form.appendChild(sendBtn);

  // "Why the wait?" link under the chat box, with the explanation it opens.
  var why = el('div', 'ew-why');
  var whyBtn = el('button', 'ew-why-btn', 'Why the wait?');
  whyBtn.type = 'button';
  whyBtn.setAttribute('aria-expanded', 'false');
  whyBtn.setAttribute('aria-controls', 'ew-why-text');
  var whyText = el('p', 'ew-why-text', WHY_WAIT);
  whyText.id = 'ew-why-text';
  whyText.hidden = true;
  whyBtn.addEventListener('click', function () {
    whyText.hidden = !whyText.hidden;
    whyBtn.setAttribute('aria-expanded', String(!whyText.hidden));
  });
  why.appendChild(whyBtn);
  why.appendChild(whyText);

  var foot = el('p', 'ew-foot', 'Demo only. Listings are fictional. Chats are deleted after 24 hours.');

  panel.appendChild(head);
  panel.appendChild(log);
  panel.appendChild(form);
  panel.appendChild(why);
  panel.appendChild(foot);
  root.appendChild(launch);
  root.appendChild(panel);

  // ---- State ----
  var messages = loadHistory();
  var busy = false;
  var gen = 0;            // bumped by "New chat" so late replies to an old chat are dropped
  var controller = null;
  var typingNode = null;
  var chipsNode = null;
  var listings = null;    // { wrap, toggle, body } of the "See demo listings" block
  var isOpen = false;

  // ---- Rendering ----
  function bubbleFor(m) {
    if (m.role === 'error') {
      var b = el('div', 'ew-msg ew-agent ew-error');
      b.appendChild(document.createTextNode('The demo is offline right now. Try again later, or '));
      var a = el('a', null, 'message us on WhatsApp');
      a.href = WA_URL;
      a.target = '_blank';
      a.rel = 'noopener';
      b.appendChild(a);
      b.appendChild(document.createTextNode('.'));
      return b;
    }
    return el('div', 'ew-msg ' + (m.role === 'user' ? 'ew-user' : 'ew-agent'), m.text);
  }

  function buildChips() {
    var wrap = el('div', 'ew-chips');
    SUGGESTIONS[pageMarket()].forEach(function (s) {
      var c = el('button', 'ew-chip', s);
      c.type = 'button';
      c.disabled = busy;
      c.addEventListener('click', function () { send(s); });
      wrap.appendChild(c);
    });
    return wrap;
  }

  function listingCard(l) {
    var li = el('li', 'ew-card');
    var main = el('div', 'ew-card-main');
    main.appendChild(el('b', 'ew-card-name', l.name));
    var detail = el('span', 'ew-card-detail');
    detail.appendChild(el('span', 'ew-card-deal', l.deal === 'rent' ? 'For rent' : 'For sale'));
    detail.appendChild(document.createTextNode(l.detail));
    main.appendChild(detail);
    main.appendChild(el('span', 'ew-card-price', l.price));
    var ask = el('button', 'ew-ask', 'Ask about this');
    ask.type = 'button';
    ask.disabled = busy;
    ask.setAttribute('aria-label', 'Ask about the ' + l.name);
    ask.addEventListener('click', function () {
      send('Tell me about the ' + l.name + '. Is it still available?');
    });
    li.appendChild(main);
    li.appendChild(ask);
    return li;
  }

  function buildListings() {
    var wrap = el('div', 'ew-listings');

    var toggle = el('button', 'ew-list-toggle');
    toggle.type = 'button';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'ew-list-body');
    toggle.appendChild(el('span', null, '\uD83C\uDFE0 See demo listings'));
    var caret = el('span', 'ew-caret');
    caret.setAttribute('aria-hidden', 'true');
    toggle.appendChild(caret);

    var body = el('div', 'ew-list-body');
    body.id = 'ew-list-body';
    body.hidden = true;

    var tabs = el('div', 'ew-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Market');
    var list = el('ul', 'ew-list');
    list.id = 'ew-list-panel';
    list.setAttribute('role', 'tabpanel');

    var current = pageMarket();
    var tabBtns = {};
    function showTab(key) {
      current = key;
      MARKETS.forEach(function (m) { tabBtns[m.key].setAttribute('aria-selected', String(m.key === key)); });
      list.setAttribute('aria-labelledby', 'ew-tab-' + key);
      list.textContent = '';
      LISTINGS[key].forEach(function (l) { list.appendChild(listingCard(l)); });
      list.scrollTop = 0;
    }
    MARKETS.forEach(function (m) {
      var b = el('button', 'ew-tab', m.label);
      b.type = 'button';
      b.id = 'ew-tab-' + m.key;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', 'ew-list-panel');
      b.addEventListener('click', function () { showTab(m.key); });
      tabBtns[m.key] = b;
      tabs.appendChild(b);
    });
    showTab(current);

    body.appendChild(tabs);
    body.appendChild(list);
    body.appendChild(el('p', 'ew-list-note', 'Fictional demo listings. Ask anything: prices, fees, area, or book a viewing.'));

    toggle.addEventListener('click', function () {
      setListingsOpen(body.hidden);
      if (!body.hidden) {
        // Bring the opened list into view inside the chat (not the page).
        var bottom = wrap.offsetTop + wrap.offsetHeight - log.clientHeight + 8;
        if (bottom > log.scrollTop) log.scrollTop = Math.min(bottom, wrap.offsetTop);
      }
    });

    wrap.appendChild(toggle);
    wrap.appendChild(body);
    return { wrap: wrap, toggle: toggle, body: body, showTab: showTab };
  }

  // When the visitor flips the site's Singapore | Dubai switch, switch the chips and listings too.
  function syncMarket() {
    var m = pageMarket();
    if (listings) listings.showTab(m);
    if (chipsNode) {
      var fresh = buildChips();
      chipsNode.replaceWith(fresh);
      chipsNode = fresh;
    }
  }
  if (window.MutationObserver) {
    new MutationObserver(syncMarket).observe(document.documentElement, { attributes: true, attributeFilter: ['data-market'] });
  }

  function setListingsOpen(openIt) {
    if (!listings) return;
    listings.body.hidden = !openIt;
    listings.toggle.setAttribute('aria-expanded', String(openIt));
  }

  function render() {
    log.textContent = '';
    typingNode = null;
    log.appendChild(el('div', 'ew-msg ew-agent', GREETING)); // local only, never sent
    chipsNode = null;
    if (!messages.length) {
      chipsNode = buildChips();
      log.appendChild(chipsNode);
    }
    listings = buildListings();
    log.appendChild(listings.wrap);
    messages.forEach(function (m) { log.appendChild(bubbleFor(m)); });
    scrollDown();
  }

  function scrollDown() { log.scrollTop = log.scrollHeight; }

  function addMessage(role, text) {
    var m = { role: role, text: text };
    messages.push(m);
    if (messages.length > MAX_HISTORY) messages = messages.slice(-MAX_HISTORY);
    saveHistory();
    if (chipsNode) { chipsNode.remove(); chipsNode = null; }
    var node = bubbleFor(m);
    if (typingNode) log.insertBefore(node, typingNode); else log.appendChild(node);
    scrollDown();
  }

  // withNote: true while waiting for the server (not in the short gaps between bubbles).
  function showTyping(withNote) {
    if (typingNode) return;
    typingNode = el('div', 'ew-msg ew-agent ew-typing');
    typingNode.setAttribute('role', 'status');
    typingNode.setAttribute('aria-label', 'The agent is typing');
    var dots = el('span', 'ew-dots');
    dots.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 3; i++) dots.appendChild(el('span'));
    typingNode.appendChild(dots);
    if (withNote) typingNode.appendChild(el('small', 'ew-slow', WAIT_NOTE));
    log.appendChild(typingNode);
    scrollDown();
  }

  function hideTyping() {
    if (typingNode) { typingNode.remove(); typingNode = null; }
  }

  function setBusy(b) {
    busy = b;
    input.disabled = b;
    sendBtn.disabled = b;
    log.querySelectorAll('.ew-chip, .ew-ask').forEach(function (c) { c.disabled = b; });
    if (!b && isOpen && canAutoFocus()) input.focus();
  }

  function canAutoFocus() {
    // Don't pop the on-screen keyboard on touch devices.
    return window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  }

  // ---- Sending ----
  function parseBubbles(body) {
    if (!body) return [];
    try {
      var data = JSON.parse(body);
      if (!data || !Array.isArray(data.bubbles)) return [];
      return data.bubbles.filter(function (s) { return typeof s === 'string' && s.trim(); });
    } catch (e) { return []; }
  }

  function showBubbles(bubbles, myGen) {
    return new Promise(function (resolve) {
      var i = 0;
      (function next() {
        if (myGen !== gen || i >= bubbles.length) return resolve();
        hideTyping();
        addMessage('agent', bubbles[i++]);
        if (i < bubbles.length) { showTyping(); setTimeout(next, BUBBLE_GAP_MS); }
        else resolve();
      })();
    });
  }

  function send(raw) {
    var text = String(raw == null ? '' : raw).trim().slice(0, MAX_LEN);
    if (!text || busy) return;
    input.value = '';
    autosize();
    setListingsOpen(false); // fold the listings away so the reply is in view
    addMessage('user', text);
    setBusy(true);
    showTyping(true);

    var myGen = gen;
    controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var ctrl = controller;
    var timer;
    var timeout = new Promise(function (_, reject) {
      timer = setTimeout(function () {
        if (ctrl) ctrl.abort();
        reject(new Error('timeout'));
      }, TIMEOUT_MS);
    });

    var request = fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'ngrok-skip-browser-warning': 'true' },
      body: JSON.stringify({ channel: 'web', session: getSession(), text: text }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    });

    Promise.race([request, timeout])
      .then(function (body) {
        clearTimeout(timer);
        if (myGen !== gen) return;
        return showBubbles(parseBubbles(body), myGen); // empty or no bubbles: show nothing
      }, function () {
        clearTimeout(timer);
        if (myGen !== gen) return;
        hideTyping();
        addMessage('error', '');
      })
      .then(function () {
        if (myGen !== gen) return;
        controller = null;
        hideTyping();
        setBusy(false);
      });
  }

  function newChat() {
    gen++;
    if (controller) { try { controller.abort(); } catch (e) {} controller = null; }
    hideTyping();
    messages = [];
    store.remove(HISTORY_KEY);
    store.set(SESSION_KEY, newSessionId());
    setBusy(false);
    render();
    if (canAutoFocus()) input.focus();
  }

  // ---- Open / close ----
  var mobileQuery = window.matchMedia ? window.matchMedia('(max-width: 600px)') : null;
  function isMobile() { return !!(mobileQuery && mobileQuery.matches); }

  function open() {
    if (isOpen) return;
    isOpen = true;
    getSession(); // created on first open
    panel.hidden = false;
    root.classList.add('is-open');
    launch.setAttribute('aria-expanded', 'true');
    syncMobile();
    scrollDown();
    if (canAutoFocus() && !input.disabled) input.focus(); else closeBtn.focus();
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    panel.hidden = true;
    root.classList.remove('is-open');
    launch.setAttribute('aria-expanded', 'false');
    syncMobile();
    launch.focus();
  }

  // Full-screen on mobile: lock the page behind it and fit the panel to the
  // visible area, so the on-screen keyboard doesn't cover the input.
  function syncMobile() {
    var full = isOpen && isMobile();
    document.documentElement.classList.toggle('ew-lock', full);
    var vv = window.visualViewport;
    if (full && vv) {
      panel.style.height = vv.height + 'px';
      panel.style.top = vv.offsetTop + 'px';
      scrollDown();
    } else {
      panel.style.height = '';
      panel.style.top = '';
    }
  }
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncMobile);
    window.visualViewport.addEventListener('scroll', syncMobile);
  }
  if (mobileQuery) {
    if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', syncMobile);
    else if (mobileQuery.addListener) mobileQuery.addListener(syncMobile);
  }

  // ---- Input ----
  function autosize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  }

  launch.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  newBtn.addEventListener('click', newChat);
  form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      send(input.value);
    }
  });
  panel.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  });

  render(); // restore the saved conversation on page load
  document.body.appendChild(root);
})();
