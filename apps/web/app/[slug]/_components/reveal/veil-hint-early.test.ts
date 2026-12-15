/**
 * 👆 THE VEIL'S ONE INSTRUCTION PAINTS WITH THE PAGE (guest walk, live `/cale-ice`, 15 Dec 2026).
 *
 * Measured on the live page (iPhone 13 emulation): "Tap or swipe up to unveil" came 4.7–6.7 s after the tap on a fast
 * connection and 8–11 s on 4G with a 4× slower CPU; until then the guest saw the cover's ground and no words at all (the
 * hold hides the cover's lines by ruling, 2026-10-16). The pill lived only in `RevealOverlay`, which draws nothing until
 * the page's whole script has run. The server now writes the same pill (`VeilHintEarly`) beside the hold, and the hold's
 * own rule shows it — so it is on screen from the first paint of the page and steps aside for the overlay's own pill.
 *
 * Holds: the server HTML carries the pill exactly where a VEIL is mounted (not a scene, not a free couple, not No Reveal,
 * not outside the phase, not a staff build); it is hidden without the hold and shown by it; it steps aside for the
 * overlay; its words and face are the overlay's; and it stands down while parsing where the overlay will (a `#section`
 * landing, an opening already seen this visit on the Event Hub).
 *
 * Run: node --import tsx app/[slug]/_components/reveal/veil-hint-early.test.ts (brackets: not via --test)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';

import { DEFAULT_REVEAL_CONFIG, type RevealStudioConfig } from '@/lib/reveal-config-pure';
import { VEIL_HINT_EARLY_ATTR, VEIL_HOLD_SCRIPT } from '@/lib/hub-veil';
import type { RevealMountProps } from './reveal-mount';

(globalThis as unknown as { React: unknown }).React = React;

const HERE = dirname(fileURLToPath(import.meta.url));
const CONFIG: RevealStudioConfig = { ...DEFAULT_REVEAL_CONFIG, enabled: true, defaultTemplate: 'veil-sheer' };

async function load() {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { RevealMount } = await import('./reveal-mount');
  const early = await import('./veil-hint-early');
  const overlay = (await import('./reveal-overlay')) as { VEIL_HINT?: string; default?: { VEIL_HINT?: string } };
  const html = (p: Partial<RevealMountProps>) =>
    renderToStaticMarkup(
      RevealMount({ enabled: true, monogram: 'A & J', config: CONFIG, ownsPro: true, eventId: 'evt-1', isStaffPreview: false, eventTemplate: null, ...p }),
    );
  return { html, early, VEIL_HINT: overlay.VEIL_HINT ?? overlay.default?.VEIL_HINT };
}

const has = (h: string) => h.includes(`${VEIL_HINT_EARLY_ATTR}=""`);

test('the server writes the veil’s pill beside the hold — for a veil, and nowhere else', async () => {
  const { html, early } = await load();
  const veil = html({});
  assert.ok(has(veil), 'a Pro veil’s page has no instruction in its server HTML');
  assert.ok(veil.includes(early.VEIL_HINT_EARLY_TEXT), 'the early pill does not say the instruction');
  assert.ok(veil.indexOf("setAttribute('data-veil-hold'") < veil.indexOf(`${VEIL_HINT_EARLY_ATTR}=""`), 'the pill is parsed before the hold exists');
  assert.equal(has(html({ eventTemplate: 'envelope-classic' })), false, 'a scene shows its own instruction once drawn');
  assert.equal(has(html({ ownsPro: false })), false, 'a free couple has no opening');
  assert.equal(has(html({ eventTemplate: 'none' })), false, 'No Reveal');
  assert.equal(has(html({ enabled: false })), false, 'outside the reveal phase');
  assert.equal(has(html({ isStaffPreview: true })), false, 'a staff build may pick another opening on the client');
});

test('hidden by its own class; the hold shows it and steps it aside for the overlay’s own pill', async () => {
  const { html } = await load();
  const tag = /<div class="([^"]*)" data-veil-hint-early="">/.exec(html({}));
  assert.ok(tag, 'the early layer is not drawn');
  assert.ok(tag![1]!.split(' ').includes('hidden'), 'without the hold (no script, reduced motion) the pill would show');
  assert.ok(VEIL_HOLD_SCRIPT.includes(`[${VEIL_HINT_EARLY_ATTR}]{display:block !important}`), 'the hold does not show the pill');
  assert.ok(VEIL_HOLD_SCRIPT.includes(`html[data-reveal-up] [${VEIL_HINT_EARLY_ATTR}]{display:none !important}`), 'the pill stays over the overlay');
  assert.ok(VEIL_HOLD_SCRIPT.includes(`body:has([data-veil-hint]) [${VEIL_HINT_EARLY_ATTR}]{display:none !important}`), 'the pill stays beside the overlay’s own');
  // The step-aside reads the overlay's own marks — they must still be what the overlay writes.
  const overlaySrc = readFileSync(join(HERE, 'reveal-overlay.tsx'), 'utf8');
  assert.match(overlaySrc, /export const REVEAL_UP_ATTR = 'data-reveal-up';/);
  assert.match(overlaySrc, /data-veil-hint=""/);
});

test('the same words and the same face as the overlay’s pill', async () => {
  const { early, VEIL_HINT } = await load();
  assert.equal(early.VEIL_HINT_EARLY_TEXT, VEIL_HINT, 'two instructions');
  const pillOf = (src: string) => {
    const at = src.indexOf('rounded-full bg-black/35');
    const p = /<p className="([^"]+)">/.exec(src.slice(at));
    return [/className="([^"]*rounded-full bg-black\/35[^"]*)"/.exec(src)![1], p![1]];
  };
  const overlaySrc = readFileSync(join(HERE, 'reveal-overlay.tsx'), 'utf8');
  const veilBranch = overlaySrc.slice(overlaySrc.indexOf('data-veil-hint=""'));
  assert.deepEqual(pillOf(readFileSync(join(HERE, 'veil-hint-early.tsx'), 'utf8')), pillOf(veilBranch), 'the early pill wears another face');
  assert.match(readFileSync(join(HERE, 'veil-hint-early.tsx'), 'utf8'), /bottom: 'calc\(4rem \+ var\(--cookie-banner-top, 0px\)\)'/, 'the early pill sits elsewhere');
});

test('it stands down while parsing where the overlay will: a #section landing, an opening already seen', async () => {
  const { early } = await load();
  const run = (script: string, hash: string, seen: Record<string, string>) => {
    const added: string[] = [];
    const document = { head: { appendChild: (el: { textContent: string }) => added.push(el.textContent) }, createElement: () => ({ textContent: '' }) };
    new Function('location', 'sessionStorage', 'document', script)({ hash }, { getItem: (k: string) => seen[k] ?? null }, document);
    return added.some((t) => t.includes(`[${VEIL_HINT_EARLY_ATTR}]{display:none !important}`));
  };
  const hub = early.veilHintSkipScript('sn-reveal-seen:evt-1');
  assert.equal(run(hub, '', {}), false, 'a plain landing hid the instruction');
  assert.equal(run(hub, '#', {}), false, 'a bare # is the first page');
  assert.equal(run(hub, '#site-details', {}), true, 'a #section landing kept an instruction the overlay will never show');
  assert.equal(run(hub, '', { 'sn-reveal-seen:evt-1': '1' }), true, 'an opening already seen this visit kept its instruction');
  assert.equal(run(hub, '', { 'sn-reveal-seen:evt-2': '1' }), false, 'another couple’s mark silenced this one');
  assert.equal(run(early.veilHintSkipScript(null), '', { 'sn-reveal-seen:evt-1': '1' }), false, 'the invite door (it records, never defers) read the mark');
  const { html } = await load();
  assert.ok(html({ oncePerVisit: 'defer' }).includes('sn-reveal-seen:evt-1'), 'the Event Hub’s pill does not read this event’s mark');
  assert.equal(html({ oncePerVisit: 'record' }).includes('sn-reveal-seen:'), false, 'the invite door’s pill reads the mark');
});
