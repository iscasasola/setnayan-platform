/**
 * `guests.notes`, THE HOSTS' PRIVATE NOTE, HAS ONE READER AND WRITER: lib/guest-private-note.server.ts.
 *
 * The card says "Only you and your co-hosts see this." That file asks whether the signed-in person is a host of the event
 * and only then reads or writes, with the server's client.
 *
 * IF THIS TEST STOPS YOU: your query on `guests` names `notes`, or takes every column with `*`. Name the columns you need
 * and ask `readGuestNotes` / `saveGuestNote` for the note.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP_ROOT, collectSourceFiles } from './select-column-scan';
import { stripComments } from '../strip-comments';
import { GUEST_CARD_COMPARED_COLUMNS, guestCardMerge } from '../guest-card-merge';
import { sponsorEdit, sponsorsFromGuests, type SponsorGuestRow } from '../sponsor-guests';

const HOME = 'lib/guest-private-note.server.ts';
const read = (p: string) => stripComments(fs.readFileSync(path.join(APP_ROOT, p), 'utf8'));
const rel = (f: string) => path.relative(APP_ROOT, f).split(path.sep).join('/');

const sources = new Map(
  collectSourceFiles(APP_ROOT)
    .filter((f) => /^(app|lib|components)\//.test(rel(f)))
    .map((f) => [rel(f), stripComments(fs.readFileSync(f, 'utf8'))] as const),
);

/** What a name of a list of columns stands for, in this file or in the one that exports it. */
function listOf(name: string, src: string): string {
  const find = (s: string) => new RegExp(`\\b${name}\\b\\s*(?::[^=]+)?=\\s*([\\s\\S]{0,2500}?);\\s*\\n`).exec(s)?.[1];
  const here = find(src);
  if (here !== undefined) return here;
  for (const other of sources.values()) if (new RegExp(`export const ${name}\\b`).test(other)) return find(other) ?? '';
  return '';
}

/** Lines of a source that read or write the column on `guests`, a whole row with `*` among them. */
export function noteSitesIn(src: string): number[] {
  const out: number[] = [];
  for (const m of src.matchAll(/\.from\(\s*['"`]guests['"`]\s*\)/g)) {
    const rest = src.slice(m.index + m[0].length, m.index + 2500);
    const stop = rest.search(/\.from\(|;\s*\n/);
    let chain = stop > 0 ? rest.slice(0, stop) : rest;
    for (const c of new Set(chain.match(/\b[A-Z][A-Z0-9_]{3,}\b/g) ?? [])) chain += ` ${listOf(c, src)}`;
    // A list that takes the column OUT names it too.
    chain = chain.replace(/!==\s*'notes'/g, '');
    const headOnly = /\.select\(\s*['"`]\*['"`]\s*,\s*(?:HEAD|\{[^}]*head:\s*true)/.test(chain);
    if (/\bnotes\b/.test(chain) || (!headOnly && /\.select\(\s*\)|\.select\(\s*['"`]\s*\*/.test(chain))) out.push(src.slice(0, m.index).split('\n').length);
  }
  for (const m of src.matchAll(/\bguests(?:![\w]+)?\s*\(([^)]*)\)/g)) {
    const from = src.lastIndexOf('.from(', m.index);
    if (from !== -1 && m.index - from < 2500 && /\bnotes\b|\*/.test(m[1]!)) out.push(src.slice(0, from).split('\n').length);
  }
  return out;
}

test('one file reads and writes the hosts’ note, and for a host of this event alone', () => {
  const sites = [...sources].flatMap(([file, src]) => noteSitesIn(src).map((line) => `${file}:${line}`));
  assert.deepEqual([...new Set(sites.map((s) => s.slice(0, s.lastIndexOf(':'))))], [HOME], `guests.notes outside ${HOME}:\n${sites.join('\n')}`);

  const src = read(HOME);
  assert.match(src, /'server-only'/);
  const body = (fn: string) => src.slice(src.indexOf(`export async function ${fn}`)).split('\nexport ')[0]!;
  assert.match(body('saveGuestNote'), /^[^\n]*\n\s*if \(!\(await isHostOfEvent\(eventId\)\)\) return/, 'a save no longer asks first');
  // The read asks for the person's own host seat twice: on its own, and inside the one statement that brings the note.
  assert.match(body('readGuestNotes'), /return host \? notes : \{ state: 'not_yours' \};/);
  assert.match(src, /HOSTED_BY = 'events!guests_event_id_fkey!inner\(event_members!event_members_event_id_fkey!inner\(member_type\)\)'/);
  const read1 = src.slice(src.indexOf('async function notesForHost'));
  assert.match(read1, /\.eq\('events\.event_members\.user_id', userId\)\s*\.eq\('events\.event_members\.member_type', 'couple'\)/);
  assert.match(src, /\?\.member_type === 'couple'/);
  // The one write that is not a host's own: a file's household, for a guest who has no note yet.
  assert.match(src, /if \(onlyIfNone\) q = q\.is\('notes', null\)/);
  const callers = [...sources].filter(([f, s]) => f !== HOME && /\bkeepImportedNotes\b/.test(s)).map(([f]) => f);
  assert.deepEqual(callers, ['app/dashboard/[eventId]/guests/import/actions.ts']);
});

test('the scan sees a session’s read, a list behind a name, a write and a whole row', () => {
  const src = [
    "const LIST = 'guest_id, notes';",
    "await supabase.from('guests').select('guest_id, notes');",
    "await supabase.from('guests').select(LIST);",
    "await supabase.from('guests').update({ notes: 'x' });",
    "await supabase.from('guests').select('*');",
    "await supabase.from('guests').select('*', { count: 'exact', head: true });",
    "await supabase.from('guests').select('guest_id, guest_note');",
    "await supabase.from('event_tables').select('id, g:guests(notes)');",
    '',
  ].join('\n');
  assert.deepEqual(noteSitesIn(src), [2, 3, 4, 5, 8]);
});

test('a card without the note says nothing about it, and a host’s card still sees another host’s change', () => {
  assert.ok(!GUEST_CARD_COMPARED_COLUMNS.includes('notes'), 'the card’s own read asks for the note again');
  const fd = new FormData();
  fd.set('mobile', '0917');
  const row = { mobile: '0917' };
  const theirs = guestCardMerge(JSON.stringify({ mobile: '["0917"]' }), fd, row);
  assert.ok(!('notes' in theirs.fresh) && !theirs.changed.has('notes'));

  // Posted by somebody who may not see it: the row comes without it, so nothing of it comes back.
  const crafted = new FormData();
  crafted.set('notes', 'mine');
  const posted = guestCardMerge(JSON.stringify({ notes: '[""]' }), crafted, {});
  assert.deepEqual([posted.clashed, posted.fresh], [[], {}]);

  const host = new FormData();
  host.set('notes', '');
  const moved = guestCardMerge(JSON.stringify({ notes: '[""]' }), host, { notes: 'Co-host wrote this' });
  assert.deepEqual(moved.fresh.notes, ['Co-host wrote this']);
});

test('a sponsor’s Relationship is drawn for a host only, and a save without its box keeps the stored words', () => {
  const g = { guest_id: 'g', event_id: 'e', first_name: 'Ana', last_name: 'Cruz', display_name: null, side: 'bride', role: 'cord_sponsor', extra_roles: null, email: null, mobile: null, rsvp_status: 'pending', rsvp_set_by: null, rsvp_responded_at: null, sponsor_asked_at: null, entourage_order: null, created_at: '' } satisfies SponsorGuestRow;
  assert.ok(!('relationship_note' in sponsorsFromGuests([g])[0]!));
  assert.equal(sponsorsFromGuests([{ ...g, notes: null }])[0]!.relationship_note, null);
  const fd = new FormData();
  for (const [k, v] of [['full_name', 'Ana Cruz'], ['phone', '0917']] as const) {
    fd.set(k, v);
    fd.set(`${k}_was`, k === 'phone' ? '' : v);
  }
  const edit = sponsorEdit(fd, g);
  assert.ok(typeof edit === 'object' && 'write' in edit && !('notes' in edit.write));
});

test('a note that was not read draws the sentence, never an empty box, and posts nothing', () => {
  const card = read('app/dashboard/[eventId]/guests/_components/guest-card-body.tsx');
  assert.match(card, /const noteIsTheirs = guest\.notes !== undefined;/);
  assert.match(card, /\{noteIsTheirs \? \(\s*<K\.Field\s+id="notes"[\s\S]{0,400}?\) : noteUnread \? \(\s*<p[^>]*data-card-note-unread="">\s*We couldn’t load your private note just now\. Reload in a moment\. Nothing was lost\./);
  assert.match(card, /\{guest\.notes !== undefined \? <input type="hidden" name="notes"/);
  const data = read('app/dashboard/[eventId]/guests/_components/guest-card-data.ts');
  assert.match(data, /noteUnread: noteRead\.state === 'unread'/);
  const save = read('app/dashboard/[eventId]/guests/[guestId]/actions.ts');
  assert.match(save, /const noteRead = formData\.has\('notes'\) \? await readGuestNotes\(eventId, \[guestId\]\) : null;/);
  assert.match(save, /if \(notePosted && writes\('notes'\) && \(await saveGuestNote\(eventId, guestId, notes\)\) === 'not_saved'\) return refuse\('note_failed'\);/);
});
