/**
 * 📶 A DROPPED REQUEST NEVER BREAKS A SUPPLIER SCREEN (supplier planning screens, 15 Dec 2026 — the follow-up to the
 * Hub's own guard, `on-the-day/a-dropped-request-never-breaks-the-hub.test.ts`).
 *
 * A press that awaits a server action inside a transition with nothing catching a rejection hands a lost request to
 * the page's error boundary: the Files board, a lock switch, a shop card, the Store, a gig, Forms, Spaces, Your page,
 * your domain, or the open-shop logo step swapped for "Something went wrong" over one weak-signal tap. Every such
 * await now catches it (`.catch(notThrough)` / `notThroughWith(…)`) and says it on the component's own refusal line,
 * busy released, optimistic changes put back — never a ✓.
 *
 * Pinned with the shared scan (`lib/transition-await-scan.ts`) over the WHOLE supplier tree and the open-shop wizard.
 * What the scan cannot see (a `<form action>` / `useActionState`) is said in its own header.
 *
 * 📝 FORMS THAT SAVE THROUGH `useActionState` (19 Dec 2026 — owner: "let's resume all fixes and builds now"; the 23
 * supplier forms the scan above cannot see). React awaits those actions itself, so there is no `await` to chain a
 * catch on: each one's action is wrapped in `notThroughAction(action, lostState, formRef?)` (`lib/not-through.ts`),
 * which answers a lost request with the form's own refusal state. Held here, with the parser:
 *   · EVERY `useActionState(` in the two trees takes `notThroughAction(…)` as its action — a new bare one fails;
 *   · every such file says the line IN PLACE by the form: `<NotThroughLine>` or its own rendered refusal line
 *     (`SAYS_ITS_OWN`, each proved by its pattern) — a toast alone is gone in seconds;
 *   · the wrapper (run): a lost request answers a FRESH copy of the lost state, a redirect is handed back, and the
 *     form's one reset is cancelled so what was typed stays.
 *
 * 📮 PLAIN FORM POSTS (19 Dec 2026 — owner: "let's resume all fixes and builds now"; the 64 `<form action={serverAction}>`
 * with no state to answer into: Agree, Decline, Confirm, a reply — most of them in server components). Each is now
 * drawn through `NotThroughForm` (`_components/not-through-form.tsx`), the host side's `SafeForm` with the supplier's
 * sentence: the same `<form>`, its action caught, the line said in place as the form's last line, a redirect handed
 * back. Held here:
 *   · NO bare `<form action={…}>` is left in the two trees (`BARE_FORM_CEILING` is 0 — it can only stay there);
 *   · the wrapper is the shared catch (`guardFormAction`) + the shared line, and (run) it says the sentence for a
 *     lost request, lets a redirect through, and keeps what was typed;
 *   · no form drawn through it posts a card token (pressing again must never be a second charge).
 * 🔇 SAID ONCE: a form that toasts its refusals keeps the lost-signal line in place and does NOT also toast it
 * (`!isNotThrough(…)` before the error toast) — every other outcome still toasts.
 * NOT CLAIMED: a submitter's own `formAction` (React hands that to the button, not the form), and whether a lost
 * ANSWER means the save landed — the line says to try again; each of these writes is safe to repeat or is refused
 * by the server the second time.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { redirect } from 'next/navigation';
import ts from 'typescript';
import { NOT_THROUGH, isNotThrough, notThrough, notThroughAction, notThroughWith } from '@/lib/not-through';
import { guardFormAction } from '@/lib/safe-form';
import { scanTransitionAwaits } from '@/lib/transition-await-scan';

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const TREES = ['app/vendor-dashboard', 'app/open-shop'];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = join(dir, name);
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...walk(rel));
    else if (/\.tsx?$/.test(rel) && !/\.test\.tsx?$/.test(rel)) out.push(rel);
  }
  return out;
}

/** Awaits the scan cannot prove safe but which never reject — each checked by the Hub's own guard. */
const NEVER_REJECTS = new Set([
  'app/vendor-dashboard/on-the-day/_components/requests-inbox.tsx refresh()',
  'app/vendor-dashboard/on-the-day/_components/vendor-status-updates.tsx load()',
]);

test('every await inside a transition on a supplier screen or the open-shop wizard is caught', () => {
  const bad: string[] = [];
  let seen = 0;
  for (const tree of TREES) {
    for (const file of walk(tree)) {
      for (const a of scanTransitionAwaits(file, read(file))) {
        seen++;
        if (a.guard || NEVER_REJECTS.has(`${file} ${a.awaited}`)) continue;
        bad.push(`${file}:${a.line} ${a.starter}(…) awaits ${a.awaited}`);
      }
    }
  }
  assert.ok(seen > 60, `the scan found only ${seen} transition awaits — it has gone blind`);
  assert.deepEqual(bad, [], `an unanswered request here replaces the screen with the error page:\n${bad.join('\n')}`);
});

test('a caught press says the lost signal on its refusal line — never a ✓', async () => {
  assert.deepEqual(await Promise.reject(new TypeError('Failed to fetch')).catch(notThrough), { ok: false, error: NOT_THROUGH });
  const other = notThroughWith<{ status: 'error'; message: string }>({ status: 'error', message: NOT_THROUGH });
  assert.deepEqual(await Promise.reject(new TypeError('Failed to fetch')).catch(other), { status: 'error', message: NOT_THROUGH });
});

test('a server action that redirects is NOT swallowed — the catch hands Next its redirect back', () => {
  let thrown: unknown;
  try {
    redirect('/vendor-dashboard/shop');
  } catch (e) {
    thrown = e;
  }
  assert.ok(thrown, 'redirect() did not throw');
  assert.throws(() => notThrough(thrown), (e) => e === thrown);
  assert.throws(() => notThroughWith(null)(thrown), (e) => e === thrown);
});

test('a card answer that never came back never invites a second charge', () => {
  const store = read('app/vendor-dashboard/shop/store/_components/store-client.tsx');
  const card = store.slice(store.indexOf("fd.set('token', tok.paymentTokenId);"), store.indexOf("fd.set('token', tok.paymentTokenId);") + 400);
  assert.match(card, /\.catch\(notThroughWith<StoreActionState>\(\{ status: 'error', message: CARD_NOT_THROUGH \}\)\)/);
  assert.match(store, /const CARD_NOT_THROUGH = '[^']*see if it went through before trying again/);
});

test('the lock switch puts the switch back when its flip never arrived', () => {
  const lock = read('app/vendor-dashboard/clients/[eventId]/_components/lock-switch.tsx');
  assert.match(lock, /eventId\)\.catch\(\(\): LockFlipResult => 'failed'\)/);
  assert.match(lock, /if \(r !== 'ok'\) \{\s*setOn\(!next\);/);
});

/* ── 📝 forms that save through useActionState ──────────────────────────────────────────────────────────────────── */

const sourceOf = (file: string) => ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, /\.tsx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const each = (n: ts.Node, fn: (x: ts.Node) => void) => {
  fn(n);
  ts.forEachChild(n, (c) => each(c, fn));
};
const lineOf = (sf: ts.SourceFile, n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;

/** Every `useActionState(…)` call in a file: its line, whether its action is `notThroughAction(…)`, and the dispatcher's name. */
function actionStates(file: string) {
  const sf = sourceOf(file);
  const out: { line: number; wrapped: boolean; dispatch: string | null }[] = [];
  each(sf, (n) => {
    if (!ts.isCallExpression(n) || !ts.isIdentifier(n.expression) || n.expression.text !== 'useActionState') return;
    const first = n.arguments[0];
    const wrapped = Boolean(first) && ts.isCallExpression(first!) && ts.isIdentifier(first.expression) && first.expression.text === 'notThroughAction';
    const decl = n.parent;
    const second = ts.isVariableDeclaration(decl) && ts.isArrayBindingPattern(decl.name) ? decl.name.elements[1] : undefined;
    const dispatch = second && ts.isBindingElement(second) && ts.isIdentifier(second.name) ? second.name.text : null;
    out.push({ line: lineOf(sf, n), wrapped, dispatch });
  });
  return out;
}

/** Files whose form already draws its refusal state by the button — the pattern is the proof that the lost line lands there. */
const SAYS_ITS_OWN: Record<string, RegExp> = {
  'app/vendor-dashboard/services/_components/canvas-maker.tsx': /audienceState\.message \? \(\s*<p role="alert"[^>]*>\s*\{audienceState\.message\}/,
  'app/vendor-dashboard/services/_components/copy-to-branch.tsx': /state && !state\.ok \? \([^]{0,200}\{state\.message\}/,
  'app/vendor-dashboard/_components/today-wrap-up.tsx': /state\.status === 'error' \? \([^]{0,200}\{state\.message\}/,
  'app/vendor-dashboard/clients/[eventId]/_components/script-composer.tsx': /state\.status === 'error' \? \(\s*<span role="alert"[^>]*>\{state\.message\}/,
  'app/vendor-dashboard/clients/[eventId]/_components/waitlist-form.tsx': /state\?\.status === LOST \? \{ tone: 'refused' as const, text: NOT_THROUGH \}/,
  'app/vendor-dashboard/clients/[eventId]/_pages/report-form.tsx': /state\.status === 'error' \? \(\s*<p role="alert"[^>]*>\s*\{state\.message\}/,
  'app/vendor-dashboard/shop/promote/_components/story-note-form.tsx': /role=\{state\.ok \? 'status' : 'alert'\}[^]{0,200}\{state\.message\}/,
  'app/vendor-dashboard/messages/[threadId]/_components/send-questions-button.tsx': /state\.status === 'error' \? \([^]{0,200}\{state\.message\}/,
  'app/open-shop/_components/taken-sign-in.tsx': /state\.error \? \(\s*<p[^>]*role="alert">\s*\{state\.error\}/,
  'app/open-shop/logo/_components/add-your-logo.tsx': /state && !state\.ok \? \([^]{0,300}\{state\.error\}/,
};

test('every supplier form that saves through useActionState answers a lost request with its own refusal state', () => {
  const bare: string[] = [];
  let seen = 0;
  for (const tree of TREES) {
    for (const file of walk(tree)) {
      for (const s of actionStates(file)) {
        seen++;
        if (!s.wrapped) bare.push(`${file}:${s.line}`);
      }
    }
  }
  assert.ok(seen >= 26, `only ${seen} useActionState forms found — the scan has gone blind`);
  assert.deepEqual(bare, [], `a lost request here takes the screen — wrap the action in notThroughAction(…):\n${bare.join('\n')}`);
});

test('…and says it in place by the form — a toast alone is not enough', () => {
  const silent: string[] = [];
  for (const tree of TREES) {
    for (const file of walk(tree)) {
      if (actionStates(file).length === 0) continue;
      const src = read(file);
      const own = SAYS_ITS_OWN[file];
      if (own ? !own.test(src) : !/<NotThroughLine said=\{/.test(src)) silent.push(file);
    }
  }
  assert.deepEqual(silent, [], `these forms have nowhere in place to say the lost signal:\n${silent.join('\n')}`);
  for (const file of Object.keys(SAYS_ITS_OWN)) assert.ok(actionStates(file).length > 0, `${file} no longer has a useActionState form — drop it from SAYS_ITS_OWN`);
  // The shared line draws the lost sentence and nothing else (a server refusal keeps its own place).
  const line = read('app/vendor-dashboard/_components/not-through-line.tsx');
  assert.match(line, /if \(!isNotThrough\(said\)\) return null;/);
  assert.match(line, /role="alert"/);
  assert.equal(isNotThrough(NOT_THROUGH), true);
  assert.equal(isNotThrough('Only the shop’s owner or a Shop Manager can buy Papic credits.'), false);
  assert.equal(isNotThrough(null), false);
});

test('the form wrapper: a lost request answers a fresh lost state, keeps what was typed, and never swallows a redirect', async () => {
  const lost = { status: 'error' as const, message: NOT_THROUGH };
  type S = { status: 'idle' } | { status: 'error'; message: string } | { status: 'saved' };
  const form = new EventTarget();
  const ref = { current: form as unknown as HTMLFormElement };
  const drop = notThroughAction<S>(async () => Promise.reject(new TypeError('Failed to fetch')), lost, ref);
  const a = await drop({ status: 'idle' }, new FormData());
  assert.deepEqual(a, lost);
  assert.notEqual(a, lost, 'the same object twice would not read as a new answer');
  // React's reset after the action returns is cancelled once — the typed fields stay — and only once.
  const reset = () => new Event('reset', { cancelable: true });
  const first = reset();
  form.dispatchEvent(first);
  assert.equal(first.defaultPrevented, true);
  const second = reset();
  form.dispatchEvent(second);
  assert.equal(second.defaultPrevented, false);
  // An action that answers is passed through untouched, and nothing is armed.
  const fine = notThroughAction<S>(async () => ({ status: 'saved' }), lost, ref);
  assert.deepEqual(await fine({ status: 'idle' }, new FormData()), { status: 'saved' });
  const third = reset();
  form.dispatchEvent(third);
  assert.equal(third.defaultPrevented, false);
  // A redirecting action's own rejection is handed back to Next.
  let thrown: unknown;
  try {
    redirect('/login');
  } catch (e) {
    thrown = e;
  }
  const leaves = notThroughAction<S>(async () => Promise.reject(thrown), lost);
  await assert.rejects(() => leaves({ status: 'idle' }, new FormData()), (e) => e === thrown);
});

test('a form that starts an order never draws a card: no supplier useActionState form posts a card token', () => {
  // The Store's card press (above) is the only supplier press that charges in the request itself, and its lost answer
  // says to check first. These forms only START an order that is paid on /pay — a second press cannot charge twice.
  for (const tree of TREES) {
    for (const file of walk(tree)) {
      if (actionStates(file).length === 0) continue;
      assert.doesNotMatch(read(file), /paymentTokenId|name="token"/, `${file} posts a card token through a form — its lost answer must say to check before trying again`);
    }
  }
});

/** A `<form action={expr}>` whose action is NOT a useActionState dispatcher and not a plain string/GET post. */
function bareForms(file: string): number[] {
  const sf = sourceOf(file);
  const dispatchers = new Set(actionStates(file).map((s) => s.dispatch).filter(Boolean));
  const out: number[] = [];
  each(sf, (n) => {
    if (!(ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) || n.tagName.getText(sf) !== 'form') return;
    let action: ts.Expression | undefined;
    let method = false;
    for (const a of n.attributes.properties) {
      if (!ts.isJsxAttribute(a)) continue;
      const name = a.name.getText(sf);
      if (name === 'method') method = true;
      if (name === 'action' && a.initializer && ts.isJsxExpression(a.initializer)) action = a.initializer.expression;
    }
    if (!action || method) return;
    if (ts.isIdentifier(action) && dispatchers.has(action.text)) return;
    out.push(lineOf(sf, n));
  });
  return out;
}

/** ⬇ ONLY DOWN — and it is down. Bare `<form action={serverAction}>` on supplier screens (a literal `<form>`): none. */
const BARE_FORM_CEILING = 0;

test('no bare form post is left on a supplier screen — each is drawn through NotThroughForm', () => {
  const bare: string[] = [];
  let through = 0;
  for (const tree of TREES) {
    for (const file of walk(tree)) {
      if (file.endsWith('_components/not-through-form.tsx')) continue; // the wrapper's own <form> — pinned by the next test
      for (const line of bareForms(file)) bare.push(`${file}:${line}`);
      through += (read(file).match(/<NotThroughForm\b/g) ?? []).length;
    }
  }
  assert.ok(bare.length <= BARE_FORM_CEILING, `a lost request here takes the screen — draw it with <NotThroughForm action={…}> (or save through useActionState + notThroughAction):\n${bare.join('\n')}`);
  assert.ok(through >= 64, `only ${through} <NotThroughForm> found — the 64 converted plain forms have gone somewhere the guard cannot see`);
});

test('the plain-form wrapper is the shared catch and the shared line — said in place, in the form', () => {
  const src = read('app/vendor-dashboard/_components/not-through-form.tsx');
  assert.match(src, /^'use client';/);
  assert.match(src, /guardFormAction\(action, \(\) => \{\s*keepWhatWasTyped\(own\.current\);\s*setLost\(true\);\s*showItsRowAgain\(own\.current\);/);
  // ↩ An answer held by the Today list's Undo hides its row before it is sent — a lost send brings the row back, so the
  // line is never said inside a hidden row. The selector is the holder's own.
  assert.match(src, /const HELD_ROW = '\[data-today-ask\]\[hidden\], \[data-today-row-item\]\[hidden\]';/);
  assert.match(src, /const row = form\?\.closest<HTMLElement>\(HELD_ROW\);\s*if \(row\) row\.hidden = false;/);
  assert.match(read('app/vendor-dashboard/_components/undoable-answers.tsx'), /form\.closest\('\[data-today-ask\],\[data-today-row-item\]'\)[^;]*;\s*if \(row\) row\.hidden = true;/);
  assert.match(src, /<form \{\.\.\.rest\} style=\{[^\n]*\} ref=\{setRef\} action=\{guarded\}>\s*<LostContext\.Provider value=\{lost\}>\{children\}<\/LostContext\.Provider>\s*<NotThroughLine said=\{lost && !saidInBar \? NOT_THROUGH : null\}/);
  // 📌 A form with its buttons in a pinned bar says the line in the bar, never behind it (shop walk, 24 Dec 2026: "Send
  // quote" with no signal said nothing on a 390 px phone). A form that asks for that must draw it there.
  const quote = read('app/_components/proposal-maker.tsx');
  assert.match(quote, /action=\{sendCustomProposalFromChat\}\s*saidInBar/);
  assert.match(quote, /<QuotePinnedBar formRef=\{formRef\}>\s*<NotThroughInBar \/>/);
  assert.match(src, /setLost\(false\);\s*setRefused\(null\);\s*return guardFormAction/, 'the next press clears the line');
  // …and in a form that is a row, the line wraps under the row instead of squeezing the button — on the form itself,
  // only while it holds the line (no bytes in the stylesheet every page parses).
  assert.match(src, /style=\{lost \|\| refused \? \{ \.\.\.rest\.style, flexWrap: 'wrap' \} : rest\.style\}/);
  assert.match(src, /className="col-span-full mt-2 basis-full text-left"/);
  assert.match(read('app/vendor-dashboard/_components/not-through-line.tsx'), /data-not-through=""/);
});

test('the plain-form catch: a lost request is said, a redirect is handed back, an answer passes untouched', async () => {
  let said = 0;
  const lost = guardFormAction(async () => Promise.reject(new TypeError('Failed to fetch')), () => said++);
  await lost(new FormData());
  assert.equal(said, 1);
  let thrown: unknown;
  try {
    redirect('/vendor-dashboard');
  } catch (e) {
    thrown = e;
  }
  const leaves = guardFormAction(async () => Promise.reject(thrown), () => said++);
  await assert.rejects(() => leaves(new FormData()), (e) => e === thrown);
  const fine = guardFormAction(async () => undefined, () => said++);
  await fine(new FormData());
  assert.equal(said, 1, 'only the lost request is said');
});

test('no form drawn through NotThroughForm posts a card token — pressing again is never a second charge', () => {
  for (const tree of TREES) {
    for (const file of walk(tree)) {
      const src = read(file);
      if (!/<NotThroughForm\b/.test(src)) continue;
      assert.doesNotMatch(src, /paymentTokenId|name="token"/, `${file} posts a card token — its lost answer must say to check before trying again`);
    }
  }
});

test('the lost signal is said ONCE: a form that keeps the line in place does not also toast it', () => {
  // Every file that draws <NotThroughLine> for a useActionState form and toasts its refusals skips the toast for the
  // lost-signal sentence only — the other refusals (and every success) still toast.
  const twice: string[] = [];
  let toasting = 0;
  for (const tree of TREES) {
    for (const file of walk(tree)) {
      const src = read(file);
      if (!/<NotThroughLine said=\{state/.test(src)) continue;
      const toasts = [...src.matchAll(/(?:toast|notify)\.error\(state\.(?:message|error)\)|toastError\(state\.message\)/g)];
      for (const t of toasts) {
        toasting++;
        const before = src.slice(Math.max(0, t.index! - 260), t.index!);
        if (!/!isNotThrough\(state\.(?:message|error)\)[^;]*$/.test(before)) twice.push(`${file}:${src.slice(0, t.index!).split('\n').length}`);
      }
    }
  }
  assert.ok(toasting >= 13, `only ${toasting} refusal toasts found beside an in-place line — the scan has gone blind`);
  assert.deepEqual(twice, [], `these say the lost signal twice (the line AND a toast):\n${twice.join('\n')}`);
});
