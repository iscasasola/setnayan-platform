/**
 * GUARD — an event's Memories says its count in the prototype's words, and a refused read is never an empty gallery.
 * (Where the cameras are is said once, by the Papic block — `memories-says-one-camera-line.test.ts`.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoriesCountWords, memoriesUnreadable } from './event-memories-words';

test('the count reads "N photos", one is singular, thousands carry their comma', () => {
  assert.equal(memoriesCountWords(0), '0 photos');
  assert.equal(memoriesCountWords(1), '1 photo');
  assert.equal(memoriesCountWords(1284), '1,284 photos');
});

test('an empty page is "nothing yet" only over a count of zero', () => {
  assert.equal(memoriesUnreadable(0, 0), false);
  assert.equal(memoriesUnreadable(0, null), true, 'a refused count is not an empty gallery');
  assert.equal(memoriesUnreadable(0, 12), true, 'twelve counted, none read — the photo read was refused');
  assert.equal(memoriesUnreadable(5, null), false);
  assert.equal(memoriesUnreadable(5, 1284), false);
});
