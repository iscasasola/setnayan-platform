// Writes the eight boards beside this folder. Run: LUCIDE_ICONS=<lucide-static>/icons node _src/build.mjs
// Fails if a SITE.draft row is left unplaced, if the placement names a URL SITE.draft does not have,
// or if a board names an address that is in neither SITE.draft nor report § 8.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { boards, report, oldRows, drawProblems, drawStats, protoStats } from './boards.mjs';
import { TIER } from './old.mjs';
import { knownUrls } from './site.mjs';

const OUT = process.env.OUT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0;
for (const [who, p] of Object.entries(report.placed)) {
  for (const r of p.unplaced) { console.error(`UNPLACED ${who}: ${r.url}`); bad++; }
  for (const u of p.unknown) { console.error(`NOT IN SITE.draft ${who}: ${u}`); bad++; }
}
for (const d of drawProblems) { console.error(`DRAW ${d}`); bad++; }
const known = knownUrls(report.site);
// Addresses that report § 8 or § 5 names and SITE.draft does not list as a row.
const FROM_REPORT = new Set(['/signin, /sign-in', '/[slug]/e-gifts', 'launch?open=<row>',
  // names report Appendix C uses for a screen (an example or a wildcard of a SITE.draft row)
  '/admin/badges', '/claim/*', '/join/crew/*', '/papic/demo/*', '/help/what-is-setnayan', '/suppliers/wedding/catering', '/suppliers/wedding/catering/makati']);
const norm = (u) => u.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const base = (u) => u.split(/[?#]/)[0];
const knownBase = new Set([...known].flatMap((u) => u.split(/\s*[·,|]\s*|\s+\(/)).map((u) => base(u.trim())).filter((u) => u.startsWith('/')));
for (const fn of boards) {
  const b = fn();
  fs.writeFileSync(path.join(OUT, b.file), b.html);
  const body = b.html.slice(b.html.indexOf('<body>'));
  for (const m of body.matchAll(/<code>(\/[^<]*)<\/code>/g)) {
    const u = norm(m[1]);
    if (known.has(u) || FROM_REPORT.has(u) || knownBase.has(base(u))) continue;
    console.error(`UNKNOWN ADDRESS in ${b.file}: ${u}`); bad++;
  }
  if (/https?:\/\//.test(b.html.replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, ''))) { console.error(`OUTSIDE REQUEST in ${b.file}`); bad++; }
  console.log(b.file, Math.round(b.html.length / 1024) + ' KB');
}
// README: the "Still old, no approved drawing" list, daily-use pages first (see old.mjs for the ordering rule).
const ORDER = ['supplier', 'host', 'guest', 'visitor', 'admin'];
const HAS = { no: 'nothing', pattern: 'a pattern only' };
const need = oldRows.filter((r) => r.cover && r.cover.covered !== 'yes' && !r.dup).sort((a, b) => a.tier - b.tier || ORDER.indexOf(a.pkey) - ORDER.indexOf(b.pkey) || Object.keys(HAS).indexOf(a.cover.covered) - Object.keys(HAS).indexOf(b.cover.covered));
const lines = [];
for (const t of [1, 2, 3, 4]) {
  const rs = need.filter((r) => r.tier === t);
  if (!rs.length) continue;
  lines.push(`**${TIER[t]} (${rs.length})**`, '', '| Address | Person | Folds into | Layout | Exists today |', '|---|---|---|---|---|', ...rs.map((r) => `| \`${r.url}\` | ${r.pname} | ${r.group || 'not placed'} | ${r.layout ? r.layout[0] : 'no layout board'} | ${HAS[r.cover.covered]} |`), '');
}
const readme = path.join(OUT, 'README.md');
if (fs.existsSync(readme)) {
  const txt = fs.readFileSync(readme, 'utf8');
  const a = '<!-- still-old:start -->', b = '<!-- still-old:end -->';
  if (txt.includes(a) && txt.includes(b)) fs.writeFileSync(readme, txt.slice(0, txt.indexOf(a) + a.length) + '\n' + lines.join('\n') + '\n' + txt.slice(txt.indexOf(b)));
}
console.log('still old, no approved drawing:', need.length, 'of', oldRows.length);
console.log('draw boards:', JSON.stringify(drawStats));
console.log('prototype:', JSON.stringify(protoStats));
if (bad) { console.error(`${bad} problem(s)`); process.exit(1); }
