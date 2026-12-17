// Console scam warning, and no bank-transfer details anywhere (card through Stripe only).
// The page no longer watches itself for changes (browser translators edit text too, and a
// "tampered" warning would scare honest donors). What is checked instead:
//   - the console warning, no IBAN or bank-transfer text on any page,
//   - and that a translator-style edit never produces a warning.
import { launch, openPage } from './cdp.mjs';
const B = process.env.BASE || 'http://localhost:3001';
const REC = `window.__logs = []; const _l = console.log.bind(console); console.log = (...a) => { window.__logs.push(a.join(' ')); _l(...a); };
  try { sessionStorage.setItem('k_demo', '1'); localStorage.setItem('k_country', 'DE'); } catch (e) {}`;
let fails = 0; const R = (ok, name, d = '') => { if (!ok) fails++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`, typeof d === 'string' ? d : JSON.stringify(d)); };
const b = await launch();
const fresh = async (path = '/?demo=1&lang=en', wait = 3000) => { const p = await openPage(b, { initScript: REC }); await p.goto(B + path, wait); return p; };
try {
  // 1. console warning on every page, in the page language
  for (const page of ['/?demo=1', '/thank-you.html', '/donate-cancelled.html', '/oci.html', '/checkout-mock.html?session_id=x']) {
    for (const lang of ['en', 'fi']) {
      const p = await fresh(page + (page.includes('?') ? '&' : '?') + 'lang=' + lang, 2500);
      const logs = await p.eval(`return window.__logs`);
      const want = lang === 'en' ? /Stop!/ : /Seis!/;
      R(logs.some((l) => want.test(l)) && logs.some((l) => (lang === 'en' ? /scam/ : /huijauksesta/).test(l)), `Console warning (${lang}) on ${page}`);
      await p.close();
    }
  }
  // 2. bank transfer removed (card through Stripe only): no trace on any page, in either language
  for (const page of ['/?demo=1', '/thank-you.html', '/donate-cancelled.html', '/oci.html']) {
    for (const lang of ['en', 'fi']) {
      const p = await fresh(page + (page.includes('?') ? '&' : '?') + 'lang=' + lang, 2000);
      const r = await p.eval(`const txt = document.body.innerText; return { iban: /IBAN|FI11\\s?5271/.test(txt), bank: /bank transfer|tilisiir/i.test(txt), el: !!document.querySelector('#iban, #copyIban, .bank-row') }`);
      R(!r.iban && !r.bank && !r.el, `No bank-transfer details (${lang}) on ${page}`, r);
      await p.close();
    }
  }
  // 3. a translator-style edit (text wrapped in <font>) gives no warning
  for (const lang of ['en', 'fi']) {
    const p = await fresh('/?demo=1&lang=' + lang);
    const r = await p.eval(`document.querySelectorAll('h2').forEach((h) => { h.innerHTML = '<font>' + h.textContent + '</font>'; });
      await new Promise(r => setTimeout(r, 500));
      return { note: !!document.querySelector('.guard-note'), tamper: (window.dataLayer || []).filter(e => e.event === 'tamper_restored').length }`);
    R(!r.note && r.tamper === 0, `(${lang}) Translator-style edits cause no warning`, r);
    const warns = p.log.console.filter((c) => /payment details|tilitiedot|maksutiedot/i.test(c));
    R(!warns.length, `(${lang}) No tamper warnings in the console`, warns);
    if (p.log.exceptions.length) R(false, `(${lang}) No JS errors`, p.log.exceptions);
    await p.close();
  }
} catch (e) { console.error('RUNNER ERROR', e); fails++; } finally { b.close(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(0); }
