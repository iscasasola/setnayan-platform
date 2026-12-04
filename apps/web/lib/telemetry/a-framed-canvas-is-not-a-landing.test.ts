/**
 * Live (Problems list, Dec 2026): `DEAD_END · missing_section /[slug]#your-details ← /dashboard/[id]/launch`. The Event
 * Hub Maker's RSVP canvas is the guest page in a frame (`makerPageCanvasSrc` → `…&as=replied#your-details`); the
 * frame's referrer is the Maker, so its load was judged as a link the couple followed. A framed load is not judged; a
 * top-level load from our own page still is.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '../strip-comments';
import { hardArrivalFrom } from './fault-observer';

const origin = 'https://setnayan.com';

test('a framed canvas load is not a landing; a top-level load from our page still is', () => {
  const referrer = `${origin}/dashboard/abc/launch`;
  assert.equal(hardArrivalFrom({ referrer, origin, framed: true }), null);
  assert.equal(hardArrivalFrom({ referrer, origin, framed: false }), '/dashboard/abc/launch');
  assert.equal(hardArrivalFrom({ referrer: 'https://facebook.com/x', origin, framed: false }), null);
  assert.equal(hardArrivalFrom({ referrer: '', origin, framed: false }), null);
});

test('the observer asks it with the real frame test', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'lib/telemetry/fault-observer.ts'), 'utf8'));
  assert.match(src, /hardArrivalFrom\(\{ referrer: doc\.referrer, origin: loc\.origin, framed: win\.self !== win\.top \}\)/);
});
