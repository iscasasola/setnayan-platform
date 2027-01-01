/**
 * YOUR DETAILS, FOR SOMEBODY WHO ISN'T THE OWNER — a part their role doesn't change says who does, with no form under it;
 * and a save that changed no row is never answered as saved.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const src = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));
const SCREEN = src('app/vendor-dashboard/profile/_components/details-screen.tsx');
const PAGE = src('app/vendor-dashboard/profile/page.tsx');
const BRANCH = src('app/vendor-dashboard/shop/_components/branch-panel.tsx');

test('the start date is the owner’s; matches and switches are set by the owner or a Shop Manager', () => {
  assert.match(SCREEN, /\{!seat\.owned \? \(\s*<DatesRow\s+data="details-start-date"[\s\S]*?\) : \(\s*<NotThroughForm action=\{updateBusinessStartDate\}/);
  assert.match(SCREEN, /\{seat\.manages \? \(\s*<>[\s\S]*?<VenueMatchCard[\s\S]*?<\/>\s*\) : \(\s*<p[^>]*>\{MATCHES_ARE_SET_BY\}/);
  assert.match(SCREEN, /\{!seat\.manages \? \(\s*<p[^>]*>\{SWITCHES_ARE_SET_BY\}<\/p>\s*\) : d\.visibilityMeasured \? \(\s*<VisibilityCard/);
  assert.match(SCREEN, /\{seat\.manages \? \(\s*<RequestCorrectionCard[\s\S]*?\{CORRECTIONS_ARE_ASKED_BY\}/);
});

test('how clients pay and the branches: and the distances: the owner and a Shop Manager', () => {
  assert.match(PAGE, /payBody=\{seat\.manages \? <PaymentOptionsSurface /);
  assert.match(SCREEN, /\{seat\.manages \? payBody : <p[^>]*>\{PAY_IS_SET_BY\}/);
  assert.match(SCREEN, /!seat\.manages\s*\? 'Set by the owner or a Shop Manager'\s*: !d\.pay\.measured/, 'a list this person can’t read is drawn as an empty one');
  assert.match(PAGE, /<BranchPanel \{\.\.\.d\.branch\} seat=\{seat\} \/>/);
  assert.match(BRANCH, /\{seat\.manages \? \(\s*<ServiceRadiusFields[\s\S]*?\{REACH_IS_SET_BY\}/);
  assert.match(BRANCH, /\{!seat\.manages \? \(\s*<p[^>]*>\{BRANCHES_ARE_CHANGED_BY\}/);
});

test('a save that changed no row is refused', () => {
  for (const f of ['venue-type', 'venue-match', 'visibility', 'radius']) {
    const s = src(`app/vendor-dashboard/shop/${f}-actions.ts`);
    assert.match(s, /await writeShopWork\(supabase, editor, \{/, f);
    assert.ok(s.indexOf('if (!saved?.length) return { ok: false') > 0 && s.indexOf('if (!saved?.length)') < s.lastIndexOf('return { ok: true'), f);
    assert.doesNotMatch(s, /Only shop admins/, f);
  }
});
