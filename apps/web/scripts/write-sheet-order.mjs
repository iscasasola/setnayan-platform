#!/usr/bin/env node
// write-sheet-order.mjs — runs after `next build` (package.json "build"). Writes the script that keeps the two main
// stylesheets in order, with this build's own file names in it. Why: lib/sheet-order.ts.
//
// It FAILS the build when it cannot tell the two sheets apart: without the script, moving from a public page into the
// app would draw some pages wrongly, and nothing else would say so.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildVersion } from './write-app-code-map.mjs';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Runs in the browser. Self-contained: it is written out as text. */
export function keepSheetsInOrder(smallPath, fullPath, doc, win) {
  const find = (path) => {
    for (const l of doc.querySelectorAll('link[rel="stylesheet"]')) {
      if ((l.getAttribute('href') || '').split('?')[0] === path) return l;
    }
    return null;
  };
  // The same address React will ask for: the page's own sheet carries this deployment's suffix.
  const make = (path, beside) => {
    const l = doc.createElement('link');
    const href = beside.getAttribute('href') || '';
    const q = href.indexOf('?');
    l.setAttribute('rel', 'stylesheet');
    l.setAttribute('href', path + (q < 0 ? '' : href.slice(q)));
    l.setAttribute('data-precedence', 'next');
    return l;
  };
  const addFull = () => {
    const small = find(smallPath);
    if (!small || find(fullPath)) return;
    const l = make(fullPath, small);
    l.setAttribute('fetchpriority', 'low');
    l.snBackground = true; // lib/stylesheet-recovery.ts: this one failing is no reason to reload the page
    // React waits on `_p` for a sheet that is still arriving, so a quick tap never shows a half-styled page.
    l._p = new win.Promise((ok) => {
      l.onload = ok;
      // Failed: take it away, so the next page asks for it in the normal way.
      l.onerror = () => {
        l.remove();
        ok();
      };
    });
    small.after(l);
  };
  const small = find(smallPath);
  const full = find(fullPath);
  if (small && !full) {
    // After the first paint. The timer is for a tab opened in the background, which paints nothing.
    win.requestAnimationFrame(() => win.setTimeout(addFull, 0));
    win.setTimeout(addFull, 4000);
  } else if (full && !small) {
    const l = make(smallPath, full);
    l.setAttribute('disabled', '');
    full.before(l);
  } else if (small && full) {
    // Somebody moved before this ran.
    if (small.compareDocumentPosition(full) & 4) small.after(full);
    else small.setAttribute('disabled', '');
  }
}

/** The two main sheets among the build's CSS files: only they hold the marker, and the small one is the shorter. */
export function findMainSheets(files) {
  const main = files.filter((f) => f.css.includes('--sn-main-sheet')).sort((a, b) => a.css.length - b.css.length);
  if (main.length !== 2) throw new Error(`[sheet-order] expected 2 main stylesheets, found ${main.length}: ${main.map((f) => f.name).join(', ')}`);
  const [small, full] = main;
  if (small.css.length > full.css.length * 0.8) throw new Error('[sheet-order] the public sheet is not smaller than the full one — is tailwind.public.config.ts applied?');
  return { small, full };
}

export function sheetOrderScript(smallPath, fullPath) {
  return `(${keepSheetsInOrder})(${JSON.stringify(smallPath)},${JSON.stringify(fullPath)},document,window);`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = join(WEB, '.next', 'static', 'css');
  const files = readdirSync(dir).filter((f) => f.endsWith('.css')).map((name) => ({ name, css: readFileSync(join(dir, name), 'utf8') }));
  const { small, full } = findMainSheets(files);
  const out = join(WEB, '.next', 'static', 'sheet-order', `${buildVersion()}.js`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, sheetOrderScript(`/_next/static/css/${small.name}`, `/_next/static/css/${full.name}`));
  const kb = (s) => `${(s.length / 1024).toFixed(0)} KB`;
  console.log(`[sheet-order] public ${small.name} ${kb(small.css)} · full ${full.name} ${kb(full.css)} → ${out.replace(WEB, '.')}`);
}
