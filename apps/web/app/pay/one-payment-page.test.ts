/**
 * The ONE payment page keeps its three promises.
 *
 * Each assertion below was mutation-checked by OCCURRENCE COUNT (printed
 * before → after) — an unmeasured sabotage that reports green proves nothing,
 * which this repo has now been bitten by more than once.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PAY_STAGES, PROOF_STAGE } from '../../lib/pay-stages';

const HERE = join(process.cwd(), 'app', 'pay');
const read = (...p: string[]) => readFileSync(join(HERE, ...p), 'utf8');

/** Strip comments: every file here EXPLAINS the defect it closed, naming the
 *  very strings a raw-source grep would then count as the defect. */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

const page = stripComments(read('[reference]', 'page.tsx'));
const panel = stripComments(read('[reference]', '_components', 'pay-panel.tsx'));
const actions = stripComments(read('[reference]', 'actions.ts'));

test('the QR is in the same single column as the summary — never a second column', () => {
  // The owner's report: "it just went to the you're paying for… never showed
  // the pay this exact amount and no way to get there." That was a
  // side-by-side grid, which on a phone is a screen nothing points at.
  const twoCol = (page + panel).match(/(sm|md|lg):grid-cols-2|grid-cols-\[1fr_1fr\]/g) ?? [];
  assert.equal(twoCol.length, 0, 'a multi-column grid is back on the payment page');
  // And the panel must actually be rendered by the page, not merely imported.
  assert.match(page, /<PayPanel\b/);
});

test('every step is reachable — the bar names the next one', () => {
  /**
   * ⚠ RE-ANCHORED 2026-09-20, AND THE PROPERTY IS UNCHANGED. The three tiles
   * used to sit on one scroll and the sticky bar jumped between them, so
   * reachability was two literal labels ("Show me the QR code", "send my
   * proof") and two anchor ids. The page is three STAGES now (owner ruling,
   * same day) and those labels describe a page that no longer exists — but
   * "there is a named way onward from every stage, and it works with
   * JavaScript off" is exactly the same promise, so it is asserted instead of
   * being deleted.
   */
  for (const { n, advance } of PAY_STAGES) {
    if (n === PROOF_STAGE) {
      assert.equal(advance, null, 'the last stage offers a way onward to nowhere');
      continue;
    }
    assert.ok(advance && advance.trim().length > 0, `stage ${n} has no way onward`);
    // ⛔ NOT `assert.match(panel, advance)`. That is what this assertion said
    // first, and it went red on a label that renders IDENTICALLY: the list
    // spells the apostrophe as `’` and the JSX spelled it `&rsquo;`. The panel
    // reads the label from the list now, so what is asserted is that it does.
    assert.match(
      panel,
      new RegExp(`advanceLabel\\(${n}\\)`),
      `stage ${n} does not render its way onward from the shared list`,
    );
  }
  // 🔑 REACHABLE WITHOUT JAVASCRIPT. The advance control is an anchor first;
  // `stageHref` is what puts the stage in the address so the server can paint
  // it. A button-only control would strand anyone whose JS has not arrived.
  // 🪤 The leading space is load-bearing: `data-href={stageHref(` contains
  // `href={stageHref(`, so without it a rename to a data attribute — which is
  // exactly how this control stops working without JavaScript — reads green.
  assert.match(panel, /\shref=\{stageHref\(/, 'the stage controls are no longer real links');
  assert.match(panel, /id="payCard"/);
  assert.match(panel, /id="proofCard"/);
});

function escapeRe(s: string): string {
  // The labels carry a typographic apostrophe and could carry a bracket.
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

test('the screenshot preview stays on screen, above the send button', () => {
  // ✏️ 2026-11-17: the typed field is gone (owner: "the don't have to type"), so
  // the preview is anchored above the one control left — the send.
  const previewAt = panel.indexOf('This is the receipt we&rsquo;ll read');
  const sendAt = panel.indexOf('<SubmitButton');
  assert.ok(previewAt > 0, 'the preview caption is gone');
  assert.ok(sendAt > 0, 'the send button is gone');
  assert.ok(previewAt < sendAt, 'the preview must render BEFORE the send');
  assert.match(panel, /onFilePicked/, 'nothing captures the picked file to preview it');
});

test('proofs go to the PRIVATE bucket — a bank screenshot is never public', () => {
  assert.match(panel, /bucket="thread-files"/);
  assert.equal((panel.match(/bucket="media"/g) ?? []).length, 0);
});

test('the amount logged is the ORDER’s, never the form’s', () => {
  assert.match(actions, /amount_php: payable\.amountPhp/);
  // A posted amount must not be able to reach the insert.
  assert.equal((actions.match(/Number\(formData\.get\('amount_php'\)\)/g) ?? []).length, 0);
});

test('the rail is written in the spelling the headroom meter can read', () => {
  // /admin/settings/payment-methods matches channel === 'gcash' / 'bdo' EXACTLY
  // to measure how much room the receiving account has left this month.
  // 'GCash'/'BDO' scored every payment as ₱0 against the cap: the meter read
  // clear while the account filled up.
  //
  // ✏️ RE-ANCHORED 2026-10-01: the rails became a LIST, so the stored channel
  // is the account's own id ('gcash', 'bdo', 'maribank-7k2q') — kept only when
  // it names an account in the list, never a display label.
  assert.match(actions, /receivingAccounts\(/);
  assert.match(actions, /a\.id === channelRaw/);
  assert.equal((actions.match(/'GCash'|'BDO'/g) ?? []).length, 0);
});

test('a booking fee must carry something the admin can match — now the receipt', () => {
  // Owner 2026-08-06 required a reference on that lane; owner 2026-11-17
  // superseded the TYPING ("the don't have to type") — the receipt is required
  // on every lane and its reference is read off it and stored.
  assert.match(actions, /if \(!screenshotUrl\) \{/);
  assert.match(actions, /bankReference \?\? readReferenceToLog\(logged\.reference, payable\.reference\)/);
});

test('a pasted full reference is KEPT, not trimmed to six', () => {
  // Six is a minimum a person can read off a receipt, not a maximum we store.
  assert.match(actions, /cleaned\.slice\(0, 64\)/);
  assert.doesNotMatch(actions, /cleaned\.slice\(-6\)/);
});

test('a claim with no picture is refused, not stored', () => {
  // One stray tap once wrote an unreconcilable row AND hid the form that could
  // have fixed it. With nothing typed (owner 2026-11-17), the picture is the claim.
  assert.match(actions, /if \(!screenshotUrl\) \{/);
});

test('the form comes back when we ask for a better picture', () => {
  // requestPaymentResubmit sets payments.status='resubmit_requested' and
  // deliberately leaves the ORDER alone. Hiding the form on ANY payment row
  // meant the shop got an email asking for a clearer shot and arrived at a page
  // with no way to send one.
  assert.match(page, /resubmit_requested/);
  assert.match(page, /needsBetterProof/);
  assert.match(panel, /resubmitNotice/);
});

test('a coordinator without payment permission is refused here too', () => {
  // orders_owner_read admits ANY event member, so this page must carry the same
  // lock the couple's own order page does — a second door onto one act.
  assert.match(actions, /coordinatorMoneyScopeAllowed\(/);
  assert.match(actions, /payable\.eventId/);
});

test('a placeholder payment row is not a claim', () => {
  // Eight buy paths INSERT an empty payments row at checkout. Asking "does a
  // payment row exist?" thanked the buyer for money they had not sent and took
  // away the form they were about to use.
  assert.match(page, /screenshot_url,reference_number/);
  assert.match(page, /const carriesProof = Boolean\(/);
  assert.match(page, /proofSent = carriesProof/);
});

test('the coordinator gate does not fire on a person paying their own order', () => {
  // A shop paying Setnayan on a couple-scoped order owns it outright; asking
  // the couple's permission refuses a supplier in the couple's words.
  assert.match(actions, /payable\.eventId && payable\.ownerUserId !== user\.id/);
});

test('an anonymous draft session is never taken to a payment page', () => {
  // The check lives in ./[reference]/gate.ts (decided before the page streams, #8511); the page awaits that gate.
  const gate = stripComments(read('[reference]', 'gate.ts'));
  assert.match(gate, /user\.is_anonymous/);
  assert.match(page, /await gatePayPage\(reference\)/);
});

test('the page is not a dead end', () => {
  assert.match(page, /payable\.back/);
});

test('the amount comes from the product’s one authority, not a copy', () => {
  // A local copy subtracted the voucher a second time on any QUOTED order, so
  // the QR asked for less than the shortfall guard demanded and the purchase
  // could never switch on. See lib/the-qr-asks-for-what-is-owed.test.ts.
  const resolver = stripComments(read('..', '..', 'lib', 'payable-by-reference.ts'));
  assert.match(resolver, /orderGrossOwed\(/);
});

test('the payable is resolved on the SESSION client, so RLS scopes it', () => {
  // Every call, not only one: the client handed over is the session's, and the person is the one that session names.
  const calls = actions.match(/fetchPayableByReference\([^)]*\)/g) ?? [];
  assert.deepEqual([...new Set(calls)], ['fetchPayableByReference(supabase, reference, user.id)']);
  assert.match(
    actions,
    /const supabase = await createClient\(\);\s*const \{\s*data: \{ user \},\s*\} = await supabase\.auth\.getUser\(\);[\s\S]{0,160}?const payable = await fetchPayableByReference\(/,
  );
  assert.match(actions, /import \{ createClient \} from '@\/lib\/supabase\/server'/);
  assert.doesNotMatch(actions, /(?:supabase|user) = (?!await createClient\(\))/, 'neither is ever set from anything else');
  assert.doesNotMatch(actions, /formData\.get\(['"](?:user_?id|payer_?id)['"]\)/i, 'who pays is never read from the form');
  assert.equal(
    (actions.match(/createMoneyWriterClient\(\)[\s\S]{0,80}\.from\('orders'\)/g) ?? []).length,
    0,
    'the ownership read must never run on the service-role client',
  );
});

test('the reference is not fused to its own label', () => {
  /**
   * 🔴 THE OWNER'S SCREENSHOT READ "YOUR REFERENCESNCNJ1E3Y8". `.sn-eye` is
   * `display: inline-flex`, so a `<p className="sn-eye">` stays INLINE and the
   * `<code>` beside it butts straight against it — on the one screen where a
   * payer has to copy a string correctly. Everywhere else in the app `sn-eye`
   * is followed by a block element, which is why only this place showed it.
   *
   * 🔑 THE PREMISE IS PINNED TOO. If `.sn-eye` ever becomes a block, this
   * `block` is dead weight and whoever changes it should be told, rather than
   * leaving a defensive class nobody dares remove.
   */
  const css = readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');
  const eye = css.slice(css.indexOf('.sn-eye {'));
  assert.match(
    eye.slice(0, eye.indexOf('}')),
    /display:\s*inline-flex/,
    '.sn-eye is no longer inline-flex — the `block` on the reference label can go',
  );

  const label = page.match(/<p className="sn-eye[^"]*">Your reference<\/p>/);
  assert.ok(label, 'the reference label is gone or renamed');
  assert.match(
    label[0],
    /\bblock\b/,
    'the reference label must be a block, or it fuses to the code beside it',
  );
});
