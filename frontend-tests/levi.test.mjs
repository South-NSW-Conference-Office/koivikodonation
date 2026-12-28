// Levi's edits (16 and 24 Dec 2026): Finland, texts, photos, layout, no counts, no bank transfer, Friends of Koivikko.
import { launch, openPage } from './cdp.mjs';
import { writeFileSync } from 'node:fs';
const B = process.env.BASE || 'http://localhost:3001'; const SHOTS = process.env.SHOTS;
let fails = 0; const R = (ok, name, d = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`, JSON.stringify(d)); };
const FRESH = `if (!sessionStorage.getItem('__f')) { try { localStorage.clear(); localStorage.setItem('k_consent', JSON.stringify({ choice: 'denied', at: Date.now() })) } catch (e) {} sessionStorage.setItem('__f','1') }`;
const b = await launch();
const shot = async (p, name, opt = {}) => { if (!SHOTS) return; const r = await p.cmd('Page.captureScreenshot', { format: 'jpeg', quality: 80, ...opt }); writeFileSync(`${SHOTS}/${name}.jpg`, Buffer.from(r.data, 'base64')); };
try {
  let p, r;
  for (const c of ['FI', 'AX']) {
    p = await openPage(b, { country: c, initScript: `try { localStorage.setItem('k_country', '${c}') } catch (e) {}` });
    await p.goto(B + '/?lang=en', 2000);
    r = await p.eval(`let calls = 0; const o = KoivikkoApi.checkout; KoivikkoApi.checkout = (...a) => { calls++; return o(...a); }; const url = location.href;
      document.getElementById('donateForm').requestSubmit(); await new Promise(r => setTimeout(r, 500));
      const vis = (s) => document.querySelector(s).offsetParent !== null;
      return { note: vis('#blockedNote') && document.getElementById('blockedNote').textContent, button: vis('#donateBtn'), amounts: vis('#amounts'), change: vis('#changeCountry'), calls, same: url === location.href }`);
    R(/^Donations from Finland/.test(r.note) && /We appreciate your understanding/.test(r.note) && !r.button && !r.amounts && r.change && r.calls === 0 && r.same, `${c}: Finland message, no Donate button, checkout never opens, country can be changed`, r);
    if (c === 'FI') await shot(p, 'finland-card');
    await p.close();
  }
  p = await openPage(b, { fresh: true, initScript: FRESH }); await p.cmd('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Helsinki' });
  await p.goto(B + '/?lang=en', 2500);
  r = await p.eval(`const vis = (s) => document.querySelector(s).offsetParent !== null; return { open: document.getElementById('countryDialog').open, sel: document.getElementById('countrySelect').value, note: vis('#countryBlocked'), cont: vis('#countryContinue') }`);
  R(r.open && r.sel === 'FI' && r.note && !r.cont, 'Visitor in Finland: popup opens on Finland with the message, no Continue', r); await shot(p, 'finland-popup');
  r = await p.eval(`const s = document.getElementById('countrySelect'); s.value = 'DE'; s.dispatchEvent(new Event('change', { bubbles: true })); const vis = (q) => document.querySelector(q).offsetParent !== null;
    const a = { note: vis('#countryBlocked'), cont: vis('#countryContinue'), cur: document.getElementById('countryCur').textContent }; document.getElementById('countryContinue').click(); await new Promise(r => setTimeout(r, 300)); return { ...a, donate: vis('#donateBtn'), card: vis('#blockedNote') }`);
  R(!r.note && r.cont && /EUR/.test(r.cur) && r.donate && !r.card, 'Choosing Germany: message goes away and giving works', r); await p.close();
  for (const how of ['x', 'esc']) {
    p = await openPage(b, { country: 'AU', initScript: `if (!sessionStorage.getItem('__a')) { try { localStorage.setItem('k_country', 'AU') } catch (e) {} sessionStorage.setItem('__a', '1') }` }); await p.goto(B + '/?lang=en', 2000);
    await p.eval(`document.getElementById('changeCountry').click(); const s = document.getElementById('countrySelect'); s.value = 'FI'; s.dispatchEvent(new Event('change', { bubbles: true })); ${how === 'x' ? "document.querySelector('#countryDialog .x').click();" : ''} return 1`);
    if (how === 'esc') for (const type of ['keyDown', 'keyUp']) await p.cmd('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    const look = `await new Promise(r => setTimeout(r, 400)); const vis = (q) => document.querySelector(q).offsetParent !== null; return { open: document.getElementById('countryDialog').open, from: document.getElementById('countryName').textContent, note: vis('#blockedNote'), donate: vis('#donateBtn') }`;
    r = await p.eval(look); await p.goto(B + '/?lang=en', 1500); const again = await p.eval(look);
    R(!r.open && r.from === 'Finland' && r.note && !r.donate && again.note && !again.donate, `Finland chosen, popup closed with ${how}: still blocked, also after a reload`, { r, again }); await p.close();
  }
  // The server refuses a gift from a Finnish connection whatever country was picked (backend country_blocked)
  for (const [lang, want, again] of [['en', /unavailable from your location\. Nothing was charged/, /try again/i], ['fi', /sijainnistasi\. Mitään ei veloitettu/, /yritä uudelleen/i]]) {
    p = await openPage(b, { real: true, initScript: `try { sessionStorage.removeItem('k_demo'); localStorage.setItem('k_country', 'DE') } catch (e) {}
      const of = window.fetch; window.fetch = (u, o) => /\\/checkout$/.test(String(u)) ? Promise.resolve(new Response(JSON.stringify({ error: 'country_blocked' }), { status: 403, headers: { 'Content-Type': 'application/json' } })) : of(u, o);
      Object.defineProperty(window, 'KOIVIKKO_CONFIG', { configurable: true, set(v) { v.spamCheckOnGift = false; Object.defineProperty(window, 'KOIVIKKO_CONFIG', { value: v, writable: true }); } });` });
    await p.goto(B + '/?lang=' + lang, 2000);
    r = await p.eval(`document.getElementById('donateForm').requestSubmit(); await new Promise(r => setTimeout(r, 600)); const e = document.getElementById('formError'); return { mock: KoivikkoApi.isMock, shown: !e.hidden, text: e.textContent, path: location.pathname }`);
    R(!r.mock && r.shown && want.test(r.text) && !again.test(r.text) && r.path === '/', `${lang}: server refuses for location: clear message, no "try again"`, r); await p.close();
  }
  p = await openPage(b, { fresh: true, initScript: FRESH }); await p.cmd('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Minsk' }); await p.goto(B + '/?lang=en', 2000);
  r = await p.eval(`return KoivikkoCountry.guess()`); R(r !== 'FI', 'Other European time zones are never guessed as Finland', r); await p.close();

  for (const lang of ['en', 'fi']) for (const [w, h] of [[1440, 900], [390, 844]]) {
    p = await openPage(b, { width: w, height: h, country: 'DE', initScript: `try { localStorage.setItem('k_country', 'DE') } catch (e) {}` }); await p.goto(B + '/?lang=' + lang, 2500);
    r = await p.eval(`const t = document.body.innerText; const vis = (s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; };
      document.querySelectorAll('img[loading=lazy]').forEach(i => i.loading = 'eager'); await new Promise(r => setTimeout(r, 1200));
      return { next: document.querySelector('.hero').nextElementSibling.className, counter: vis('#counter'), hash: /#\\d+/.test(document.getElementById('final-title').textContent), bad: (document.documentElement.innerHTML.match(/IBAN|bank transfer|tilisiir|RA\\/2021|facebook\\.com|Veera/gi) || []),
        broken: [...document.images].filter(i => !i.naturalWidth).map(i => i.src), hscroll: document.documentElement.scrollWidth > innerWidth, gap: Math.round(document.getElementById('give').getBoundingClientRect().top + scrollY), hero: document.querySelector('.hero').offsetHeight }`);
    R(/where/.test(r.next) && !r.counter && !r.hash && !r.bad.length && !r.broken.length && !r.hscroll, `${lang} ${w}px: cards under the top section, no counts, no bank/permit/Facebook`, r);
    await p.eval(`document.getElementById('toasts').remove(); scrollTo(0, 0); return 1`);
    if (SHOTS) { const H = await p.eval(`return document.documentElement.scrollHeight`); await p.cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 }); await shot(p, `top-${lang}-${w}`); await shot(p, `full-${lang}-${w}`, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: H, scale: w < 980 ? 1 : 0.6 } }); }
    await p.close();
  }
  // Found in review: a guess was saved as if chosen, so someone who once closed the popup in Finland stayed blocked after flying home
  p = await openPage(b, { fresh: true, initScript: FRESH }); await p.cmd('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Helsinki' }); await p.goto(B + '/?lang=en', 2000);
  const NOW = `const vis = (q) => document.querySelector(q).offsetParent !== null; return { from: document.getElementById('countryName').textContent, note: vis('#blockedNote'), donate: vis('#donateBtn'), saved: localStorage.getItem('k_country') }`;
  await p.eval(`document.querySelector('#countryDialog .x').click(); await new Promise(r => setTimeout(r, 300)); return 1`); const closed = await p.eval(NOW);
  await p.goto(B + '/?lang=en', 1500); const still = await p.eval(NOW);
  await p.cmd('Emulation.setTimezoneOverride', { timezoneId: 'Australia/Sydney' }); await p.goto(B + '/?lang=en', 1500); const home = await p.eval(NOW);
  R(closed.note && !closed.donate && still.note && !still.donate && home.from === 'Australia' && home.donate && !home.note, 'Finland only guessed, popup closed: blocked there (also after a reload), free again at home', { closed, still, home }); await p.close();

  // Found in review: ?country= in the address undid the donor's own choice on every reload
  for (const [link, pick, want] of [['AU', 'FI', false], ['FI', 'DE', true]]) {
    p = await openPage(b, { fresh: true, initScript: FRESH }); await p.goto(B + '/?lang=en&utm_source=mail&country=' + link, 1500);
    await p.eval(`document.getElementById('changeCountry').click(); const s = document.getElementById('countrySelect'); s.value = '${pick}'; s.dispatchEvent(new Event('change', { bubbles: true })); document.${want ? "getElementById('countryContinue')" : "querySelector('#countryDialog .x')"}.click(); await new Promise(r => setTimeout(r, 300)); return 1`);
    const kept = await p.eval(`return location.search`); await p.goto(B + '/' + kept, 1500); r = await p.eval(NOW);
    R(r.saved === pick && r.donate === want && r.note === !want && /utm_source=mail/.test(kept), `?country=${link}, then ${pick} chosen: the choice survives a reload, campaign tags kept`, { kept, r }); await p.close();
  }

  // The gift form must not jump while the page loads on a slow phone
  for (const lang of ['en', 'fi']) {
    p = await openPage(b, { width: 390, height: 844, initScript: `window.__cls = 0; new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true });` });
    await p.cmd('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 90000 });
    await p.goto(B + '/?lang=' + lang, 2500); r = await p.eval(`return Math.round(window.__cls * 1000) / 1000`);
    R(r < 0.1, `${lang}: the page does not jump while loading on a slow phone (layout shift under 0.1)`, r); await p.close();
  }
  // Levi, 17 Dec: connecting from Finland (the server answers visitor.js), giving is locked whatever was chosen before
  const inFinland = { initScript: `try { localStorage.setItem('k_country', 'AU') } catch (e) {} Object.defineProperty(window, 'KOIVIKKO_IN_FINLAND', { get: () => true, set() {} });` };
  for (const q of ['?lang=en', '?lang=fi&country=AU', '?lang=en&gclid=x']) {
    p = await openPage(b, inFinland); await p.goto(B + '/' + q, 2500);
    r = await p.eval(`let calls = 0; const o = KoivikkoApi.checkout; KoivikkoApi.checkout = (...a) => { calls++; return o(...a); }; document.getElementById('donateForm').requestSubmit(); await new Promise(r => setTimeout(r, 500));
      const vis = (s) => [...document.querySelectorAll(s)].some((e) => e.offsetParent !== null); return { note: vis('#blockedNote'), donate: vis('#donateBtn'), amounts: vis('#amounts'), currency: vis('#currency'), change: vis('#changeCountry'), once: vis('#onceLink'), oci: vis('[data-oci]'), popup: document.getElementById('countryDialog').open, calls, page: vis('#story-title') }`);
    R(r.note && r.page && !r.donate && !r.amounts && !r.currency && !r.change && !r.once && !r.oci && !r.popup && r.calls === 0, `In Finland (${q}): page can be read, no country, currency or other way to give`, r); await p.close();
  }
  // Friends of Koivikko (Levi, 24 Dec): monthly is the main choice, giving once is a small link, and nothing shows who gave
  for (const [lang, join, once] of [['en', /^Join for A\$40\/month$/, /^Give A\$80 once$/], ['fi', /^Liity: .*40.*\/kk$/, /^Anna .*80.* kerran$/]]) {
    p = await openPage(b, { country: 'AU', initScript: `try { localStorage.setItem('k_country', 'AU') } catch (e) {}` }); await p.goto(B + '/?lang=' + lang, 2000);
    r = await p.eval(`const sent = []; KoivikkoApi.checkout = async (x) => { sent.push([x.frequency, x.currency, x.amount]); throw new Error('captured'); };
      const vis = (s) => { const e = document.querySelector(s); return !!e && e.offsetParent !== null; }; const label = () => document.getElementById('donateLabel').textContent; const wait = () => new Promise(r => setTimeout(r, 300));
      const give = async () => { document.getElementById('donateForm').requestSubmit(); await wait(); }; const link = document.getElementById('onceLink');
      const start = { freq: vis('.freq'), showCountry: vis('#showCountry'), manage: vis('[data-manage]'), link: vis('#onceLink') }; const l1 = label(); await give();
      link.click(); await wait(); const l2 = label(); await give(); link.click(); await wait(); const l3 = label(); await give(); return { start, l1, l2, l3, sent }`);
    R(!r.start.freq && !r.start.showCountry && !r.start.manage && r.start.link && join.test(r.l1) && once.test(r.l2) && join.test(r.l3)
      && JSON.stringify(r.sent) === '[["monthly","AUD",40],["one-time","AUD",80],["monthly","AUD",40]]', `${lang}: monthly first, "Prefer to give once?" switches to one-time and back, checkout gets the same`, r); await p.close();
  }
  p = await openPage(b, { country: 'AU', initScript: `window.__n = 0; new MutationObserver(m => m.forEach(x => x.addedNodes.forEach(n => n.classList && n.classList.contains('toast') && window.__n++))).observe(document, { subtree: true, childList: true });
    Object.defineProperty(window, 'KOIVIKKO_CONFIG', { configurable: true, set(v) { v.toasts = { ...v.toasts, firstDelayMs: 100, minGapMs: 100, maxGapMs: 150 }; Object.defineProperty(window, 'KOIVIKKO_CONFIG', { value: v, writable: true }); } });` });
  await p.goto(B + '/?lang=en', 4000); r = await p.eval(`return window.__n`); R(r === 0, 'No "someone just gave" pop-ups', r); await p.close();

  // Documentary (Pastor Kyle, 28 Dec): nothing goes to YouTube before play is pressed, then the no-cookie player opens on the page
  for (const lang of ['en', 'fi']) {
    p = await openPage(b, { country: 'AU', initScript: `window.__v = []; addEventListener('securitypolicyviolation', (e) => window.__v.push(e.violatedDirective + ' ' + e.blockedURI));` });
    const yt = () => p.log.responses.map((x) => x.url).concat(p.log.failed.map(String)).filter((u) => /youtube|ytimg|googlevideo/.test(u)).length;
    await p.cmd('Network.setBlockedURLs', { urls: ['*youtube*', '*ytimg*'] }); await p.goto(B + '/?lang=' + lang, 2000);
    await p.eval(`document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('documentary').scrollIntoView(); await new Promise(r => setTimeout(r, 600)); return 1`); const before = yt();
    r = await p.eval(`const img = document.querySelector('#docoPlay img').naturalWidth > 0; const path = location.pathname; document.getElementById('docoPlay').click(); await new Promise(r => setTimeout(r, 500));
      const f = document.querySelector('#docoFrame iframe'); return { img, src: f && f.src, focused: document.activeElement === f, same: path === location.pathname, violations: window.__v }`);
    R(before === 0 && r.img && r.src === 'https://www.youtube-nocookie.com/embed/xVxMd02uOmw?autoplay=1&rel=0&hl=' + lang && r.focused && r.same && !r.violations.length, `${lang}: documentary loads nothing from YouTube until play, then plays on the page`, { before, r }); await p.close();
  }
  // Accommodation discount: not finalized (Pastor Kyle, 28 Dec), so no page may promise it
  for (const lang of ['en', 'fi']) {
    p = await openPage(b, { country: 'AU' }); await p.goto(B + '/?lang=' + lang, 1200);
    r = await p.eval(`return document.body.textContent.match(/discount|supporter rate|alennettu|tukijahin/gi) || []`); R(!r.length, `${lang}: no accommodation discount promised`, r); await p.close();
  }

  // Family trust giving is gone from every page, in both languages (Kyle and Levi, 17 Dec)
  for (const page of ['/', '/donate-cancelled.html', '/oci.html', '/thank-you.html']) for (const lang of ['en', 'fi']) {
    p = await openPage(b, { country: 'AU' }); await p.goto(B + page + '?lang=' + lang, 1200);
    r = await p.eval(`return document.body.textContent.match(/family.trust|trust distribution|perhesäätiö|North N(SW|ew South)/gi) || []`); R(!r.length, `${lang} ${page}: no family trust information`, r); await p.close();
  }
  // The human check still guards the gift now that the enquiry form, which loaded it too, is gone
  p = await openPage(b, { real: true, country: 'DE', initScript: `const st = { render: (el) => { window.__rendered = (window.__rendered || []).concat(el); return 'w1'; }, getResponse: () => 'TOKEN-1', reset: () => { window.__reset = true; } };
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.src && n.src.includes('challenges.cloudflare.com')) { n.type = 'text/plain'; window.turnstile = st; setTimeout(() => window.koivikkoTurnstileReady(), 50); } }))).observe(document, { childList: true, subtree: true });
    Object.defineProperty(window, 'KOIVIKKO_CONFIG', { configurable: true, set(v) { v.spamCheckOnGift = true; v.turnstileSiteKey = 'test'; Object.defineProperty(window, 'KOIVIKKO_CONFIG', { value: v, writable: true }); } });` });
  await p.goto(B + '/?lang=en', 2000);
  r = await p.eval(`let body; KoivikkoApi.checkout = async (x) => { body = x; throw new Error('captured'); }; document.getElementById('donateForm').requestSubmit(); await new Promise(r => setTimeout(r, 400)); return { rendered: window.__rendered, token: body && body.turnstileToken, reset: !!window.__reset }`);
  R(r.rendered && r.rendered.join() === '#giftSpamCheck' && r.token === 'TOKEN-1' && r.reset, 'Human check: shown at the gift form, its token goes with the gift, renewed after a failure', r); await p.close();

  // Found on 17 Dec: the new Finnish text pushed the bar's button 23px off a 320px screen. The bar is fixed, so page width checks never see it.
  for (const lang of ['en', 'fi']) for (const w of [320, 344, 360, 390]) {
    p = await openPage(b, { width: w, height: 760 }); await p.goto(B + '/?lang=' + lang, 1500);
    r = await p.eval(`document.getElementById('story-title').scrollIntoView(); await new Promise(r => setTimeout(r, 800)); const bar = document.getElementById('stickyCta'); const btn = bar.querySelector('.btn').getBoundingClientRect(); const text = document.getElementById('stickyCount').getBoundingClientRect();
      return { shown: bar.classList.contains('show'), right: Math.round(btn.right), textRight: Math.round(text.right), left: Math.round(btn.left) }`);
    R(r.shown && r.right <= w && r.textRight <= r.left, `${lang} ${w}px: the phone bar's Donate button is fully on screen`, r); await p.close();
  }
  p = await openPage(b, { country: 'DE', initScript: `try { localStorage.setItem('k_country', 'DE') } catch (e) {}` }); await p.goto(B + '/?lang=en', 2000);
  r = await p.eval(`const out = {}; for (const f of ['f-monthly', 'f-once']) { document.getElementById(f).click(); for (let i = 0; i < 5; i++) { document.querySelectorAll('.amt')[i].click(); out[f + ' ' + document.querySelectorAll('.amt')[i].textContent.replace('Popular','')] = document.getElementById('impact').textContent; } } return out`);
  R(/^Thank you for your ongoing support/.test(r['f-monthly €10']) && /^€25 a month helps us sustain the work/.test(r['f-monthly €25']) && /all year round/.test(r['f-monthly €50']) && /forward our mission/.test(r['f-monthly €100']) && /cornerstone/.test(r['f-monthly €250']) && /^€25 helps us sustain/.test(r['f-once €25']), 'Amount messages match Levi\'s text, monthly and once', r);
  // The ARISE report names a student and their illness: it stays out until that student has agreed
  r = await p.eval(`const box = document.querySelector('.highlight'); return { text: box.textContent.replace(/\\s+/g, ' ').trim(), links: document.querySelectorAll('a[href$=".pdf"]').length, file: (await fetch('/assets/docs/arise-report-2026.pdf')).status }`);
  R(/^107 Our greatest highlight/.test(r.text) && r.links === 0 && r.file === 404, '"107" box shows its text; the ARISE report is not published', r);
  R(!p.log.exceptions.length, 'No page errors', p.log.exceptions); await p.close();
} catch (e) { console.error('RUNNER ERROR', e); fails++; } finally { b.close(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(0); }
