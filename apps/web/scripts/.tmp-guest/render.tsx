import { writeFileSync } from 'node:fs';
const { renderSiteBodyFixtureFull } = require('../../lib/site-body-fixture-render');
const { siteBodyFixtureProps, fixtureWidgets, fixtureStranger } = require('../../lib/site-body-fixture');
async function main() {
  const out = process.argv[2];
  const base = siteBodyFixtureProps();
  const shots = Array.from({ length: 14 }, (_, i) => ({ id: `s${i}`, url: `https://picsum.photos/seed/s${i}/300/300` }));
  const identity = { ...base.identity, earlyOwnShots: true, guestOwnShots: { shots, total: 14 } };
  const variants: Record<string, any> = {
    std: { identity, lifecyclePhase: 'save_the_date' },
    rsvp: { identity, lifecyclePhase: 'rsvp' },
    anonstd: { identity: fixtureStranger(), lifecyclePhase: 'save_the_date' },
  };
  for (const [k, v] of Object.entries(variants)) {
    const d = await renderSiteBodyFixtureFull(v);
    writeFileSync(`${out}/${k}.body.html`, d.html);
    console.log(k, d.html.length, 'complaints', d.complaints.length, d.complaints.slice(0,2));
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
