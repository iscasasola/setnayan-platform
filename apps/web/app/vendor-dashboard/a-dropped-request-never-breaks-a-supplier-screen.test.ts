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
 * NOT CLAIMED: a bare `<form action={serverAction}>` with no state to answer into (Agree, Decline, Confirm — most
 * of them in server components). Those are COUNTED with a ceiling that may only go down (`BARE_FORM_CEILING`); each
 * needs a client wrapper of its own (the host side's `SafeForm`), which is a separate piece of work.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { redirect } from 'next/navigation';
import ts from 'typescript';
import { NOT_THROUGH, isNotThrough, notThrough, notThroughAction, notThroughWith } from '@/lib/not-through';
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
  assert.equal(isNotThrough('Only the owner or an admin can buy Papic credits.'), false);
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

/** ⬇ ONLY DOWN. Bare `<form action={serverAction}>` on supplier screens (a literal `<form>`; one drawn by another component is not seen) — no state to answer into yet. */
const BARE_FORM_CEILING = 64;

test('bare form posts on supplier screens are counted, and the count only goes down', () => {
  let count = 0;
  for (const tree of TREES) for (const file of walk(tree)) count += bareForms(file).length;
  assert.ok(count <= BARE_FORM_CEILING, `${count} bare <form action> on supplier screens (ceiling ${BARE_FORM_CEILING}) — a new form saves through useActionState + notThroughAction`);
  assert.ok(count >= BARE_FORM_CEILING, `down to ${count} — lower BARE_FORM_CEILING to hold the gain`);
});
