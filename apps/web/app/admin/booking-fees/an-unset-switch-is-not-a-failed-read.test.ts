/** A fee switch nobody has recorded yet is not called a failed read (admin phone walk, 24 Dec 2026). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

test('"could not be read" is said only when the read failed', () => {
  assert.match(
    readFileSync(join(process.cwd(), 'app/admin/booking-fees/page.tsx'), 'utf8'),
    /: switchErr\s*\? '[^']*could not be read just now\.'\s*: '[^']*has not been recorded yet/,
  );
});
