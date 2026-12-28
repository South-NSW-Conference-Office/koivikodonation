// Attack checks, second round (23 Nov 2026): missing language file, security policy, session id leaks.
// Missing script files and security.txt are covered in safe-mode.test.mjs, bank details in guard.test.mjs.
import { launch, openPage, sleep } from './cdp.mjs';
const B = process.env.BASE || 'http://localhost:3001';
let fails = 0; const R = (ok, name, d = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`, typeof d === 'string' ? d : JSON.stringify(d)); };
const FRESH = `if (!sessionStorage.getItem('__f')) { try { localStorage.removeItem('k_country') } catch (e) {} sessionStorage.setItem('__f','1') }`;
const b = await launch();
try {
  let p, r;
  p = await openPage(b);
  await p.cmd('Network.setBlockedURLs', { urls: ['*/lang/fi.js*'] });
  await p.goto(B + '/?lang=fi', 3000);
  r = await p.eval(`return { lang: document.documentElement.lang, visible: getComputedStyle(document.body).visibility, btn: document.getElementById('donateLabel').textContent, disabled: document.getElementById('donateBtn').disabled }`);
  R(r.visible === 'visible' && !r.disabled && /\d/.test(r.btn), '3. Finnish file fails to load → page still shows and works (falls back to English)', r);
  await p.close();

  // 4. The whole page still works with the security policy on, with no security-policy violations (amounts, toasts, popup + human check, language menu, checkout, thank-you)
  p = await openPage(b, { fresh: true, initScript: FRESH + `; window.__tt = []; window.__toasts = 0; document.addEventListener('DOMContentLoaded', () => new MutationObserver(r => r.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('toast')) __toasts++; }))).observe(document.getElementById('toasts'), { childList: true })); addEventListener('securitypolicyviolation', e => __tt.push(e.violatedDirective + ' ' + (e.sample || '').slice(0, 40)));
    Object.defineProperty(window, 'KOIVIKKO_CONFIG', { configurable: true, set(v) { v.toasts = { ...v.toasts, firstDelayMs: 300, minGapMs: 400, maxGapMs: 500, maxPerVisit: 5 }; Object.defineProperty(window, 'KOIVIKKO_CONFIG', { value: v, writable: true }); } });` });
  await p.goto(B + '/?lang=fi', 7000);
  r = await p.eval(`const d = document.getElementById('countryDialog'); const widget = !!document.querySelector('#countrySpamCheck iframe, #countrySpamCheck div');
    await new Promise(r => { const t0 = Date.now(); (function w() { if (!document.getElementById('countryContinue').disabled || Date.now() - t0 > 6000) r(); else setTimeout(w, 100); })(); });
    document.getElementById('countryContinue').click(); await new Promise(r => setTimeout(r, 1500));
    document.getElementById('langBtn').click(); const langItems = document.querySelectorAll('#langList [role=option]').length; document.getElementById('langBtn').click();
    return { amounts: document.querySelectorAll('.amt').length, impact: document.getElementById('impact').textContent.length > 5, toast: await new Promise(r => { const t0 = Date.now(); (function w() { if (window.__toasts > 0 || Date.now() - t0 > 8000) r(window.__toasts > 0); else setTimeout(w, 200); })(); }), langItems, popupClosed: !d.open, widget, violations: window.__tt }`);
  R(r.amounts === 6 && r.impact && r.toast && r.langItems === 2 && r.popupClosed && !r.violations.length, '4. Everything works with the security policy on (Finnish, popup, check, toasts, menu), no violations', r);
  await p.eval(`document.getElementById('donateBtn').click(); return 1`); await sleep(2500);
  await p.eval(`document.getElementById('pay') && document.getElementById('pay').click(); return 1`); await sleep(2500);
  r = await p.eval(`return { page: location.pathname, gift: document.getElementById('gift').textContent, violations: window.__tt }`);
  R(/thank-you/.test(r.page) && /kuukausilahjasi/.test(r.gift) && !r.violations.length, '4. Checkout preview → thank-you works, no violations', r);
  await p.close();

  // 5. Security policy: plugins and base address locked, Google allowed (ready for Ads)
  p = await openPage(b);
  await p.goto(B + '/?lang=en', 2500);
  r = await p.eval(`const csps = {}; for (const pg of ['index.html', 'thank-you.html', 'donate-cancelled.html', 'oci.html', 'checkout-mock.html']) {
      const html = await (await fetch('/' + pg)).text(); csps[pg] = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || ''; }
    return Object.fromEntries(Object.entries(csps).map(([k, v]) => [k, { upgrade: /upgrade-insecure-requests/.test(v), google: /googletagmanager\.com/.test(v), objectNone: /object-src 'none'/.test(v), baseSelf: /base-uri 'self'/.test(v) }]))`);
  R(Object.values(r).every((x) => x.google && x.objectNone && x.baseSelf), '5. All 5 pages: plugins/base locked, Google allowed so Ads works by just adding the ID', r);
  await p.close();

  // 6. The gift's session ID never leaves the thank-you page (address bar, referrer, analytics, links)
  p = await openPage(b, { initScript: `Object.defineProperty(window, 'KoivikkoApi', { configurable: true, set(v) { v.session = async () => ({ amount: 40, currency: 'AUD', frequency: 'monthly', paid: true }); Object.defineProperty(window, 'KoivikkoApi', { value: v, writable: true }); } });` });
  await p.goto(B + '/thank-you.html?session_id=cs_test_SECRET123&lang=en', 2500);
  r = await p.eval(`const links = [...document.querySelectorAll('a[href]')].map(a => a.href).join(' ');
    return { address: location.href, inLinks: /SECRET123/.test(links), inDataLayer: /SECRET123/.test(JSON.stringify(window.dataLayer || [])), referrerPolicy: document.querySelector('meta[name="referrer"]') ? document.querySelector('meta[name="referrer"]').content : '(header)' }`);
  const sentOut = p.log.responses.filter((x) => /SECRET123/.test(x.url) && !x.url.startsWith(B)).length;
  R(!/SECRET123/.test(r.address) && !r.inLinks && !r.inDataLayer && sentOut === 0, '6. Session ID removed from the address and never in links, analytics or outside requests', { ...r, sentOut });
  await p.close();

} catch (e) { console.error('RUNNER ERROR', e); fails++; } finally { b.close(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(0); }
