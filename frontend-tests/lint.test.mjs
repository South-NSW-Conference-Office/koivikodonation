// Lint tests: one per mistake found while adding the 17 Dec 2026 update, so it cannot come back.
// Reads the files only: no browser, no preview server.  Run:  node frontend-tests/lint.test.mjs
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = join(ROOT, 'site');
const read = (...p) => readFileSync(join(...p), 'utf8');
const files = readdirSync(SITE, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => join(e.parentPath ?? e.path, e.name).slice(SITE.length + 1).replaceAll('\\', '/'));
const pages = files.filter((f) => f.endsWith('.html'));
const scripts = files.filter((f) => f.endsWith('.js'));
let fails = 0;
const R = (name, bad) => { if (bad.length) fails++; console.log(`${bad.length ? 'FAIL' : 'PASS'}  ${name}`, bad.length ? JSON.stringify(bad) : ''); };

// 1. Found: index.html asked for lang/fi.js?v=41 and the other pages for ?v=40, so one of them could serve an old copy.
const versions = {};
for (const page of pages) {
  for (const [, file, v] of read(SITE, page).matchAll(/(?:src|href)=["']([\w./-]+\.(?:js|css))(?:\?([^"']*))?["']/g)) ((versions[file] ??= {})[v ?? 'none'] ??= []).push(page);
}
R('Every page loads the same ?v= of a script or stylesheet', Object.entries(versions).filter(([, v]) => Object.keys(v).length > 1 || !/^v=\d+$/.test(Object.keys(v)[0])));

// 2. Found: the preview server had no file type for the new PDF and sent it as a plain download.
const mime = read(ROOT, 'frontend-tests', 'server.js').match(/const MIME = \{([\s\S]*?)\};/)[1];
const types = new Set([...mime.matchAll(/'(\.\w+)':/g)].map((m) => m[1]));
R('The preview server knows the type of every published file', [...new Set(files.map((f) => extname(f).toLowerCase()).filter(Boolean))].filter((e) => !types.has(e)));

// 3. Found: the new server refusal "country_blocked" had no wording, so donors would read "Something went wrong on our side".
const words = (() => { const window = {}; for (const l of ['en', 'fi']) vm.runInNewContext(read(SITE, 'lang', `${l}.js`), { window }); return { en: window.KOIVIKKO_LANG_EN, fi: window.KOIVIKKO_LANG.fi.ui, page: window.KOIVIKKO_LANG.fi.static }; })();
// A donor using the page normally never sees these, so the general message is enough
// (invalid_input and email_failed belong to the family trust form, which is no longer on the page)
const GENERAL = new Set(['invalid_input', 'email_failed', 'forbidden', 'invalid_frequency', 'invalid_id', 'not_available', 'not_found', 'server_error']);
const messages = read(SITE, 'api.js').match(/const MESSAGES = \{([\s\S]*?)\n {2}\};/)[1];
const codes = [...new Set([...read(ROOT, 'backend', 'src', 'index.js').matchAll(/error: ["'](\w+)["']/g)].map((m) => m[1]))].filter((c) => !GENERAL.has(c));
R('Every refusal a donor can meet has its own words in English and Finnish',
  codes.filter((c) => !new RegExp(`^\\s*${c}:`, 'm').test(messages) || !words.en[`api.${c}`] || !words.fi[`api.${c}`]));

// 4. Found: the Finnish file still translated "Copy", the button removed with the bank details.
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const onPages = new Set(pages.flatMap((page) => {
  const html = read(SITE, page).replace(/<!--[\s\S]*?-->/g, '').replace(/<(style|script)\b[\s\S]*?<\/\1>/g, '');
  return [...html.split(/<[^>]*>/), ...[...html.matchAll(/(?:alt|aria-label|placeholder|content|title)="([^"]*)"/g)].map((m) => m[1])].map(decode);
}));
R('Every Finnish page text belongs to a text that is still on a page', Object.keys(words.page).filter((k) => !onPages.has(k)));

// 5. Found: config.js sent the reader to BACKEND-TASKS.md, which is not in this repository.
const docs = [ROOT, join(ROOT, 'backend'), join(ROOT, 'deploy', 'snsw')].flatMap((d) => readdirSync(d));
R('No comment points to a document that does not exist', scripts.concat(pages).flatMap((f) => [...read(SITE, f).matchAll(/[\w-]+\.md\b/g)].map((m) => m[0]).filter((d) => !docs.includes(d)).map((d) => `${f}: ${d}`)));

// 6. Six photos were deleted with this update: nothing may still ask for them (or any other missing file).
const wanted = files.filter((f) => /\.(html|js|css)$/.test(f)).flatMap((f) => [...read(SITE, f).matchAll(/assets\/[\w./-]+\.\w+/g)].map((m) => [f, m[0]]));
// Addresses inside a stylesheet count from that stylesheet's own folder
for (const f of files.filter((x) => x.endsWith('.css'))) for (const [, a] of read(SITE, f).matchAll(/url\(\s*["']?(?!data:|https?:|#)([^"')?#]+)/g)) wanted.push([f, join(dirname(f), a)]);
R('Every photo, font and document a page asks for exists', wanted.filter(([, a]) => !existsSync(join(SITE, a))));

// 7. Found in review: most browser test sets had no catch, so one that stopped half-way still said "all passed".
const sets = readdirSync(join(ROOT, 'frontend-tests')).filter((f) => f.endsWith('.mjs') && /await launch\(\)/.test(read(ROOT, 'frontend-tests', f)));
R('Every browser test set reports it when it stops half-way', sets.filter((f) => !/\} catch \(e\) \{ console\.error\('RUNNER ERROR'/.test(read(ROOT, 'frontend-tests', f))));

// 8. The hosting's own message for Finland (deploy/snsw) is a second copy of the page's wording: keep them the same.
const notice = read(ROOT, 'deploy', 'snsw', 'unavailable.html');
R('The hosting shows visitors from Finland the same message as the page', ['en', 'fi'].flatMap((l) => ['blocked.title', 'blocked.text'].filter((k) => !words[l][k] || !notice.includes(words[l][k])).map((k) => `${l}: ${k}`)));

console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
