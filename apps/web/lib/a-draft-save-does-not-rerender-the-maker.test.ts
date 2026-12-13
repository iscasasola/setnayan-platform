/**
 * a-draft-save-does-not-rerender-the-maker.test.ts — ⚡ A DRAFT SAVE DOES NOT
 * REVALIDATE THE MAKER.
 *
 * Owner, 2026-09-28: *"picking something takes a lot of time before the
 * website reacts"*. Every Maker pick is a DRAFT write — guests meet the draft
 * only at Apply — and yet every draft door ended with `revalidatePath`:
 *
 *   · `hubDraftAction` (every bridged pick) revalidated `/website`, which made
 *     the action's response carry a FULL render of the Maker route; the caller
 *     then threw it away and asked again with `router.refresh()` — two
 *     whole-Maker renders per tap;
 *   · `draftEventsAndReturn` (colours, message, dress code, what to bring, our
 *     story) revalidated the `/website` LAYOUT and `/launch`;
 *   · the drafted hero revalidated EVERY guest page (`'/[slug]', 'page'`) for
 *     a change no guest can see.
 *
 * What this holds (source, comments stripped — a comment saying "no revalidate"
 * is not the absence of the call):
 *   1. `hubDraftAction`'s draft-only intents (save · reset · undo · restore)
 *      revalidate nothing; Apply — the one intent that changes what guests see
 *      — still revalidates the guest page it changed;
 *   2. every redirecting draft door revalidates nothing (its redirect carries
 *      the fresh render back in the same response);
 *   3. no draft door anywhere revalidates the Maker's `'layout'`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const REVALIDATES = /revalidatePath\(|revalidateWebsiteEditor\(|revalidateGuestSite\(|revalidateTag\(/;

/** The body of `if (intent === '<x>') { … }` — up to the next top-level intent branch. */
function intentBody(src: string, intent: string, next: string): string {
  const a = src.indexOf(`if (intent === '${intent}')`);
  const b = src.indexOf(next, a + 1);
  assert.ok(a > 0 && b > a, `no ${intent} branch`);
  return src.slice(a, b);
}

test('hubDraftAction: save · reset · restore revalidate nothing; Done (✓ Apply) revalidates the guest page it changed', () => {
  const src = read('app/dashboard/[eventId]/website/hub-draft-actions.ts');
  const bodies: Array<[string, string]> = [
    ['restore', intentBody(src, 'restore', 'const current = ')],
    ['save', intentBody(src, 'save', "if (intent === 'reset')")],
    ['reset', intentBody(src, 'reset', "if (intent === 'drop')")],
  ];
  for (const [intent, body] of bodies) {
    assert.doesNotMatch(body, REVALIDATES, `${intent}: a draft-only write re-rendered the whole Maker in its response`);
    /* Undo and Reset answer through `answerWithBar` (the write, and the bar beside it — 2026-10-11); it is held below. */
    /* (2026-10-13: a save answers with the stamp of the state it left — `{ ...done(), stamp }`, `lib/hub-draft-stamp.ts`.) */
    assert.match(body, /return (?:done\(\)|answerWithBar\([^;]*\)|\{ \.\.\.done\(\)[^;]*\});/, `${intent}: the branch was not found whole`);
  }
  const withBar = src.slice(src.indexOf('const answerWithBar = '), src.indexOf("if (intent === 'save')"));
  /* RE-AIMED 2026-10-18 (two hosts never overwrite): every draft write goes through `updateHubDraft` — the compare-and-set that builds again on the draft as it is when the write lands. Same property, new shape. */
  /* RE-AIMED 2026-10-18 round 3 (owner rulings A + B): every step now carries who made it (`by`, handed to the builder by `updateHubDraft`) and ↺ takes back only the host's own step. Same property, new shape. */
  assert.match(withBar, /updateHubDraft\(supabase, eventId, \(cur, by\) => \{/, 'anti-vacuity: the one answer Reset uses was not found');
  assert.doesNotMatch(withBar, REVALIDATES, 'reset: a draft-only write re-rendered the whole Maker in its response');
  /* (The server's undo branch went with the Maker's Undo, owner 10 Dec 2026.) */
  assert.ok(src.indexOf("if (intent === 'undo')") < 0, 'the server’s undo is back');
  const apply = src.slice(src.indexOf('const iapGate = await getIapGate();'));
  assert.match(apply, /revalidateGuestSite\(/, 'Apply changes the live page — its guest page must be revalidated');
});

test('the redirecting draft doors revalidate nothing — the redirect brings the fresh render', () => {
  const store = read('lib/hub-draft-store.ts');
  const door = store.slice(store.indexOf('export async function draftEventsAndReturn('), store.indexOf('export async function draftedEventColumn('));
  /* It lands through `landAfterWrite` (`lib/maker-land.server.ts`): from the Maker, ONE render of the page it is on, in place. */
  assert.match(door, /return landAfterWrite\(formData, fallback\)/);
  assert.doesNotMatch(door, REVALIDATES, 'draftEventsAndReturn re-rendered the Maker layout on every save');

  const widgets = read('app/dashboard/[eventId]/website/widgets/actions.ts');
  const finish = widgets.slice(widgets.indexOf('function finishDraftSave('), widgets.indexOf('async function saveWidgetToDraft('));
  assert.match(finish, /return landAfterWrite\(/);
  assert.doesNotMatch(finish, REVALIDATES, 'the eye / Hidden / a move re-rendered the Maker twice');

  const hero = read('app/dashboard/[eventId]/website/hero-photo/actions.ts');
  const draftHero = hero.slice(hero.indexOf('async function draftHero('), hero.indexOf('export async function', hero.indexOf('async function draftHero(')));
  assert.doesNotMatch(draftHero, REVALIDATES, 'a DRAFTED hero invalidated every guest page');

  const editor = read('app/dashboard/[eventId]/website/editor/actions.ts');
  const backdrop = editor.slice(editor.indexOf('async function draftBackdrop('));
  assert.doesNotMatch(backdrop.slice(0, backdrop.indexOf('redirect(')), REVALIDATES);
});

test("no draft door revalidates the Maker's LAYOUT", () => {
  for (const f of [
    'lib/hub-draft-store.ts',
    'app/dashboard/[eventId]/website/hub-draft-actions.ts',
    'app/dashboard/[eventId]/website/widgets/actions.ts',
    'app/dashboard/[eventId]/website/photo-moments/actions.ts',
  ]) {
    const src = read(f);
    assert.doesNotMatch(src, /revalidatePath\(`\/dashboard\/\$\{[^}]+\}\/website`, 'layout'\)/, `${f}: the whole /website layout is revalidated`);
  }
  // Photo moments' draft door RETURNS (no redirect), so it keeps ONE revalidation — the Maker's own page.
  const pm = read('app/dashboard/[eventId]/website/photo-moments/actions.ts');
  const door = pm.slice(pm.indexOf('if (isHubDraftWrite(formData))'), pm.indexOf('return { ok: true };', pm.indexOf('if (isHubDraftWrite(formData))')));
  assert.equal((door.match(/revalidatePath\(/g) ?? []).length, 1);
  assert.match(door, /revalidatePath\(`\/dashboard\/\$\{eventIdRaw\}\/launch`\)/);
});

test('every hubDraftAction caller in the Maker refreshes ONCE, through makerSave — never on its own', () => {
  /** A refresh that is not a save's, with its reason. */
  const OTHER_REFRESH: Record<string, number> = {
    // `replay()`: the Reveal's frame could not be reloaded in place, so the page is refreshed instead.
    'app/dashboard/[eventId]/launch/_components/maker-reveal.tsx': 1,
    // It answers `requestMakerRefresh` for a control with no router (the RSVP settings) — that save's one refresh.
    'app/dashboard/[eventId]/website/_components/hub-draft-bar.tsx': 1,
  };
  for (const f of [
    'app/dashboard/[eventId]/website/editor/_components/element-sheet.tsx',
    'app/dashboard/[eventId]/website/editor/_components/scene-background-row.tsx',
    // The scene inspector's save is `useSceneCanvas`, in its own module since train n.
    'app/dashboard/[eventId]/website/editor/_components/use-scene-canvas.ts',
    'app/dashboard/[eventId]/website/editor/_components/details-bound-field.tsx',
    'app/dashboard/[eventId]/website/editor/_components/main-background-panel.tsx',
    'app/dashboard/[eventId]/launch/_components/maker-rsvp-ask.tsx',
    'app/dashboard/[eventId]/launch/_components/maker-logo.tsx',
    'app/dashboard/[eventId]/launch/_components/maker-reveal.tsx',
    'app/dashboard/[eventId]/website/_components/hub-draft-bar.tsx',
  ]) {
    const src = read(f);
    assert.match(src, /makerSave\(/, `${f}: a draft save outside makerSave`);
    assert.doesNotMatch(src, /await hubDraftAction\(|await draftAction\(/, `${f}: a draft save called bare`);
    // The only router.refresh() left is the one makerSave calls, once per burst.
    /* (2026-10-15, rd/maker-fast-edits) `use-scene-canvas.ts` names the save's refresh once (`const refresh = …`) and
       hands it ONLY to the save doors — that is still the save's one refresh, never one of its own. */
    const named = f.endsWith('use-scene-canvas.ts') && /const refresh = \(\) => router\.refresh\(\);/.test(src) && !/\brefresh\(\)/.test(src.replace(/const refresh = \(\) => router\.refresh\(\);/, '').replace(/router\.refresh\(\)/g, ''));
    const bare = src.replace(/makerSave\([\s\S]*?\(\) => router\.refresh\(\)/g, '').replace(named ? /const refresh = \(\) => router\.refresh\(\);/ : /$^/, '');
    assert.equal((bare.match(/router\.refresh\(\);/g) ?? []).length, OTHER_REFRESH[f] ?? 0, `${f}: a second refresh of its own`);
  }
});
