import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MoodBoardRead, type MoodBoardReadFacts } from './_components/mood-board-read';

(globalThis as unknown as { React: unknown }).React = React;

/** Who doesn't host reads the Mood Board: what was chosen, one line that says who can change it, and no field. */
const facts: MoodBoardReadFacts = {
  themeName: 'Quiet garden',
  themeDescription: null,
  palette: { reception: ['#112233', '#445566', '#778899'], custom_roles: [{ key: 'pet', label: 'The family dog', colors: ['#abcdef'] }] },
  finalizations: [],
  dressLists: { dos: ['Long gown'], donts: ['White'] },
  reception: [
    { id: 'ceiling', label: 'Ceiling', value: 'Fairy lights' },
    { id: 'stage', label: 'Stage', value: '' },
  ],
  photos: [{ part: 'Cake', url: '/a.jpg' }],
};
const draw = (over: Partial<MoodBoardReadFacts>, photoBoard: string | null = null) =>
  renderToStaticMarkup(createElement(MoodBoardRead, { why: 'WHY', facts: { ...facts, ...over }, photoBoard }));

test('it draws what the hosts chose and nothing to press', () => {
  const html = draw({});
  for (const word of ['WHY', 'Quiet garden', 'Reception palette', 'The family dog', 'Cake', 'Long gown', 'White', 'Fairy lights']) assert.ok(html.includes(word), word);
  assert.doesNotMatch(html, /<(button|input|textarea|select|form)\b/);
  assert.ok(!html.includes('Stage'), 'a part nobody designed is not listed');
});

test('nothing chosen and not read are two different lines', () => {
  const empty = draw({ themeName: null, palette: {}, dressLists: { dos: [], donts: [] }, reception: [], photos: [] });
  for (const line of ['No theme picked yet.', 'No colours picked yet.', 'No photos yet.', 'No do’s and don’ts yet.', 'isn’t designed yet']) assert.ok(empty.includes(line), line);
  assert.match(draw({ dressLists: null }), /didn’t load just now/);
  assert.ok(draw({}, 'BOARD').includes('BOARD') && !draw({}, 'BOARD').includes('/a.jpg'), 'the photo board stands in for the photos');
});

test('the page asks what the saves ask, before it draws', () => {
  const src = readFileSync(path.join(__dirname, '_components/mood-board-editor.tsx'), 'utf8');
  const page = src.slice(src.indexOf('export async function MoodBoardEditor('), src.indexOf('function guestRoleTally('));
  for (const ask of ['moodBoardHostRefusal(eventId)', "limitedHelperRefusal(eventId, 'mood_board')", 'moodBoardPhotosRefusal(eventId)']) assert.ok(page.includes(ask), ask);
  assert.ok(page.indexOf('if (hostWhy !== null) {') < page.indexOf('<PaletteBoardProvider'));
  assert.match(page, /\{hasColours \? parts\.colours : null\}/);
  assert.match(src, /!\(o\.exclusive && o\.prompt === ''\)/, 'a part left at none is not listed as a choice');
  assert.match(page, /photoBoard=\{photosToo \? parts\.inspiration : null\}/);
});
