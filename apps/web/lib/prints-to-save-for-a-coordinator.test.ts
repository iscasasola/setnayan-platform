/** A coordinator working for the hosts opens Prints and gets the files; the Maker and what it holds stay the couple's. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');

test('the Prints page asks who works for the hosts before it draws the Maker', () => {
  const page = read('app/dashboard/[eventId]/prints/page.tsx');
  assert.match(page, /if \(host === null\) return 'kept';\s*return needs\.hubDetails && surfaceEnabled\(profile, 'website'\) \? 'save' : 'maker';/);
  assert.match(page, /if \(viewer === 'kept'\) return <HostsKeepThis title=\{PRINTS_PAGE_LABEL\}/, 'nobody is sent Home without a word');
  const asked = page.indexOf("if (viewer === 'save') return <PrintsToSave");
  assert.ok(asked > 0 && asked < page.indexOf('<LaunchHubPage'), 'the Maker is drawn before the question');
});

test('the list holds files and nothing of the Maker', () => {
  const list = read('app/dashboard/[eventId]/prints/prints-to-save.tsx');
  assert.doesNotMatch(list, /<form|method: 'POST'|HubDraftDock|egift|wishList/i);
  assert.match(list, /isProPrint\(own\) && !ownsPro \? 'house' : own/, 'a file is offered that would be refused');
  assert.match(read('app/dashboard/[eventId]/launch/page.tsx'), /\.\.\.\(savesPrints \? \[\{ key: 'prints'/);
});
