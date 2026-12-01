import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const { renderSiteBodyFixture } = require('../../lib/site-body-fixture-render');
const { siteBodyFixtureProps } = require('../../lib/site-body-fixture');
// Real photos are not reachable here: each shot is a plain tinted square.
const tile = (i: number) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="hsl(${(i * 37) % 360} 30% 62%)"/></svg>`)}`;
async function main() {
  const [out, tag] = process.argv.slice(2);
  const base = siteBodyFixtureProps();
  const shots = Array.from({ length: 14 }, (_, i) => ({ id: `s${i}`, url: tile(i), capturedAt: null }));
  const early = { ...base.identity, earlyOwnShots: true, guestOwnShots: { shots, total: 14 } };
  const pages: Record<string, any> = {
    'guest-std': { identity: early, lifecyclePhase: 'save_the_date' },
    'couple-preview-rsvp': { lifecyclePhase: 'rsvp' },
  };
  for (const [k, v] of Object.entries(pages)) {
    const html = await renderSiteBodyFixture(v);
    for (const theme of ['light', 'dark']) {
      writeFileSync(join(out, `${tag}-${k}-${theme}.html`), `<!doctype html><html lang="en"${theme === 'dark' ? ' class="dark"' : ''}><head><meta charset="utf8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="fixture.css"></head><body class="bg-cream text-ink"><div class="sn-editorial contents">${html}</div></body></html>`);
    }
    console.log(tag, k, html.length);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
