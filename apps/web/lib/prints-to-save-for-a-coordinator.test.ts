/** A coordinator working for the hosts opens Prints and gets the files; the Maker and what it holds stay the couple's. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');

test('the Prints page asks who works for the hosts before it draws the Maker', () => {
  const page = read('app/dashboard/[eventId]/prints/page.tsx');
  assert.match(page, /return host !== null && needs\.hubDetails && [\s\S]{0,90}!== 'couple' && surfaceEnabled\(profile, 'website'\);/);
  const asked = page.indexOf('if (await savesForTheHosts(eventId)) return <PrintsToSave');
  assert.ok(asked > 0 && asked < page.indexOf('<LaunchHubPage'), 'the Maker is drawn before the question');
});

test('the list holds files and nothing of the Maker', () => {
  const list = read('app/dashboard/[eventId]/prints/prints-to-save.tsx');
  assert.doesNotMatch(list, /<form|method: 'POST'|HubDraftDock|egift|wishList/i);
  assert.match(list, /isProPrint\(own\) && !ownsPro \? 'house' : own/, 'a file is offered that would be refused');
  assert.match(read('app/dashboard/[eventId]/launch/page.tsx'), /\.\.\.\(savesPrints \? \[\{ key: 'prints'/);
});
