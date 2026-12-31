/**
 * 🚪 A SERVICE THE PLAN HAS NO ROOM FOR IS SAID WHEN IT IS PICKED (31 Dec 2026). The maker asked "Add … to what you do?"
 * and promised the card would save either way; the save counts the same room and refused it, after the card was typed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { needsBiggerPlan, needsBiggerPlanLine, planCoversLine, type PlanRoom } from './plan-room';

const code = (p: string) => stripComments(readFileSync(join(__dirname, '..', p), 'utf8'));
const kindsOf = { catering: ['food'], dessert_table: ['food'], mobile_bar: ['bar'], bouquets: ['flowers'], both: ['food', 'bar'], church_fee: [] };
const room = (covers: number, taken: string[]): PlanRoom => ({ covers, taken, kindsOf });

test('a full plan holds back another kind of business, and only that', () => {
  assert.equal(needsBiggerPlan(room(1, ['food']), 'mobile_bar'), true);
  assert.equal(needsBiggerPlan(room(1, ['food']), 'dessert_table'), false, 'the same kind has room');
  assert.equal(needsBiggerPlan(room(1, ['food']), 'church_fee'), false, 'a service without a kind counts for none');
  assert.equal(needsBiggerPlan(room(1, ['food']), 'not_listed'), false);
  assert.equal(needsBiggerPlan(room(1, []), 'mobile_bar'), false, 'the first one has room');
  assert.equal(needsBiggerPlan(room(2, ['food']), 'mobile_bar'), false);
  assert.equal(needsBiggerPlan(room(1, ['food']), 'both'), true, 'half of it is new');
  assert.equal(needsBiggerPlan(room(1, ['food', 'bar']), 'mobile_bar'), false, 'over the number, but nothing new');
});

test('services picked before it on the same screen take room too', () => {
  assert.equal(needsBiggerPlan(room(2, ['food']), 'bouquets', ['mobile_bar']), true);
  assert.equal(needsBiggerPlan(room(2, ['food']), 'bouquets', ['dessert_table']), false);
});

test('a room that could not be read, or has no limit, says nothing', () => {
  assert.equal(needsBiggerPlan(null, 'mobile_bar'), false);
  assert.equal(needsBiggerPlan(undefined, 'mobile_bar'), false);
  const src = code('lib/service-card-maker.server.ts');
  assert.match(src, /tierRes\.error \|\| ownRowsRes\.error \|\| coveragesUnread \|\| tree\.length === 0 \|\| caps\.parentCategories === Infinity\s*\? null/);
  assert.match(src, /coveragesUnread = true;\s*return \[\];/);
});

test('the words', () => {
  assert.equal(planCoversLine(1), 'Your plan covers 1 kind of business.');
  assert.equal(planCoversLine(3), 'Your plan covers 3 kinds of business.');
  assert.equal(needsBiggerPlanLine(1, 'Mobile bar'), 'Your plan covers 1 kind of business. Mobile bar needs a bigger plan.');
});

test('the maker says it under the service, with both ways on, and does not ask the question', () => {
  const src = code('app/vendor-dashboard/services/_components/canvas-maker.tsx');
  assert.match(src, /const noRoom = !isEdit && category !== '' && needsBiggerPlan\(planRoom, category\);/);
  assert.match(src, /const ask = !isEdit && !noRoom && category \?/);
  const at = src.slice(src.indexOf('data-maker-no-room'), src.indexOf('data-maker-no-room') + 1100);
  assert.match(at, /See plans[\s\S]*setSheet\('kind'\)[\s\S]*Pick another service/);
  assert.doesNotMatch(src, /Your card still saves — a bigger plan/, 'a promise the save does not keep');
  // Create is not held here: a plan made bigger on another screen must work, so the save decides.
  const submit = src.slice(src.indexOf('const onSubmit ='), src.indexOf('const typeWord'));
  assert.doesNotMatch(submit, /noRoom/);
});

test('the picker says it on the tap and does not queue it', () => {
  const src = code('app/vendor-dashboard/services/new/_components/add-service-picker.tsx');
  assert.match(src, /if \(needsBiggerPlan\(planRoom, leaf\.canonicalService, picked\.map\(\(p\) => p\.key\)\)\) \{\s*setNoRoomFor\(leaf\.label\);\s*return;/);
});

test('a card opened by its address can take another service, with the typed values in place', () => {
  const page = code('app/vendor-dashboard/services/new/[category]/page.tsx');
  assert.match(page, /kindListWithoutRoom: true/);
  assert.match(page, /categoryOptions=\{ctx\.categoryOptions\}/);
});

test('another service picked keeps the price typed, and drops the refusal said about the first', () => {
  const src = code('app/vendor-dashboard/services/_components/canvas-maker.tsx');
  assert.match(src, /if \(basisTouched\.current \|\| !category\) return;\s*if \(formRef\.current && readCanvasFormSnapshot\(new FormData\(formRef\.current\)\)\.hasPrice\) return;\s*setBasis\(defaults\.pricingBasis\);/);
  assert.match(src, /action=\{commitVendorService\}\s*saidAbout=\{category\}/);
  assert.match(code('app/vendor-dashboard/_components/not-through-form.tsx'), /useEffect\(\(\) => setRefused\(null\), \[saidAbout\]\);/);
});

test('the save still counts for itself, both makers', () => {
  const src = code('app/vendor-dashboard/services/actions.ts');
  assert.equal(src.split('wouldBe.size > caps.parentCategories').length - 1, 2);
  assert.equal(src.split('planCoversLine(caps.parentCategories)').length - 1, 2);
});
