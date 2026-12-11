/**
 * one-open-table-one-3d.test.ts — ONE OPEN TABLE, ONE LIVE 3D ROOM (seat plan part 2b).
 *
 * Owner, 11 Dec 2026, verbatim: *"we must not allow multiple rows expanded. Just keep 1 so it will not be graphic
 * intensive."* Controller ruling the same day: one live canvas beats the old keep-alive (R4's `seen3d`); one open
 * everywhere — the guest card's map closes the phone's open table and pauses the computer's 3D picture.
 *
 * ── WHAT IS PROVEN HERE, AND WHAT IS NOT ────────────────────────────────────
 * No DOM in this runner. The DECISIONS run for real (`toggleOpenTable`, `roomHost`). The WIRING is pinned against the
 * source: the room is rendered at ONE site, its host is `roomHost`'s one answer, nothing keeps it alive while hidden, the
 * picker and the open table never mount a canvas, the picker draws a body only under the one open line, and the card's
 * map takes over. The live proof (one canvas counted in the browser, open → open closes the first) is the headless
 * Chromium walk in the PR.
 *
 * Seen red on commit 2/6 of the branch (the 3D-from-a-table commit, before this one): see the PR body.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { roomHost, toggleOpenTable } from './seat-plan-room-host';

const WEB = join(__dirname, '..');
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');
const SEATING = 'app/dashboard/[eventId]/seating/_components';
/** Code only — comments name the patterns they forbid. */
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

test('1 · one open table: opening B closes A, ▾ on the open one closes it', () => {
  let open: string | null = null;
  open = toggleOpenTable(open, 'A');
  assert.equal(open, 'A');
  open = toggleOpenTable(open, 'B');
  assert.equal(open, 'B', 'B is open and A is not — there is one key, never two');
  open = toggleOpenTable(open, 'B');
  assert.equal(open, null);
});

test('2 · the room has one host at most; none while the card’s map is open', () => {
  for (const in3d of [false, true])
    for (const openTable of [null, 't5'])
      for (const cardMapOpen of [false, true]) {
        const h = roomHost({ in3d, openTable, cardMapOpen });
        assert.ok(h === 'step' || h === 'thumb' || h === null);
        if (in3d) assert.equal(h, 'step');
        else if (cardMapOpen) assert.equal(h, null, 'the card’s map pauses the small 3D picture');
        else assert.equal(h, openTable ? 'thumb' : null);
      }
});

test('3 · the seat plan renders its room at ONE site, hosted by roomHost, never kept alive hidden', () => {
  const ed = code(read(`${SEATING}/seating-editor.tsx`));
  assert.equal(ed.match(/\{details\.lab\}/g)?.length ?? 0, 1, 'details.lab is rendered exactly once');
  assert.match(ed, /roomHost\(\{/, 'the host is roomHost’s one answer');
  assert.doesNotMatch(ed, /setSeen3d\(/, 'no keep-alive: leaving 3D unmounts the room (R4’s seen3d is gone)');
  assert.match(ed, /createPortal\(\s*roomNode/, 'the small picture borrows the same room node (a portal), not a second one');
  assert.match(ed, /useOneOpen\(\s*openTableKey !== null/, 'the open table joins one-open, so the card’s map closes it');
});

test('4 · the picker and the open table never mount a canvas; the picker draws one open body', () => {
  for (const f of ['seat-table-picker.tsx', 'seat-open-table.tsx']) {
    const src = code(read(`${SEATING}/${f}`));
    assert.doesNotMatch(src, /<Canvas\b|@react-three\/fiber|SeatingLabLoader|seating-lab-3d/, `${f} draws no 3D of its own`);
  }
  const picker = code(read(`${SEATING}/seat-table-picker.tsx`));
  assert.match(picker, /openKey: string \| null;/, 'one open key, not a set');
  assert.match(picker, /isOpen \? renderOpen\(r\.key\) : null/, 'a closed line draws only its dots');
});

test('5 · the guest card’s map takes over: it closes the open table and pauses the 3D picture', () => {
  const preview = code(read('app/dashboard/[eventId]/guests/_components/guest-seat-preview.tsx'));
  assert.match(preview, /useOneOpenTakeover\(/);
  assert.match(preview, /useCardMapShown\(/);
  const ed = code(read(`${SEATING}/seating-editor.tsx`));
  assert.match(ed, /cardMapOpen: useCardMapOpen\(\)|cardMapOpen = useCardMapOpen\(\)/);
});
