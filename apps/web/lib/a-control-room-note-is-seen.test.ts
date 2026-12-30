/**
 * A note from the control room reaches the booked emcee: it is refused for anybody else, it rings at once and is never
 * emailed, it stands on top of the day page whichever role they opened it in, and the sender is told only what is true.
 */
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { STAGE_NOTE_SAID, cannotGetNotes, readStageNotes } from './stage-notes';
import { NOTIFICATION_TYPE_LABEL } from './notifications';
import { PUSH_LEVEL } from './push-levels';

type Ctor = { _resolveFilename: (request: string, ...rest: unknown[]) => string; _cache: Record<string, unknown>; new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] } };
const Cjs = (createRequire(import.meta.url)('node:module') as { Module: Ctor }).Module;

const mails: { to: string; kind?: string }[] = [];
const deliveries: unknown[] = [];
const phones: { userId: string }[] = [];
const bell: { user_id: string; type: string; related_url?: string | null }[] = [];
let typeUnknown = false;
let stage = 'unlocked';

const PEOPLE = { owner: 'owner@shop.test', holder: 'holder@shop.test', maker: 'maker@shop.test' } as Record<string, string>;
const ROWS: Record<string, (eq: Record<string, unknown>) => unknown> = {
  vendor_team_members: () => [{ vendor_team_member_id: 'seat-holder', user_id: 'holder', role: 'agent' }],
  chat_threads: () => ({ covering_member_id: null, handled_by_member_id: 'seat-holder' }),
  users: (eq) => ({ email: PEOPLE[String(eq.user_id)], marketing_opt_in: false, display_name: 'Ben' }),
  events: () => ({ display_name: 'Maria & Jose', event_date: null, event_date_precision: null }),
  vendor_profiles: () => ({ user_id: 'owner' }),
  event_vendors: () => [
    { vendor_name: 'Emcee Rico', category: 'host_mc', status: 'contracted', archived_at: null, linked_vendor_profile_id: 'vp-rico', requested_service_ids: [] },
    { vendor_name: 'Shortlisted', category: 'host_mc', status: 'considering', archived_at: null, linked_vendor_profile_id: 'vp-maybe', requested_service_ids: [] },
    { vendor_name: 'Photo', category: 'photographer', status: 'contracted', archived_at: null, linked_vendor_profile_id: 'vp-photo', requested_service_ids: [] },
  ],
  notifications: () => [],
};
const admin = {
  rpc: () => Promise.resolve({ data: ['owner', 'holder'], error: null }),
  from(table: string) {
    const eq: Record<string, unknown> = {};
    const q: Record<string, unknown> = {
      insert(row: { user_id: string; type: string }) {
        if (typeUnknown) return Promise.resolve({ error: { message: 'invalid input value for enum notification_type' } });
        bell.push(row);
        return Promise.resolve({ error: null });
      },
      eq(k: string, v: unknown) {
        eq[k] = v;
        return q;
      },
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: ROWS[table]?.(eq) ?? null, error: null }).then(ok),
    };
    for (const m of ['select', 'is', 'in', 'limit', 'not', 'maybeSingle', 'like', 'gte', 'order']) q[m] = () => q;
    return q;
  },
};
const STUBS: Record<string, unknown> = {
  'server-only': {},
  '@/lib/vendor-event-fee-access.server': { resolveEventFeeGate: async () => ({ stage }) },
  '@/lib/supabase/admin': { createAdminClient: () => admin },
  '@/lib/email': { sendEmail: async (m: { to: string; kind?: string }) => void mails.push(m) },
  '@/lib/email-delivery.server': { recordDelivery: async (d: unknown) => void deliveries.push(d) },
  '@/lib/push-send.server': { isAnyPushConfigured: () => true, sendPushForNotice: async (p: { userId: string }) => void phones.push(p) },
  '@/lib/rsvp-push.server': { pushRsvpReply: async () => undefined },
};
{
  const at = (name: string) => path.join(process.cwd(), `__stub_control_room_note__${name.replace(/\W/g, '_')}.js`);
  for (const [name, exports] of Object.entries(STUBS)) {
    const m = new Cjs(at(name));
    Object.assign(m, { filename: at(name), loaded: true, exports, paths: [] });
    Cjs._cache[at(name)] = m;
  }
  const resolve = Cjs._resolveFilename;
  Cjs._resolveFilename = function (request: string, ...rest: unknown[]) {
    return request in STUBS ? at(request) : resolve.call(this, request, ...rest);
  };
}

let notice: typeof import('./stage-note-notice.server');
before(async () => {
  notice = await import('./stage-note-notice.server');
});
beforeEach(() => {
  mails.length = phones.length = bell.length = 0;
  typeUnknown = false;
  stage = 'unlocked';
});

const send = () => notice.tellOfStageNote({ eventId: 'e1', vendorProfileId: 'vp-rico', body: 'Skip the toast', authorUserId: 'host' });

test('the shop’s owner and whoever holds the client are told, in the app only', async () => {
  assert.equal(await send(), true);
  assert.deepEqual(bell.map((b) => [b.user_id, b.type]), [['owner', 'control_room_note'], ['holder', 'control_room_note']]);
  assert.deepEqual(mails, []);
  assert.equal(PUSH_LEVEL.control_room_note, 'urgent');
  assert.equal(NOTIFICATION_TYPE_LABEL.control_room_note, 'Control room note');
});

test('a database that does not know the new kind yet: the note stands, and nobody is said to have been told', async () => {
  typeUnknown = true;
  assert.equal(await send(), false);
  assert.deepEqual(bell, []);
  assert.doesNotMatch(STAGE_NOTE_SAID.sent_quiet, /notice/i);
  assert.match(STAGE_NOTE_SAID.sent, /notice/i);
});

test('only an emcee who is booked and can open the event may be written to', async () => {
  assert.equal(await notice.mayGetStageNote('e1', 'vp-rico'), true);
  for (const other of ['vp-maybe', 'vp-photo', 'vp-somewhere-else']) assert.equal(await notice.mayGetStageNote('e1', other), false, other);
  stage = 'locked';
  assert.equal(await notice.mayGetStageNote('e1', 'vp-rico'), false);
  assert.equal(cannotGetNotes('Emcee Rico'), 'Emcee Rico can’t get notes here yet.');
});

test('a failed read of the notes is told apart from no notes', async () => {
  const db = (error: unknown) => {
    const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: error ? null : [], error }).then(ok) };
    for (const m of ['select', 'eq', 'order', 'limit']) q[m] = () => q;
    return { from: () => q } as never;
  };
  assert.equal(await readStageNotes(db({ message: 'refused' }), 'e1', 'v1'), null);
  assert.deepEqual(await readStageNotes(db(null), 'e1', 'v1'), []);
});

test('both send boxes ask before they write; the card stands on the day page and no longer inside one role’s script', () => {
  const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), 'utf8');
  const live = 'app/vendor-dashboard/on-the-day/live/[eventId]/';
  for (const action of ['app/dashboard/[eventId]/schedule/stage-note-actions.ts', `${live}_components/stage-notes-actions.ts`]) {
    const s = read(action);
    assert.ok(s.indexOf('mayGetStageNote(eventId, recipient)') > 0 && s.indexOf('mayGetStageNote(eventId, recipient)') < s.indexOf('.insert('), action);
    assert.match(s, /told \? 'sent' : 'sent_quiet'/);
  }
  assert.match(read(`${live}page.tsx`), /notes=\{<StageNotesCard eventId=\{eventId\} notes=\{stageNotes\} \/>\}/);
  assert.match(read(`${live}_components/event-day-body.tsx`), /<EventHubBar \{\.\.\.bar\} \/>\s*\{notes\}/);
  assert.doesNotMatch(read(`${live}_components/stage-script/stage-script.tsx`), /<StageNotesCard/);
});

test('a sent note says so under its box, and a refused one keeps what was typed', () => {
  const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), 'utf8');
  const door = read('app/_actions/stay-registry/schedule.ts');
  assert.match(door, /note: \(q\) => \{\s*const sent = parseNoteFlash\(q\.get\('note'\)\);\s*return sent \? STAGE_NOTE_SAID\[sent\] : null;/);
  assert.match(door, /q\.get\('note'\) === 'error'\s*\? STAGE_NOTE_SAID\.error/);
  assert.match(read('app/dashboard/[eventId]/schedule/_components/tell-the-host.tsx'), /door="schedule\.sendStageNoteFromEvent"[^>]* sayNote /);
});
