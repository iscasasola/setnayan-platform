/**
 * EVERY PART OF A CLIENT'S PAGE ASKS THE SAME BRIEF THE CLIENT'S PAGE ASKS, BEFORE IT READS ANYTHING WITH THE
 * SERVICE CLIENT. One part did not, so it opened where the others go back to Clients.
 * The list of parts is read from the folder, so a new part is held to it from its first day.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const ROOT = join(process.cwd(), 'app/vendor-dashboard/clients/[eventId]');
const pages = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? pages(join(dir, e.name)) : e.name === 'page.tsx' ? [join(dir, e.name)] : [],
  );

/** Reads that answer for a shop's own client and refuse everyone else, inside the database. */
const GATED = /\.rpc\(\s*'(get_vendor_event_brief|get_vendor_[a-z_]+|vendor_[a-z_]+)'|fetchVendor[A-Za-z]+\(\s*supabase/;

test('every part of a client page asks a gated read first', () => {
  const all = pages(ROOT);
  assert.ok(all.length >= 7, `found ${all.length} pages`);
  for (const file of all) {
    const code = stripComments(readFileSync(file, 'utf8'));
    const at = code.search(GATED);
    const name = file.slice(ROOT.length);
    assert.ok(at > 0, `${name} asks no gated read`);
  }
});

test('photos and clips: the brief is asked, and answered, before the service client is made', () => {
  const code = stripComments(readFileSync(join(ROOT, 'editorial-media/page.tsx'), 'utf8'));
  const brief = code.indexOf("rpc('get_vendor_event_brief'");
  // 🤝 A shop the hosts credited ("They worked our event") has no brief. Only that lets it past the gate, and it is asked
  // on the shop's own session, never with the service client.
  const back = code.indexOf("briefRead === 'gate' && !credited) redirect(");
  assert.match(code, /ownAcceptedCredit\(supabase, eventId, profile\.vendor_profile_id\)/);
  const admin = code.indexOf('createAdminClient()');
  assert.ok(brief > 0 && back > brief && admin > back, `${brief} ${back} ${admin}`);
});
