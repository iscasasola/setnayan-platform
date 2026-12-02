/**
 * ⚖ Owner tracker d17 (2026-10-02): plain names first, the Setnayan name small
 * underneath — "Guest photos · Papic", "Video booth · Patiktok", "Music · Music
 * Maker", "Live stream · Live Watch", "Planner · Setnayan AI".
 *
 * 🔑 THE PROPERTY: ONE list of names (`lib/service-names.ts`). Every surface that
 * names a service reads it — a second table is how two screens call one thing
 * two things.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { SERVICE_NAMES, serviceNameLine } from './service-names';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');
const strip = (s: string) => stripComments(s);

test('the owner’s five pairs, plain first', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(SERVICE_NAMES).map(([k, v]) => [k, `${v.plain} · ${v.brand}`])),
    {
      'setnayan-ai': 'Planner · Setnayan AI',
      papic: 'Papic · Guest photos',
      'live-studio': 'Live stream · Live Watch',
      'music-maker': 'Music · Music Maker',
      patiktok: 'Video booth · Patiktok',
    },
  );
  assert.equal(serviceNameLine('papic'), 'Papic · Guest photos');
});

test('the service cards and the Home read the one list — no second table of names', () => {
  const our = strip(read('lib/our-services.ts'));
  const table = our.slice(our.indexOf('const SERVICES'), our.indexOf('];', our.indexOf('const SERVICES')));
  assert.ok(table.length > 100, 'the SERVICES table moved — re-anchor this guard');
  assert.doesNotMatch(table, /^ {4}(name|plain|brand):\s*'/m, 'a service card types its own name again');
  assert.equal((table.match(/\.\.\.SERVICE_NAMES/g) ?? []).length, 5, 'every card takes its names from SERVICE_NAMES');
  assert.match(our, /label: c\.name, sub: c\.brand/, 'the More menu rows lost the small Setnayan name');

  const home = strip(read('lib/home-first-screen.ts'));
  const fn = home.slice(home.indexOf('export function homeServices'));
  assert.doesNotMatch(fn.slice(0, fn.indexOf('\n}\n')), /name: '/, 'Home’s "Your services" types its own names');
});

test('every surface draws the Setnayan name UNDER the plain one', () => {
  // (The More sheet left with More, owner 22 Oct 2026 — Home › Your services is the services' surface.)
  // (The rail's More Services row and its five children left with More too — since 2 Dec 2026 the event rail draws the
  // phone bar's own items, and the tree has not built that row since 22 Oct 2026.)
  const nav = strip(read('app/dashboard/[eventId]/_components/customer-nav-config.ts'));
  assert.match(nav, /c\.sub \? \{ description: c\.sub \}/, 'the rail rows lose the Setnayan name on the way');
  const homeCard = strip(read('app/dashboard/[eventId]/_components/home-first-screen.tsx'));
  assert.match(homeCard, /\{svc\.brand\}/, 'Home’s "Your services" drops the small line');
  const step = strip(read('app/onboarding/_shared/services-step.tsx'));
  assert.match(step, /title: SERVICE_NAMES\.papic\.plain/, 'the onboarding Papic card types its own name');
});
