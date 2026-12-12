/**
 * 🔁 10 Dec 2026 (owner, drawing PR #8962): Apply is now ✓ Done, Undo and History left the Maker, Restore is
 * "Discard changes". The history below is kept as it was written.
 *
 * the-toolbar-never-hides-restore-undo-apply.test.ts
 *
 * Owner, 2026-09-25, on the live Maker: *"i thought there will be an action
 * buttons RESTORE/UNDO/APPLY on the upper right nav?"* → *"upper right of the
 * top nav"*. Before this build the dock rendered NOTHING once `!hasChanges`
 * (the "Draft" badge and Apply both return early) and Undo/Restore/Reset only
 * existed inside a `<details>` a couple had to open first — on production
 * that read as "Draft · No draft — the preview is what guests see." with no
 * button anywhere.
 *
 * Two layers, because `HubDraftToolbar` calls `useRouter()` (`next/navigation`)
 * unconditionally and throws outside a real App Router — the same reason
 * `hub-draft-wiring.test.ts` proves the writers by their SOURCE, not by
 * mounting them:
 *
 *   1. `DraftButton` — the shared primitive with zero Next-specific deps — is
 *      MOUNTED for real (`renderToStaticMarkup`), enabled and disabled, and
 *      the actual emitted HTML is read: present either way, `disabled` only
 *      when told to be, and an adjacent `InfoTip` appears ONLY when disabled.
 *   2. `HubDraftToolbar`'s source proves the wiring `DraftButton` cannot see
 *      by itself: that Restore, Undo and Apply are never wrapped in a
 *      `summary.hasChanges ? … : null` (or any other conditional) the way the
 *      old "Draft" badge and Apply button were, that each disables off the
 *      right field, and that Reset / the Pro line / the store-shell line /
 *      the outcome report — the rest of the Phase 2 dock's behaviour — are
 *      still there, just behind the ⋯.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

/* tsx compiles these components to the CLASSIC runtime (bare
   `React.createElement`), so React must be global BEFORE they are imported,
   and the imports are dynamic — `hub-stage-renders.test.ts` documents why. */
(globalThis as unknown as { React: unknown }).React = React;

const FILE = join(__dirname, 'hub-draft-bar.tsx');
const SRC = stripComments(readFileSync(FILE, 'utf8'));

/** The text of one function/component, up to the next top-level declaration. */
function body(name: string): string {
  const start = SRC.search(new RegExp(`^(?:export\\s+)?function\\s+${name}\\s*\\(`, 'm'));
  assert.ok(start >= 0, `${name} not found in ${FILE}`);
  const rest = SRC.slice(start + 1);
  const next = rest.search(/^(?:export\s+)?function\s+\w+\s*\(/m);
  return next < 0 ? SRC.slice(start) : SRC.slice(start, start + 1 + next);
}

/* ═══════════════════════════════════════ 1 · DraftButton, actually mounted ═══ */

async function paintButton(opts: { disabled: boolean; primary?: boolean }) {
  const { renderToStaticMarkup } = await import('react-dom/server');
  // NOT './hub-draft-bar' — that module also imports `hubDraftAction`, which
  // reaches `'server-only'` (real inside Next's bundler, unresolvable to a
  // bare `tsx --test` run). `DraftButton` lives in its own module exactly so
  // it can be mounted here; see hub-draft-button.tsx's docblock.
  const { DraftButton } = await import('./hub-draft-button');
  return renderToStaticMarkup(
    React.createElement(DraftButton as never, {
      label: 'Done',
      icon: React.createElement('span', { 'aria-hidden': true }, '✓'),
      primary: opts.primary ?? false,
      disabled: opts.disabled,
      disabledReason: 'No changes to apply',
      onClick: () => {},
    }),
  );
}

test('a DraftButton renders — enabled AND disabled, never absent', async () => {
  const enabled = await paintButton({ disabled: false });
  const disabled = await paintButton({ disabled: true });
  for (const html of [enabled, disabled]) {
    assert.match(html, /<button[^>]*aria-label="Done"/, 'the button itself must be in the markup');
  }
  assert.doesNotMatch(enabled, /\bdisabled=""/, 'an enabled button must not carry the disabled attribute');
  assert.match(disabled, /\bdisabled=""/, 'a disabled button must actually be disabled');
});

test('only a disabled DraftButton grows an InfoTip, and it carries the reason', async () => {
  const enabled = await paintButton({ disabled: false });
  const disabled = await paintButton({ disabled: true });
  assert.doesNotMatch(enabled, /aria-label="Why Done is off"/, 'an enabled button explains nothing — there is nothing to explain');
  assert.match(disabled, /aria-label="Why Done is off"/, 'a disabled button must be able to say why');
  assert.match(disabled, /No changes to apply/, 'the actual reason must be in the popover, not just referenced');
});

test('Done (primary) reads through the shared button’s main look (`actionButtonClass`), like every other Maker CTA', async () => {
  const html = await paintButton({ disabled: false, primary: true });
  assert.match(html, /class="[^"]*\bab ab-brand ab-main\b/);
  assert.doesNotMatch(html, /\bbutton-primary\b/, 'the legacy .button-primary is back');
});

/* ═══════════════════════════════ 2 · HubDraftToolbar, proved by its source ═══ */

/*
 * ✂ THE MAKER IN 4 (2026-10-02, approved design `maker_in_four_2026-09-30_fable.html`,
 * "Restore → ⋯ › Restore — still restores the last Applied hub"): Undo and Apply
 * stay in the bar, never hidden; Restore became a row of the Maker toolbar's ONE
 * ⋯ — registered from this bar (`MakerState.draft`) and still switched off, with
 * its reason, on the same field. This bar's own ⋯ button went (one ⋯ per bar).
 */
/*
 * ✓ DONE + 🗑 DISCARD CHANGES (owner 10 Dec 2026, "Yes, build both", drawing PR #8962): Apply is renamed Done and keeps
 * its place, never hidden; Undo and the History list left the whole Maker; Restore is "Discard changes" — ⚙'s row,
 * registered from this bar (`MakerState.draft`) and switched off on the same field, and the Done sheet's foot.
 */
test('HubDraftToolbar renders exactly Done as a DraftButton — unconditionally — and registers Discard changes; no History, no Undo', () => {
  const fn = body('HubDraftToolbar');
  const calls = [...fn.matchAll(/<DraftButton\b/g)];
  assert.equal(calls.length, 1, `expected 1 <DraftButton>, found ${calls.length}`);
  assert.doesNotMatch(fn, /label="Restore"|label="Discard changes"/, 'Discard changes is on the bar — it is ⚙’s row and the Done sheet’s foot');
  assert.doesNotMatch(fn, /label="History"|label="Undo"|intent: 'undo'|history: \{/, 'Undo or History is back in the draft bar');
  const doneAt = fn.indexOf('label="Done"');
  assert.ok(doneAt > 0, "Done's DraftButton is missing");
  const beforeDone = fn.slice(Math.max(0, doneAt - 160), doneAt);
  assert.doesNotMatch(beforeDone, /summary\.hasChanges\s*&&\s*!onlyPro|onlyPro\s*\?/, 'Done must not be hidden when every change is Pro-gated — disabled + InfoTip instead');
  // Discard changes: registered with the shell unconditionally; ⚙'s row opens the Done sheet on its one question.
  assert.match(fn, /setDraftDoor\(\{\s*canRestore,\s*restore: \(\) => setSheetOpenTo\('discard'\),\s*discard: \(\) => actRef\.current\(\{ intent: 'restore' \}\)/);
});

test('each control disables off the field that actually means "nothing to do", not off pending alone', () => {
  const fn = body('HubDraftToolbar');
  const block = (label: string) => {
    const at = fn.indexOf(label);
    assert.ok(at > 0, `${label} not found`);
    return fn.slice(at, at + 420);
  };
  assert.match(fn, /const canRestore = !pending && summary\.hasChanges;/, 'Discard changes: nothing to discard once the draft matches live');
  assert.match(block('label="Done"'), /disabled=\{pending \|\| !summary\.hasChanges\}/, 'Done: nothing to put live once the draft matches live');
});

test('Done is the one primary (filled) button, and it wears its word and the count of changes waiting', () => {
  const fn = body('HubDraftToolbar');
  const before = fn.slice(fn.indexOf('<IconPill label="Preview">'), fn.indexOf('label="Done"'));
  const done = fn.slice(fn.indexOf('label="Done"'), fn.indexOf('label="Done"') + 900);
  assert.doesNotMatch(before, /\bprimary\b/, 'Preview must not be the primary button');
  assert.match(done, /\bprimary\b/, 'Done must be the primary button');
  assert.match(done, /phone=\{\{ width: MAKER_BAR_PHONE\.applyTop, word: true \}\}/, 'Done lost its word on the bar');
  assert.match(done, /data-maker-apply-count=""/, 'Done lost its count (drawing: "Done 3")');
  // The bar's Preview menu sits before Done (✕ · stage · 👁 · ✓ Done · ⚙).
  assert.match(before, /\{maker\?\.previewMenu \?\? null\}/);
});

/*
 * ✓ A MIS-TAP NEVER PUBLISHES (owner 2026-10-04): the bar's Done opens the Done sheet first (pick 5), with or without
 * Pro effects — and only the sheet's labelled Done writes. Done never leaves the screen (the-maker-is-done-and-close).
 */
test('✓ Done’s first tap OPENS THE SHEET and does not publish; the sheet’s labelled Done is the only write', async () => {
  const fn = body('HubDraftToolbar');
  const done = fn.slice(fn.indexOf('label="Done"'), fn.indexOf('label="Done"') + 600);
  const click = /onClick=\{([^}]*\}?)\}/.exec(done)?.[1] ?? '';
  assert.equal(click.trim(), '() => setSheetOpen(true)', `Done's tap does something besides opening the sheet: ${click}`);
  assert.doesNotMatch(click, /act\(|intent|run\(/, 'the first tap on Done writes');
  assert.match(done, /name=\{applyName\}/, 'Done is not named with its count ("Done, 3 changes")');
  assert.match(fn, /const applyName = `Done, \$\{formatCount\(applyCount\)\} \$\{applyCount === 1 \? 'change' : 'changes'\}`;/);
  assert.match(fn, /\{sheetOpen && typeof document !== 'undefined' \? createPortal\(/, 'the sheet only opens when Pro is asked for');
  assert.match(fn, /onApplyFree=\{\(\) => \{\s*setSheetOpen\(false\);\s*act\(\{ intent: 'apply' \}\);/, 'the sheet’s Done does not put the changes live');
  // Mounted: with nothing Pro, the sheet says how many changes wait and offers ONE labelled Done.
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { ApplyProSheet } = await import('./apply-pro-sheet');
  let applied = 0;
  const html = renderToStaticMarkup(
    React.createElement(ApplyProSheet as never, {
      effects: [],
      changeCount: 3,
      priceLabel: null,
      proHref: null,
      pending: false,
      onGo: () => {},
      onRemove: () => {},
      onApplyFree: () => (applied += 1),
      onClose: () => {},
    }),
  );
  assert.match(html, /Ready for guests/);
  assert.match(html, /3 changes guests do not see yet/, 'the sheet does not say what is waiting');
  assert.equal((html.match(/>Done</g) ?? []).length, 1, 'the sheet has no single labelled Done');
  assert.doesNotMatch(html, />Apply</, 'the sheet still says Apply');
  assert.equal(applied, 0, 'opening the sheet put something live');
});

test('Reset stays in the draft panel — opened by Page ▾ › Reset, never promoted beside Done', () => {
  const fn = body('HubDraftToolbar');
  const panelAt = fn.indexOf('data-maker-draft-panel=""');
  assert.ok(panelAt > 0, 'the draft panel is gone');
  const beforePanel = fn.slice(0, panelAt);
  assert.doesNotMatch(beforePanel, /Reset\s*\{RESET_LABEL/, 'Reset must not render before the panel opens');
  assert.match(fn.slice(panelAt), /Reset\s*\{RESET_LABEL\[stage\]\}/, 'Reset must still be reachable, inside the panel');
  // Drawn only while open (portalled to the screen since 2026-10-02 — it ran off a phone's left edge).
  assert.match(fn.slice(panelAt), /\{open && typeof document !== 'undefined' \? createPortal\(/, 'the panel shows only when opened');
  assert.doesNotMatch(fn, /<summary\b/, 'a second ⋯ is back on the bar');
});

test('the rest of the Phase 2 dock survives the redesign: Pro line, store-shell line, outcome report', () => {
  const fn = body('HubDraftToolbar');
  assert.match(fn, /Done needs the full Event Hub/, 'the try-then-pay line must still render'); // 20 Nov "MAKER PAYWALL": ◆ is the full Event Hub
  assert.match(fn, /waiting for Plus/, 'the store-shell line must still render — no price, no pay path, no web in the shell');
  assert.match(fn, /<ResultLine result=\{result\}\s*\/>/, 'the outcome of the last action must still be reported');
  assert.match(fn, /Reset in your draft\. Guests still see the old page until you tap Done\./, "Reset's own confirmation copy must still render");
});

test('the draft panel NEVER opens by itself — what an action reports is said beside Done', () => {
  const fn = body('HubDraftToolbar');
  // Superseded 2026-10-02 (owner, live phone test: the "Reset Save the Date…"
  // box came back after every Apply and would not close). The answer is said in
  // the status line (`hubDraftOutcome` → `OutcomeLine`), and the panel opens
  // only from ⋯ › "Reset this stage…" — held by lib/the-draft-panel-never-pops-up.test.ts.
  assert.match(fn, /useEffect\(\(\) => \{\s*if \(result\) setOpen\(false\);\s*\}, \[result\]\);/);
  assert.match(fn, /<OutcomeLine key=\{outcomeN\} outcome=\{outcome\} \/>/, 'the outcome is no longer said beside Done');
});
