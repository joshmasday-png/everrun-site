// =====================================================================
// DUBAI FACTS
// Every Dubai fee, percentage and threshold shown on the site is filled
// in from this object (elements with data-fact="...").
// Fees and rules below were checked on 2026-12-23 (sources in comments).
// =====================================================================
const DUBAI_FACTS = {
  dldTransferFeePct: 4,          // Checked: DLD transfer fee, % of the purchase price (Property Finder)
  agencyFeeResalePct: 2,         // Checked: market convention, not a law; recorded in the RERA Form B agreement (Property Finder help)
  vatPct: 5,                     // Checked: VAT on the agency fee
  offPlanAgencyFee: 'usually paid by the developer, but it varies by project', // Checked: varies by project, so never state it as certain
  goldenVisaMinAED: 2000000,     // Checked: AED 2m+ property qualifies for the 10-year Golden Visa, including mortgaged or off-plan
  rentChequesTypical: '1 to 4',  // Checked: one cheque or several, commonly 2 to 4 (dubizzle)
  tenancyRegistration: 'Ejari',  // Checked: Dubai's tenancy registration system; every lease is registered

  // Example listings used in the Dubai sample chats. These are ILLUSTRATIVE,
  // not real listings (not fact-checked; they're labelled as examples on the page).
  examples: {
    marina: {                    // hero chat: ready 1-bed in Dubai Marina
      priceAED: 1650000,
      sizeSqft: 780,
      serviceChargePerSqftAED: 18
    },
    jvc: {                       // "One buyer" chat: off-plan 1-bed in JVC
      priceAED: 950000,
      sizeSqft: 720,
      handover: 'Q4 2027',
      bookingPct: 20,
      paymentPlan: '20% on booking, 40% during construction and 40% on handover'
    }
  }
};

(function () {
  // ---- Fill Dubai facts into the page ----
  const F = DUBAI_FACTS, M = F.examples.marina, J = F.examples.jvc;
  const num = n => Math.round(n).toLocaleString('en-US');
  const aedShort = n => n >= 1e6 ? 'AED ' + +(n / 1e6).toFixed(2) + 'm' : 'AED ' + +(n / 1e3).toFixed(0) + 'k';
  const FACT_TEXT = {
    dldFee: () => F.dldTransferFeePct + '%',
    agencyFeeResale: () => F.agencyFeeResalePct + '%',
    vat: () => F.vatPct + '%',
    offPlanAgencyFee: () => F.offPlanAgencyFee,
    goldenVisaMin: () => 'AED ' + num(F.goldenVisaMinAED / 1e6) + ' million',
    rentCheques: () => F.rentChequesTypical,
    tenancyRegistration: () => F.tenancyRegistration,
    marinaPrice: () => aedShort(M.priceAED),
    marinaSize: () => num(M.sizeSqft),
    marinaServiceCharge: () => 'AED ' + num(Math.round(M.sizeSqft * M.serviceChargePerSqftAED / 500) * 500),
    marinaServiceChargePerSqft: () => 'AED ' + M.serviceChargePerSqftAED,
    jvcPrice: () => aedShort(J.priceAED),
    jvcSize: () => num(J.sizeSqft),
    jvcHandover: () => J.handover,
    jvcPaymentPlan: () => J.paymentPlan,
    jvcBookingPct: () => J.bookingPct + '%',
    jvcBookingAmount: () => 'AED ' + num(J.priceAED * J.bookingPct / 100),
    jvcDldAmount: () => 'AED ' + num(J.priceAED * F.dldTransferFeePct / 100)
  };
  document.querySelectorAll('[data-fact]').forEach(el => {
    const f = FACT_TEXT[el.dataset.fact];
    if (f) el.textContent = f();
  });

  // ---- Market switch: neutral (default), sg, dubai ----
  const KEY = 'everrun-market';
  const root = document.documentElement;
  const WA_NUMBER = '6589771923';
  const WA_TEXT = {
    neutral: "Hi Everrun, I'm a property agent and I'd like a demo of the AI agent.",
    sg: "Hi Everrun, I'm a property agent in Singapore and I'd like a demo of the AI agent.",
    dubai: "Hi Everrun, I'm a real estate agent in Dubai and I'd like a demo of the AI agent."
  };

  function setMarket(m, fromUser) {
    if (m !== 'sg' && m !== 'dubai') m = 'neutral';
    root.setAttribute('data-market', m);
    document.querySelectorAll('.mkt').forEach(sw => {
      // A switch with data-neutral-as="sg" shows Singapore as selected in the neutral version,
      // because the content next to it is the Singapore example.
      const shown = (m === 'neutral' && sw.dataset.neutralAs) || m;
      sw.querySelectorAll('[data-set-market]').forEach(b =>
        b.setAttribute('aria-pressed', String(b.dataset.setMarket === shown)));
    });
    document.querySelectorAll('a[data-wa]').forEach(a => {
      a.href = 'https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent(WA_TEXT[m]);
    });
    // Content that was hidden never got its reveal animation, so show it now.
    document.querySelectorAll('[data-show] .fi, [data-show].fi').forEach(el => el.classList.add('vis'));
    if (fromUser) {
      try { localStorage.setItem(KEY, m); } catch (e) {}
      try {
        const u = new URL(location.href);
        if (m === 'neutral') u.searchParams.delete('market'); else u.searchParams.set('market', m);
        history.replaceState(null, '', u);
      } catch (e) {}
    }
  }

  document.querySelectorAll('[data-set-market]').forEach(b => b.addEventListener('click', () => {
    const want = b.dataset.setMarket;
    // Clicking the market that's already selected goes back to the neutral version.
    const sw = b.closest('.mkt');
    if (sw && b.getAttribute('aria-pressed') === 'true') {
      // Already showing this market. Switches with data-neutral-as stay put; others go back to neutral.
      if (sw.dataset.neutralAs) return;
      setMarket('neutral', true);
      return;
    }
    setMarket(want, true);
  }));
  setMarket(root.getAttribute('data-market'), false);

  // ---- Mobile menu ----
  const nav = document.querySelector('nav');
  const toggle = nav && nav.querySelector('.nav-toggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open);
    });
    nav.querySelectorAll('.nav-links a').forEach(a => a.addEventListener('click', () => {
      nav.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
    }));
  }

  // ---- Scroll reveal ----
  const els = document.querySelectorAll('.fi');
  if (!('IntersectionObserver' in window)) { els.forEach(el => el.classList.add('vis')); return; }
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('vis'); obs.unobserve(e.target); } });
  }, { threshold: 0.06, rootMargin: '0px 0px -32px 0px' });
  els.forEach(el => obs.observe(el));
})();
