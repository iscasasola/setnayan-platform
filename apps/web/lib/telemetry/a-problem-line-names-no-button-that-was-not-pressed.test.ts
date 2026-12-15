/**
 * QA walk, 15 Dec 2026 — Admin › App performance › Problems, read on a phone. Three shapes of line read as code or
 * named a button nobody pressed. Every action / label below is the exact shape its recorder writes:
 *   · a crash        — `uncaught <route>` (fault-observer.ts) and `<boundary> error screen` (report-crash.ts)
 *                      read "uncaught /dashboard/…/seating on the seating plan" and "dashboard error screen button";
 *   · a thrown request — `render <route>` / `route <route>` / `action@<route>` (request-error-shape.ts) read as is;
 *   · a recorder's own description — "File upload", "Checkout would overcharge the displayed price" — got "… button".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { problemLine } from './problem-line';

const day = { dayCount: 1, dayDate: '2026-12-15', today: '2026-12-15' };
const line = (kind: string, action: string, label: string | null = null, page: string | null = null) =>
  problemLine({ ...day, kind, action, label, page });

test('a crash names the page that crashed, never the recorder’s shorthand', () => {
  assert.equal(line('PAGE_CRASH', 'uncaught /dashboard/[eventId]/seating', null, '/dashboard/[eventId]/seating'), 'The seating plan (/dashboard/…/seating) — the page crashed · once today');
  assert.equal(line('PAGE_CRASH', 'crash dashboard', 'dashboard error screen', '/dashboard/[eventId]/seating'), 'The seating plan (/dashboard/…/seating) — crashed to its error screen · once today');
  assert.equal(line('PAGE_CRASH', 'uncaught /start', null, '/start'), '/start — the page crashed · once today');
  assert.equal(line('PAGE_CRASH', 'uncaught /[slug]/invite', null, null), 'The guest invitation (/…/invite) — the page crashed · once today');
});

test('a thrown request says what the person was doing', () => {
  assert.equal(line('SERVER_THROWN', 'render /[slug]/invite', null, '/[slug]/invite'), 'Opening the guest invitation (/…/invite) — broke on the server · once today');
  assert.equal(line('SERVER_THROWN', 'render /pay/[reference]', null, '/pay/[reference]'), 'Opening /pay/… — broke on the server · once today');
  assert.equal(line('SERVER_THROWN', 'action@/dashboard/[eventId]/guests', null, '/dashboard/[eventId]/guests'), 'An action on the guest list (/dashboard/…/guests) — broke on the server · once today');
  assert.equal(line('SERVER_THROWN', 'route /api/papic/[id]', null, '/api/papic/[id]'), 'A background request (/api/papic/…) — broke on the server · once today');
  // A named action and a call site keep the general wording.
  assert.equal(line('SERVER_THROWN', 'app/[slug]/actions.ts#submitRsvp'), 'Submit rsvp — broke on the server · once today');
});

test('two rows the list keeps apart never read as one sentence', () => {
  // `mergeSameProblem` keys on kind + action + label + named page; these pairs differ in action, so they stay two rows.
  const pairs: Array<[[string, string, string | null, string | null], [string, string, string | null, string | null]]> = [
    [['PAGE_CRASH', 'uncaught /dashboard/[eventId]/seating', null, '/dashboard/[eventId]/seating'], ['PAGE_CRASH', 'uncaught /dashboard/[eventId]/seating/print', null, '/dashboard/[eventId]/seating/print']],
    [['PAGE_CRASH', 'uncaught /[slug]/invite', null, '/[slug]/invite'], ['PAGE_CRASH', 'crash invite', 'invite error screen', '/[slug]/invite']],
    [['SERVER_THROWN', 'render /[slug]/invite', null, '/[slug]/invite'], ['SERVER_THROWN', 'render /[slug]/invite/reply', null, '/[slug]/invite/reply']],
    [['SERVER_THROWN', 'render /[slug]/invite', null, '/[slug]/invite'], ['SERVER_THROWN', 'action@/[slug]/invite', null, '/[slug]/invite']],
  ];
  for (const [a, b] of pairs) assert.notEqual(line(...a), line(...b), `${a[1]} · ${b[1]}`);
});

test('only a press names a button', () => {
  assert.equal(line('UPLOAD_STALLED', 'upload stalled', 'File upload', '/vendor-dashboard/services'), "File upload on the supplier's service cards — upload stopped moving · once today");
  assert.equal(line('OTHER', 'x', 'Checkout would overcharge the displayed price'), 'Checkout would overcharge the displayed price — failed · once today');
  assert.equal(line('SUPABASE_SAVE_ERROR', 'x', 'Submit guest RSVP', '/[slug]/invite'), 'Submit guest RSVP on the guest invitation — did not save · once today');
  for (const kind of ['BUTTON_FAIL', 'BUTTON_TIMEOUT', 'ACTION_RETURNED_ERROR', 'DEAD_TAP', 'RAGE_TAP']) {
    assert.match(line(kind, 'x', 'Send my reply', '/[slug]/invite'), /^Send my reply button on the guest invitation — /, kind);
  }
});

test('no crash or thrown-request line carries a code word from its recorder', () => {
  const shapes: Array<[string, string, string | null, string | null]> = [
    ['PAGE_CRASH', 'uncaught /admin/pricing', null, '/admin/pricing'],
    ['PAGE_CRASH', 'crash global', 'global error screen', '/'],
    ['SERVER_THROWN', 'render /pay/[reference]', null, '/pay/[reference]'],
    ['SERVER_THROWN', 'action@/admin/payments', null, '/admin/payments'],
  ];
  for (const [k, a, l, p] of shapes) {
    assert.doesNotMatch(line(k, a, l, p), /uncaught|error screen button|\brender\b|action@|\[|crash (global|dashboard)/, `${k} ${a}`);
  }
});
