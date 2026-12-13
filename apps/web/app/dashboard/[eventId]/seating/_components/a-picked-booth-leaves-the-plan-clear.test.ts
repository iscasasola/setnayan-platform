/**
 * a-picked-booth-leaves-the-plan-clear.test.ts — owner, 8 Dec 2026, mid-wedding, with a phone screenshot:
 * *"i cannot control the elements anymore. the whole seatplan is covered"*. Earlier: *"instead of choosing all the
 * available vendors, maybe a button that says pick a vendor. so the buttons will be minimal when an element is selected."*
 *
 * A picked booth's bar drew `BoothPickerPanel` fully open — every booked supplier as a row, then Stations, then
 * Offerings — above its shape and size steps. On a phone it covered the whole plan; on a computer about 60 %.
 *
 *   1 · The booth's bar is ONE row: no attached panel, a "Pick a supplier" (or "Change") button, shape, size, Remove, Done.
 *   2 · The supplier rows are drawn only inside the picker Sheet, and only once that button was pressed for this booth.
 *   3 · A pick (supplier or station) updates the booth through the same handlers and closes the picker; Done and a tap
 *       outside close it; Offerings typing does not.
 *   4 · The picker keeps its empty state and its already-placed filter.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ed = readFileSync(join(__dirname, 'seating-editor.tsx'), 'utf8');

const boothBranch = ed.slice(ed.indexOf("if (selM.kind === 'booth') {"), ed.indexOf("} else if (selM.kind === 'vpart') {"));
const picker = ed.slice(ed.indexOf('const boothPickRow ='), ed.indexOf('const boothCardRow'));
const panelFn = ed.slice(ed.indexOf('function BoothPickerPanel('), ed.indexOf('function TableFillRing('));

test('1 · a picked booth’s bar is one row with a Pick a supplier button', () => {
  assert.ok(boothBranch.length > 0 && picker.length > 0 && panelFn.length > 0, 'an anchor moved');
  assert.doesNotMatch(boothBranch, /<BoothPickerPanel/, 'the supplier list is under the bar again');
  assert.doesNotMatch(boothBranch, /panel = \(/, 'the booth hands its bar an attached panel again');
  // The link itself (`event_vendor_id`), not the joined `vendor`, which stays stale until the next read.
  assert.match(boothBranch, /label=\{b\.event_vendor_id \? 'Change' : 'Pick a supplier'\}/);
  assert.match(boothBranch, /onClick=\{\(\) => setBoothPickId\(b\.booth_id\)\}/);
  const body = boothBranch.slice(boothBranch.indexOf('mBody = ('));
  for (const step of ['{pickBtn}', "{partSizeDock('booth', b.booth_id)}", '{removeBtn}', '{doneBtn}']) {
    assert.ok(body.includes(step), `the booth row lost ${step}`);
  }
});

test('2 · the supplier rows are drawn only in the picker Sheet, after the press', () => {
  assert.equal(ed.split('<BoothPickerPanel').length - 1, 1, 'BoothPickerPanel is drawn in more than one place');
  assert.match(picker, /boothPickId && selM\?\.kind === 'booth' && selM\.id === boothPickId/, 'the picker is not gated on the press');
  assert.match(picker, /const boothPicker = boothPickRow \? \(\s*<Sheet open onClose=\{closeBoothPick\}/);
  assert.match(picker, /<BoothPickerPanel/);
  assert.equal(ed.split('{boothPicker}').length - 1, 1, 'the picker is drawn more than once, or not at all');
  assert.match(ed, /\{moveSheet\}\s*\{\/\*[^*]*\*\/\}\s*\{boothPicker\}/, 'the picker is not drawn beside the Move sheet (in Guests AND the Studio)');
  assert.match(ed, /const \[boothPickId, setBoothPickId\] = useState<string \| null>\(null\);/, 'the picker starts open');
});

test('3 · a pick updates the booth with the same handlers and closes; Done closes', () => {
  assert.match(picker, /onSetVendor=\{\(v\) => \{\s*setBoothVendor\(boothPickRow\.booth_id, v\);\s*closeBoothPick\(\);/);
  assert.match(picker, /onSetType=\{\(t\) => \{\s*setBoothType\(boothPickRow\.booth_id, t\);\s*closeBoothPick\(\);/);
  // 9 Dec 2026 (drawing #8920): "What it offers" moved to the booth's More — typing it never closes anything.
  assert.match(boothBranch, /<BoothOfferingsField booth=\{b\} onSetOfferings=\{\(v\) => setBoothOfferings\(b\.booth_id, v\)\} \/>/, 'What it offers lost its home');
  assert.match(picker, /label="Done" onClick=\{closeBoothPick\}/);
});

test('4 · the picker: booked only, each saying where it stands, then the two stations (decision 4, 9 Dec 2026)', () => {
  assert.match(panelFn, /No booked suppliers yet/, 'the empty state is gone');
  assert.match(panelFn, /const rows = supplierPickRows\(bookedVendors, booths, booth\.booth_id\);/, 'the picker does not list every booked supplier');
  assert.match(panelFn, /`At \$\{r\.atBooth\.label\} · moves here`/, 'a supplier at another booth does not say it moves here');
  assert.ok(panelFn.indexOf('>Booked<') < panelFn.indexOf('Stations'), 'booked suppliers must come first');
  assert.doesNotMatch(panelFn, /booth-offerings-/, 'Offerings is back under the supplier list');
  // A supplier shows at ONE booth: the booth that showed them lets go when they are picked here.
  assert.match(ed, /b\.event_vendor_id === vendor\.vendor_id\s*\? \{ \.\.\.b, booth_type: 'unassigned', label: 'New booth', event_vendor_id: null \}/, 'a moved supplier stays at two booths');
});
