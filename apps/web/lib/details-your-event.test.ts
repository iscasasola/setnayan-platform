/**
 * details-your-event.test.ts — Details › Your event (part 2a) adapts to the
 * event type and edits in place through the shipped writers.
 *
 *   1. Which items an event shows, and every word they carry, come from the
 *      event type — a birthday and a wake read no wedding words (controller
 *      rule 2026-09-29, "THE PLAN ADAPTS TO EVERY EVENT TYPE — BUILT IN").
 *   2. Every editor saves through the writer its existing screen uses (+0
 *      server actions) and sends the couple nowhere (DECISION_LOG "NO 'GO EDIT
 *      IT OVER THERE' LINKS").
 *   3. The march reads ONE order — the invitation's, the print's, the panel's.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { placesToSend } from './sent-from-base';
import { stripComments } from './strip-comments';
import { eventWordsFromProfile } from '@/app/[slug]/_lib/event-words';
import { GENERIC_PROFILE, WAKE_PROFILE, WEDDING_PROFILE, type EventTypeProfile } from '@/lib/event-type-profile';
import { resolveRoleSet } from '@/lib/role-sets';
import {
  dateDisplayOf,
  marchOffered,
  parentsOffered,
  peopleLabels,
  yourEventDateLabel,
  yourEventDone,
  yourEventItems,
  yourEventLabel,
  yourEventUsedOn,
  type YourEventFacts,
  type YourEventKind,
} from './details-your-event';
import { DETAILS_ITEM_GROUPS } from './maker-details-items';

const BIRTHDAY: EventTypeProfile = {
  ...GENERIC_PROFILE,
  eventType: 'birthday',
  terminology: { ...GENERIC_PROFILE.terminology, organizerNoun: 'celebrant', eventWord: 'birthday', celebrantNoun: 'celebrant' },
};
const kindOf = (p: EventTypeProfile): YourEventKind => ({
  words: eventWordsFromProfile(p),
  offeredRoles: resolveRoleSet(p.roleSetKey).offeredRoles,
});
const WEDDING = kindOf(WEDDING_PROFILE);
const NON_WEDDINGS: Array<[string, YourEventKind]> = [
  ['birthday', kindOf(BIRTHDAY)],
  ['wake', kindOf(WAKE_PROFILE)],
];
const WEDDING_WORDS = /\b(wedding|couple|bride|groom|bridal|ninong|ninang|entourage)\b/i;

test('a wedding shows all five, in the navigator’s order, in the “Your event” group', () => {
  assert.deepEqual(yourEventItems(WEDDING), ['names', 'date', 'venues', 'parents', 'march']);
  assert.equal(yourEventLabel('march', WEDDING), 'Wedding March', 'the march is named from EventWords.eventWord');
  assert.equal(yourEventLabel('parents', WEDDING), 'Parents & hosts');
  assert.deepEqual(peopleLabels(WEDDING_PROFILE.terminology.personA, WEDDING_PROFILE.terminology.personB), ['Bride', 'Groom']);
  const group = DETAILS_ITEM_GROUPS.find((g) => g.group === 'event')!;
  // 🗂 2026-10-06 ("EVENT DETAILS IS REBUILT"): Your event is ONE form — Event
  // Name · Date · Venue · E-Gifts (with the thank-you) · Opening Line · Special
  // Message · Event Hub Address · QR. The march (holding Parents & hosts) and
  // the Seat plan are Story & plans' — items with an editor of their own.
  assert.deepEqual([...group.keys], ['names', 'date', 'venues', 'gifts', 'thank-you', 'opening-line', 'special-message', 'address', 'qr']);
  assert.equal(group.form, true);
});

for (const [name, kind] of NON_WEDDINGS) {
  test(`a ${name} shows no wedding-only item and reads no wedding word`, () => {
    const items = yourEventItems(kind);
    assert.ok(!items.includes('march'), `${name}: its role set prints no entourage, so no march`);
    assert.ok(!parentsOffered(kind) && !marchOffered(kind));
    // ONE name (owner 2026-09-29, "yes to all 4") — never a two-name box.
    assert.deepEqual(items, ['names', 'date', 'venues', 'parents']);
    // "Event Name", never "Name"/"Names" (owner 2026-10-06) — the event's name, for every type.
    assert.equal(yourEventLabel('names', kind), 'Event Name');
    const said = [
      ...items.map((k) => yourEventLabel(k, kind)),
      ...items.flatMap((k) => yourEventUsedOn(k, kind)),
      yourEventDateLabel(kind.words),
    ].join(' · ');
    assert.doesNotMatch(said, WEDDING_WORDS, `${name} reads: ${said}`);
    assert.equal(yourEventLabel('parents', kind), 'Hosts');
    assert.equal(peopleLabels(null, null), null);
  });
}

test('the date label is the event’s own word; a solemn event is never promised a countdown', () => {
  assert.equal(yourEventDateLabel(eventWordsFromProfile(BIRTHDAY)), 'Birthday date');
  assert.equal(yourEventDateLabel(WEDDING.words), 'Wedding date');
  assert.ok(yourEventUsedOn('date', WEDDING).includes('The countdown'));
  assert.ok(!yourEventUsedOn('date', kindOf(WAKE_PROFILE)).some((s) => /countdown/i.test(s)));
});

test('"done" is read from what is stored — never a new column', () => {
  const f: YourEventFacts = { names: ['Claire', ''], date: { value: '2026-12-12', dayPrecise: false }, venueCount: 0, parentCount: 0, hostCount: 1, marchLines: 0 };
  assert.equal(yourEventDone('names', f), false, 'one name is not both');
  assert.equal(yourEventDone('names', { ...f, names: ['Claire', 'Indalecio'] }), true);
  assert.equal(yourEventDone('date', f), false, 'a month is not yet a day');
  assert.equal(yourEventDone('date', { ...f, date: { value: '2026-12-12', dayPrecise: true } }), true);
  assert.equal(yourEventDone('venues', f), false);
  assert.equal(yourEventDone('parents', f), true, 'a host is enough — parents are optional');
  assert.equal(yourEventDone('march', f), false);
  assert.equal(dateDisplayOf('2026-12-12', 'day'), 'December 12, 2026');
  assert.equal(dateDisplayOf('2026-12-01', 'month'), 'December 2026');
  assert.equal(dateDisplayOf(null, 'day'), null);
});

// ── by source: the writers, the in-place rule, the one order ─────────────────

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const L = 'app/dashboard/[eventId]/launch/_components/';
const EDITORS = read(`${L}details-your-event.tsx`);
const PARTS = read(`${L}details-your-event-parts.tsx`);
// The facts read lives apart from the JSX since train m (Home reads it too): one LOAD, both files.
const LOAD = read(`${L}details-your-event-load.tsx`) + read(`${L}details-your-event-facts.ts`);

test('every editor saves through a door that already exists — +0 server actions', () => {
  assert.doesNotMatch(EDITORS, /['"]use server['"]/);
  // ✍ The names and the date are DRAFTED (owner 2026-10-01, "wait for apply") —
  // through the one draft door; nothing else (region, feel, birth data) is posted.
  assert.match(EDITORS, /makerSave\(\(\) => hubDraftAction\(eventId, fd\), requestMakerRefresh\)/, 'names and date: the Event Hub draft');
  assert.match(EDITORS, /const events = coupleNameColumns\(a, b, order\);/, 'names: the Personalization writer’s own composition, in the event’s order');
  assert.doesNotMatch(EDITORS, /fd\.set\('region'|fd\.set\('mood_feel_key'/, 'the draft carries the names only');
  assert.match(EDITORS, /<GovernedFields[\s\S]*?only=\{\['date'\]\}[\s\S]*?proposal=\{proposal\}/, 'date: the governed row, conflict preview and all');
  // 🗓 …but the DATE saves to the event at once (owner 2026-11-05, "it shouldn't rely on the hub").
  assert.match(EDITORS, /saveDate\(`\$\{m\}-01`, 'month'\)/, 'a month saves with its precision');
  assert.match(EDITORS, /makerSave\(\(\) => updateEventDate\(fd\), NO_SECOND_RENDER\)/, 'the date: the event’s one live door'); 
  // 📍 The venues are DRAFTED too (owner 2026-10-04, "venues wait for Apply"):
  // the same draft door, the columns the hub already reads — never a live write.
  assert.doesNotMatch(EDITORS, /saveAllStdContent/, 'venues: a live write from inside the Maker');
  assert.match(EDITORS, /const refused = await draftFacts\(eventId, events\);/, 'venues: the Event Hub draft');
  assert.match(EDITORS, /const \{ events, places: sending \} = placesToSend\(typedSlots, values, kept\.current,/, 'venues: the typed names the hub already reads');
  // "Help me choose" is the shipped finder's ranking and words, in the three parts.
  const finder = read(`${L}details-date-finder.tsx`);
  assert.match(finder, /from '\.\.\/\.\.\/find-date\/_components\/find-your-date'/);
  assert.match(finder, /rankWithPin\(m\.dates, pinned\)/);
  assert.match(EDITORS, /<FindDatePicked matrix=\{matrix\}/, 'the picked day and "Use" are on the right');
  assert.match(EDITORS, /<FindDateCandidates matrix=\{matrix\} \/>/, 'the candidate days are in the middle');
});

test('nothing in Your event sends the couple elsewhere to finish it', () => {
  for (const [name, src] of [['editors', EDITORS], ['parts', PARTS]] as const) {
    assert.doesNotMatch(src, /<Link\b|href=|↗/, `${name}: a link-out`);
  }
  for (const f of ['details-date-finder.tsx', 'details-march.tsx', 'details-people.tsx']) {
    assert.doesNotMatch(read(`${L}${f}`), /<Link\b|href=|↗/, `${f}: a link-out`);
  }
  const governed = read('app/dashboard/[eventId]/details/_components/governed-fields.tsx');
  assert.match(governed, /\{embedded \? null : \(\s*<p className="text-\[12px\] text-ink\/70">\s*Need a flexible window/, 'in place, the date row drops "More date options"');
});

test('no typed wedding word in the Your event editors and parts', () => {
  // What a person reads: string literals and JSX text — not import paths.
  const strings = (src: string) =>
    [...src.replace(/^import[^;]*;$/gm, '').matchAll(/'[^'\n]*'|"[^"\n]*"|`[^`]*`|>[^<>{}]+</g)].map((m) => m[0]);
  const TYPED = /\b(wedding|couple|bride|groom|bridal)\b/i;
  for (const [name, src] of [['editors', EDITORS], ['parts', PARTS]] as const) {
    const hits = strings(src).filter((s) => TYPED.test(s));
    assert.deepEqual(hits, [], `${name} types a wedding word: ${hits.join(' | ')}`);
  }
});

test('the march reads ONE order: the invitation’s, The Entourage card’s, the panel’s', () => {
  // 🚶 The march reads the invitation's own loader, in its march form (the couple's sides too, owner 2026-10-06).
  // (Since 2026-10-06 its own read beside the invitation's — the "Not walking" tray rides with it — built by the SAME builder.)
  assert.match(LOAD, /loadMarch\(admin, eventId\)/, 'the march maker reads the march loader');
  assert.match(read('app/[slug]/_lib/loaders.ts'), /buildEntourage\(these, order, names, style, \{ march: true(?:, own)? \}\)/, 'the march is not the invitation’s builder');
  assert.match(LOAD, /sections: marchSections\(groups\)/, 'the maker is not handed the march the loader read');
  assert.match(read('lib/march-sections.ts'), /export function marchSections\(groups: readonly EntourageGroup\[\]\): MarchSection\[\]/);
  const loaders = read('app/[slug]/_lib/loaders.ts');
  // (The rows carry the "Not walking" mark since 2026-10-06 — a mark only the walking order reads; the ORDER argument is unchanged.)
  // (Since 2026-10-27 the built groups pass through `entourageWithProxies` — "(represented by …)"; the order is untouched.)
  // (Since 2026-12-03 the rows are `printed` — the same rows, linked seats wearing their person's profile name.)
  assert.match(loaders, /(?:return buildEntourage|return entourageWithProxies\(\s*buildEntourage)\(\s*printed\.map\([^\n]*not_walking: true[^\n]*\),\s*await sectionOrderAhead,/);
  assert.match(loaders, /const printed = wearProfileNames\(\(data \?\? \[\]\) as EntourageGuestRow\[\], await linkedAhead\);/);
  // …and that order is still the ONE saved order: started beside the guest read (2026-10-12), awaited here.
  assert.match(loaders, /const sectionOrderAhead = startAhead\(loadEntourageSectionOrder\(admin, eventId\)\);/);
  // (+ the couple's role words since 2026-09-30 — words only, the ORDER argument is unchanged.)
  assert.match(read('lib/print-set.server.ts'), /buildEntourage\(rows, await loadEntourageSectionOrder\(admin, eventId\)(, names(, style)?)?\)/);
  // The maker's sections follow the couple's own section order — the printed one, the couple's sides in their place.
  // 🏷 (+ the couple's own groups in their saved place since 2026-10-29 — `marchOrderKeys` is `orderedGroupKeys` + them.)
  assert.match(read('lib/entourage.ts'), /export function marchGroupKeys\(saved\?: readonly string\[\] \| null, own: readonly string\[\] = \[\]\): string\[\] \{\s*const middle = marchOrderKeys\(saved, own\)/);
  assert.match(read('lib/entourage.ts'), /export function marchOrderKeys\([^)]*\): string\[\] \{\s*const out = orderedGroupKeys\(saved\);/);
  assert.match(read('lib/entourage.ts'), /opts\?\.march \? marchGroupKeys\(sectionOrder, own\.map\(\(g\) => g\.key\)\) : orderedGroupKeys\(sectionOrder\)/);
  // The guest's own line is built from the same groups the section prints.
  const body = read('app/[slug]/_components/site-body.tsx');
  assert.match(body, /marchPlace=\{isMakerCanvas \? null : marchPlaceOf\(entourage, guest\?\.guest_id\)\}/);
  const dress = read('app/[slug]/_components/dress-code-widget.tsx');
  assert.equal((dress.match(/You are \{/g) ?? []).length, 1, 'the role is named by the ONE shipped "You are" line');
  assert.equal((dress.match(/\{marchPlaceLine\(march\)\}/g) ?? []).length, 1, 'the march line sits under it');
  assert.match(dress, /\{mine \|\| march \? \(/, 'a walker with no outfit line still gets the panel');
});

test('walking alone (a name dragged out of its pair) happens IN PLACE — the Guest list’s own unpair, no navigation', () => {
  const actions = read('app/dashboard/[eventId]/guests/pair-actions.ts');
  const unpair = actions.slice(actions.indexOf('export async function unpairGuestAction('));
  assert.match(unpair, /const inPlace = mode === 'in-place';/);
  // In place, a refusal is THROWN (said by the caller) and success RETURNS — both before any redirect.
  assert.match(unpair, /if \(inPlace\) throw new Error\([^)]*\);\s*redirect\(/);
  assert.match(unpair, /if \(inPlace\) \{[\s\S]*?return;\s*\}\s*redirect\(backToList\(eventId, \{ unpaired: '1' \}\)\);/);
  // The Maker's march calls that same action — since 2026-10-06 at ✓ Apply (owner: *"Wait for apply"*),
  // through the one dispatch that replays the drafted steps.
  const march = read('app/dashboard/[eventId]/guests/march-step.ts');
  assert.match(march, /import \{ unpairGuestAction \} from '\.\/pair-actions';/);
  // 🚶 Since 2026-10-06 a name dragged out of its pair splits it: the same action, in place.
  assert.match(march, /await unpairGuestAction\(eventId, step\.guest, 'in-place'\);/);
  // …and the Guest list's rows no longer offer it at all (owner 2026-09-30:
  // "walks with" lives only in the Maker's Wedding March).
  const roster = read('app/dashboard/[eventId]/guests/_components/guests-screen.tsx');
  assert.doesNotMatch(roster, /unpairGuestAction/);
});

test('/find-date lands on Home with the date finder up — for a couple whose event has an Event Hub', () => {
  const page = read('app/dashboard/[eventId]/find-date/page.tsx');
  assert.match(page, /\.eq\('member_type', 'couple'\)/);
  assert.match(page, /if \(coupleRes\.data && surfaceEnabled\(profile, 'website'\)\) \{\s*redirect\(dateFinderHref\(eventId\)\);/);
  // Everyone else keeps the page.
  assert.match(page, /return <FindYourDate eventId=\{eventId\} matrix=\{matrix\} \/>;/);
  const launch = read('app/dashboard/[eventId]/launch/page.tsx');
  assert.match(launch, /helpFirst: one\(search\.date\) === 'help',/);
  // Both halves of the date item open on the same mode.
  assert.equal((EDITORS.match(/useDateState\(helpFirst\)/g) ?? []).length, 2);
  // …through part 3's one piece mechanism, under the item's own key.
  const finder = read(`${L}details-date-finder.tsx`);
  assert.match(finder, /useDetailsPiece\('date'\)/);
  assert.match(finder, /if \(!piece\) return \{ mode: helpFirst \? 'help' : 'have', pick: null, pin: null \};/);
});

// ── owner 2026-09-29 "yes to all 4": (3) one name · (4) a street address per venue ──

test('(3) a one-person event’s Name writes display_name ALONE — the column the hero, prints and passes read', () => {
  const actions = read('app/dashboard/[eventId]/actions.ts');
  const branch = actions.slice(actions.indexOf("if (formData.has('celebrant_name')) {"));
  assert.ok(branch.length > 0, 'the celebrant-name door is gone');
  const body = branch.slice(0, branch.indexOf('return { ok: true };'));
  assert.match(body, /\.update\(\{ display_name: name \}\)/);
  assert.doesNotMatch(body, /bride_name|groom_name|region|mood_feel_key|estimated_budget|partner_a_birth/, 'the one-name door writes another column');
  // It sits AFTER the host check, BEFORE the full form's writes.
  const fn = actions.slice(actions.indexOf('export async function updateEventMatchCriteria('));
  assert.ok(fn.indexOf("formData.has('celebrant_name')") > fn.indexOf("return { ok: false, code: 'unauthorized', message: 'You are not a host on this event' };"));
  assert.ok(fn.indexOf("formData.has('celebrant_name')") < fn.indexOf('const updatePatch'));
  // The Maker's editor drafts display_name ALONE (owner 2026-10-01, "wait for apply") — the same one column.
  assert.match(EDITORS, /draftFacts\(eventId, \{ display_name: typed \}\)/);
  assert.match(LOAD, /oneName: people\s*\? null/);
});

test('(4) each venue takes a street address — reception reuses venue_address, the ceremony gets ONE column', () => {
  const std = read('app/dashboard/[eventId]/studio/save-the-date/actions.ts');
  assert.match(std, /patch\.venue_address = v;/);
  assert.match(std, /patch\.ceremony_venue_address = v;/);
  // Drafted since 2026-10-04 (owner: venues wait for Apply) — into the same two columns.
  const at = (slot: string, name: string, address: string) => ({ slot, columns: { name, address, lat: `${slot}_lat`, lng: `${slot}_lng` } });
  const sent = placesToSend(
    [at('ceremony', 'std_film_ceremony_name', 'ceremony_venue_address'), at('reception', 'std_film_venue_name', 'venue_address')],
    { ceremony: { name: 'Old Chapel', address: ' 1 Lab St ', pin: null }, reception: { name: 'Garden Hall', address: ' ', pin: null } },
    {},
    () => true,
  ).events;
  assert.deepEqual([sent.ceremony_venue_address, sent.venue_address], ['1 Lab St', null]);
  assert.match(LOAD, /columns: CEREMONY_COLUMNS,\s*typed: row\.std_film_ceremony_name \?\? '',\s*address: row\.ceremony_venue_address \?\? ''/);
  assert.match(LOAD, /columns: RECEPTION_COLUMNS,\s*typed: row\.std_film_venue_name \?\? '',\s*address: row\.venue_address \?\? ''/);
  assert.match(LOAD, /address: 'ceremony_venue_address',/);
  assert.match(LOAD, /address: 'venue_address',/);
});

test('(4) the ceremony’s typed address reaches maps — and closes until the guest replies', async () => {
  const { resolveEventVenues } = await import('./event-venues');
  const { withheldVenue } = await import('./venue-disclosure');
  const none = { ceremony: null, reception: null };
  const [ceremony] = resolveEventVenues(none, {
    std_film_ceremony_name: 'Santuario de San Vicente',
    ceremony_venue_address: '1 Tandang Sora Ave, Quezon City',
    venue_name: 'Seda Vertis North',
    venue_address: 'North Ave cor. EDSA, Quezon City',
  });
  assert.equal(ceremony?.role, 'ceremony');
  assert.equal(ceremony?.address, '1 Tandang Sora Ave, Quezon City');
  const shut = withheldVenue({ ceremony_venue_address: 'x', venue_address: 'y', venues: [ceremony!] });
  assert.equal(shut.ceremony_venue_address, null, 'the ceremony street address leaks before the reply');
  assert.equal(shut.venue_address, null);
  assert.equal(shut.venues?.[0]?.address, null);
  assert.equal(shut.venues?.[0]?.name, 'Santuario de San Vicente', 'the name stays, as it always has');
  // …and every guest-facing read that resolves venues asks for the column. (`app/[slug]/hub/page.tsx` left this list:
  // one bar per stage, 20 Nov 2026 — /hub draws nothing, it redirects to the event page's tab (`dayHubLanding`), so
  // it resolves no venue; the event page's read is `loaders.ts`.)
  for (const f of ['app/[slug]/_lib/loaders.ts', 'lib/guest-reminder-emails.ts']) {
    assert.match(read(f), /ceremony_venue_address/, `${f} does not read the ceremony address`);
  }
});

test('(4) the migration grants the column, rebuilds events_host, and holds nothing for anon', () => {
  const sql = readFileSync(join(WEB, '..', '..', 'supabase', 'migrations', '20271252997367_ceremony_venue_address.sql'), 'utf8');
  assert.match(sql, /ADD COLUMN IF NOT EXISTS ceremony_venue_address TEXT;/);
  assert.match(sql, /GRANT SELECT \(ceremony_venue_address\) ON public\.events TO authenticated;/);
  assert.match(sql, /GRANT UPDATE \(ceremony_venue_address\) ON public\.events TO authenticated;/);
  assert.match(sql, /CREATE VIEW public\.events_host/);
  assert.match(sql, /IF has_column_privilege\('anon', 'public\.events', 'ceremony_venue_address', 'SELECT'\) THEN/);
  assert.doesNotMatch(sql, /ADD COLUMN[^;]*venue_address TEXT[^;]*;[\s\S]*ADD COLUMN/, 'a second address column');
});
