/**
 * The booking walk, 24 Dec 2026: the moment a booking was agreed, the supplier's client page lost its chat. The two-column
 * split (21 Nov) stood as plain blocks inside a shell that does not scroll, so the chat was left no height: blank on a
 * computer, cut off under "Their event" on a phone.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => readFileSync(join(__dirname, '../../../..', f), 'utf8');
const chat = read('app/vendor-dashboard/clients/[eventId]/_pages/chat.tsx');

test('every layer between the shell and the chat passes the height on', () => {
  assert.match(read('app/_components/picked/picked-shell.tsx'), /fills \? 'flex flex-col overflow-y-hidden'/, 'the shell changed: check the split again');
  assert.match(chat, /<div className=\{SPLIT_FILLS\} data-chat-split="">\s*<SupplierColumns/);
  const fills = chat.slice(chat.indexOf('const SPLIT_FILLS'), chat.indexOf("/**\n * CHAT"));
  for (const need of ["'flex min-h-0 flex-1 flex-col ", '[&>.sn-cols]:flex-1', '[&_.sn-cols-list]:flex ', '[&_.sn-cols-list]:flex-1', '[&_.sn-cols-list]:min-h-0', 'tab:[&>.sn-cols]:grid ', 'tab:[&>.sn-cols]:grid-rows-[minmax(0,1fr)]', 'tab:[&>.sn-cols]:items-stretch'])
    assert.ok(fills.includes(need), `the split no longer has ${need}`);
});

test('on a phone the list is one row above the chat, folded', () => {
  const fold = chat.slice(chat.indexOf('<details'), chat.indexOf('</details>'));
  assert.match(fold, /tab:hidden/);
  assert.match(fold, /<TheirEventList /);
  assert.doesNotMatch(fold, /<details[^>]*\sopen[\s=>]/);
});
