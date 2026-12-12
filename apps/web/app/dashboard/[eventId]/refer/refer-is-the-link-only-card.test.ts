/**
 * 📤 REFER IS THE LINK-ONLY CARD (Phase 8 · Host 1, board `layout-qr-share-card.html`: "code box, link row, one Share
 * button. No plate." Behind the referral switch.)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const read = (rel: string) => stripComments(readFileSync(join(__dirname, rel), 'utf8'));

test('one frame: the code, the link, one Share; no QR, still behind the switch', () => {
  const page = read('page.tsx');
  assert.match(page, /if \(!\(await isReferralProgramEnabled\(\)\)\) redirect/, 'the page left its switch');
  assert.match(page, /data-refer-card=""[\s\S]*?data-refer-code=""[\s\S]*?data-refer-link=""[\s\S]*?<ShareReferral url=\{shareLink\}/);
  assert.doesNotMatch(page, /QrCard|renderUrlQrSvg|sn-tile/, 'a plate or the old hand-made boxes came back');
  const share = read('_components/share-referral.tsx');
  assert.match(share, /nav\.share\(\{ title, url \}\)/);
  assert.match(share, /AbortError/, 'closing the sheet is not a failure');
  assert.match(share, /setSaid\('failed'\)/, 'a refused copy says so');
});
