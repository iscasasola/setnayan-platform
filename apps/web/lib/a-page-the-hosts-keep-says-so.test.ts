/** A page that belongs to the hosts says so to a helper: never an empty list, a form that is refused, or another page. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(process.cwd(), 'app/dashboard/[eventId]', f), 'utf8');
const before = (page: string, first: string, later: string) => {
  const a = page.indexOf(first);
  assert.ok(a > 0, first);
  assert.ok(a < page.indexOf(later), `${later} comes before the answer`);
};

test('Disputes is filed and read by the hosts; nothing is read or swept before the answer', () => {
  const page = read('disputes/page.tsx');
  assert.match(page, /if \(member\.error\) return <AccessUnread title="Disputes" \/>;/, 'a check that failed is not a no');
  before(page, "?.member_type !== 'couple') {", 'await sweepEscalateStaleFlags(');
  before(page, "?.member_type !== 'couple') {", ".from('force_majeure_flags')");
  assert.match(read('vendors/_components/booked-row.tsx'), /if \(!viewerBooks && \([^)]*v\.key === 'dispute'\)\) return null;/);
});

test('Event services asks what its order asks, before a price is read', () => {
  const page = read('studio/website-pro/page.tsx');
  before(page, 'if (kept) return kept;', 'readEventServices(eventId)');
  assert.match(read('_components/hosts-only-page.tsx'), /limitedHelperRefusal\(eventId, null\)/);
  assert.match(read('checkout/actions.ts'), /await refuseLimitedHelper\(formData\.get\('event_id'\), null\);/);
});

test('Event Details is closed to a helper with every part saved Off', () => {
  before(read('details/page.tsx'), 'if (!viewer.isCouple && everyPartIsSavedOff(viewer.delegatePermissions)) {', 'loadPeopleWithAccess(eventId');
});

test('an address of the hosts’ page answers a helper with their own access, never another page', () => {
  const page = read('hosts/page.tsx');
  assert.doesNotMatch(page, /redirect\('\/dashboard'\)/);
  assert.match(page, /if \(viewer\.isCouple \|\| \(!isDelegateWithoutArea\(viewer, 'guest_list'\) && \(await limitedHelperRefusal\(eventId, null\)\) === null\)\) \{\s*redirect\(`\/dashboard\/\$\{eventId\}\/guests`\);/);
  // The same list as the sheet on Home, every part, from the same builder.
  assert.match(page, /const access = ownAccessOf\(\{/);
  assert.match(page, /<YourAccess access=\{access\} eventId=\{eventId\} \/>/);
});
