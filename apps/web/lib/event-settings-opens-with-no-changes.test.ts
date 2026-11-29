/**
 * event-settings-opens-with-no-changes.test.ts — walkthrough 29 Nov (2c3128b), N3: Event Settings opened on
 * "Apply 9 changes" with nothing edited. The count is the Event Hub draft's (`summarizeHubDraft`), and two things made
 * an untouched value count:
 *   1 · the default comparison held the LIVE value raw against the SANITIZED drafted one — "Ana " vs "Ana", a love
 *       story's moments read whole vs as stored, jsonb's own key order;
 *   2 · Reply by (`guest_list_edit_deadline`) is drafted but was never read into live, so a drafted date equal to the
 *       live one counted forever.
 * Re-drafting exactly what is live must count 0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import {
  HUB_DRAFT_EVENT_COLUMNS,
  sanitizeHubDraftEventValue,
  summarizeHubDraft,
  type HubDraft,
  type HubLiveState,
} from '@/lib/hub-draft';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

/** A live event as the database hands it back: stray spaces, jsonb key order, a numeric pin as text. */
const LIVE_EVENTS: Record<string, unknown> = {
  display_name: 'Ana & Ben ',
  bride_name: ' Ana',
  groom_name: 'Ben',
  special_message: 'Welcome! ',
  what_to_bring: '',
  together_since: '2019 ',
  love_story: { heading: 'Us', moments: [{ year: '2015', title: 'Met', body: 'At school' }] },
  dress_code_config: { women: 'Gowns', men: 'Barong', note: null },
  photo_moments_config: { b: 1, a: 2 },
  std_film_venue_name: 'Seda ',
  venue_address: 'BGC',
  venue_latitude: '14.5541000',
  std_film_venue_city: 'Taguig',
  pabuya_message: 'Salamat',
  guest_list_edit_deadline: '2026-12-01',
  ceremony_time: '15:00',
};
const LIVE: HubLiveState = { slug: 'ana-ben', events: LIVE_EVENTS, widgets: [] } as unknown as HubLiveState;

/** What every editor would draft if the couple pressed Save on the value it shows: live, through the sanitizer. */
function redraftOfLive(live: Record<string, unknown>): HubDraft {
  const events: Record<string, unknown> = {};
  for (const c of HUB_DRAFT_EVENT_COLUMNS) {
    if (!(c in live)) continue;
    const v = sanitizeHubDraftEventValue(c, JSON.parse(JSON.stringify(live[c])));
    if (v !== undefined) events[c] = v;
  }
  // jsonb hands the draft's own objects back in ITS key order, not the live row's.
  const reorder = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(reorder) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reorder(x)])) : v;
  return { v: 1, events: reorder(events) as HubDraft['events'], widgets: {}, history: [] };
}

test('re-drafting what is live counts 0 changes — the Apply button says nothing to apply', () => {
  const s = summarizeHubDraft(redraftOfLive(LIVE_EVENTS), LIVE, false);
  assert.equal(s.changeCount, 0, `an untouched value counted as a change (${s.changeCount})`);
  assert.equal(s.hasChanges, false);
});

test('a real edit still counts — the fix does not hide changes', () => {
  const d = redraftOfLive(LIVE_EVENTS);
  d.events.special_message = 'Welcome, family!';
  d.events.guest_list_edit_deadline = '2026-12-05';
  assert.equal(summarizeHubDraft(d, LIVE, false).changeCount, 2);
});

test('the live read carries Reply by, through the client its grant allows, and an unread one is never a guess', () => {
  const store = code('lib/hub-draft-store.ts');
  const fn = store.slice(store.indexOf('export async function readHubLiveState'), store.indexOf('export type HubDraftBarData'));
  assert.match(fn, /createAdminClient\(\)\.from\('events'\)\.select\('guest_list_edit_deadline'\)\.eq\('event_id', eventId\)/);
  assert.match(fn, /if \(ev && deadline\.error\) throw/, 'a refused Reply by read is compared as "none"');
  assert.match(fn, /\.\.\.\(ev \? \{ guest_list_edit_deadline:/, 'the admin read is used for an event the session cannot read');
});
