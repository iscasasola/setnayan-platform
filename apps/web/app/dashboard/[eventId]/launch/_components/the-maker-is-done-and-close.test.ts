/**
 * the-maker-is-done-and-close.test.ts — the Event Hub Maker takes the seat plan's Done + ✕ close.
 *
 * Owner, 10 Dec 2026, verbatim: *"on seats and event hub maker. they should have the same concept"*, *"done and the
 * back has the question"*, *"maybe an X button instead of back button? Done will not leave the screen?"*, *"will not
 * exit"*, and on the drawing (PR #8962 @ cba6b82831): *"Yes, build both"*.
 *
 * Held here:
 *   1. ✓ DONE NEVER NAVIGATES. The bar's Done, the Done sheet's Done (and "Done without the ◆"), the guided flow's
 *      Ready press and the `?apply=1` return all reach ONE act (`applyHeld` → `hubDraftAction` `apply`), and nothing on
 *      that path moves the page: no router push · replace · back, no `location`, no `history.back/go`, no link, and
 *      the server's `apply` branch never redirects. After "Live now" the couple keeps editing.
 *   2. NO UNDO, NO HISTORY anywhere in the Maker: the History list and the undo runner are gone; the server's `undo`
 *      and `history` intents are retired; ⚙ draws no History group; the bar has no ↺ or hidden step back; the scene
 *      line, the Wedding March toast and the "What guests see" sheet carry no Undo; no Maker file says "Undo last
 *      change" or "All changes".
 *   3. THE WORDS: ✓ Done carries its word on the bar ("Done, N changes"), its sheet is "Ready for guests" / "Done
 *      needs …" with Discard changes at its foot, asked once; ⚙'s row is "Discard changes".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { HUB_DRAFT_INTENTS } from '@/lib/hub-draft';

const WEB = join(__dirname, '../../../../..');
const L = 'app/dashboard/[eventId]/launch/_components';
const W = 'app/dashboard/[eventId]/website';
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const code = (rel: string) => stripComments(read(rel));

/** Every product file of the Maker: the shell and its parts, the work area, the draft bar and the Maker libs. */
function makerFiles(): string[] {
  const out: string[] = [];
  const walk = (rel: string) => {
    for (const name of readdirSync(join(WEB, rel))) {
      const r = `${rel}/${name}`;
      if (statSync(join(WEB, r)).isDirectory()) walk(r);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(r);
    }
  };
  walk(L);
  walk(`${W}/_components`);
  walk(`${W}/editor/_components`);
  return out;
}

/** The text between two markers of a file — asserted non-trivial so a moved marker fails loudly. */
function between(src: string, from: string, to: string, what: string): string {
  const a = src.indexOf(from);
  assert.ok(a >= 0, `anti-vacuity: ${what} — "${from}" was not found`);
  const b = src.indexOf(to, a + from.length);
  assert.ok(b > a, `anti-vacuity: ${what} — "${to}" was not found after it`);
  return src.slice(a, b);
}

const MOVES_THE_PAGE = /\brouter\.(?:push|replace|back|forward)\(|\bwindow\.location\b|\blocation\.(?:href|assign|replace)\b|\bhistory\.(?:back|go|forward)\(|\bredirect\(|\bnavigate\(|<Link\b/;

/* ── 1 · ✓ DONE NEVER NAVIGATES ─────────────────────────────────────────────────────────────────────────────────── */

test('1a · the bar’s Done — every way it is pressed reaches the one held act, and that act never moves the page', () => {
  const bar = code(`${W}/_components/hub-draft-bar.tsx`);
  /* The act itself: the write, then "Live now" and the count — the canvas keeps its page. */
  const held = between(bar, 'const applyHeld = ', 'const slow = ', 'the held Done (`applyHeld`)');
  assert.ok(held.length > 300, 'anti-vacuity: the held Done is too short to be the act');
  assert.match(held, /action\(eventId, fd\)/, 'the held Done no longer writes through the draft action');
  assert.match(held, /keepCanvasForRender\(\)/, 'Done no longer keeps the canvas on its page');
  assert.doesNotMatch(held, MOVES_THE_PAGE, 'Done moves the page — it never leaves the screen (owner 10 Dec 2026: "will not exit")');
  /* Every press of Done: `run({ intent: 'apply' })` → `applyHeld`; the bar’s button opens the sheet first. */
  assert.match(bar, /if \(intent === 'apply'\) \{\s*applyHeld\(fields\);\s*return Promise\.resolve\(null\);\s*\}/, 'an apply no longer goes through the held act');
  assert.match(bar, /onApplyFree=\{\(\) => \{\s*setSheetOpen\(false\);\s*act\(\{ intent: 'apply' \}\);\s*\}\}/, 'the sheet’s Done is not the held act');
  assert.match(bar, /label="Done"[\s\S]{0,400}?onClick=\{\(\) => setSheetOpen\(true\)\}/, 'the bar’s Done does not open its sheet first (owner 4 Oct, the mis-tap rule)');
  /* The draft bar moves the page nowhere — its router is for the one refresh after a save; it reads its own address
     only for the `?apply=1` return, and rewrites it in place (`replaceState`), never a step in the history. */
  assert.doesNotMatch(bar, /\brouter\.(?:push|replace|back|forward)\(|\blocation\.(?:assign|replace)\(|location\.href\s*=|\bhistory\.(?:back|go|forward|pushState)\(/, 'the draft bar moves the page');
  const routerUses = [...bar.matchAll(/\brouter\.(\w+)/g)].map((m) => m[1]);
  assert.ok(routerUses.length > 0, 'anti-vacuity: the bar no longer refreshes through the router');
  assert.deepEqual([...new Set(routerUses)], ['refresh'], `the draft bar calls router.${routerUses.join(', router.')}`);
});

test('1b · the Done sheet’s Done is a button, never a link — and only its ◆ purchase doors are links', () => {
  const sheet = code(`${W}/_components/apply-pro-sheet.tsx`);
  const done = /<button[^>]*onClick=\{onApplyFree\}[^>]*data-apply-done=""[^>]*>/.exec(sheet)?.[0];
  assert.ok(done, 'the sheet’s Done is not a button that runs the held act');
  const without = /<button[\s\S]{0,200}?onClick=\{onApplyFree\}[\s\S]{0,80}?data-apply-pro-without=""/.exec(sheet)?.[0];
  assert.ok(without, '"Done without the ◆" is not a button that runs the held act');
  /* The only links: the purchase page, which comes back with `?apply=1` and finishes Done by itself. */
  for (const link of sheet.match(/<Link\b[\s\S]*?>/g) ?? []) {
    assert.match(link, /href=\{unlockAndApplyHref\(/, `the Done sheet links somewhere that is not the purchase door: ${link.slice(0, 120)}`);
  }
});

test('1c · the server’s apply never redirects, and the guided Ready press is the same held Done', () => {
  const action = code(`${W}/hub-draft-actions.ts`);
  assert.doesNotMatch(action, /\bredirect\(/, 'the draft action redirects — Done must leave the couple where they are');
  const bar = code(`${W}/_components/hub-draft-bar.tsx`);
  const press = between(bar, 'pressRef.current = () => {', '};', 'the guided Ready press');
  assert.match(press, /act\(\{ intent: 'apply' \}\)/, 'the guided Ready press no longer presses Done');
  assert.doesNotMatch(press, MOVES_THE_PAGE, 'the guided Ready press moves the page');
});

/* ── 2 · NO UNDO, NO HISTORY ────────────────────────────────────────────────────────────────────────────────────── */

test('2a · the History list and the undo runner are gone, and their two server intents are retired', () => {
  assert.equal(existsSync(join(WEB, `${W}/_components/hub-history-sheet.tsx`)), false, 'the History list is back');
  assert.equal(existsSync(join(WEB, 'lib/maker-undo-run.ts')), false, 'the undo runner is back');
  assert.ok(HUB_DRAFT_INTENTS.includes('apply') && HUB_DRAFT_INTENTS.includes('restore'), 'anti-vacuity: the intents were not read');
  for (const gone of ['undo', 'history']) {
    assert.ok(!(HUB_DRAFT_INTENTS as readonly string[]).includes(gone), `the draft action answers '${gone}' again`);
  }
  const action = code(`${W}/hub-draft-actions.ts`);
  assert.doesNotMatch(action, /intent === '(?:undo|history)'/, 'the draft action still has an undo or history branch');
});

test('2b · no Maker file draws an Undo or a History control', () => {
  const files = makerFiles();
  assert.ok(files.length > 100, `anti-vacuity: only ${files.length} Maker files were read`);
  const UNDO_CONTROL: Array<[RegExp, string]> = [
    [/label=["']Undo["']|label: ["']Undo["']|label=\{[^}]*\bundo\b[^}]*\}/, 'an Undo label'],
    [/data-bar-item="Undo"|data-maker-step-back/, 'the bar’s ↺ or its hidden step back'],
    [/icon=\{(?:Undo|Undo2|History)\}/, 'an Undo or History icon on a button'],
    [/Undo last change|All changes|hub-history-sheet|maker-undo-run|runDrawnUndo/, 'the History group or its list'],
    [/intent: ["'](?:undo|history)["']/, 'a press of the retired intents'],
    [/marchUndo/, 'the Wedding March toast’s Undo'],
    [/data-scene-undo|SCENE_UNDO_BUTTON|data-hub-settings-group="history"|guests-see-undo/, 'a retired Undo hook'],
  ];
  const found: string[] = [];
  for (const f of files) {
    const src = code(f);
    for (const [re, what] of UNDO_CONTROL) if (re.test(src)) found.push(`${f}: ${what}`);
  }
  assert.deepEqual(found, [], `Undo or History is back in the Maker:\n${found.join('\n')}`);
});

test('2c · ⚙ and the shell hand no History door, and the draft door has none', () => {
  const ctx = code(`${L}/maker-context.tsx`);
  const door = between(ctx, 'export type MakerDraftDoor = {', '};', 'MakerDraftDoor');
  assert.match(door, /\bdiscard: \(\) => Promise<boolean>;/, 'anti-vacuity: the draft door has no Discard');
  assert.doesNotMatch(door, /\bhistory\b|\bundo\b|canUndo/, 'the draft door carries History or Undo again');
  assert.doesNotMatch(code(`${L}/hub-settings.tsx`), /\bhistory\b/i, '⚙ draws History again');
  assert.doesNotMatch(code(`${L}/maker-shell.tsx`), /draft\?\.history|history: draft/, 'the shell hands ⚙ a History door again');
});

/* ── 3 · THE WORDS ──────────────────────────────────────────────────────────────────────────────────────────────── */

test('3 · Done says its word and its count; the sheet is the Done sheet with Discard changes, asked once', async () => {
  const bar = code(`${W}/_components/hub-draft-bar.tsx`);
  assert.match(bar, /const applyName = `Done, \$\{formatCount\(applyCount\)\} \$\{applyCount === 1 \? 'change' : 'changes'\}`;/);
  assert.match(bar, /disabledReason="No changes to put live"/);
  assert.match(bar, /phone=\{\{ width: MAKER_BAR_PHONE\.applyTop, word: true \}\}/, 'Done lost its word on the bar');
  assert.match(bar, /data-maker-apply="" data-tour="maker-apply"/, 'Done lost the anchors the tours and guards name');
  const sheet = code(`${W}/_components/apply-pro-sheet.tsx`);
  for (const words of ["'Ready for guests'", '`Done needs ', "'Done needs the full Event Hub'", 'Discard changes', "'Done without the ◆'", 'Get the full Event Hub and finish']) {
    assert.ok(sheet.includes(words), `the Done sheet does not say ${words}`);
  }
  assert.doesNotMatch(sheet, /'Ready to apply'|'Apply'|and Apply|Apply needs|Apply without/, 'the Done sheet still says Apply');
  const { discardQuestion } = await import('../../website/_components/apply-pro-sheet');
  assert.deepEqual(discardQuestion(3), {
    title: 'Discard 3 changes?',
    line: 'Your Event Hub goes back to what guests see now. Every change waiting goes, whoever made it. This can’t be taken back.',
  });
  assert.equal(discardQuestion(1).title, 'Discard 1 change?');
  /* ⚙'s row opens the same sheet on its question; the act is the shipped `restore`. */
  assert.match(bar, /restore: \(\) => setSheetOpenTo\('discard'\)/, '⚙ › Discard changes does not open the sheet’s question');
  assert.match(bar, /onDiscard=\{\(\) => \{\s*setSheetOpen\(false\);\s*run\(\{ intent: 'restore' \}\);\s*\}\}/, 'the sheet’s Discard is not the shipped restore');
  assert.match(code(`${L}/maker-shell.tsx`), /key: 'restore',\s*label: 'Discard changes',/, 'Settings still says Restore');
});

/* ── 4 · ✕ CLOSE: NEVER LEAVES WITH CHANGES WAITING WITHOUT ASKING ─────────────────────────────────────────────────── */
const LEAVE = () => between(code(`${L}/stages-studio-parts.tsx`), 'export function MakerLeave(', '\nexport function StageSwitch(', 'MakerLeave');

test('4a · ✕ is the seat plan’s one close, in the shipped ‹’s spot, and it leaves only through the question', () => {
  const leave = LEAVE();
  const shell = code(`${L}/maker-shell.tsx`);
  // The shipped ‹ is replaced, in the same spot, by the shared piece — never a second sheet or a hand-made X.
  assert.match(shell, /<span data-maker-tool="leave"[^>]*>\s*<MakerLeave eventId=\{eventId\} draft=\{draft\} \/>/, 'the ✕ is not in the shipped ‹’s spot, fed the draft door');
  assert.doesNotMatch(leave, /BackButton|ChevronLeft|ArrowLeft/, 'the shipped ‹ is still the way out');
  assert.match(code(`${L}/stages-studio-parts.tsx`), /import \{ LeaveAskSheet, LeaveClose, useLeaveAsk \} from '@\/components\/leave-ask';/);
  assert.match(leave, /<LeaveClose\b/);
  assert.match(leave, /<LeaveAskSheet leave=\{leave\} title=\{question\.title\} line=\{question\.line\}/);
  assert.doesNotMatch(leave, /<Sheet\b|<button\b|aria-modal/, 'a second leave sheet or a hand-made button');
  // Changes waiting = Done has a count (pick 6).
  assert.match(leave, /dirty: count > 0,/, '✕ does not ask whenever Done has a count');
  // The ONE place the page moves is `goHome`, and every way to it asks first while changes wait.
  const moves = leave.match(/\brouter\.(?:push|replace)\(|\blocation\.|\bhistory\.|<Link\b/g) ?? [];
  assert.equal(moves.length, 1, `✕ moves the page from more than one place: ${moves.join(' · ')}`);
  assert.match(leave, /const goHome = \(\) => \{\s*if \(home\) router\.push\(home\.href\);\s*\};/, 'the one way out is not goHome → the event’s Today');
  const calls = leave.match(/goHome\(\)/g) ?? [];
  const asked = leave.match(/if \(!leave\.ask\(goHome\)\) goHome\(\);/g) ?? [];
  assert.ok(calls.length >= 1, 'anti-vacuity: ✕ never leaves');
  assert.equal(calls.length, asked.length, '✕ calls goHome without asking first (`leave.ask` goes at once only when nothing waits)');
  assert.match(leave, /<LeaveClose\s+onClick=\{\(\) => \{\s*if \(!leave\.ask\(goHome\)\) goHome\(\);\s*\}\}/, 'the ✕ press does not ask first');
});

test('4b · Save waits for the saves on their way, Discard leaves only once it landed, Keep editing stays', () => {
  const leave = LEAVE();
  assert.match(leave, /onSave: \(go\) => void makerSavesLanded\(\)\.then\(go\),/, 'Save does not keep the draft and then close');
  assert.match(leave, /void discard\(\)\.then\(\(landed\) => \{\s*if \(landed\) go\(\);\s*\}\);/, 'Discard closes before (or without) the draft being taken back');
  assert.doesNotMatch(leave, /intent: 'apply'|applyHeld/, 'leaving put changes live (pick 2: Save keeps the draft)');
  const landed = between(code(`${L}/stages-studio-parts.tsx`), 'function makerSavesLanded()', 'export function MakerLeave(', 'makerSavesLanded');
  assert.match(landed, /if \(makerSavesInFlight\(\) === 0\) return landed\(\);/);
  assert.match(landed, /window\.addEventListener\(MAKER_SAVES_QUIET_EVENT, quiet\);/);
  // The door's Discard answers whether it landed (the bar's restore act, its answer awaited).
  assert.match(code(`${W}/_components/hub-draft-bar.tsx`), /discard: \(\) => actRef\.current\(\{ intent: 'restore' \}\)\.then\(\(r\) => r\?\.ok === true\),/);
  assert.match(code(`${L}/maker-context.tsx`), /discard: \(\) => Promise<boolean>;/);
});

test('4c · a phone’s or a browser’s Back asks the same, and closing a layer never does', async () => {
  const leave = LEAVE();
  assert.match(leave, /useBackAsks\(count > 0, \(\) => \{\s*leave\.ask\(goHome\);\s*\}\);/, 'Back does not raise the same question');
  const { backAsksOnPop, backAsksMayArm, BACK_ASKS_KEY } = await import('@/lib/use-back-asks');
  const id = 'leave-ask-1';
  // Back landing on the guard's own entry — or on a layer above it, which copied the key — closes a layer: no question.
  assert.equal(backAsksOnPop({ [BACK_ASKS_KEY]: id }, id), 'stay');
  assert.equal(backAsksOnPop({ [BACK_ASKS_KEY]: id, snLayer: 'layer-3' }, id), 'stay');
  // Back below the guard (the page’s own entry, or another page’s) asks.
  assert.equal(backAsksOnPop(null, id), 'ask');
  assert.equal(backAsksOnPop({ __NA: true }, id), 'ask');
  assert.equal(backAsksOnPop({ [BACK_ASKS_KEY]: 'leave-ask-9' }, id), 'ask');
  // The guard never stands on a layer’s entry (it would be stepped back through), nor twice.
  assert.equal(backAsksMayArm(null, id), true);
  assert.equal(backAsksMayArm({ snLayer: 'layer-3' }, id), false);
  assert.equal(backAsksMayArm({ [BACK_ASKS_KEY]: id }, id), false);
  // A save that refreshes the page: the router rewrites the entry with its own state alone, and the key stays (24 Dec 2026).
  const { keepAskKey } = await import('@/lib/use-back-asks');
  assert.deepEqual(keepAskKey({ [BACK_ASKS_KEY]: id, snLayer: 'layer-3' }, { __NA: true }), { __NA: true, [BACK_ASKS_KEY]: id });
  assert.deepEqual(keepAskKey(null, { __NA: true }), { __NA: true });
  assert.deepEqual(keepAskKey({ [BACK_ASKS_KEY]: id }, { mine: 1 }), { mine: 1 }, 'a rewrite that is not the router’s is left alone');
  const hook = code('lib/use-back-asks.ts');
  assert.match(hook, /const letGo = keepThroughRewrites\(keepAskKey\);/);
  assert.match(hook, /if \(!backAsksMayArm\(st, mine\)\) return;\s*window\.history\.pushState\(\{ \.\.\.knownToNext\(st\), \[BACK_ASKS_KEY\]: mine \}, ''\);/);
  assert.match(hook, /guarded\.current = false;\s*onBackRef\.current\(\);/);
});

test('4d · the question’s words: the seat plan’s, the count, and the ◆ line', async () => {
  const { makerLeaveQuestion } = await import('./stages-studio-parts');
  assert.deepEqual(makerLeaveQuestion(3, 0), { title: 'Save your 3 changes?', line: 'Save keeps them in your draft. Guests see them when you tap Done.' });
  assert.equal(makerLeaveQuestion(1, 0).title, 'Save your 1 change?');
  assert.equal(makerLeaveQuestion(1, 0).line, 'Save keeps it in your draft. Guests see it when you tap Done.');
  assert.match(makerLeaveQuestion(3, 2).line, /◆ 2 of them need Plus\.$/);
  assert.match(makerLeaveQuestion(3, 1).line, /◆ 1 of them needs Plus\.$/);
  assert.match(makerLeaveQuestion(2, 2).line, /◆ They need Plus\.$/);
  for (const n of [1, 3]) assert.doesNotMatch(JSON.stringify(makerLeaveQuestion(n, n)), /Cancel|Undo|Apply/);
});
