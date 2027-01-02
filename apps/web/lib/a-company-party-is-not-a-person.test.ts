import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hostsSaidFor, kwentoCelebrant, kwentoWords } from './kwento-invite';
import { openingASentence, possessiveName } from './person-in-event-name';

/** 🏢 A company event walked as a guest (2 Jan 2027): its name is the occasion's, so nobody is spoken to by it. */
const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const said = (o: Partial<Parameters<typeof hostsSaidFor>[0]>) =>
  hostsSaidFor({ solemn: false, twoPeople: false, organizerIsHonoree: false, theHost: 'the organizer', ...o });

test('a company party, a reunion, a christening: the camera speaks to the hosts', () => {
  const w = kwentoWords(kwentoCelebrant('Reyes & Cruz Year-End Party', said({})), 'party');
  assert.equal(w.invite, 'Tell the hosts the story?');
  assert.equal(w.readFirst, 'The hosts read it first. They may share it with your name.');
});

test('a wake speaks to the family, never to the person who died', () => {
  const w = kwentoWords(kwentoCelebrant('Lolo Ben', said({ solemn: true, theHost: 'the family' })), 'solemn');
  assert.equal(w.invite, 'Tell the family the story?');
  assert.equal(w.readFirst, 'The family reads it first. They may share it with your name.');
});

test('a wedding and a birthday still go by name', () => {
  assert.equal(kwentoCelebrant('Ana & Miguel', said({ twoPeople: true })), 'Ana & Miguel');
  assert.equal(kwentoCelebrant('Mika Santos turns 7', said({ organizerIsHonoree: true })), 'Mika Santos');
});

test('"the hosts" reads right in any place of a sentence', () => {
  assert.equal(openingASentence(possessiveName('the hosts')), 'The hosts’');
  assert.equal(possessiveName('Ana & Miguel'), 'Ana & Miguel’s');
  assert.equal(openingASentence('Ana & Miguel'), 'Ana & Miguel');
});

test('the camera page and the phone-photos sheet are handed those words', () => {
  assert.match(read('app/papic/guest/page.tsx'), /hostsSaid=\{hostsSaidFor\(storyWords\)\}/);
  assert.doesNotMatch(read('app/api/papic/phone-uploads/route.ts'), /hosts: row\.display_name/);
  for (const f of ['add-from-phone-sheet', 'share-ask'])
    assert.doesNotMatch(read(`app/papic/guest/_components/${f}.tsx`), /hosts\}’s/, `${f} writes its own possessive`);
});

test('the cover promises a story only when one is written, in both trees', () => {
  const body = read('app/[slug]/_components/site-body.tsx');
  assert.equal(body.split('story: menuSections.story || (storySceneShown && openBrowseContent.our_love_story) })').length - 1, 2);
});

test('"Also coming" only under somebody: with no entourage it is "Coming"', () => {
  assert.match(read('app/[slug]/everyone/page.tsx'), /\{hasEntourage \? <span>\{dayOver \? 'Also said yes' : 'Also coming'\}<\/span> : <span>\{dayOver \? 'Said yes' : 'Coming'\}<\/span>\}/);
});
