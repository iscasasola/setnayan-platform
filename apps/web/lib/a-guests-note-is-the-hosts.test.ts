/**
 * THE HOSTS' PRIVATE NOTE, RUN FOR REAL OVER A MADE-UP DATABASE (lib/guest-private-note.server.ts): a host reads and
 * writes it; for anybody else the server's client is never even asked; a read that didn't answer is never an empty note.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

type Member = { event_id: string; user_id: string; member_type: string };
const world = { user: null as string | null, members: [] as Member[], membersRefused: false, notesRefused: false, notes: new Map<string, string | null>(), asked: 0 };

/** Just enough of the query builder: filters are collected, and the answer is given when it is awaited. */
function table(name: string, service: boolean) {
  const eq: Record<string, unknown> = {};
  let patch: { notes: string | null } | null = null;
  let onlyIfNone = false;
  let ids: string[] | null = null;
  const answer = () => {
    if (name === 'event_members') {
      if (world.membersRefused) return { data: null, error: { message: 'refused' } };
      return { data: world.members.filter((m) => Object.entries(eq).every(([k, v]) => m[k as keyof Member] === v)), error: null };
    }
    assert.ok(service, 'the note was asked for in the person’s own session');
    world.asked += 1;
    if (world.notesRefused) return { data: null, error: { message: 'refused' }, count: null };
    if (patch) {
      const id = String(eq.guest_id);
      if (!world.notes.has(id) || (onlyIfNone && world.notes.get(id) !== null)) return { data: [], error: null };
      world.notes.set(id, patch.notes);
      return { data: [{ guest_id: id }], error: null };
    }
    const rows = [...world.notes].filter(([id, n]) => n !== null && (!ids || ids.includes(id))).map(([guest_id, notes]) => ({ guest_id, notes }));
    return { data: rows, error: null, count: rows.length };
  };
  const q: Record<string, unknown> = {
    select: () => q, not: () => q, limit: () => q, order: () => q, range: () => q,
    eq: (k: string, v: unknown) => ((eq[k] = v), q),
    in: (_: string, v: string[]) => ((ids = v), q),
    is: (k: string) => ((onlyIfNone ||= k === 'notes'), q),
    update: (p: { notes: string | null }) => ((patch = p), q),
    then: (ok: (v: unknown) => unknown) => Promise.resolve(answer()).then(ok),
  };
  return q;
}
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (/lib\/supabase\/server$/.test(request))
      return { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: world.user ? { id: world.user } : null } }) }, from: (n: string) => table(n, false) }) };
    if (/lib\/supabase\/admin$/.test(request)) return { createAdminClient: () => ({ from: (n: string) => table(n, true) }) };
    return load.call(this, request, ...rest);
  };
}

const start = (user: string | null) => {
  Object.assign(world, { user, membersRefused: false, notesRefused: false, asked: 0, notes: new Map<string, string | null>([['g1', 'Sits near the door'], ['g2', null]]) });
  world.members = [
    { event_id: 'e', user_id: 'host', member_type: 'couple' },
    { event_id: 'e', user_id: 'helper', member_type: 'coordinator' },
    { event_id: 'other', user_id: 'helper', member_type: 'couple' },
  ];
};

test('a host reads, changes and clears the note', async () => {
  const { readGuestNotes, saveGuestNote } = await import('./guest-private-note.server');
  start('host');
  const read = await readGuestNotes('e', ['g1', 'g2']);
  assert.ok(read.state === 'read');
  assert.deepEqual([...read.notes], [['g1', 'Sits near the door']]);
  assert.equal(await saveGuestNote('e', 'g2', 'New'), 'saved');
  assert.equal(await saveGuestNote('e', 'g1', null), 'saved');
  assert.deepEqual([...world.notes], [['g1', null], ['g2', 'New']]);
  assert.equal(await saveGuestNote('e', 'gone', 'x'), 'not_saved');
});

test('a coordinator, a host of another event, a stranger: nothing is asked and nothing is written', async () => {
  const { readGuestNotes, saveGuestNote } = await import('./guest-private-note.server');
  for (const who of ['helper', 'stranger', null]) {
    start(who);
    assert.deepEqual(await readGuestNotes('e'), { state: 'not_yours' });
    assert.equal(await saveGuestNote('e', 'g1', null), 'not_yours');
    assert.equal(world.asked, 0);
    assert.equal(world.notes.get('g1'), 'Sits near the door');
  }
  start('host');
  world.membersRefused = true;
  assert.equal(await saveGuestNote('e', 'g1', null), 'not_yours');
});

test('a read that did not answer says so; a file’s household never replaces a note', async () => {
  const { readGuestNotes, saveGuestNote, keepImportedNotes } = await import('./guest-private-note.server');
  start('host');
  world.notesRefused = true;
  assert.deepEqual(await readGuestNotes('e', ['g1']), { state: 'unread' });
  assert.equal(await saveGuestNote('e', 'g1', 'x'), 'not_saved');
  start('helper');
  assert.equal(await keepImportedNotes('e', [{ guest_id: 'g1', note: 'Household: Cruz' }, { guest_id: 'g2', note: 'Household: Cruz' }]), 1);
  assert.deepEqual([...world.notes], [['g1', 'Sits near the door'], ['g2', 'Household: Cruz']]);
});
