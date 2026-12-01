/**
 * kept-notes-have-a-reader.test.ts — the kept note is reachable by the person
 * who wrote it.
 *
 * Severing `vendor_client_notes.event_id` preserves the supplier's own working
 * note (owner 2026-08-24). The ONLY other reader is
 * `/vendor-dashboard/clients/[eventId]`, which filters `.eq('event_id', …)` — so
 * preservation WITHOUT this surface would keep every note and show none of them.
 *
 * 🔑 THAT IS THE "GATE WITH NO HANDLE", WHICH THIS REPO HAS FOUND FIVE TIMES: a
 * row written by real code, granted, tested, and reachable by nobody. The db
 * test proves the note survives; this proves somebody can see it.
 *
 * Assertions run over `stripComments` output — this file argues about mechanisms
 * in its own comments, and a guard a comment can satisfy is decoration.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
/*
  S-PR2 (2026-10-13): the Clients page that read the kept notes is retired; they
  are read and drawn on Customers › People now — the page reads, the fold draws.
  Every claim below is the same claim, held where it lives.
*/
const SURFACE = stripComments(
  readFileSync(resolve(HERE, '..', 'customers', 'page.tsx'), 'utf8') +
    readFileSync(resolve(HERE, '..', 'customers', '_components', 'people-more.tsx'), 'utf8'),
);

test('the clients hub actually asks for the unfiled notes', () => {
  assert.match(
    SURFACE,
    /from\('vendor_client_notes'\)[\s\S]{0,240}\.is\('event_id',\s*null\)/,
    'nothing reads the kept notes — they would be preserved and permanently invisible',
  );
  assert.match(
    SURFACE,
    /\.eq\('vendor_profile_id',\s*profile\.vendor_profile_id\)/,
    'and it must be scoped to this supplier',
  );
});

test('it renders them, and from a LIVE branch', () => {
  /*
    ⚠ ANCHORED FROM THE CONDITION TO THE MAP, IN ONE MATCH. A bare
    `/keptNotes\.map\(/` passes while the whole block sits behind `{false ? (`
    — measured: that sabotage left this assertion green and only the error-check
    below went red. A guard that matches markup it cannot prove is reachable is
    the "file-level count" trap this repo keeps paying for.
  */
  /*
    🔁 RE-AIMED (five tabs, owner 1 Dec 2026; brief "the Kept notes fold (Show › Notes kept)"): the fold left the foot
    of Customers for the Show and sort panel `notes`. The branch is now one chain — refused → says so; measured and
    non-empty → the fold; measured and empty → "No notes kept". Anchored the same way, from the condition to the map,
    in one match, and the panel must be one the page actually offers.
  */
  assert.match(
    SURFACE,
    /notes: !keptNotesMeasured \?[\s\S]{0,400}\) : keptNotes\.length > 0 \?\s*\(\s*<KeptNotesFold notes=\{keptNotes\.map\(/,
    'the list must be rendered FROM the measured-and-non-empty branch, not merely present',
  );
  assert.match(SURFACE, /const panels: Record<string, ReactNode> = \{ \.\.\.rosterPanels, \.\.\.showPanels \};/, 'the Notes kept panel is no longer one the page offers');
  // …and what that branch hands over is DRAWN: the fold maps every note it is given.
  assert.match(SURFACE, /export function KeptNotesFold[\s\S]{0,1200}notes\.map\(/, 'the fold does not draw the notes it is handed');
  assert.match(SURFACE, /Kept notes/, 'and the section must be named for a person reading it');
});

test('a REFUSED read is not rendered as "you wrote none"', () => {
  // Supabase resolves with an error rather than throwing, so an unchecked read
  // degrades to an empty array and the section would silently claim the supplier
  // has no history. The section is hidden on failure instead.
  assert.match(SURFACE, /keptNotesError/, 'the error must be checked');
  assert.match(SURFACE, /const keptNotesMeasured = !keptNotesError;/, 'measured must mean the read was not refused');
  assert.match(
    SURFACE,
    /notes: !keptNotesMeasured \? \(\s*<p role="status"[^>]*>\s*Couldn&rsquo;t read your kept notes/,
    'and the section must require a MEASURED read — a refusal says so, never "No notes kept"',
  );
});
