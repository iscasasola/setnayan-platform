/**
 * A supplier's contract says whose event it is (walk, 1 Jan 2027). A supplier holds no `events` RLS, so the name read with
 * their own session is always no row: every contract said "For Unknown event", on the list and on the page.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const src = (p: string) => stripComments(readFileSync(join(__dirname, p), 'utf8')).replace(/\s+/g, '');

test('the list and the page read the name with the service role, never the supplier’s own session', () => {
  for (const p of ['surface.tsx', '[contractId]/page.tsx']) {
    const s = src(p);
    assert.match(s, /createAdminClient\(\)\.from\('events'\)/, p);
    assert.doesNotMatch(s, /supabase\.from\('events'\)/, p);
  }
});

test('only after the contract is known to be this shop’s', () => {
  const page = src('[contractId]/page.tsx');
  const owned = page.indexOf('contract.vendor_profile_id!==profile.vendor_profile_id');
  assert.ok(owned > 0 && owned < page.indexOf("createAdminClient().from('events')"));
  assert.match(src('surface.tsx'), /fetchVendorContracts\(supabase,profile\.vendor_profile_id\)[\s\S]*contracts\.map\(\(c\)=>c\.event_id\)/);
});

test('a refused name read is said, never "Unknown event"', () => {
  assert.match(src('surface.tsx'), /namesFailed\?'aneventwecouldn’tloadjustnow':'Unknownevent'/);
});

test('the line on a client’s parts takes the name from the brief that proves the booking', () => {
  const line = src('../_components/set-two/their-event-line.tsx');
  const body = line.slice(line.indexOf('exportasyncfunctionreadTheirEventName'));
  assert.match(body, /supabase\.rpc\('get_vendor_event_brief',\{p_event_id:eventId\}\)/);
  assert.match(body, /\?\.event\?\.display_name\?\?null/);
  assert.doesNotMatch(line, /from\('events'\)/);
});
