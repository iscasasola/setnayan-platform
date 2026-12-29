/** At 360 px the control room's notices leave room for the cameras, and nothing lies over the monitor's own words. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = (p: string) => readFileSync(join(process.cwd(), 'app/panood/control/[eventId]', p), 'utf8');

test('the relay notice is one line until it is opened', () => {
  assert.match(src('page.tsx'), /<summary [^>]*>\s*<strong [^>]*>No camera relay is set up\.<\/strong>/);
});

test('why the button is not there takes the whole width, and is short', () => {
  const row = src('transport-row.tsx');
  assert.match(row, /className=\{blocked \? 'col-span-full space-y-2' : 'space-y-2'\}/);
  const said = /'(One-tap go-live isn’t set up[^']*)'/.exec(row)?.[1] ?? '';
  assert.ok(said.includes('“We’re on air” below') && said.length <= 140, said);
});

test('the monitor’s words stay between the chips at its top and foot', () => {
  assert.match(src('page.tsx'), /justify-center px-6 pb-9 pt-8 text-center/);
});
