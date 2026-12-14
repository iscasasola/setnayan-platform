/**
 * a-table-sheet-fails-alone.test.ts — owner, 14 Dec 2026, in the Mac app: "when editing tables the app crashed" …
 * "i was renaming the serpentine table" (Plan, Edit held, Tables step).
 *
 * The crash was not reproduced. The real seat plan was walked in Chromium and WebKit with a 20-seat serpentine of
 * several pieces, renamed ten ways. So nothing a table's sheet draws may take the whole plan down any more, with the
 * changes still waiting for Done. A throw inside the tap menu's More sheet (where the serpentine is named) and inside
 * the Name sheet now stays in that sheet (`TableSheetBoundary`): one line and Close, recorded through `reportCrash`.
 * Every rename still goes through `renameTable`, whose write goes through `runGated`, so a refused save (a name
 * another table shows, the edit lost) says so in a line and never throws into the page.
 *
 * No DOM in this runner: the boundary's decisions run for real (a throw → failed; failed → the alert with Close, which
 * closes the sheet); the wiring is read from the source.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React, { isValidElement, type ReactElement } from 'react';
import { TableSheetBoundary } from './table-sheet-boundary';

// This runner compiles JSX to React.createElement (the classic runtime).
(globalThis as unknown as { React: unknown }).React = React;

const dir = join(process.cwd(), 'app/dashboard/[eventId]/seating/_components');
const read = (f: string) => readFileSync(join(dir, f), 'utf8');

test('a throw inside a table sheet turns the boundary to its one line, and Close closes the sheet', () => {
  assert.deepEqual(TableSheetBoundary.getDerivedStateFromError(), { failed: true });
  let closed = 0;
  const b = new TableSheetBoundary({ children: 'the sheet', onClose: () => (closed += 1) });
  assert.equal(b.render(), 'the sheet', 'not failed: the sheet draws as it was');
  b.state = { failed: true };
  b.setState = () => {};
  const out = b.render() as ReactElement<{ role: string; children: ReactElement[] }>;
  assert.ok(isValidElement(out));
  assert.equal(out.props.role, 'alert');
  const close = (out.props.children as ReactElement<{ label: string; onClick: () => void }>[]).find((c) => isValidElement(c) && (c.props as { label?: string }).label === 'Close');
  assert.ok(close, 'the failed sheet offers Close');
  close!.props.onClick();
  assert.equal(closed, 1);
});

test('the tap menu draws its More (where a serpentine is named) inside the boundary', () => {
  const src = read('seat-tap-menu.tsx');
  const calls = src.match(/more\(\(\) => setMoreOpen\(false\)\)/g) ?? [];
  assert.equal(calls.length, 1, 'More is drawn in one place');
  assert.match(src, /<TableSheetBoundary onClose=\{\(\) => setMoreOpen\(false\)\}>\{more\(\(\) => setMoreOpen\(false\)\)\}<\/TableSheetBoundary>/);
});

test('the Name sheet is inside the boundary, and every rename goes through renameTable → runGated', () => {
  const src = read('seating-editor.tsx');
  assert.match(src, /<TableSheetBoundary onClose=\{\(\) => setNameSheetFor\(null\)\}>\s*<TableNameSheet/);
  // The ONE write of a table's name: inside runGated, inside a transition.
  const writes = src.match(/updateTableLabel\(fd\)/g) ?? [];
  assert.equal(writes.length, 2, 'the name write and the kind write');
  for (const m of src.matchAll(/updateTableLabel\(fd\)/g)) {
    const before = src.slice(Math.max(0, (m.index ?? 0) - 40), m.index);
    assert.match(before, /runGated\(\(\) => $/, 'updateTableLabel is only called through runGated');
  }
  // Every name field keeps through renameTable (never the action directly).
  for (const m of src.matchAll(/onRename=\{([^}]*)\}/g)) assert.match(m[1]!, /renameTable\(/);
  assert.doesNotMatch(src, /onBlur=\{[^}]*updateTableLabel/);
});
