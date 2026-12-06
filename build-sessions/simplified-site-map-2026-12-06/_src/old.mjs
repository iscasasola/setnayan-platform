// The pages that are STILL OLD. Owner, 5 Dec: "make sure to focus on the pages that are still old."
// Source: report.md Appendix C (the 182 old-design screens still kept), joined to:
//   · SITE.draft.md            what the screen is, and its verdict
//   · site.mjs placement       which approved home and tab it folds into, and how it opens
//   · house-layout-map.json    the house template and layout it moves onto (copied from PR #8811)
//   · approved-coverage.json   whether an approved drawing already shows it (corpus search, 6 Dec)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSite, placeArea, KINDS } from './site.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPORT = path.join(HERE, '..', '..', 'consolidation-audit-2026-12-06', 'report.md');
const J = (f) => JSON.parse(fs.readFileSync(path.join(HERE, f), 'utf8'));

/** Appendix C names a few screens by example, or by a wildcard. The SITE.draft row each one stands for. */
const ALIAS = {
  '/claim/*': '/claim/[token]', '/join/crew/*': '/join/crew/[token]', '/papic/demo/*': '/papic/demo/[token]',
  '/help/what-is-setnayan': '/help/[slug]', '/suppliers/wedding/catering': '/suppliers/[event]/[category]',
  '/suppliers/wedding/catering/makati': '/suppliers/[event]/[category]/[city]',
};
const LAYOUT = {
  'list-row-sheet': ['List with a row sheet', 'layout-list-row-sheet.html'], 'record-folds': ['One record with folds', 'layout-record-folds.html'],
  'settings-form': ['Settings form', 'layout-settings-form.html'], 'join-accept': ['Join or accept card', 'layout-join-accept.html'],
  'step-setup': ['Step-by-step setup', 'layout-step-setup.html'], 'maker-tool': ['Maker, full-screen tool', 'layout-maker-tool.html'],
  'guest-hub': ['Guest Event Hub page', 'layout-guest-hub-page.html'], 'live-control': ['Live control room', 'layout-live-control.html'],
  'public-story': ['Public story page', 'layout-public-story.html'], directory: ['Directory, search results', 'layout-directory.html'],
  numbers: ['Numbers, insights', 'layout-numbers.html'], 'public-shop': ['Public shop page', 'layout-public-shop.html'],
  'print-sheet': ['Print sheet', 'layout-print-sheet.html'], pricing: ['Pricing', 'layout-pricing.html'],
};
const APPX = {
  'List with a row sheet': 'list-row-sheet', 'Settings form': 'settings-form', 'One record with folds': 'record-folds', 'Join / accept card': 'join-accept',
  'Maker / full-screen tool': 'maker-tool', 'Step-by-step setup': 'step-setup', 'Guest Event Hub page': 'guest-hub', 'Live control room': 'live-control',
  'Numbers / insights': 'numbers', 'Public story / landing': 'public-story', 'Directory / search results': 'directory', 'Print sheet': 'print-sheet',
  'Public shop page': 'public-shop', Pricing: 'pricing',
};
const PERSON = { public: ['visitor', 'Visitor', 'T-Public'], guest: ['guest', 'Guest', 'T-Guest'], 'app/host': ['host', 'Host', 'T-Host'], supplier: ['supplier', 'Supplier', 'T-Supplier'], admin: ['admin', 'Admin', 'T-Admin'] };
const areaGuess = (u) => (u.startsWith('/admin') ? 'admin' : 'public');

/**
 * How often a person meets the page. An ORDERING RULE for the "what is left to draw" list, not a measured number:
 * 1 a tab's own screen or view · 2 a record or tool opened from a tab's list · 3 set-up, done now and then · 4 rare.
 */
function tier(kind, lane, area) {
  if (kind === 'home' || kind === 'view') return area === 'admin' && !['work', 'money', 'people'].includes(lane) ? 3 : 1;
  if (['print', 'held', 'inner', 'link', 'fwd'].includes(kind) || lane === 'legal') return 4;
  if (kind === 'step') return 3;
  if (['customers', 'messages', 'guests', 'suppliers', 'services', 'work', 'money', 'people', 'event-hub', 'papic', 'memories', 'schedule', 'home', 'budget', 'seating', 'discovery', 'pay'].includes(lane)) return 2;
  return 3;
}
export const TIER = { 1: 'A tab\'s own screen', 2: 'Opened from a tab\'s list', 3: 'Set-up, now and then', 4: 'Rare' };

export function oldPages() {
  const site = readSite();
  const map = J('house-layout-map.json');
  const layoutOf = new Map();
  for (const [k, v] of Object.entries(map.layouts)) for (const r of v) layoutOf.set(r.url, { key: k });
  for (const r of map.other) layoutOf.set(r.url, { other: r.why });
  let coverage = new Map();
  if (fs.existsSync(path.join(HERE, 'approved-coverage.json'))) coverage = new Map(J('approved-coverage.json').map((c) => [c.url, c]));

  const rowOf = new Map(); const placedIn = new Map();
  for (const area of Object.keys(PERSON)) {
    const p = placeArea(site, area);
    for (const r of site[area]) rowOf.set(r.url, { ...r, area });
    for (const g of p.groups) { for (const r of g.kept) placedIn.set(r.url, { group: g.title, kind: r.kind }); for (const r of g.fwd) placedIn.set(r.url, { group: g.title, kind: 'view', fwd: r.target }); }
  }
  const rep = fs.readFileSync(REPORT, 'utf8');
  const app = rep.slice(rep.indexOf('## Appendix C'));
  const out = []; const seen = new Set();
  for (const line of app.split('\n')) {
    if (!line.startsWith('| ') || line.startsWith('| Layout') || line.startsWith('|---')) continue;
    const c = line.split('|').map((x) => x.trim());
    for (const m of c[2].matchAll(/`([^`]+)`/g)) {
      const url = m[1]; const base = ALIAS[url] || url;
      const r = rowOf.get(base);
      const area = r ? r.area : areaGuess(url);
      const [pkey, pname, template] = PERSON[area];
      const pl = placedIn.get(base);
      const lm = layoutOf.get(base);
      const key = lm?.key || APPX[c[1]];
      const fold = pl || (url === '/admin/badges' ? { group: 'Money', kind: 'view', fwd: '' } : { group: '', kind: 'page' });
      out.push({
        url, base, area, pkey, pname, template,
        what: r ? r.reason : 'Appendix C names this screen; SITE.draft has no row of this name.',
        verdict: r ? r.verdict : '',
        group: fold.group, kind: fold.kind, fwd: fold.fwd || '',
        layout: key ? LAYOUT[key] : null, layoutOther: !key ? (lm?.other || c[1]) : '', layoutFrom: lm ? 'map' : 'appendix',
        cover: coverage.get(url) || null,
        tier: tier(fold.kind, r?.lane || '', area),
        dup: seen.has(base),
      });
      seen.add(base);
    }
  }
  return out;
}
export { KINDS };
