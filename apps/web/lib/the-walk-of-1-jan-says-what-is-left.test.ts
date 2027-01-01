import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { freeOnWords } from './find-service-cards';
import { supplierInviteStatus } from './supplier-invite-status';
import { seatsStillStanding } from './planner-seats';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const month = (m: string, n: number) => Array.from({ length: n }, (_, i) => `${m}-${String(i + 1).padStart(2, '0')}`);

test('a month without a day is said as the month, never as "one of your dates"', () => {
  assert.equal(freeOnWords('checked', month('2027-08', 31)), 'free on a day in Aug');
  assert.equal(freeOnWords('checked', month('2028-02', 29)), 'free on a day in Feb');
  assert.equal(freeOnWords('checked', [...month('2027-08', 31), ...month('2027-09', 30)]), 'free on a day in your months');
  assert.equal(freeOnWords('checked', month('2027-08', 30)), 'free on one of your dates');
  assert.equal(freeOnWords('checked', ['2027-08-14']), 'free on Aug 14');
});

test('a link nobody sent is not "sent"', () => {
  const now = Date.parse('2027-01-01T08:00:00Z');
  assert.equal(supplierInviteStatus({ status: 'pending', sentAt: '2027-01-01T07:00:00Z', expiresAt: '2027-03-01T00:00:00Z', openedAt: null }, now)?.line, 'Link made today · not opened yet');
});

test('a coordinator booked no more: the seats that stand are named, never guessed', () => {
  const seat = (user_id: string | null, display_label: string | null, invitation_email: string | null) => ({ user_id, display_label, invitation_email });
  const gina = { vendor_name: 'Gina Plans', contact_email: null };
  const lab = { vendor_name: 'Lab Two', contact_email: 'two@x.test' };
  const g = seat('u1', 'gina plans ', 'gina@x.test');
  const t = seat('u2', null, 'Two@x.test');
  const old = seat('u3', null, null);
  assert.deepEqual(seatsStillStanding([g, t, old], gina, [lab], false), { whose: 'theirs', seats: [g] }, 'by name');
  assert.deepEqual(seatsStillStanding([g, t, old], lab, [gina], true), { whose: 'theirs', seats: [t] }, 'by email');
  assert.deepEqual(seatsStillStanding([g, old], lab, [gina], true), { whose: 'these', seats: [old] }, 'another booking’s seat is not on this page');
  assert.equal(seatsStillStanding([g, old], lab, [gina], false), null, 'never booked: another person’s seat is no news here');
  assert.equal(seatsStillStanding([seat(null, 'Gina Plans', 'gina@x.test')], gina, [], true), null, 'an invitation nobody took opens nothing');
  const page = code('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx');
  assert.match(page, /isHost && isCoordinatorTrade\(\[ev\.category\]\) && headState !== 'booked' \? \(\s*<SeatsStillStand/);
});

test('the record of a supplier who is booked by hand does not say "not a booking"', () => {
  const load = code('app/dashboard/[eventId]/vendors/actions.ts');
  assert.match(load, /booked: isBookedStatus\(withEmbeddedPayments\(\[evRow/);
  assert.match(code('app/dashboard/[eventId]/_components/record-card-folds.tsx'), /priceN >= 0 && get\('total_cost_php', edit\.price\) !== ''/, '₱0 reads "Set the price"');
});

test('the shop’s inquiry card says the count the hosts gave, not the names typed so far', () => {
  const page = code('app/vendor-dashboard/clients/[eventId]/page.tsx');
  const facts = page.slice(page.indexOf('const inquiryFacts'), page.indexOf('const inquiryFacts') + 700);
  assert.match(facts, /guests: paxAsked && paxAsked > 0/);
  assert.doesNotMatch(facts, /brief\.pax\.invited/);
});
