import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventLineParts, eventLineText, proofMarkText } from './article-event-line';

test('the event line says ranges and the month only, in the one vocabulary', () => {
  assert.equal(eventLineText({ type: 'wedding', pax: 150, region: 'IV-A', month: 3 }), 'Wedding · about 150 guests · CALABARZON · March');
  assert.equal(eventLineText({ type: 'debut', pax: null, region: 'NCR', month: null }), 'Debut · Metro Manila');
  assert.deepEqual(eventLineParts({ type: 'wedding', pax: 0, region: 'nowhere', month: 13 }).map((p) => p.key), ['type'], 'nothing unread is said');
});

test('a proof mark is words only', () => {
  assert.equal(proofMarkText({ kind: 'hosted', eventType: 'wedding' }), 'Hosted a wedding on Setnayan');
  assert.equal(proofMarkText({ kind: 'hosted', eventType: 'anniversary' }), 'Hosted an anniversary on Setnayan');
  assert.equal(proofMarkText({ kind: 'booked', eventType: 'debut' }), 'Booked this supplier · completed');
});
