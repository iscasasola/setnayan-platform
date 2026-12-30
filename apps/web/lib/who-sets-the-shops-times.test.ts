/** A teammate who may not change a client reads the shop's times: no form, who sets them, and nothing filed on opening. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { whoSetsTheTimes } from './supplier-own-times';

const C = 'app/vendor-dashboard/clients/[eventId]';
const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

test('the line names who sets them', () => {
  assert.equal(whoSetsTheTimes('Ben Cruz'), 'Ben Cruz sets these times.');
  assert.equal(whoSetsTheTimes('the shop’s owner or a Shop Manager'), 'The shop’s owner or a Shop Manager sets these times.');
});

test('a reader gets the times and the line, never the form, and his visit files nothing', () => {
  const s = read(`${C}/_components/supplier-schedule.tsx`);
  assert.match(s, /const slotInto = timesBy \? null : ownTimesSlotInto\(/);
  const form = s.slice(s.indexOf('function OwnTimesForm('), s.indexOf('/* ── My times'));
  assert.match(form, /\{by \? \([\s\S]*whoSetsTheTimes\(by\)[\s\S]*\) : \([\s\S]*<TimeRow/);
  assert.match(read(`${C}/page.tsx`), /const timesBy = mayAnswer \? null :/);
});

test('the save asks again who has the client, before anything is written', () => {
  const a = read(`${C}/actions.ts`);
  const own = a.slice(a.indexOf("if (request === 'own_times') {"));
  assert.ok(own.indexOf('mayChangeClient(') > 0 && own.indexOf('mayChangeClient(') < own.indexOf('.upsert('));
});
