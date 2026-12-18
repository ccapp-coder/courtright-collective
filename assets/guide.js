/* Courtright Collective visitor guide.
   Three questions, one honest recommendation, then a booked call.

   Loaded on every page alongside funnel.js. No dependencies, no third-party
   SDKs, nothing loaded from a CDN.

   The finish line is a booked 15-minute call with Dillon, except where a
   self-serve product genuinely fits better (Paged for a first simple site,
   Tealden for social).

   The lead POST goes to the courtright-leads Worker, same as every other
   form on this site. That Worker holds BELNODA_LEADS_KEY_CC and forwards to
   belnoda.com. The key never reaches the browser. See worker/README.md. */
(function () {
  "use strict";

  var ENDPOINT = "https://leads.courtrightco.com/api/lead";
  var EVENTS = "https://leads.courtrightco.com/api/event";
  var BOOK_URL = "/book";
  var SEEN_KEY = "cc_guide_seen";       /* timestamp, 30 day cooldown */
  var DONE_KEY = "cc_guide_done";       /* they finished or submitted */
  var SUPPRESS = "cc_guide_active";     /* funnel.js checks this */
  var COOLDOWN_DAYS = 30;
  var SHOW_AFTER_MS = 30000;
  var SHOW_AFTER_SCROLL = 2 / 3;

  /* ---------- Questions ---------- */

  var QUESTIONS = [
    {
      key: "need",
      label: "What are you after?",
      options: [
        { v: "website",    t: "A website" },
        { v: "seo",        t: "Getting found on Google" },
        { v: "app",        t: "An app" },
        { v: "automation", t: "Automating a process" },
        { v: "social",     t: "Help with social media" },
        { v: "not-sure",   t: "Not sure yet" }
      ]
    },
    {
      key: "stage",
      label: "Where is your business now?",
      options: [
        { v: "starting", t: "Just starting" },
        { v: "running",  t: "Up and running" },
        { v: "growing",  t: "Growing and stretched" }
      ]
    },
    {
      key: "timing",
      label: "When do you want it?",
      options: [
        { v: "this-month",   t: "This month" },
        { v: "few-months",   t: "Next few months" },
        { v: "just-looking", t: "Just looking" }
      ]
    }
  ];

  /* ---------- The recommendation ----------
     One line, specific to what they picked. Written the way Dillon would say
     it out loud, which means naming the first thing he would actually look at
     rather than listing everything we sell. */

  var LINES = {
    website: {
      starting: "The first version of your site, small and honest, with one clear way for somebody to get in touch. Not the big one. The one that is live next month.",
      running:  "Whether your current site is costing you the people who already found it. Usually it is one slow page and a contact path nobody can find.",
      growing:  "The pages that carry the most weight, rebuilt first, so the site stops being the bottleneck while the rest of it catches up."
    },
    seo: {
      starting: "Your Google Business Profile and the handful of searches your actual customers type. That is almost all of local search when you are new.",
      running:  "Which searches you show up for today. Most businesses rank for their own name and nothing else, which means only people who already know you can find you.",
      growing:  "The gap between the searches you win and the ones your competitors win, then closing the three that are worth the most."
    },
    app: {
      starting: "What the smallest version of this app actually is. Most first ideas are three apps wearing a trench coat, and cutting it down is what gets it shipped.",
      running:  "Whether an app is the right shape for this at all, or whether it is a web tool your customers would use without installing anything.",
      growing:  "The thing your team is doing by hand that the app would take over, and what it costs you every month until it does."
    },
    automation: {
      starting: "The one task you already repeat every week. Automating a process you have not settled yet just locks in the wrong version of it.",
      running:  "Where your time actually goes. The winner is almost always quoting, scheduling, or chasing somebody for information.",
      growing:  "The handful of jobs that break when you get busy. Those are the ones worth automating first, because they are the ones costing you money right now."
    },
    social: {
      starting: "Getting a consistent few posts a week out the door without it eating your evenings. That is a system problem, not a creativity problem.",
      running:  "Posting consistently without it becoming another job. The content is rarely the hard part, the staying-on-top-of-it is.",
      growing:  "Keeping the feed alive while you are busy, which is exactly when most businesses go quiet and lose the momentum they built."
    },
    "not-sure": {
      starting: "Where your next ten customers are most likely to come from. Everything else is easier to decide once that one is answered.",
      running:  "Which part of this is actually slowing you down. Usually it is obvious within about ten minutes of talking it through.",
      growing:  "What is breaking first as you grow. That is the thing worth money, and it is rarely the thing people call about."
    }
  };

  /* Timing changes the closing nudge, not the recommendation. */
  var TIMING_NOTE = {
    "this-month":   "Since you want this moving this month, grab the soonest slot and I will come to the call with something specific.",
    "few-months":   "No rush on your end. A call now just means you start the next few months knowing what the plan is.",
    "just-looking": "No pitch and no follow-up sequence. Worst case you leave with a plan you can run yourself."
  };

  function recommend(a) {
    var byNeed = LINES[a.need] || LINES["not-sure"];
    return byNeed[a.stage] || byNeed.running;
  }

  /* ---------- Routing ----------
     Everything books the call except social, which belongs to Tealden.
     A first simple website gets Paged offered as the quick option and still
     gets offered the call. */

  function routeFor(a) {
    if (a.need === "social") return "social";
    if (a.need === "website" && a.stage === "starting") return "paged";
    return a.need;
  }

  var ROUTE_CTA = {
    social: {
      primary:   { label: "See Tealden", href: "https://tealden.com", external: true },
      secondary: { label: "Or book the free 15 minutes", href: BOOK_URL },
      note: "Social is its own thing, so we built a separate product for it. Tealden plans and posts for you. If you would rather just talk it through, the call is still open."
    },
    paged: {
      primary:   { label: "Look at Paged", href: "https://pagedlive.com", external: true },
      secondary: { label: "Or book the free 15 minutes", href: BOOK_URL },
      note: "For a first simple site, Paged is the fast way and you will have something live quickly. If it needs to do more than that, book the call and we will build it properly."
    },
    _default: {
      primary:   { label: "Book the free 15 minutes", href: BOOK_URL },
      secondary: null,
      note: "Fifteen minutes, no pitch deck, and a straight answer about whether we can help. If we are not the right fit I will say so and point you somewhere better."
    }
  };

  function ctaFor(route) {
    return ROUTE_CTA[route] || ROUTE_CTA._default;
  }

  /* ---------- Tracking ----------
     Fires to the leads Worker, and to GA4 or GTM if either is ever installed
     (the tags are placeholders on the site today, so this is forward wiring). */

  function track(name, data) {
    var payload = {
      event: "guide_" + name,
      page: location.pathname,
      ts: Date.now()
    };
    for (var k in data) { if (Object.prototype.hasOwnProperty.call(data, k)) payload[k] = data[k]; }

    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(EVENTS, new Blob([JSON.stringify(payload)], { type: "application/json" }));
      } else {
        fetch(EVENTS, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          keepalive: true
        }).catch(function () {});
      }
    } catch (e) {}

    try { if (typeof window.gtag === "function") window.gtag("event", payload.event, data || {}); } catch (e) {}
    try { if (window.dataLayer && window.dataLayer.push) window.dataLayer.push(payload); } catch (e) {}
  }

  /* ---------- Storage, guarded everywhere ----------
     Private windows and blocked site data both throw on access. The guide has
     to work either way, it just loses the cooldown. */

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  function withinCooldown() {
    var seen = get(SEEN_KEY);
    if (!seen) return false;
    var days = (Date.now() - parseInt(seen, 10)) / 86400000;
    return !(days >= COOLDOWN_DAYS);
  }

  /* ---------- Build ---------- */

  var el = null, answers = {}, step = 0, lastFocus = null, submitted = false;

  function h(tag, attrs, text) {
    var n = document.createElement(tag);
    for (var k in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
      if (k === "class") n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    if (text != null) n.textContent = text;
    return n;
  }

  function build() {
    if (el) return el;

    el = h("div", { id: "cc-guide", "aria-hidden": "true" });
    el.innerHTML =
      '<div class="ccg-backdrop" data-close></div>' +
      '<div class="ccg-panel" role="dialog" aria-modal="true" aria-labelledby="ccg-title" tabindex="-1">' +
        '<button class="ccg-x" type="button" aria-label="Close">&times;</button>' +
        '<p class="ccg-eyebrow">Courtright Collective</p>' +
        '<h2 id="ccg-title" class="ccg-title">Three quick questions</h2>' +
        '<p class="ccg-sub">Then I will tell you what I would look at first. Takes about twenty seconds.</p>' +
        '<div class="ccg-progress" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '<div class="ccg-body"></div>' +
      '</div>';

    el.querySelector(".ccg-x").addEventListener("click", function () { close("x"); });
    el.querySelector("[data-close]").addEventListener("click", function () { close("backdrop"); });

    document.addEventListener("keydown", onKey);
    el.querySelector(".ccg-panel").addEventListener("keydown", trapTab);

    styles();
    document.body.appendChild(el);
    return el;
  }

  function onKey(e) {
    if (e.key === "Escape" && el && el.classList.contains("open")) close("esc");
  }

  /* Focus stays inside the dialog while it is open. */
  function trapTab(e) {
    if (e.key !== "Tab") return;
    var f = el.querySelectorAll('button:not([disabled]), a[href], input, [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function progress() {
    var dots = el.querySelectorAll(".ccg-progress i");
    for (var i = 0; i < dots.length; i++) {
      dots[i].className = i < step ? "done" : (i === step ? "now" : "");
    }
  }

  /* ---------- Steps ---------- */

  function renderQuestion() {
    var q = QUESTIONS[step];
    var body = el.querySelector(".ccg-body");
    body.innerHTML = "";
    progress();

    var fs = h("fieldset", { class: "ccg-fs" });
    fs.appendChild(h("legend", { class: "ccg-q" }, q.label));

    q.options.forEach(function (o) {
      var b = h("button", { type: "button", class: "ccg-opt", "data-v": o.v }, o.t);
      b.addEventListener("click", function () {
        answers[q.key] = o.v;
        track("answer", { step: step + 1, question: q.key, answer: o.v });
        step++;
        if (step < QUESTIONS.length) renderQuestion();
        else renderResult();
      });
      fs.appendChild(b);
    });

    body.appendChild(fs);

    if (step > 0) {
      var back = h("button", { type: "button", class: "ccg-back" }, "Back");
      back.addEventListener("click", function () {
        step--;
        delete answers[QUESTIONS[step].key];
        renderQuestion();
      });
      body.appendChild(back);
    }

    var focusTarget = body.querySelector(".ccg-opt");
    if (focusTarget) focusTarget.focus();
  }

  function renderResult() {
    var route = routeFor(answers);
    var cta = ctaFor(route);
    var body = el.querySelector(".ccg-body");

    track("result", { route: route, need: answers.need, stage: answers.stage, timing: answers.timing });
    set(DONE_KEY, "1");

    body.innerHTML = "";
    progress();

    body.appendChild(h("p", { class: "ccg-rk" }, "Here's what I'd look at first for you"));
    body.appendChild(h("p", { class: "ccg-rl" }, recommend(answers)));
    body.appendChild(h("p", { class: "ccg-note" }, cta.note));
    body.appendChild(h("p", { class: "ccg-note ccg-timing" }, TIMING_NOTE[answers.timing] || ""));

    var acts = h("div", { class: "ccg-acts" });

    var a1 = h("a", { class: "ccg-cta", href: cta.primary.href }, cta.primary.label);
    if (cta.primary.external) { a1.target = "_blank"; a1.rel = "noopener"; }
    a1.addEventListener("click", function () {
      track("click", { route: route, target: cta.primary.href, position: "primary" });
      markBookingIntent(cta.primary.href, route);
    });
    acts.appendChild(a1);

    if (cta.secondary) {
      var a2 = h("a", { class: "ccg-cta ccg-cta-2", href: cta.secondary.href }, cta.secondary.label);
      a2.addEventListener("click", function () {
        track("click", { route: route, target: cta.secondary.href, position: "secondary" });
        markBookingIntent(cta.secondary.href, route);
      });
      acts.appendChild(a2);
    }
    body.appendChild(acts);

    /* Capture. The email is the only thing we insist on. The first name is
       optional, and it is there because without it a lead lands in Belnoda
       as "Unnamed contact" and Dillon has to open the record to find out
       who he is writing to. */
    var form = h("form", { class: "ccg-form", novalidate: "novalidate" });
    form.innerHTML =
      '<p class="ccg-lab" id="ccg-cap-lab">Want it in writing instead? Leave your email.</p>' +
      '<label class="ccg-sr" for="ccg-name">First name, optional</label>' +
      '<label class="ccg-sr" for="ccg-email">Your email</label>' +
      '<input id="ccg-name" class="ccg-name" type="text" name="name" autocomplete="given-name" ' +
             'maxlength="60" placeholder="First name (optional)">' +
      '<div class="ccg-row">' +
        '<input id="ccg-email" type="email" name="email" inputmode="email" autocomplete="email" ' +
               'placeholder="you@business.com" required>' +
        '<button type="submit">Send it</button>' +
      '</div>' +
      '<p class="ccg-fine">Dillon will follow up personally. Unsubscribe anytime.</p>' +
      '<p class="ccg-err" role="alert" hidden></p>';

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      submit(form, route);
    });
    body.appendChild(form);

    var hdr = el.querySelector(".ccg-title");
    hdr.textContent = "Here's my read";
    el.querySelector(".ccg-sub").textContent = "Based on what you just told me.";
    el.querySelector(".ccg-panel").focus();
  }

  /* If they are heading to the booking page, leave a note so book.html can
     report the conversion back with the right route attached. */
  function markBookingIntent(href, route) {
    if (href !== BOOK_URL) return;
    try {
      sessionStorage.setItem("cc_guide_booking", JSON.stringify({
        route: route, answers: answers, at: Date.now()
      }));
    } catch (e) {}
  }

  function submit(form, route) {
    var input = form.querySelector("input[type=email]");
    var nameInput = form.querySelector("#ccg-name");
    var btn = form.querySelector("button[type=submit]");
    var err = form.querySelector(".ccg-err");
    var email = (input.value || "").trim();
    /* Optional, so it is never a reason to refuse the form. */
    var name = nameInput ? (nameInput.value || "").trim().slice(0, 60) : "";

    err.hidden = true;
    if (!email || email.indexOf("@") < 1 || email.indexOf(".", email.indexOf("@")) < 0) {
      err.hidden = false;
      err.textContent = "That email does not look right. Mind checking it?";
      input.focus();
      return;
    }

    btn.disabled = true;
    var orig = btn.textContent;
    btn.textContent = "Sending...";

    var payload = {
      email: email,
      /* Same key the other forms on this site use, see assets/funnel.js. */
      name: name,
      source: "courtrightco guide",
      tags: ["cc-lead", route],
      answers: {
        need: answers.need,
        stage: answers.stage,
        timing: answers.timing
      },
      consent: {
        given: true,
        text: "Dillon will follow up personally. Unsubscribe anytime.",
        at: new Date().toISOString()
      },
      /* The Worker emails Dillon a one-line alert when this is true. */
      urgent: answers.timing === "this-month",
      page: location.pathname,
      referrer: document.referrer || ""
    };

    fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (r) {
      if (!r.ok) throw new Error("bad status");
      return r.json().catch(function () { return { ok: true }; });
    }).then(function (res) {
      if (res && res.ok === false) throw new Error("rejected");
      submitted = true;
      track("submit", { route: route, timing: answers.timing });
      var done = h("p", { class: "ccg-done" }, name
        ? "Got it, " + name + ". Dillon will be in touch personally, usually within a day."
        : "Got it. Dillon will be in touch personally, usually within a day.");
      form.replaceWith(done);
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = orig;
      err.hidden = false;
      err.textContent = "That did not go through. Email info@courtrightco.com and it reaches him directly.";
    });
  }

  /* ---------- Open and close ---------- */

  function open() {
    if (!el) build();
    lastFocus = document.activeElement;
    el.classList.add("open");
    el.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("ccg-lock");
    step = 0; answers = {};
    renderQuestion();
    set(SEEN_KEY, String(Date.now()));
    try { sessionStorage.setItem(SUPPRESS, "1"); } catch (e) {}
    track("opened", { trigger: openedBy });
  }

  function close(how) {
    if (!el) return;
    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("ccg-lock");
    track("closed", { how: how, step: step, completed: step >= QUESTIONS.length, submitted: submitted });
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  /* ---------- Triggers ---------- */

  var openedBy = "";

  var NO_AUTO = ["/book", "/thanks"];

  /* Decided once, at script evaluation time, before any timer anywhere is
     armed. funnel.js reads this to know whether to stand its help bot down
     for the whole visit. Deciding at trigger time was the original bug: both
     scripts armed their own timers, the bot's fired first, and the guard
     never got a chance to run. */
  function decideByVisit() {
    var here = location.pathname.replace(/\.html$/, "").replace(/\/$/, "");
    if (NO_AUTO.indexOf(here) >= 0) return { eligible: false, why: "page" };
    if (withinCooldown()) return { eligible: false, why: "cooldown" };
    if (get(DONE_KEY)) return { eligible: false, why: "already-done" };
    return { eligible: true, why: "ok" };
  }

  /* ?guide=1 or #guide opens it straight away on any device, cooldown or
     not. Once the guide has been seen, funnel.js stands its help bot up
     instead, and from the outside the two are easy to mistake for a phone
     and desktop behaving differently. This is how you check which one a
     device is actually getting. */
  function forced() {
    try {
      return /(^|[?&])guide=1(&|$)/.test(location.search) || location.hash === "#guide";
    } catch (e) { return false; }
  }

  function decideEligibility() {
    if (forced()) return { eligible: true, why: "forced" };
    return decideByVisit();
  }

  var ELIGIBLE = decideEligibility();
  window.__ccGuide = ELIGIBLE;

  function arm() {
    armManual();
    if (ELIGIBLE.why === "forced") { openedBy = "manual"; open(); return; }
    if (ELIGIBLE.eligible) armTriggers();
  }

  function armManual() {
    document.querySelectorAll("[data-open-guide]").forEach(function (t) {
      t.addEventListener("click", function (e) {
        e.preventDefault();
        openedBy = "manual";
        open();
      });
    });
  }

  function armTriggers() {

    var fired = false;
    var retry = 0;

    /* The signature moment on the home page owns the screen while it is
       playing. The guide stays eligible, so funnel.js still stands the help
       bot down, it just waits its turn rather than landing on top of it. */
    function sigBusy() {
      return document.documentElement.hasAttribute("data-sig-active");
    }

    function fire(why) {
      if (fired) return;
      if (withinCooldown()) return;
      if (sigBusy()) {
        if (!retry) {
          retry = setInterval(function () {
            if (fired || !sigBusy()) { clearInterval(retry); retry = 0; fire(why); }
          }, 400);
        }
        return;
      }
      if (retry) { clearInterval(retry); retry = 0; }
      fired = true;
      openedBy = why;
      cleanup();
      open();
    }

    var timer = setTimeout(function () { fire("timer"); }, SHOW_AFTER_MS);

    function onScroll() {
      var d = document.documentElement;
      var max = d.scrollHeight - d.clientHeight;
      if (max > 0 && d.scrollTop / max >= SHOW_AFTER_SCROLL) fire("scroll");
    }
    window.addEventListener("scroll", onScroll, { passive: true });

    function cleanup() {
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    }

  }

  /* ---------- Styles ---------- */

  function styles() {
    if (document.getElementById("ccg-css")) return;
    /* Sizes are px on purpose, not rem. The small print was 0.62rem, which
       renders at 9.92px, and rem leaves it at the mercy of any root
       font-size anywhere on the site. Phone-first: nothing below 14px here,
       and only the two uppercase labels shrink on wider screens. */
    var css =
      ".ccg-lock{overflow:hidden}" +
      "#cc-guide{position:fixed;inset:0;z-index:300;display:none;font-family:'Outfit',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif}" +
      "#cc-guide.open{display:block}" +
      "#cc-guide .ccg-backdrop{position:absolute;inset:0;background:rgba(14,21,32,.62);backdrop-filter:blur(2px)}" +
      "#cc-guide .ccg-panel{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:min(460px,100%);" +
        "max-height:92vh;overflow-y:auto;-webkit-overflow-scrolling:touch;background:#0E1520;color:#F4EBD9;" +
        "border:1px solid rgba(217,160,48,.35);border-bottom:none;border-radius:16px 16px 0 0;" +
        "padding:26px 24px calc(26px + env(safe-area-inset-bottom,0px));" +
        "box-shadow:0 -18px 60px rgba(14,21,32,.5);animation:ccgUp .32s cubic-bezier(.2,.9,.3,1.1)}" +
      "@media(min-width:640px){#cc-guide .ccg-panel{bottom:auto;top:50%;transform:translate(-50%,-50%);" +
        "border-radius:16px;border-bottom:1px solid rgba(217,160,48,.35);animation:ccgIn .32s ease}}" +
      "@keyframes ccgUp{from{opacity:0;transform:translateX(-50%) translateY(24px)}to{opacity:1}}" +
      "@keyframes ccgIn{from{opacity:0;transform:translate(-50%,-46%)}to{opacity:1;transform:translate(-50%,-50%)}}" +
      "#cc-guide .ccg-x{position:absolute;top:9px;right:13px;width:40px;height:40px;background:none;border:none;" +
        "color:#F4EBD9;font-size:28px;line-height:1;cursor:pointer;opacity:.6;border-radius:8px}" +
      "#cc-guide .ccg-x:hover{opacity:1}" +
      "#cc-guide .ccg-eyebrow{margin:0;font-size:14px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#D9A030}" +
      "#cc-guide .ccg-title{margin:6px 0 5px;font-family:'Cormorant Garamond',Georgia,serif;font-size:30px;font-weight:600;line-height:1.1;color:#fff}" +
      "#cc-guide .ccg-sub{margin:0 0 16px;font-size:15px;line-height:1.5;color:rgba(244,235,217,.7)}" +
      "#cc-guide .ccg-progress{display:flex;gap:5px;margin-bottom:18px}" +
      "#cc-guide .ccg-progress i{height:3px;flex:1;border-radius:99px;background:rgba(244,235,217,.16)}" +
      "#cc-guide .ccg-progress i.now{background:#D9A030}" +
      "#cc-guide .ccg-progress i.done{background:#C45C28}" +
      "#cc-guide .ccg-fs{border:none;margin:0;padding:0}" +
      "#cc-guide .ccg-q{padding:0;margin:0 0 12px;font-size:17px;font-weight:600;line-height:1.3;color:#fff}" +
      "#cc-guide .ccg-opt{display:block;width:100%;text-align:left;margin:7px 0;padding:13px 15px;" +
        "border:1px solid rgba(244,235,217,.22);border-radius:9px;background:rgba(244,235,217,.04);color:#F4EBD9;" +
        "font-family:inherit;font-size:16px;line-height:1.35;cursor:pointer;transition:border-color .18s,background .18s}" +
      "#cc-guide .ccg-opt:hover{border-color:#D9A030;background:rgba(217,160,48,.12)}" +
      "#cc-guide .ccg-back{margin-top:12px;background:none;border:none;color:rgba(244,235,217,.6);" +
        "font-family:inherit;font-size:14px;cursor:pointer;padding:6px 2px;text-decoration:underline}" +
      "#cc-guide .ccg-back:hover{color:#F4EBD9}" +
      "#cc-guide .ccg-rk{margin:0 0 7px;font-size:14px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#D9A030}" +
      "#cc-guide .ccg-rl{margin:0 0 14px;font-size:17px;line-height:1.5;color:#fff}" +
      "#cc-guide .ccg-note{margin:0 0 13px;font-size:15px;line-height:1.5;color:rgba(244,235,217,.72)}" +
      "#cc-guide .ccg-timing{color:rgba(244,235,217,.6)}" +
      "#cc-guide .ccg-acts{display:flex;flex-direction:column;gap:8px;margin:3px 0 18px}" +
      "#cc-guide .ccg-cta{display:block;text-align:center;padding:14px 18px;border-radius:9px;" +
        "background:linear-gradient(90deg,#C45C28,#D9A030);color:#fff;font-weight:700;text-decoration:none;font-size:16px}" +
      "#cc-guide .ccg-cta:hover{filter:brightness(1.07)}" +
      "#cc-guide .ccg-cta-2{background:none;border:1px solid rgba(244,235,217,.3);color:#F4EBD9;font-weight:600}" +
      "#cc-guide .ccg-cta-2:hover{border-color:#D9A030;filter:none}" +
      "#cc-guide .ccg-form{border-top:1px solid rgba(244,235,217,.14);padding-top:15px}" +
      "#cc-guide .ccg-lab{display:block;font-size:15px;line-height:1.45;color:rgba(244,235,217,.72);margin-bottom:8px}" +
      "#cc-guide .ccg-row{display:flex;gap:7px}" +
      "#cc-guide input[type=email],#cc-guide input[type=text]{flex:1;min-width:0;padding:11px 12px;" +
        "border-radius:8px;border:1px solid rgba(244,235,217,.25);background:rgba(244,235,217,.06);" +
        "color:#F4EBD9;font-family:inherit;font-size:16px}" +
      "#cc-guide input::placeholder{color:rgba(244,235,217,.45)}" +
      "#cc-guide input[type=email]:focus,#cc-guide input[type=text]:focus{outline:none;border-color:#D9A030}" +
      "#cc-guide .ccg-name{width:100%;margin-bottom:7px}" +
      /* The instruction above the fields is visible; each field still needs
         its own label for a screen reader, and those are not. */
      "#cc-guide .ccg-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;" +
        "clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0}" +
      "#cc-guide .ccg-row button{padding:11px 16px;border:none;border-radius:8px;background:#C45C28;color:#fff;" +
        "font-family:inherit;font-weight:700;font-size:15px;cursor:pointer;white-space:nowrap}" +
      "#cc-guide .ccg-row button:disabled{opacity:.6;cursor:default}" +
      "#cc-guide .ccg-fine{margin:9px 0 0;font-size:14px;line-height:1.45;color:rgba(244,235,217,.58)}" +
      "#cc-guide .ccg-err{margin:9px 0 0;font-size:14px;line-height:1.45;color:#F0B840}" +
      "#cc-guide .ccg-done{margin:0;font-size:15px;color:#D9A030;line-height:1.5}" +
      "#cc-guide :focus-visible{outline:2px solid #F0B840;outline-offset:2px}" +
      /* Only on a real screen, and only the two uppercase micro-labels. */
      "@media(min-width:640px){#cc-guide .ccg-eyebrow{font-size:11px;letter-spacing:.22em}" +
        "#cc-guide .ccg-rk{font-size:11px;letter-spacing:.2em}" +
        "#cc-guide .ccg-fine{font-size:12px}}" +
      "@media(prefers-reduced-motion:reduce){#cc-guide .ccg-panel{animation:none}" +
        "#cc-guide .ccg-backdrop{backdrop-filter:none}#cc-guide *{transition:none!important}}";
    var s = document.createElement("style");
    s.id = "ccg-css";
    s.textContent = css;
    document.head.appendChild(s);
  }

  /* ---------- Booking conversion ----------
     On /book, if they arrived from the guide, report the conversion once the
     booking actually completes. Cal.com posts a message on success. If that
     message never arrives (plain iframe embeds are inconsistent about it),
     nothing is reported, which is the right failure: a maybe-booking is worse
     than no data. See worker/README.md for the Cal webhook alternative. */

  function watchBooking() {
    if (location.pathname.replace(/\/$/, "") !== "/book") return;
    var raw;
    try { raw = sessionStorage.getItem("cc_guide_booking"); } catch (e) { return; }
    if (!raw) return;

    var intent;
    try { intent = JSON.parse(raw); } catch (e) { return; }
    if (!intent || Date.now() - intent.at > 3600000) return;

    window.addEventListener("message", function (e) {
      if (!/(^|\.)cal\.com$/.test(new URL(e.origin).hostname)) return;
      var d = e.data;
      var name = d && (d.type || d.action || (d.data && d.data.type));
      if (!name || String(name).toLowerCase().indexOf("booking") < 0) return;
      if (String(name).toLowerCase().indexOf("success") < 0 &&
          String(name).toLowerCase().indexOf("complete") < 0) return;

      try { sessionStorage.removeItem("cc_guide_booking"); } catch (err) {}
      track("booked", { route: intent.route });
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          converted: true,
          source: "courtrightco guide",
          tags: ["cc-lead", intent.route, "booked"],
          answers: intent.answers,
          page: location.pathname
        })
      }).catch(function () {});
    });
  }

  /* ---------- Boot ---------- */

  function init() {
    watchBooking();
    arm();
  }

  if (document.readyState === "complete") { init(); }
  else { document.addEventListener("DOMContentLoaded", init, { once: true }); }
})();
