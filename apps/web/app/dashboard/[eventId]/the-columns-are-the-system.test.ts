/**
 * GUARD — the couple dashboard's pages sit in the system's two columns.
 *
 * Owner 2026-10-19, DECISION_LOG "APPROVED — COUPLE DASHBOARD DESKTOP + TABLET (AREA 2)" · prototype
 * `couple_dashboard_desktop_tablet_2026-10-19.html` (§ decisions): *"Guests Map and Suppliers are the wide stage;
 * Home, Guests List/Setup, Budget and a Studio product are the reading column."* Reading = 48 rem (`max-w-3xl`),
 * wide = 64 rem (`max-w-5xl`). Pages are not redrawn — the cap is the only change, and Home already carried its own.
 *
 * Each page's OUTERMOST column is read and its cap compared with the page's kind. A page that loses its cap (or
 * takes the other one) runs a 160-character line on a desk, or squeezes a map into a reading column.
 *
 * 🖥 SUPERSEDED FOR HOME, GUESTS LIST AND SUPPLIERS FROM 1024 (owner 2026-10-23, "shouldn't home, guests and
 * suppliers maximize the width as well?" → yes; prototype `home_service_widgets_2026-10-23.html`): those three fill
 * the body (viewport − rail − 2 × 32, no cap) from `lg`; below 1024 they keep the 19 Oct caps. Budget, a Studio
 * product and the Guests Map are unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));
const READING = { tw: 'max-w-3xl', css: '48rem' };
const WIDE = { tw: 'max-w-5xl', css: '64rem' };

test('Today — ONE reading column at every width (owner 1 Dec 2026, simpler event dashboard)', () => {
  // RE-AIMED 1 Dec 2026: the control center's two-column detail (md) and 1280 board are retired with "HOME IS THE
  // EVENT'S CONTROL CENTER". The approved drawing (`prototypes/event_dashboard_simpler_2026-12-01/`, desktop): "Today
  // is one 720 px column: the mast and the list" — the section is that column, and nothing inside it widens.
  const src = read('_components/home-first-screen.tsx');
  assert.match(src, /<section data-home-first-screen aria-label="Today" className="[^"]*\bmx-auto\b[^"]*\bmax-w-3xl\b/, 'Today is not the one reading column (48 rem, the drawing’s 720 px column)');
  assert.doesNotMatch(src.slice(src.indexOf('export function HomeFirstScreen'), src.indexOf('export function YourServices')), /md:max-w-none|xl:grid-cols-3/, 'Today widens past its one column');
});

test('Guests List and Setup read; the Map is the wide stage', () => {
  const css = read('guests/_components/guests-screen.module.css');
  const screen = /\n\.screen \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(screen, new RegExp(`max-width:\\s*${READING.css};`), 'below 1024 the List/Setup column is not the 48-rem reading column');
  assert.match(
    css,
    /@media \(min-width: 1024px\) \{\s*\.screen\[data-guests-screen\] \{\s*max-width: none;\s*\}/,
    'from 1024 the List/Setup column is still capped (owner 2026-10-23: full width)',
  );
  // People wears the same `.screen` (people-roster-view.tsx) and keeps its reading column: the uncap is the event
  // screen's alone, never the bare class.
  assert.doesNotMatch(css, /@media \(min-width: 1024px\) \{\s*\.screen \{[^}]*max-width:\s*none/, 'the uncap leaks onto every `.screen` — People too');
  const map = /\.screen\[data-guests-screen='map'\] \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(map, new RegExp(`max-width:\\s*${WIDE.css};`), 'the Map is not the 64-rem wide stage');
});

// 🖥 SUPERSEDED FOR BUDGET (owner-approved 3 Dec 2026, `prototypes/budget_simplest_2026-12-03/`, DECISION_LOG "THE
// SIMPLEST BUDGET"): the 768 px column was a named fault — Budget fills the body like Home, Guests List and Suppliers,
// with the list and the right pane (and from 1600 px By category) side by side. Each sn-col section is uncapped.
test('Budget fills the body', () => {
  const page = read('budget/page.tsx');
  const sections = [...page.matchAll(/<section className="sn-col([^"]*)"/g)];
  assert.ok(sections.length >= 1, 'the budget page lost its sn-col section');
  for (const m of sections) {
    assert.match(m[1]!, /\bmax-w-none\b/, `a budget column is capped again: "sn-col${m[1]}"`);
    assert.doesNotMatch(m[1]!, new RegExp(`\\b${READING.tw}\\b`), 'the budget is back in the 768 px reading column');
  }
});

// (The Studio product that read as a column here was the Papic page — removed 2026-10-26; its card lives on Home ›
// Today, inside Home's own column.)

test('Suppliers is the wide stage below 1024, and the whole body from 1024 (owner 2026-10-23)', () => {
  assert.match(
    read('vendors/_components/services-takeover.tsx'),
    new RegExp(`<section ref=\\{rootRef\\} data-budget-build-takeover="" data-suppliers-mode=\\{mode\\} className="mx-auto w-full ${WIDE.tw} lg:max-w-none">`),
  );
});
