/**
 * 🧭 EVERY EVENT WEARS THE ONE BAR — AND THE EVENT DAY KEEPS PAPIC (owner 22 Oct 2026, on a just-created
 * Simple event's Home on its day: the console had no Papic and the bar read "Home · Hub · More" —
 * *"Fix both"*, then *"I think this might be an issue on other events as well"*).
 *
 * PROPERTIES, not phrasings:
 *   1. For EVERY event type the app knows (`DEFAULT_PRESET_BY_TYPE` + the code profiles) × every needs
 *      preset × every phase × web and the app shell, the layout's OWN rule (`eventMenuGates`, handed to
 *      the ONE tree exactly as the layout hands it) builds Home · Guests · Suppliers · Hub — on the web too
 *      (owner 22 Oct 2026, *"Yes remove more"*; `the-app-bar-has-no-more.test.ts`). The roster is read from the code, so a type
 *      added to it is swept without editing this file; the migrations' own rows are swept by
 *      `tests/db/every-event-type-wears-the-one-bar.db.test.ts`.
 *   2. The layout reads that rule and hands the menu no `hideKeys` at all.
 *   3. On the event day the console carries Home › Your services' OWN Papic entry on the web (the glance
 *      row, Buy more), and NONE in the app shell (Your services builds none there); a failed credits read
 *      says "couldn't read" and never a 0 or a meter; Papic switched off says so, with a door.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCustomerMenuTree, type EventMenuChild } from './customer-menu';
import { eventMenuGates } from './event-menu-gates';
import { DEFAULT_PRESET_BY_TYPE, NEED_PRESETS, needsForPreset } from './event-needs';
import { toProfile, type ProfileRow } from './event-type-profile';
import { DAY_PAPIC_WORDS, dayPapicFace, dayPapicView, homeServices, type HomeService } from './home-first-screen';
import { papicGlance } from './papic-glance';
import type { MenuLifecyclePhase } from './day-of-mode';
import { stripComments } from './strip-comments';

const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
const code = (f: string) => stripComments(read(f));

/** Every type the code knows: the needs roster (the twenty that ship) + the code profiles' own types. */
const TYPES = [...new Set([...Object.keys(DEFAULT_PRESET_BY_TYPE), 'wedding', 'simple_event', 'travel', 'wake'])].sort();
const PHASES: MenuLifecyclePhase[] = ['plan', 'dayof', 'after'];
const SERVICES: EventMenuChild[] = [
  { key: 'setnayan-ai', label: 'Setnayan AI', href: '#ai', icon: 'ai' },
  { key: 'papic', label: 'Papic', href: '#papic', icon: 'papic' },
];
// Memories joined after Hub (owner 23 Oct 2026, prototypes/event_bar_memories_tab_2026-10-23.html).
// 🔁 UPDATED ON PURPOSE, 2026-11-08 — NOT WEAKENED. BARS LOCKED BY OWNER (7 Nov; THE ONE BUILD spec §9 #3): Memories
// comes before Hub — Today · Guests · Suppliers · Memories · Hub. Same strictness: the exact five, the exact order.
const FIVE = ['home', 'guests', 'explore', 'memories', 'launch'];

/** A type's profile as `resolveProfile` builds it from a row with the Simple Event's one seeded difference. */
function profileOf(t: string) {
  return toProfile({
    event_type: t,
    terminology: null,
    enabled_surfaces: null,
    marketplace_enabled: t === 'simple_event' ? false : null,
  } as unknown as ProfileRow);
}

test('every event type × needs preset × phase × shell builds the one bar — the same five, web and app', () => {
  assert.ok(TYPES.length >= 20, `the type roster shrank to ${TYPES.length} — a sweep of nothing passes`);
  assert.ok(TYPES.includes('simple_event') && TYPES.includes('hangout') && TYPES.includes('wake'));
  const wrong: string[] = [];
  let cells = 0;
  for (const type of TYPES) {
    const profile = profileOf(type);
    for (const preset of NEED_PRESETS) {
      // The needs reach the bar no more; a preset that switches off the list and suppliers is the case that failed.
      needsForPreset(preset, { marketplace: profile.marketplaceEnabled === true });
      for (const phase of PHASES) {
        for (const storeShell of [false, true]) {
          cells++;
          const gates = eventMenuGates(profile);
          const keys = buildCustomerMenuTree('ev', {
            phase,
            ...gates,
            studioRows: [],
            storeShell,
            services: storeShell ? [] : SERVICES,
          }).map((m) => m.key);
          const want = FIVE; // web and app alike (owner 22 Oct 2026, "Yes remove more")
          if (keys.join(' ') !== want.join(' ')) wrong.push(`${type} · ${preset} · ${phase} · ${storeShell ? 'app' : 'web'} → ${keys.join(' · ')}`);
        }
      }
    }
  }
  assert.equal(cells, TYPES.length * NEED_PRESETS.length * PHASES.length * 2);
  assert.deepEqual(wrong, [], `an event draws a different bar from the wedding's:\n${wrong.join('\n')}`);
});

test('the menu rule carries no key that can drop a tab', () => {
  for (const type of TYPES) {
    const gates = eventMenuGates(profileOf(type)) as Record<string, unknown>;
    assert.deepEqual(Object.keys(gates).sort(), ['seatingEnabled', 'websiteEnabled'], `${type}: the gates grew a hide`);
    assert.equal(gates.websiteEnabled, true, `${type} has no Hub — say why in DECISION_LOG before shipping it`);
  }
});

test('the event layout reads that rule and hands the menu no hideKeys', () => {
  const layout = code('app/dashboard/[eventId]/layout.tsx');
  assert.match(layout, /eventMenuGates\(profile\)/, 'the layout no longer reads the one menu rule');
  assert.doesNotMatch(layout, /hideKeys/, 'the layout hands the event menu a key to drop again');
  assert.doesNotMatch(layout, /needsHiddenNavKeys/, 'what the event left off drops a tab from the bar again');
  // …and its gates go where they did: the bar and the rail/☰ (hostMenu) both get the Hub gate.
  assert.match(layout, /websiteEnabled = menuGates\.websiteEnabled/);
  assert.match(layout, /<CustomerBottomNav [^>]*websiteEnabled=\{websiteEnabled\}/);
});

test('a vendor-free type’s Suppliers tab answers in place — it does not re-open Home', () => {
  const page = code('app/dashboard/[eventId]/vendors/page.tsx');
  const gate = page.slice(page.indexOf('profile.marketplaceEnabled !== true'));
  assert.ok(gate.length > 0, 'the marketplace gate is gone');
  const branch = gate.slice(0, gate.indexOf('}') + 1);
  assert.doesNotMatch(branch, /redirect\(/, 'the Suppliers tab of a vendor-free event bounces to Home again');
  assert.match(gate.slice(0, 400), /data-suppliers-not-listed/);
});

/* ─── 📷 PAPIC ON THE DAY ───────────────────────────────────────────────── */

const E = '00000000-0000-4000-8000-000000000000';
const WIN = { startDate: null, endIso: null };
const glanceOf = (tile: Parameters<typeof papicGlance>[0]['tile']) => papicGlance({ permitted: true, tile, window: WIN, papicOn: true });
function servicesFor(storeShell: boolean, tile: Parameters<typeof papicGlance>[0]['tile']): HomeService[] {
  const g = glanceOf(tile);
  return homeServices({
    next: 'plan',
    storeShell,
    papic: g.status,
    papicDoors: { glance: g, line: g.line, buy: g.buy },
    ai: 'Try it',
    eventId: E,
  });
}
function dayView(storeShell: boolean, tile: Parameters<typeof papicGlance>[0]['tile'], papicOn: boolean | null = true) {
  const svc = servicesFor(storeShell, tile).find((s) => s.key === 'papic');
  const face = dayPapicFace({ svc, papicOn, permitted: true, tile });
  return { face, svc, view: dayPapicView(face, svc, E) };
}
const LIVE = { shotsLeft: 1240, shotsTotal: 1500, photosGathered: 12 };

test('on the web the day console draws Your services’ own Papic row — credits left, Buy more', () => {
  const { face, svc, view } = dayView(false, LIVE);
  assert.equal(face, 'row');
  assert.equal(view.kind, 'row');
  if (view.kind !== 'row') return;
  assert.equal(view.doors.glance, svc?.papic?.glance, 'the day row is not Your services’ own glance');
  assert.equal(view.doors.line.strong, '1,240 credits left');
  assert.equal(view.doors.buy, true, 'the day row offers no Buy more');
  assert.equal(view.doors.whileNext, undefined, 'the day row stands Buy more down for a Next card that is not on screen');
});

test('in the app shell the day console draws no Papic row — exactly as Your services', () => {
  for (const tile of [LIVE, null, 'failed' as const]) {
    assert.equal(servicesFor(true, tile).some((s) => s.key === 'papic'), false, 'Your services builds a Papic row in the app');
    for (const papicOn of [true, false, null]) {
      const { face, view } = dayView(true, tile, papicOn);
      assert.equal(face, 'hidden');
      assert.equal(view.kind, 'hidden', 'the iPhone app draws a Papic row on the event day');
    }
  }
});

test('a failed credits read says it could not read them — never a 0, never a meter, nothing to buy', () => {
  const { face, view } = dayView(false, 'failed');
  assert.equal(face, 'failed');
  assert.equal(view.kind, 'say');
  if (view.kind !== 'say') return;
  assert.equal(view.words, DAY_PAPIC_WORDS.failed);
  assert.doesNotMatch(view.words, /\d/, 'a failed read printed a number');
  assert.equal(view.meter, false, 'a failed read drew a meter');
  assert.equal(view.door, null);
});

test('Papic switched off says so, with the door to switch it on', () => {
  const off = dayView(false, LIVE, false);
  assert.equal(off.face, 'off');
  assert.equal(off.view.kind, 'say');
  if (off.view.kind !== 'say') return;
  assert.equal(off.view.words, DAY_PAPIC_WORDS.off);
  assert.deepEqual(off.view.door, { label: DAY_PAPIC_WORDS.switchOn, href: `/dashboard/${E}/details/field/papic-answer` });
  // …and not on yet (no pool): its door is the Papic card on Home (the page was removed 2026-10-26), whose self-heal
  // arms the free pool (`papic-self-heal.tsx`).
  const none = dayView(false, null);
  assert.equal(none.face, 'none');
  // The door opens Papic's card where it lives — Memories (THE ONE BUILD, 2026-11-08; was Today).
  assert.equal(none.view.kind === 'say' && none.view.door?.href, `/dashboard/${E}/memories?papic=open#papic`);
});

test('the day row paints the view — the say line never draws a meter', () => {
  const comp = code('app/dashboard/[eventId]/_components/home-first-screen.tsx');
  const fn = comp.slice(comp.indexOf('export function DayPapicRow'), comp.indexOf('function PaidServiceRow'));
  assert.match(fn, /const view = dayPapicView\(face, svc, eventId\)/);
  assert.match(fn, /view\.kind === 'row' \? \(\s*<PapicServiceRow [^>]*doors=\{view\.doors\}/);
  assert.match(fn, /meter=\{view\.meter\}/);
  assert.match(fn, /mood="plain"/);
});

test('the event day page hands the console that row, and the console draws it beside the Live photo wall', () => {
  const page = code('app/dashboard/[eventId]/page.tsx');
  const grid = page.slice(page.indexOf('<DayOfModeGrid'), page.indexOf('/>', page.indexOf('papic={')) + 2);
  assert.match(grid, /papic=\{\s*<DayPapicRow/, 'the day console is not handed the Papic row');
  assert.match(page, /const dayPapicSvc = homeServiceRowAll\.find\(\(s\) => s\.key === 'papic'\)/, 'the day row is not Your services’ own entry');
  const g = code('app/dashboard/[eventId]/_components/day-of-mode/grid.tsx');
  const slot = g.indexOf('data-day-papic-slot');
  const wall = g.indexOf('<LivePhotoWallCard');
  assert.ok(slot > 0 && wall > slot && wall - slot < 200, 'the Papic row is not drawn right before the Live photo wall card');
});

test('with More gone, every service keeps a door in every phase — the day’s rows, after the day, and Hub › Tools', () => {
  // RE-AIMED 1 Dec 2026 (owner, answer 5 on the simpler event dashboard: *"Your services leaves Today for the Hub's
  // Tools; Go live and Open booth come back as Today rows on the event day"* — drawing
  // `prototypes/event_dashboard_simpler_2026-12-01/` T2 · T4). The first screen and the event day draw no services block
  // on the web; on the day the live services are ROWS of Today's list (`eventDayRows`, from the same entries); after the
  // day the summary keeps its block; the iPhone app keeps its Apple rows on Today (App Review's door).
  const page = code('app/dashboard/[eventId]/page.tsx');
  const day = page.slice(page.indexOf('{dayOfActive ? (\n        <div data-home-day="on"'), page.indexOf(') : afterActive && afterSummary ? ('));
  assert.doesNotMatch(day, /<YourServices/, 'the event day draws the services block again — they are Hub › Tools’ and Today’s rows');
  assert.match(page, /services=\{homeServiceRowAll\}\s*isDay=\{dayOfActive\}/, 'the day’s Go live / Open booth rows are not fed the services');
  const after = page.slice(page.indexOf(') : afterActive && afterSummary ? ('));
  // 📷 Papic's row stands down where its card is drawn in Memories (THE ONE BUILD, 2026-11-08).
  assert.match(after, /<YourServices\s+eventId=\{eventId\}\s+services=\{homeServiceRowAll\.filter\(\(s\) => !\(papicInMemories && s\.key === 'papic'\)\)\}/, 'after the day lost Your services');
  const first = code('app/dashboard/[eventId]/_components/home-first-screen.tsx');
  assert.match(first, /day: eventDayRows\(\{ eventId, services, isDay, liveController: liveStudioRoamEnabled\(\) \}\)/, 'the first screen does not turn the day’s services into rows');
  assert.match(first, /\{apple \? <YourServices eventId=\{eventId\} services=\{\[\]\} apple=\{apple\}/, 'the app lost its Apple rows on Today');
  assert.match(first, /id="your-services"/, 'Your services has no address for a door to scroll to');
  // No Next card is on screen in any phase (owner-approved 2026-10-24) — one list, nothing stands down: the input
  // itself names no service (`next: 'plan'`).
  // The services list is composed by the event's one Today reader (`composeEventToday`), which also turns the day's
  // services into Today rows for the list the page draws and My Home counts.
  const reader = code('lib/event-today-read.server.ts');
  assert.match(page, /homeServiceRowAll,[\s\S]*?\} = composeEventToday\(todayRaw\)/, 'the page does not take its services from the Today reader');
  assert.match(reader, /const homeServiceRowAll = homeServices\(homeServicesInput\)/);
  assert.match(reader, /const homeServicesInput: Parameters<typeof homeServices>\[0\] = \{\s*next: 'plan',/);
  assert.match(reader, /day: eventDayRows\(\{ eventId, services: homeServiceRowAll, isDay, liveController: liveStudioRoamEnabled\(\) \}\)/, 'the reader does not turn the day’s services into rows');
  const summary = code('app/dashboard/[eventId]/_components/after/finished-event-summary.tsx');
  assert.match(summary, /href=\{`\$\{base\}#your-services`\}/, 'the after summary’s services card points at the retired More again');
});
