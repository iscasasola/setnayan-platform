/**
 * 🔒 READ A FLOOR PLAN IS WIRED END TO END (owner 5 Dec 2026, "Approve as drawn"; specs
 * prototypes/venue_blueprint_upload_2026-12-05/index.html; DECISION_LOG 2026-12-05 "VENUES READ A FLOOR PLAN INTO SPACES").
 *   · both ways in: the add sheet's first row and the empty state's quiet link;
 *   · upload FIRST (the shop's private floor-plans folder), read second; never a spinner; a failure offers by hand;
 *   · the save is ONE all-or-nothing dispatcher step that takes back what it made and says which step;
 *   · "Sell them joined" opens the shipped maker, whose halls go through the ONE hall-link writer;
 *   · the folder is the shop's own (tenancy) and counted (the storage ledger).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tenancyForPathPrefix } from '@/lib/upload-prefix-tenancy';
import { floorPlanPolicy, parseClientRef, privateBucketRootIsAllowed } from '@/lib/r2-client-ref';
import { isFloorPlanKey, keyMayBeLedgered } from '@/lib/supplier-storage';
import { floorPlanFolder } from '@/lib/floor-plan-read';

const WEB = process.cwd();
const src = (rel: string) => fs.readFileSync(path.join(WEB, rel), 'utf8');
const SHOP = '51858369-1111-4111-8111-111111111111';
const OTHER = '61858369-2222-4222-8222-222222222222';

test('both ways in: the add sheet’s first row and the empty state’s quiet link open the read', () => {
  const screen = src('app/vendor-dashboard/spaces/_components/spaces-screen.tsx');
  assert.match(screen, /Have a floor plan\? Read it/);
  assert.match(screen, /onClick=\{openPlan\}/);
  assert.match(screen, /onReadPlan=\{sheet\.mode === 'new' \? openPlan : undefined\}/);
  const sheet = src('app/vendor-dashboard/spaces/_components/space-sheet.tsx');
  const row = sheet.indexOf('Read a floor plan');
  assert.ok(row > 0 && row < sheet.indexOf('name="What is it"'), 'Read a floor plan is no longer the add sheet’s first row');
});

test('upload first, read second; a skeleton, never a spinner; every failure offers Add halls by hand', () => {
  const s = src('app/vendor-dashboard/spaces/_components/read-plan-sheet.tsx');
  const upload = s.indexOf("fetch('/api/upload'");
  const read = s.indexOf("readSaved(pre.r2Ref");
  assert.ok(upload > 0 && read > upload, 'the plan is read before it is saved');
  assert.match(s, /pathPrefix: floorPlanFolder\(shopId\)/);
  assert.doesNotMatch(s, /animate-spin|Loader2|Spinner/);
  assert.match(s, /<Sk /);
  assert.match(s, /PLAN_WORDS\.byHand\b/);
  // Owner, 5 Dec: no daily cap in V1 — no state describes a refusal that cannot happen.
  assert.doesNotMatch(s + src('lib/floor-plan-read.ts'), /Enough for today|read enough plans/i);
});

test('the save is one all-or-nothing dispatcher step that names the step that failed', () => {
  const a = src('app/vendor-dashboard/spaces/actions.ts');
  const body = a.slice(a.indexOf('async function addFromPlan('), a.indexOf('/** Remove a space'));
  assert.match(body, /cleanPlanSave\(raw\)/);
  assert.match(body, /\.from\('vendor_schedule_pools'\)\.insert\(rows\)/);
  assert.match(body, /\.from\('vendor_unit_doors'\)\.insert\(doors\)/);
  assert.match(body, /connectBothWays\(s, ids\[a\]!, ids\[b\]!\)/);
  assert.match(body, /\.delete\(\)\.eq\('vendor_profile_id', v\)\.in\('pool_id', made\)/, 'a refusal no longer takes back what it made');
  for (const step of ['the doors could not be saved', 'the connected halls could not be saved']) assert.ok(body.includes(step), step);
  assert.match(a, /case 'addFromPlan':\s*return addFromPlan\(o\.input, day\);/);
  assert.match(a, /case 'readPlan':\s*return readPlan\(/);
});

test('"Sell them joined" opens the shipped maker; its halls go through the ONE hall-link writer', () => {
  assert.match(src('app/vendor-dashboard/spaces/_components/spaces-screen.tsx'), /href=\{serviceMakerWithHalls\(g\)\}/);
  assert.match(src('app/vendor-dashboard/services/new/page.tsx'), /hallsPicked=\{hallsPicked\}/);
  assert.match(src('app/vendor-dashboard/services/_components/canvas-maker.tsx'), /<HallsUsesField halls=\{hallsPicked\} \/>/);
  const save = src('app/vendor-dashboard/services/actions.ts');
  assert.match(save, /if \(isCreate && hallIds\.length > 0\) \{\s*const hallsErr = await linkServiceHalls\(/);
  assert.match(src('app/vendor-dashboard/calendar/actions.ts'), /await linkServiceHalls\(supabase, profile\.vendor_profile_id, serviceId, asked\)/);
  const writer = src('lib/service-card-save-parts.ts');
  const link = writer.slice(writer.indexOf('export async function linkServiceHalls('));
  assert.match(link, /\.eq\('is_hall', true\)\s*\.or\(SCHEDULE_OR_HALL_POOLS\)/, 'a card could link a rental as a hall');
});

test('the plan folder is the shop’s own, private, and counted', () => {
  const folder = floorPlanFolder(SHOP);
  assert.deepEqual(tenancyForPathPrefix(folder), { kind: 'vendor', id: SHOP });
  assert.equal(privateBucketRootIsAllowed('setnayan-thread-files', folder), true);
  assert.ok(parseClientRef(`r2://setnayan-thread-files/${folder}/abc-plan.pdf`, floorPlanPolicy(SHOP)));
  assert.equal(parseClientRef(`r2://setnayan-thread-files/supplier-files/${OTHER}/floor-plans/abc-plan.pdf`, floorPlanPolicy(SHOP)), null);
  assert.equal(parseClientRef(`r2://setnayan-thread-files/supplier-files/${SHOP}/${OTHER}/x.pdf`, floorPlanPolicy(SHOP)), null);
  assert.equal(isFloorPlanKey(`${folder}/abc-plan.pdf`), true);
  assert.equal(keyMayBeLedgered(`${folder}/abc-plan.pdf`), true);
});

test('the seat-plan editor is not touched by this build (seat-plan PRs are in flight there)', () => {
  for (const rel of ['app/vendor-dashboard/spaces/_components/read-plan-sheet.tsx', 'app/vendor-dashboard/spaces/_components/plan-review.tsx']) {
    assert.doesNotMatch(src(rel), /seating-editor/);
  }
});
