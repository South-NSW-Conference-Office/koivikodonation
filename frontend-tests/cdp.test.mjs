// Found on 17 Dec 2026: every test browser left its 60 MB profile behind, and a day of runs filled the disk.
import { existsSync } from 'node:fs';
import { launch, openPage } from './cdp.mjs';
const b = await launch(); let fails = 0;
try {
  const before = existsSync(b.prof); const p = await openPage(b); await p.goto('about:blank', 300); b.close();
  const after = existsSync(b.prof);
  console.log(`${before && !after ? 'PASS' : 'FAIL'}  A closed test browser deletes its profile`, JSON.stringify({ before, after }));
} catch (e) { console.error('RUNNER ERROR', e); fails++; } finally { b.close(); if (fails) console.log(`${fails} FAILED`); }
process.exit(0);
