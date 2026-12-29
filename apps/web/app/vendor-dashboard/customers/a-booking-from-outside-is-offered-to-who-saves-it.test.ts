/** A booking from outside is saved for the shop's owner (`import_external_client`); nobody else is offered the way in. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const page = readFileSync(join(process.cwd(), 'app/vendor-dashboard/customers/page.tsx'), 'utf8');

test('the day’s round button, the search and the empty search ask who is looking', () => {
  assert.match(page, /const mayAddOutside = profile\.user_id === user\.id;/);
  assert.match(page, /\{mayAddOutside \? <ClientsEmptyAdd \/> : null\}/);
  assert.match(page, /mayAdd=\{mayAddOutside\}/);
  assert.match(page, /\{mayAddOutside \? <OutsideClientAdd/);
  assert.match(page, /\{profile\.user_id !== user\.id \? null : <SupplierThumbRow\s+name="dates"/);
});
