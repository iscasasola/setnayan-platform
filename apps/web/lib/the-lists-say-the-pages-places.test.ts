/**
 * EVERY LIST SAYS THE SAME PLACE AS THE CLIENT'S PAGE (coordinator, 1 Jan 2027): a booked shop's lists, rows and cards name the
 * ceremony's place and the reception's as the page does, behind the page's own gate; the supplier list follows the page's stage.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { redactBriefForStage, reconcileStageWithPayload } from './event-access-stage';
import { PLACE_CATEGORIES } from './event-venues';
import { withPlaces, type EventYouRun } from './events-you-run';
import { stripComments } from './strip-comments';
import { supplierRows } from '@/app/vendor-dashboard/clients/[eventId]/_components/suppliers-rows';

const WEB = join(__dirname, '..');

const roster = [
  { vendor_name: 'Blue Lake House', category: 'venue' },
  { vendor_name: 'San Agustin', category: 'religious_venue' },
  { vendor_name: 'Church office', category: 'church_fees' },
  { vendor_name: 'Ana Photo', category: 'photographer' },
];
const brief = { event: { venue_name: null, venue_address: null }, vendor_roster: roster };

test('while the fee is due the place keeps its row in the supplier list, and every other supplier keeps its name', () => {
  const { brief: out, withheld } = redactBriefForStage(brief, 'booked_fee_due');
  assert.deepEqual((out.vendor_roster as typeof roster).map((r) => [r.category, r.vendor_name]), [
    ['venue', null],
    ['religious_venue', null],
    ['church_fees', null],
    ['photographer', 'Ana Photo'],
  ]);
  assert.deepEqual(withheld, ['venue']);
  const rows = supplierRows(out.vendor_roster)!;
  assert.equal(rows.length, 4, 'a row without a name is still a booked supplier');
  assert.ok(rows.every((r) => r.name.trim() && !/null/.test(r.name + r.key)));
  assert.equal(rows[0]!.service, null, 'the service is said once');
  assert.equal(rows[3]!.name, 'Ana Photo');
  assert.deepEqual(supplierRows([{ vendor_name: { a: 1 }, category: 'venue' }, { category: 'venue' }]), [], 'a name is a text or null, nothing else');
  assert.equal(roster[0]!.vendor_name, 'Blue Lake House', 'the brief itself is not changed');
});

test('an open stage changes nothing, and a list that was not sent stays not sent', () => {
  assert.equal(redactBriefForStage(brief, 'unlocked').brief, brief);
  assert.equal('vendor_roster' in redactBriefForStage({ event: null } as { event: null; vendor_roster?: unknown }, 'booked_fee_due').brief, false);
  assert.equal(reconcileStageWithPayload('unlocked', { withheld: ['venue'] }), 'booked_fee_due');
  assert.deepEqual([...PLACE_CATEGORIES].sort(), ['church_fees', 'religious_venue', 'venue']);
});

test('an event the shop runs says both places in the typed one’s stead', () => {
  const row = { placeLine: 'Wedding · Sat, Dec 12 · Typed Hall', typedPlace: 'Typed Hall' } as EventYouRun;
  assert.equal(withPlaces(row, 'San Agustin · Blue Lake House').placeLine, 'Wedding · Sat, Dec 12 · San Agustin · Blue Lake House');
  assert.equal(withPlaces(row, null), row);
  assert.equal(withPlaces({ ...row, placeLine: 'Wedding', typedPlace: null }, 'San Agustin').placeLine, 'Wedding · San Agustin');
});

test('no reader on the shop’s side says the typed place by itself', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(dir, e.name));
      else if (/\.tsx?$/.test(e.name) && !/\.(test|harness)\.tsx?$/.test(e.name)) files.push(join(dir, e.name));
    }
  };
  walk(join(WEB, 'app/vendor-dashboard'));
  files.push(...['lib/vendor-overview.ts', 'lib/supplier-event-lines.server.ts', 'lib/events-you-run.server.ts'].map((f) => join(WEB, f)));
  const reads = files.filter((f) => /venue_name/.test(stripComments(readFileSync(f, 'utf8')).replace(/\{\{venue_name\}\}/g, '')));
  const silent = reads.filter((f) => !/readListedPlaces\(|readShopPlaces\(|placesOfEvents\(/.test(readFileSync(f, 'utf8'))).map((f) => relative(WEB, f));
  // Their event's small page types the field and never prints it.
  assert.deepEqual(silent, ['app/vendor-dashboard/clients/[eventId]/their-event/[part]/page.tsx']);
});

test('a line that may name two places is said in full, never cut to the first', () => {
  const at = (f: string) => readFileSync(join(WEB, 'app', f), 'utf8');
  assert.match(at('vendor-dashboard/_components/today-v2.tsx'), /eventRowWords\(event\)[\s\S]{0,260}lineWrap="all"/);
  assert.match(at('_components/fold.tsx'), /lineWrap === 'all' \? 'break-words/);
  assert.match(at('vendor-dashboard/_components/body-panel.tsx'), /titleLines === 2 \? 'break-words' : 'truncate'\}`\}>\{sub\}/);
  assert.match(at('vendor-dashboard/_components/events-you-run-rows.tsx'), /where === 'today' \? 'truncate' : 'break-words'/);
  assert.match(at('vendor-dashboard/collections/_components/portfolio-groups.tsx'), /break-words[^>]*>\{a\.sub/);
  const sheet = readFileSync(join(WEB, 'app/vendor-dashboard/customers/_components/day-sheet.tsx'), 'utf8');
  assert.match(sheet, /line=\{r\.line \|\| undefined\}\s+wrap="all"/);
  assert.match(readFileSync(join(WEB, 'app/vendor-dashboard/customers/_components/dates-row.tsx'), 'utf8'), /wrap === 'all' \? 'block break-words'/);
});
