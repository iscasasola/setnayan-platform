/**
 * 🛡 THE MAKERS DRAW THE SHOP'S OWN LOGO — ON THE FLOOR PRINT AND ON THE BAG'S LABEL — AND KEEP THE PLACEHOLDER OTHERWISE.
 *
 * Owner, 22 Dec 2026 ("keep building the next versions of the makers"); the ONE maker branding (owner 1 Dec: "show
 * setnayan logo on the floor even without shop logo"). The Bag Maker's label inside and its floor print still showed a
 * placeholder, and the Cake and Gown (Attire) makers never passed the shop's logo either. Now:
 *
 *   1. One rule for which logo a maker may draw: `vendor_profiles.logo_url` only when it is a plain https URL (the
 *      Ring Maker's rule) — an upload's storage key is never handed to the browser raw.
 *   2. The bag, cake and gown open reads carry it; each designer passes it into its 3D as `brand`.
 *   2b. Maker walkthrough 1 (22 Dec 2026): the Shoe Maker signed an UPLOADED logo and showed it, the other four did not,
 *      so a shop that uploaded its logo saw it in one maker only. All five open reads now go through ONE server rule,
 *      `makerShopLogoForOpen` (lib/maker-brand.server.ts): a pasted https URL as it is, an `r2://` upload signed by the
 *      public-bucket-only signer (never the raw key), anything else null.
 *   3. The bag engine draws it on the label sewn inside (`setLabelLogo`); none, or one that fails, keeps "SHOP LOGO".
 *   4. Pictures load CORS-safe (`crossOrigin = 'anonymous'`), and a shop logo that fails to load falls back to the
 *      Setnayan mark on the floor, never a bare floor.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { makerShopLogoUrl } from './maker-brand';

const WEB = join(__dirname, '..');
const src = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));

test('1 · only a plain https URL is a logo a maker draws', () => {
  assert.equal(makerShopLogoUrl('https://cdn.example.com/logo.png'), 'https://cdn.example.com/logo.png');
  assert.equal(makerShopLogoUrl(' https://cdn.example.com/logo.png '), 'https://cdn.example.com/logo.png');
  for (const bad of [null, undefined, '', 'r2://vendor-logos/abc.png', 'vendor-logos/abc.png', 'http://example.com/a.png', 'javascript:alert(1)', 'data:image/png;base64,AAAA', 'https://a b.png'])
    assert.equal(makerShopLogoUrl(bad), null, String(bad));
});

test('2 · all five makers’ open reads carry the shop logo through the one rule', () => {
  for (const f of ['app/_components/bag-maker/bag-actions.ts', 'app/_components/cake-maker/cake-actions.ts', 'app/_components/gown-maker/gown-actions.ts', 'app/_components/ring-maker/ring-actions.ts']) {
    const s = src(f);
    const open = s.slice(s.indexOf("if (op !== 'open')"));
    assert.match(open, /select\('business_name, logo_url'\)/, `${f} reads the logo`);
    assert.match(open, /logoUrl: await makerShopLogoForOpen\(/, `${f} hands it through makerShopLogoForOpen`);
  }
  const shoe = src('app/_components/shoe-maker/shoe-actions.ts');
  assert.match(shoe, /const logoUrl = await makerShopLogoForOpen\(shop\?\.logo_url\);/, 'the Shoe Maker keeps its own logo rule');
  for (const f of ['bag-maker/bag-actions.ts', 'cake-maker/cake-actions.ts', 'gown-maker/gown-actions.ts', 'ring-maker/ring-actions.ts', 'shoe-maker/shoe-actions.ts']) {
    const s = src(`app/_components/${f}`);
    assert.doesNotMatch(s, /displayLogoUrl\(|makerShopLogoUrl\(|logo_url\) \?/, `${f} draws the logo by a rule of its own`);
  }
  assert.match(src('app/_components/gown-maker/gown-actions.ts'), /floorLogo: makerFloorLogoOn\(options\.data\)/);
});

test('3 · each designer passes the logo into its 3D', () => {
  // The floor print follows the shop's "Logo on the floor" switch in all five makers (lib/every-maker-has-the-floor-logo-switch.test.ts).
  assert.match(src('app/_components/bag-maker/bag-designer.tsx'), /<BagView[^>]*brand=\{\{ logoUrl: data\.logoUrl, floor: data\.floorLogo !== false \}\}/);
  assert.match(src('app/_components/cake-maker/cake-designer.tsx'), /<CakeView[\s\S]{0,120}brand=\{\{ logoUrl: data\.logoUrl, floor: makerFloorLogoOn\(data\.options\) \}\}/);
  const gown = src('app/_components/gown-maker/gown-chat-maker.tsx');
  assert.match(gown, /brand=\{\{ logoUrl: read\.data\.logoUrl, floor: read\.data\.floorLogo \}\}/);
  assert.match(gown, /shopChip=\{\{ name: read\.data\.shopName, logoUrl: read\.data\.logoUrl \}\}/);
});

test('4 · the bag label draws the logo, and keeps the placeholder with none or a failed one', () => {
  const engine = src('lib/bag-3d/engine.ts');
  assert.match(engine, /setLabelLogo\(logo\) \{/);
  assert.match(engine, /g\.drawImage\(logo,/);
  assert.match(engine, /fillText\('SHOP LOGO'/, 'the placeholder stays for no logo');
  assert.match(engine, /catch \{ paintLabel\(.*?, null\); \}/, 'a logo that cannot be drawn falls back to the placeholder');
  const fig = src('app/_components/plan3d/kit/bag-figure-3d.tsx');
  assert.match(fig, /useMakerShopLogo\(brand\.logoUrl\)/);
  assert.match(fig, /studio\.current\?\.setLabelLogo\(labelLogo\)/);
});

test('5 · pictures load CORS-safe, and a failed shop logo falls back to the Setnayan mark', () => {
  const kit = src('app/_components/plan3d/kit/maker-brand.tsx');
  assert.match(kit, /im\.crossOrigin = 'anonymous'/);
  assert.match(kit, /im\.onerror = \(\) => live && setPic\(\{ img: null, failed: true \}\)/);
  assert.match(kit, /const useMark = brand\.floor && \(!brand\.logoUrl \|\| own\.failed\)/);
});

test('6 · the one server rule: a pasted https URL as it is, an upload signed by the public-only signer, else null', () => {
  const rule = src('lib/maker-brand.server.ts');
  assert.match(rule, /^import 'server-only';/);
  assert.match(rule, /const plain = makerShopLogoUrl\(raw\);\s*if \(plain\) return plain;/);
  assert.match(rule, /if \(typeof raw !== 'string' \|\| !raw\.trim\(\)\.startsWith\('r2:\/\/'\)\) return null;/, 'only an upload is signed');
  assert.match(rule, /return makerShopLogoUrl\(await displayLogoUrl\(\{ logo_url: raw\.trim\(\) \}\)\.catch\(\(\) => null\)\);/, 'the signed URL is checked by the same rule, and a failed sign is null');
  // `displayLogoUrl` signs through the public-bucket-only signer (lib/the-generic-signer-is-public-only.test.ts).
  assert.match(src('lib/uploads.ts'), /export async function displayLogoUrl[\s\S]{0,200}displayUrlForStoredAsset\(/);
});
