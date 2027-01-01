import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { saveFirstHref } from './pending-plan';
import { buildPeopleWithAccess, seatJoinsLine } from './people-with-access';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));

test('a colour typed without Enter is an answer already', () => {
  const src = code('app/onboarding/[type]/_components/specialty-fields.tsx');
  const box = src.slice(src.indexOf('function withTyped('), src.indexOf('function Field('));
  assert.match(box, /onChange=\{\(e\) => say\(kept, e\.target\.value\)\}/, 'only Enter counts again');
  assert.match(box, /onChange\(withTyped\(chips, box\)\)/);
  const withTyped = new Function(`${box.slice(0, box.indexOf('function OpenMultiselect(')).replace(/: readonly string\[\]|: string\[\]|: string/g, '')}; return withTyped;`)() as (c: string[], b: string) => string[];
  assert.deepEqual(withTyped(['Blush'], ' gold '), ['Blush', 'gold']);
  assert.deepEqual(withTyped(['Blush'], 'Blush'), ['Blush']);
  assert.deepEqual(withTyped(['Blush'], ' '), ['Blush']);
});

test('"Save it first" comes back to the page she was on, and only ever to this site', () => {
  const back = (from?: string | null) => new URL(saveFirstHref('e1', from), 'https://x.test').searchParams.get('next');
  assert.equal(back('/rehearsal-shop?service=S1&event=e1'), '/rehearsal-shop?service=S1&event=e1');
  for (const nowhere of [undefined, null, '', '/', '/dashboard', '/login?next=/x', '/signup']) assert.equal(back(nowhere), '/dashboard/e1', String(nowhere));
  for (const away of ['https://evil.test/a', '//evil.test', '/\\evil.test', '/%2F%2Fevil.test', 'javascript:alert(1)']) assert.equal(back(away), '/dashboard/e1', away);
  assert.match(code('app/login/_components/sign-in-card.tsx'), /<UnsavedPlanLine [^>]*from=\{next\}/);
});

test('a person from the guest list who waits: the row says how they get in', () => {
  const row = (guest: { hasEmail?: boolean; reply?: string | null }, userId: string | null = null) =>
    buildPeopleWithAccess({
      hosts: [], suppliers: [], userNames: new Map(), viewerUserId: 'x', now: new Date('2027-01-01T00:00:00Z'),
      window: { eventDate: '2027-08-14', eventEndDate: null, precision: 'day' } as never,
      seats: [{ moderatorId: 'm', userId, guestId: 'g', roleSubtype: 'viewer', displayLabel: null, invitationEmail: null, permissions: null } as never],
      seatGuests: new Map([['g', { guestId: 'g', name: 'Joy Ramos', firstName: 'Joy', role: 'guest', ...guest }]]),
    })[0]!;
  assert.match(seatJoinsLine(row({ hasEmail: true, reply: 'pending' }))!, /signs in with the email on your guest list and says yes/);
  assert.match(seatJoinsLine(row({ hasEmail: false, reply: 'pending' }))!, /needs an email on your guest list/);
  assert.match(seatJoinsLine(row({ hasEmail: true, reply: 'attending' }))!, /said yes\. To get in, they open their invitation and sign in there/);
  assert.match(seatJoinsLine(row({ hasEmail: true, reply: 'declined' }))!, /after saying yes/);
  assert.equal(seatJoinsLine(row({ hasEmail: true, reply: 'attending' }, 'u')), null, 'joined already');
  assert.equal(seatJoinsLine(row({})), null, 'not read: nothing said');
});
