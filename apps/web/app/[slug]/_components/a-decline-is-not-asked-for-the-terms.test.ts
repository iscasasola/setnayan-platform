import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { resolveChapterReply } from '@/lib/invitation-chapters';
import { declinesEveryPart } from '@/lib/reply-terms';

const here = (f: string) => readFileSync(join(process.cwd(), 'app/[slug]', f), 'utf8');

test('a decline is not asked for the Terms; a yes, or no answer yet, is', () => {
  assert.equal(declinesEveryPart('declined', 0, 0), true);
  for (const answer of ['attending', 'maybe', 'pending', '', null, undefined]) {
    assert.equal(declinesEveryPart(answer, 0, 0), false, `${answer} skipped the Terms`);
  }
});

test('the screen reads a part-by-part reply exactly as the save does', () => {
  const chapters = ['a', 'b', 'c'].map((block_id) => ({ block_id, required: false }));
  for (let n = 0; n <= 3; n++) {
    const saved = resolveChapterReply('declined', ['a', 'b', 'c'].slice(0, n), chapters).status;
    assert.equal(declinesEveryPart('declined', n, 3), saved === 'declined', `${n} of 3 parts ticked`);
  }
});

test('the tick is taken out on a decline (never hidden), and the save lets a decline through without it', () => {
  const ask = here('_components/terms-unless-declining.tsx');
  assert.match(ask, /useState\(false\)/, 'the server must draw the tick: a yes without script needs it');
  assert.match(ask, /\{declining \? instead : children\}/);
  assert.match(here('_components/rsvp-widget.tsx'), /<TermsUnlessDeclining [^>]*instead=\{<PrivacyNoticeLine \/>\}>\s*<RsvpTermsTick \/>/);
  assert.match(here('invite/actions.ts'), /if \(!agreed && !declining\)/);
});

test('saving to an account still asks, so a decliner who makes one agrees there', () => {
  assert.match(here('actions.ts'), /if \(!tickedHere && !rsvpTermsCarried\(/);
});
