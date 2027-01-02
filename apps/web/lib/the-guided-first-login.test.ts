/**
 * 🧭 THE GUIDED FIRST LOGIN (DECISION_LOG 2026-12-07 "A GUIDED FIRST LOGIN" + "THE 8 QUESTIONS"; drawing
 * `prototypes/guided_first_login_2026-12-07/`). One guided run, "Step N of 9" for a wedding:
 *
 *   1 You · 2 type · 3 names · 4 date · 5 area · (welcome) · 6 the rest of your setup · 7 your Love Story row
 *   · 8 Add a moment · 9 In your words → "You're set 🎉" once a moment WITH WORDS is kept.
 *
 * These pin the six things the brief asked to hold: the count of nine; "You're set" only after a kept moment; resume
 * from the account's OWN step rows; the Love Story row pinned first; a non-wedding's run ending at its event; Guests
 * and Suppliers out of the first run (still in "Show me around").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOURS } from './tours';
import { spotlightSteps } from './spotlight-steps';
import {
  FIRST_RUN_LEAD_STEPS,
  FIRST_RUN_RESUME_PARAM,
  OTHER_RUN_TOTAL,
  WEDDING_RUN_TOTAL,
  firstRunResume,
  firstRunStepNumber,
  firstRunTotal,
  loveStoryKept,
  otherRunScreens,
  otherRunStep,
  momentHasWords,
  weddingRunStep,
} from './first-run-path';
import { otherRunEventName } from './onboarding/asked-once';
import { firstRunHomeRows, type FirstRunHomeRead } from './first-run-home';
import { buildEventToday } from './event-today';
import { fixtureControl } from './home-control-fixture';
import { homeToday, homeWaiting } from '@/app/dashboard/[eventId]/_components/home-control-faces';
import { WEDDING_FLOW_ORDER } from './onboarding/wedding-cards';
import { genericFlowScreens } from './onboarding/flow-config';
import { stripComments } from './strip-comments';

const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
const JOURNEY = TOURS.host_spotlight_v1.spotlight!.steps;
const FIRST = spotlightSteps(JOURNEY, true);
const REPLAY = spotlightSteps(JOURNEY, false);

test('1 · the wedding run is nine steps: five before Home, four counted stops on it', () => {
  assert.equal(WEDDING_RUN_TOTAL, 9);
  assert.equal(firstRunTotal('wedding'), 9);
  assert.equal(firstRunTotal(null), 9, 'before a type is picked the run is counted as a wedding’s');
  assert.equal(firstRunStepNumber({ at: 'you' }), 1);
  assert.equal(firstRunStepNumber({ at: 'type' }), 2);
  assert.deepEqual(['w_names', 'date', 'w_area'].map(weddingRunStep), [3, 4, 5]);
  assert.deepEqual(WEDDING_FLOW_ORDER.slice(0, 3), ['w_names', 'date', 'w_area'], 'the wizard asks more than the three questions');
  const counted = FIRST.filter((s) => !s.welcome);
  assert.equal(FIRST_RUN_LEAD_STEPS + counted.length, WEDDING_RUN_TOTAL, 'the Home stops and the lead no longer add up to nine');
  assert.deepEqual(counted.map((s) => s.anchor), ['home-setup', 'home-love-story', 'story-add', 'story-words']);
  assert.equal(FIRST.filter((s) => s.welcome).length, 1, 'the welcome is once, and not counted');
  // The spotlight counts on from the lead; the run's screens read their numbers from first-run-path, never typed.
  assert.match(read('app/_components/spotlight-mount.tsx'), /lead=\{[^}]*FIRST_RUN_LEAD_STEPS/);
  assert.match(read('app/signup/you/_components/you-card.tsx'), /<FirstRunStepLine step=\{firstRunStepNumber\(\{ at: 'you' \}\)\} total=\{null\}/);
  assert.match(read('app/dashboard/(account)/create-event/_components/new-event-head.tsx'), /<FirstRunStepLine step=\{firstRunStepNumber\(\{ at: 'type' \}\)\} total=\{null\}/);
  assert.match(read('app/onboarding/wedding/_components/onboarding-shell.tsx'), /weddingRunStep\(activeId\)/);
  // One counter (drawing § The run): on the run's questions the wizard's own top bar is not drawn beside the line.
  assert.match(read('app/onboarding/wedding/_components/onboarding-shell.tsx'), /className="bar" hidden=\{runPlace !== null\}/);
  assert.match(read('app/onboarding/[type]/_components/generic-onboarding.tsx'), /className="h-1 w-full bg-ink\/5" hidden=\{run\}/);
  // The Terms sheet is not a step: it carries no step line.
  assert.doesNotMatch(read('app/_components/terms-reaccept/terms-reaccept-sheet.tsx'), /FirstRunStepLine|Step \d of/);
});

test('2 · "You’re set" fires only after a moment WITH WORDS is kept', () => {
  assert.equal(loveStoryKept([]), false);
  assert.equal(momentHasWords({ line: '', voices: undefined }), false, 'a year alone is not a story');
  assert.equal(momentHasWords({ line: '  ', voices: { a: ' ', b: '' } }), false);
  assert.equal(momentHasWords({ line: 'We met at the jeepney stop', voices: undefined }), true);
  assert.equal(momentHasWords({ line: '', voices: { a: '', b: 'She laughed first' } }), true);
  assert.equal(loveStoryKept([{ line: 'Kept', voices: undefined, hidden: true }]), false, 'a hidden moment is not kept on the page');
  assert.equal(loveStoryKept([{ line: '', voices: undefined }, { line: 'Words', voices: undefined }]), true);

  const last = FIRST[FIRST.length - 1]!;
  assert.equal(last.anchor, 'story-words');
  assert.equal(last.until, 'story-kept', 'the last stop no longer waits for the kept marker');
  assert.match(TOURS.host_spotlight_v1.spotlight!.finale.title, /You’re set/);
  // The marker is drawn only from the kept story; the engine moves on from an `until` stop only when it arrives.
  assert.match(read('app/dashboard/[eventId]/website/our-story/page.tsx'), /data-tour=\{loveStoryKept\(moments\) \? 'story-kept' : undefined\}/);
  const engine = read('app/_components/spotlight-tour.tsx');
  assert.match(engine, /if \(step\.until\) \{\s*const marker = drawn\(step\.until\);/);
  assert.match(engine, /if \(steps\[iRef\.current\]\?\.until\) return;/, 'a tap moves an `until` stop on');
  // And the step record says so only for a save with words.
  assert.match(read('app/dashboard/[eventId]/website/our-story/actions.ts'), /keptWithWords[\s\S]{0,400}love_story_saved/);
});

test('3 · resume reads the account’s OWN step rows, resume only (no Start over)', () => {
  assert.equal(firstRunResume([]), null, 'nothing recorded is nothing to resume');
  assert.equal(firstRunResume([{ step: 'signed_up', detail: null }, { step: 'event_created', detail: null }]), null, 'past the event, Home’s tour picks up');
  assert.deepEqual(firstRunResume([{ step: 'signed_up', detail: null }]), { href: '/signup/you', step: 1, total: 9, where: 'You' });
  assert.equal(firstRunResume([{ step: 'you_card_done', detail: null }])?.step, 2);
  assert.equal(firstRunResume([{ step: 'type_picked', detail: 'wedding' }])?.href, '/onboarding/wedding');
  const debut = firstRunResume([{ step: 'type_picked', detail: 'debut' }]);
  assert.equal(debut?.total, OTHER_RUN_TOTAL);
  const left = firstRunResume([
    { step: 'type_picked', detail: 'wedding' },
    { step: 'wizard', detail: 'wedding.w_names' },
    { step: 'wizard', detail: 'wedding.date' },
  ]);
  assert.deepEqual(left, { href: '/onboarding/wedding', step: 4, total: 9, where: 'Wedding · date' }, 'left at step 4, back at step 4');

  const server = read('lib/first-run-resume.server.ts');
  assert.match(server, /from\('first_run_steps'\)\.select\('step, detail, event_type'\)\.eq\('user_id', userId\)/, 'resume reads something other than the account’s own rows');
  assert.match(server, /if \(\(events\.count \?\? 0\) > 0\) return null;/, 'an account with an event is sent back into the run');
  assert.doesNotMatch(server, /localStorage/);
  for (const door of ['app/login/actions.ts', 'app/auth/callback/route.ts']) {
    assert.match(read(door), /firstRunResumeLanding\(supabase, \{ id: userId, created_at: [^}]+\}, (?:destination|landing)\)/, `${door} does not resume the run`);
  }
  assert.equal(FIRST_RUN_RESUME_PARAM, 'pickup', 'the wizard’s `?resume=1` is the account-gate bounce — a second meaning');
  for (const f of [
    'app/onboarding/wedding/page.tsx',
    'app/dashboard/(account)/create-event/page.tsx',
    'app/signup/you/page.tsx',
  ]) {
    assert.match(read(f), /pickup=\{(?:sp|params)\.pickup === '1'\}/, `${f} never draws "Pick up where you left off"`);
  }
  const strip = stripComments(read('app/_components/first-run-resume-strip.tsx'));
  assert.doesNotMatch(strip, /Start over|<button|href=/, 'the strip grew a Start over (owner answer 7: resume only)');
});

const runRead = (over: Partial<Extract<FirstRunHomeRead, { ok: true }>> = {}): FirstRunHomeRead => ({
  ok: true,
  runOn: true,
  loveStoryKept: false,
  ceremonyLocked: false,
  partnerJoined: false,
  partnerName: 'Marco',
  ...over,
});

test('4 · the Love Story row is pinned FIRST on Home until a moment is kept', () => {
  const firstRun = firstRunHomeRows({ eventId: 'e1', read: runRead(), pax: null, budgetTargetPhp: null, guide: { hero: 'left', theme: 'left' } });
  assert.deepEqual(firstRun.map((r) => r.key), [
    'setup:love-story',
    'setup:co-host',
    'setup:ceremony',
    'setup:guest-count',
    'setup:budget',
    'setup:cover',
    'setup:look',
  ]);
  assert.equal(firstRun.find((r) => r.key === 'setup:co-host')?.title, 'Invite Marco to co-host');
  assert.match(firstRun[0]!.href ?? '', /\/website\/our-story\?run=1$/, 'in the run the row opens the page with the run’s stops');
  const c = fixtureControl('e1');
  const today = buildEventToday({ control: c, today: homeToday(c.next, c.guests, homeWaiting(c)), putOffs: [], todayIso: '2026-11-20', firstRun });
  assert.equal(today.list[0]!.key, 'setup:love-story', 'the Love Story row is not first');
  assert.ok(today.list.length > firstRun.length, 'the fixture’s own rows vanished — the test proves nothing');

  const kept = firstRunHomeRows({ eventId: 'e1', read: runRead({ loveStoryKept: true, partnerJoined: true, ceremonyLocked: true }), pax: 120, budgetTargetPhp: 500000, guide: { hero: 'done', theme: 'done' } });
  assert.deepEqual(kept, [], 'an answered setup still asks');
  // A failed read is one honest row, never a quiet "all set".
  const failed = firstRunHomeRows({ eventId: 'e1', read: { ok: false }, pax: null, budgetTargetPhp: null, guide: null });
  assert.deepEqual(failed.map((r) => [r.key, r.unread]), [['unread:first-run', true]]);
  // A budget not shared with this viewer (undefined) is not "Not set".
  assert.equal(firstRunHomeRows({ eventId: 'e1', read: runRead(), pax: 1, budgetTargetPhp: undefined, guide: null }).some((r) => r.key === 'setup:budget'), false);
});

test('5 · a non-wedding’s run is five steps and ends when its event is made', () => {
  for (const type of ['debut', 'baptism', 'birthday', 'corporate']) assert.equal(firstRunTotal(type), OTHER_RUN_TOTAL);
  assert.equal(OTHER_RUN_TOTAL, FIRST_RUN_LEAD_STEPS, 'a non-wedding’s run reaches past its event');
  // Home's rows and the run's Love Story stops are a wedding's only: any other type reads nothing and draws nothing.
  assert.match(read('lib/first-run-home.server.ts'), /if \(i\.eventType !== 'wedding' \|\| i\.viewerMemberType !== 'couple'\) return null;/);
  assert.deepEqual(firstRunHomeRows({ eventId: 'e1', read: null, pax: null, budgetTargetPhp: null, guide: null }), []);
});

test('6 · Guests and Suppliers are out of the first run, and still in "Show me around"', () => {
  const theirs = (s: { anchor: string }) => /^(tab-guests|guests-|tab-vendors|suppliers-)/.test(s.anchor);
  assert.equal(FIRST.filter(theirs).length, 0, 'the first run walks Guests or Suppliers');
  assert.deepEqual(REPLAY.filter(theirs).map((s) => s.anchor), ['tab-guests', 'guests-add', 'guests-setup', 'tab-vendors', 'suppliers-find']);
  assert.equal(REPLAY.some((s) => s.welcome || s.run === 'first'), false, 'a replay replays the run’s once-only stops');
  assert.equal(FIRST.some((s) => s.anchor === 'create-event'), false, 'the run makes the event before Home — no create-event stop');
});

test('7 · any other type asks THREE questions in the run — who or what · when · where — then makes the event', () => {
  // Drawing § Other types: a debut, birthday, christening or gender reveal asks WHO (the celebrant's screen); a
  // celebration, travel or tournament asks WHAT (its name); a corporate event asks the company (the same screen).
  assert.deepEqual(otherRunScreens(true), ['honoree', 'date', 'region']);
  assert.deepEqual(otherRunScreens(false), ['name', 'date', 'region']);
  assert.deepEqual(otherRunScreens(true).map((s) => otherRunStep(s)), [3, 4, 5]);
  assert.equal(otherRunStep('welcome'), null, 'a screen outside the three is counted');

  // The generic wizard's ONE screen list walks exactly those three in the run, whatever else the type would ask.
  const base = {
    engine: true,
    asksHonoree: true,
    isAnniversary: false,
    showRecurToggle: true,
    typeQuestionIds: ['vibe'],
    hasSpecialty: true,
    axisIds: ['feel', 'effort'],
    services: true,
    setupSteps: ['setup_guests', 'setup_photo', 'setup_look'] as never,
    needs: { only: false, guestList: true },
  };
  for (const engine of [true, false]) {
    for (const asksHonoree of [true, false]) {
      const run = genericFlowScreens({ ...base, engine, asksHonoree, isAnniversary: !asksHonoree, run: true });
      assert.deepEqual(run, otherRunScreens(asksHonoree), `engine ${engine} · honoree ${asksHonoree} asks more than three`);
    }
  }
  // Outside the run nothing changes: the shipped list still holds its other screens.
  assert.ok(genericFlowScreens({ ...base, run: false }).includes('congrats'));
  assert.ok(genericFlowScreens({ ...base, engine: false }).includes('pax'));

  // The event's name, when the run asked WHO and not WHAT: the celebrant's own, never a typed-in guess.
  assert.equal(otherRunEventName({ eventType: 'debut', label: 'Debut', who: 'Maria' }), 'Maria’s Debut');
  assert.equal(otherRunEventName({ eventType: 'birthday', label: 'Birthday', who: 'Lola Rosa', age: 80 }), 'Lola Rosa turns 80');
  assert.equal(otherRunEventName({ eventType: 'corporate', label: 'Corporate', who: ' Acme ' }), 'Acme’s Corporate');
  assert.equal(otherRunEventName({ eventType: 'debut', label: 'Debut', who: '  ' }), null, 'a blank name is no name');
  // first-run-path rides in every dashboard page (spotlight-mount): the Maker's first-load budget has no room for more.
  const pathImports = read('lib/first-run-path.ts').match(/^import .*$/gm) ?? [];
  assert.ok(
    pathImports.every((l) => l.startsWith('import type ') || l.includes("'@/lib/format-number'")),
    `lib/first-run-path.ts stays import-light (types + formatCount only): ${pathImports.join(' | ')}`,
  );

  // The wizard draws the run's own count (Step 3–5 of 5) and ends on "Create my event"; the page turns the run on
  // only for a signed-in account with no event yet (the same count the type picker's `nothingBehind` reads).
  const wizard = stripComments(read('app/onboarding/[type]/_components/generic-onboarding.tsx'));
  assert.match(wizard, /<FirstRunStepLine step=\{runStep\} total=\{OTHER_RUN_TOTAL\}/);
  assert.match(wizard, /run \? 'Create my event'/);
  assert.match(wizard, /pax: run \? null :/, 'the run commits a guest count it never asked');
  const page = read('app/onboarding/[type]/page.tsx');
  assert.match(page, /from\('event_members'\)\s*\.select\('event_id', \{ count: 'exact', head: true \}\)\s*\.eq\('user_id', user\.id\)/);
  assert.match(page, /firstRun=\{firstRun\}/);
});
