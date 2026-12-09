/**
 * M5 (walk #8925, 9 Dec): the Broadcast press said "Sending…" for ~5 s after the row was saved, because its label
 * followed a transition's `isPending`, which waits for the dashboard page Next re-draws in the same response. The
 * label now follows the send's own answer, and a saved send says so at once.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = readFileSync(join(__dirname, 'coordinator-broadcast-card.tsx'), 'utf8');
const handleSend = src.slice(src.indexOf('const handleSend'), src.indexOf('const handleEmailCallTimes'));

test('M5: the send is not held by the page re-draw, and a saved send says Sent at once', () => {
  assert.ok(handleSend.length > 0, 'anti-vacuity: handleSend is gone');
  assert.doesNotMatch(handleSend, /startTransition/, 'the send waits on the page re-draw again');
  assert.match(handleSend, /await sendCoordinatorBroadcast\(formData\)/);
  assert.match(handleSend, /finally \{\s*setSending\(false\);/, 'a thrown send leaves the button stuck');
  assert.match(src, /label=\{sending \? 'Sending…' : 'Broadcast'\}/);
  assert.match(src, /data-broadcast-sent/);
});

test('M5: the schedule Announce sheet follows the send’s answer too, so "Announced." never sits beside "Announcing…"', () => {
  const ann = readFileSync(join(__dirname, '../../schedule/_components/announce-button.tsx'), 'utf8');
  const send = ann.slice(ann.indexOf('  function send()'), ann.indexOf('  return (', ann.indexOf('  function send()')));
  assert.ok(send.length > 0, 'anti-vacuity: send() is gone');
  assert.doesNotMatch(send, /startTransition/);
  assert.match(send, /setAnnouncing\(false\);\s*if \(result\.ok\)/);
  assert.match(ann, /label=\{announcing \? 'Announcing…' : 'Announce'\}/);
});
