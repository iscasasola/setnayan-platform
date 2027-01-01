/**
 * 🎂 A birthday's name is often a title Setnayan wrote itself ("Lola Rosa turns 80"). No guest page may speak to that
 * title as if it were a person (walk, 2 Jan 2027: "Tell Mika Santos turns 7 the story?").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { isEventTitle, personInEventName } from '@/lib/person-in-event-name';
import { eventNameExample, otherRunEventName } from '@/lib/onboarding/asked-once';
import { kwentoCelebrant, kwentoWords, storyExampleFor } from '@/lib/kwento-invite';
import { inviteEventPhrase, buildGuestInviteMessage } from '@/lib/guest-invite-message';
import { favoriteEventPhrase } from '@/lib/favorites';
import { invitationLine } from '@/app/[slug]/_lib/invitation-card';

test('every name Setnayan writes for a celebrant gives the celebrant back', () => {
  assert.equal(personInEventName(eventNameExample({ eventType: 'birthday' })), 'Lola Rosa');
  assert.equal(personInEventName(eventNameExample({ eventType: 'birthday', name: 'Mika Santos', age: 7 })), 'Mika Santos');
  assert.equal(personInEventName(eventNameExample({ eventType: 'birthday', name: 'Mika Santos' })), 'Mika Santos');
  assert.equal(personInEventName(otherRunEventName({ eventType: 'debut', label: 'Debut', who: 'Maria' })), 'Maria');
});

test('the shapes people type, and the names that are not one', () => {
  for (const [name, who] of [
    ['Ate Joy at 30', 'Ate Joy'],
    ["Mia's 7th Birthday", 'Mia'],
    ['Carlos’ 1st birthday', 'Carlos'],
    ['Mama and Papa’s 40th', 'Mama and Papa'],
    ['Ana & Miguel', null],
    ['Mika Santos', null],
    ['Barkada lunch', null],
    ['Dinner at 7 Corners', null],
    ['Mother’s Day lunch', null],
    ['Our son’s 1st birthday', null],
    ['Our Birthday', null],
    ['', null],
    [null, null],
  ] as const) assert.equal(personInEventName(name), who, String(name));
  assert.equal(isEventTitle('Ana & Miguel'), false);
  assert.equal(isEventTitle('Our Birthday'), true);
});

test('the camera, the cover, the message and the favorite speak to the person', () => {
  const T = 'Mika Santos turns 7';
  assert.equal(kwentoWords(kwentoCelebrant(T)).invite, 'Tell Mika Santos the story?');
  assert.equal(kwentoCelebrant('Our Birthday'), 'the hosts');
  assert.match(kwentoWords('the hosts').readFirst, /^The hosts read it first/);
  const birthday = { twoPeople: false, eventWord: 'birthday', organizerIsHonoree: true };
  assert.equal(invitationLine(birthday, T), 'join us to celebrate');
  assert.equal(invitationLine(birthday, 'Mika Santos'), 'invites you to celebrate');
  assert.equal(invitationLine({ twoPeople: true, eventWord: 'wedding' }, 'Ana & Miguel'), 'invite you to celebrate their wedding');
  assert.equal(inviteEventPhrase({ hostsName: T, eventWord: 'birthday' }), 'Mika Santos’ birthday');
  assert.equal(inviteEventPhrase({ hostsName: 'Ana & Miguel', eventWord: 'wedding' }), 'Ana & Miguel’s wedding');
  assert.equal(favoriteEventPhrase({ role: 'guest', hostsName: T, eventWord: 'birthday' }), 'Mika Santos’ birthday');
  const sent = buildGuestInviteMessage({ inviteUrl: 'https://x.test/a', hostsName: T, eventWord: 'birthday' } as Parameters<typeof buildGuestInviteMessage>[0]);
  assert.doesNotMatch(sent ?? '', /turns 7/);
});

test('the story box gives an example that fits the event, and one person "reads" it', () => {
  const dance = storyExampleFor({ solemn: false, twoPeople: true });
  const party = storyExampleFor({ solemn: false, twoPeople: false });
  const wake = storyExampleFor({ solemn: true, twoPeople: false });
  assert.match(kwentoWords('Ana & Miguel', dance).placeholder, /first dance/);
  assert.doesNotMatch(kwentoWords('Mika Santos', party).placeholder, /dance/);
  assert.doesNotMatch(kwentoWords('Lola Nena', wake).placeholder, /tawa|dance/);
  assert.match(kwentoWords('Mika Santos').readFirst, /^Mika Santos reads it first/);
  assert.match(kwentoWords('Ana & Miguel').readFirst, /^Ana & Miguel read it first/);
});
