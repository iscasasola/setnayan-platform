/**
 * 🕊 A christening planned from nothing by a first-time parent, on a phone (walk, 2 Jan 2027).
 *   · "For · You" is never the celebrant of a type that cannot be theirs: the wizard asks whose christening it is;
 *   · a christening has a church and a handaan: Event settings asks both places, and the guests read both.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSelfSubject, buildUnspecifiedSubject, isForYourself } from './create-subjects';
import { resolveEventVenues, setsTwoPlaces, venueLabelOf } from './event-venues';
import { resolveSiteBodyPlan } from './site-body-plan';
import type { InvitationWidgetRow } from './invitation-widgets';
import { withheldVenue } from './venue-disclosure';
import { firstRunStepWords } from './first-run-path';
import { stripComments } from './strip-comments';

const code = (p: string) => stripComments(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

test('"For you" is the celebrant only of a type that can be yours', () => {
  const you = buildSelfSubject('Mara Villanueva');
  assert.equal(isForYourself({ forWhom: ['someone'] }, you), false, 'a christening is somebody else’s');
  assert.equal(isForYourself({ forWhom: ['self', 'someone'] }, you), true, 'a birthday can be yours');
  assert.equal(isForYourself({ forWhom: null }, you), true, 'no rule on file reads as before');
  assert.equal(isForYourself({ forWhom: ['self', 'someone'] }, buildUnspecifiedSubject()), false);
  assert.equal(isForYourself({ forWhom: ['self'] }, null), false);
  const picker = code('app/dashboard/(account)/create-event/_components/event-type-picker.tsx');
  assert.match(picker, /forSelf: isForYourself\(type, subject\),/, 'the wizard is handed it');
  assert.match(picker, /\{isForYourself\(selected, subject\) && pickerAsksHonoree/, 'the grid’s own form too');
});

test('a christening sets two places, a birthday one', () => {
  assert.equal(setsTwoPlaces('christening', false), true);
  assert.equal(setsTwoPlaces('wedding', true), true);
  assert.equal(setsTwoPlaces('anniversary', true), true, 'two people’s day, as before');
  for (const t of ['birthday', 'debut', 'corporate', 'wake']) assert.equal(setsTwoPlaces(t, false), false, t);
  const load = code('app/dashboard/[eventId]/launch/_components/details-your-event-load.tsx');
  assert.match(load, /const slots: VenueSlot\[\] = setsTwoPlaces\(row\.event_type, words\.twoPeople\)/);
  const parts = code('app/dashboard/[eventId]/launch/_components/details-your-event-parts.tsx');
  assert.match(parts, /single=\{input\.venues\.slots\.length === 1\}/, 'the picture names them by the places asked');
  const none = { ceremony: null, reception: null };
  const both = resolveEventVenues(none, { event_type: 'christening', std_film_ceremony_name: 'San Roque Parish', std_film_venue_name: 'Lola’s Garden' });
  assert.deepEqual(both.map((v) => [venueLabelOf(v), v.name]), [['Ceremony', 'San Roque Parish'], ['Reception', 'Lola’s Garden']]);
  const one = resolveEventVenues(none, { event_type: 'christening', std_film_venue_name: 'Lola’s Garden' });
  assert.deepEqual(one.map(venueLabelOf), ['Ceremony & Reception'], 'one place typed before reads as it did');
  const saved = resolveEventVenues(none, { event_type: 'christening', std_film_venue_name: 'Lola’s Garden', venue_address: '8 Mango St', venue_latitude: 14.1, venue_longitude: 121.1 });
  assert.deepEqual(saved.map((v) => [v.address, v.latitude, v.longitude]), [['8 Mango St', 14.1, 121.1]], 'and keeps its address and its map');
  // Before a guest replies, both places keep their name and hold back the address and the pin.
  const event = { venue_address: '8 Mango St', venue_latitude: 14.1, venue_longitude: 121.1, ceremony_venue_address: '1 Church Rd', ceremony_venue_latitude: 14.2, ceremony_venue_longitude: 121.2 };
  const closed = withheldVenue({ ...event, venues: resolveEventVenues(none, { ...event, event_type: 'christening', std_film_ceremony_name: 'San Roque Parish', std_film_venue_name: 'Lola’s Garden' }) });
  assert.deepEqual(closed.venues?.map((v) => [v.name, v.address, v.latitude]), [['San Roque Parish', null, null], ['Lola’s Garden', null, null]]);
  assert.deepEqual([closed.venue_address, closed.ceremony_venue_address, closed.ceremony_venue_latitude, closed.ceremony_venue_longitude], [null, null, null, null]);
  // A shop reads its places through one gate, whatever the kind of event: it opens for all of them or for none.
  const gate = code('lib/shop-places.server.ts').split('export async function readShopPlaces')[1]?.split('export type')[0] ?? '';
  assert.match(gate, /reconcileStageWithPayload\(may\.gate\.stage, may\.brief\) !== 'unlocked'\) return null;\s+return \(await readEventPlaces\(eventId\)\)/);
  assert.doesNotMatch(gate, /ceremony|event_type/);
});

test('a christening’s page has no love story, in the Maker’s canvas too', () => {
  const widgets = ['our_love_story', 'our_photos'].map(
    (t, i) => ({ widget_id: t, widget_type: t, is_always_on: false, is_visible: true, mode: 'auto', audience: 'public', display_order: i, config_json: null }) as unknown as InvitationWidgetRow,
  );
  const types = (loveStory: boolean) => {
    // `content: {}` is the Maker's canvas: an empty scene keeps its place there.
    const plan = resolveSiteBodyPlan({
      identity: 'anonymous', phasesEnabled: true, lifecyclePhase: 'save_the_date', stdFilm: false, isSample: false, hasHeroMedia: false,
      hasBgMusic: false, liveMediaPublic: false, widgets, openBrowse: false, content: {}, weddingOnlyParts: { love_story: loveStory, save_the_date_film: false },
    });
    return [plan.publicSafeWidgets.map((w) => w.widget_type), plan.hideableInOrder.map((w) => w.widget_type)].map((l) => l.includes('our_love_story'));
  };
  assert.deepEqual(types(false), [false, false]);
  assert.deepEqual(types(true), [true, true], 'two people keep theirs');
});

test('a planning step reads in full on a phone', () => {
  const agenda = code('app/dashboard/[eventId]/schedule/_components/preparation-agenda.tsx');
  const title = agenda.slice(0, agenda.indexOf('{item.title}</p>')).split('<p className=').pop() ?? '';
  assert.match(title, /overflow-wrap:anywhere/);
  assert.doesNotMatch(title, /truncate|line-clamp/);
});

test('the step line never shrinks its own count, and a first sign-in has nothing to pick up', () => {
  assert.equal(firstRunStepWords(2, null), 'Step 2', 'the run’s length isn’t known before a type is picked');
  assert.equal(firstRunStepWords(3, 5), 'Step 3 of 5');
  assert.match(code('lib/first-run-resume.server.ts'), /return resume\.step > 1 \? [^;]+ : resume\.href;/);
});

test('"Change who it’s for" opens the page at that row, not at the bottom', () => {
  assert.match(code('app/onboarding/[type]/_components/generic-onboarding.tsx'), /'\/dashboard\/create-event#who-for'/);
  assert.match(code('app/dashboard/(account)/create-event/_components/event-type-picker.tsx'), /id="who-for" data-create-for-row/);
});
