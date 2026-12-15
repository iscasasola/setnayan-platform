/**
 * 🏅 THE SHOP'S OWN CARD WEARS THE APP-DRAWN SEAL AND BADGES (owner 17 Nov 2026, "badges and seal is still not visible";
 * the only seal he saw was the one baked into the cover photo).
 *
 * The public shop hero (`/v/[slug]`) and the Find card already draw the Setnayan Verified seal from data, and the
 * public gallery draws each card's J3 medals. The supplier's own Shop header and Shop › Services cards drew neither —
 * so the shop could not see what couples see. This guard holds both:
 *   1. the Shop header draws `ImageBadge` from `verifiedBadge()` when verified, the earned milestone/award circles
 *      (`shopBadges`, the same filter as the public hero), and the honest next step when none are earned yet;
 *   2. every Shop › Services card draws `CardBadgeRow` from the SAME read the public page makes
 *      (`readShopSeals` → `readCardBadges`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const here = path.dirname(new URL(import.meta.url).pathname);
const read = (p: string) => stripComments(readFileSync(path.join(here, p), 'utf8'));

test('the Shop face draws the app seal; the earned badges and the next step live behind the Badges tile', () => {
  // RE-AIMED (five tabs, 1 Dec 2026; drawing frame `shop`): the face keeps the seal, status only. The earned circles
  // and the next step moved off the face to Shop › Badges — every badge, its steps and what is left.
  const cover = read('_components/shop-cover.tsx');
  assert.match(cover, /badgeImageOf\(verifiedBadge\(\)\)/, 'the Verified seal is the app-drawn ImageBadge');
  assert.match(cover, /data-shop-seal="verified"/);
  const page = read('page.tsx');
  assert.doesNotMatch(cover + page, /d\.earned|nextBadge|shopBadges\(|nextBadgeShort\(/, 'the earned circles or a badge ladder are back on the face');
  assert.match(cover, /<ToolTile href=\{SHOP_TOOL_HREF\.badges\} icon=\{Award\} word="Badges"/, 'the face lost its Badges tile');
  const badges = read('badges/page.tsx');
  // RE-AIMED (Your awards, owner 14 Dec 2026): one read (`readShopAwards`) — the badges AND the seals — one list.
  assert.match(badges, /readShopAwards\(/, 'Shop › Badges no longer reads the shop’s badges');
  assert.match(badges, /<AwardsList\b/, 'Shop › Badges no longer draws them');
});

test('each Shop › Services card draws its medals from the public read', () => {
  const m = read('../services/_components/services-manager.tsx');
  assert.match(m, /readShopSeals\(profile\.vendor_profile_id, shopVerified\)/);
  assert.match(m, /readCardBadges\(createAdminClient\(\), \{/);
  assert.match(m, /<CardBadgeRow badges=\{cardBadges\.byCard\[svc\.vendor_service_id\]!\}/);
});
