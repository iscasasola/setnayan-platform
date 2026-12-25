/**
 * a-changed-reply-loses-nothing.test.ts — COMING BACK TO A REPLY (guest walk, 25 Dec 2026).
 *
 * 1 · "Not coming after all?" also marks the guest's named plus-ones as not coming, and said nothing of them. It names
 *     them and asks once. With none to lose it stays one tap.
 * 2 · The song box was empty when a guest came back to change their reply, as if the song never arrived.
 *
 * Sabotages seen red (each restored): the button drawn bare with names to lose · asked of a guest with none · a
 * plus-one with their own account named · the song's `defaultValue` dropped · the read without its guest filter.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { BASE, renderReplyCard } from '@/lib/reply-card.fixture';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const focus = (seats: unknown[]) =>
  renderReplyCard({
    ...BASE,
    guest: { ...(BASE.guest as object), rsvp_status: 'attending', plus_one_seats: seats },
    gate: { missing: ['meal'], coupleMarked: true },
    ask: { meal: true },
  } as never);
const seat = (name: string | null, over: object = {}) => ({ seat: 1, guest_id: 'p-1', name, rsvp_status: 'attending', linked: false, ...over });

test('with a named plus-one to lose, the one-tap no asks first', async () => {
  const html = await focus([seat('Bea Cruz')]);
  assert.match(html, /data-asks-before-they-leave=""><form[^>]*data-rsvp-decline/);
  assert.match(html, /Not coming after all\?/);
});

test('with nobody to lose it stays one tap', async () => {
  for (const seats of [[], [seat(null)], [seat('Bea Cruz', { linked: true })], [seat('Bea Cruz', { rsvp_status: 'declined' })]]) {
    const html = await focus(seats);
    assert.match(html, /data-rsvp-decline/);
    assert.doesNotMatch(html, /data-asks-before-they-leave/, JSON.stringify(seats));
  }
});

test('the question names them, and a "no" to it sends nothing', () => {
  const src = read('./ask-before-they-leave.tsx');
  assert.match(src, /\$\{names\.join\(', '\)\} will be marked as not coming too\./);
  assert.match(src, /e\.preventDefault\(\);\s*e\.stopPropagation\(\);/);
  assert.match(src, /if \(!yes\) return;/);
});

test('the song box opens on the song they already asked for, and empty when there is none', async () => {
  const card = (song: unknown) => renderReplyCard({ ...BASE, guest: { ...(BASE.guest as object), rsvp_status: 'attending' }, ask: { song_request: true }, song } as never);
  const html = await card({ title: 'Ikaw', artist: 'Yeng Constantino' });
  assert.match(html, /name="song_title"[^>]*value="Ikaw"/);
  assert.match(html, /name="song_artist"[^>]*value="Yeng Constantino"/);
  assert.doesNotMatch((await card(null)).match(/<input[^>]*name="song_title"[^>]*>/)?.[0] ?? '', /\svalue=/);
});

test('it is this guest’s own song on this event, and nobody else’s', () => {
  const src = read('../_lib/guest-song.server.ts');
  assert.match(src, /\.eq\('event_id', eventId\)\s*\.eq\('guest_id', guestId\)/);
});

test('the couple is told who stands in, not only that the guest said no', () => {
  const actions = readFileSync(new URL('../actions.ts', import.meta.url), 'utf8');
  assert.match(actions, /if \(standInNamed\) \{\s*parts\.push\(`They named \$\{standInNamed\} to stand in for them\./);
  // Also when the No was sent earlier and only the name is new: the notice must go out for that alone.
  assert.match(actions, /if \(answerChanged \|\| changed\.length > 0 \|\| standInNamed\)/);
});
