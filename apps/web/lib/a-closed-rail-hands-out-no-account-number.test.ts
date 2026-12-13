import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openChannels, isChannelOpen, openRailDetails } from './payment-channels';
import { PAY_CHANNELS } from './payment-channels';

/**
 * The property: switching a rail OFF must stop every surface handing out that
 * rail's account number — not just checkout.
 *
 * 🔑 WHY IT MATTERS, in the owner's own words (2026-08-01): *"i need a button
 * to turn off the gcash once my gcash hits the limit for that month."* Past a
 * personal GCash wallet's monthly RECEIVING limit, incoming transfers **fail at
 * the bank rather than queue**. A page that still shows the number after the
 * switch is off does not merely look stale — it takes somebody's money into an
 * account that will bounce it, and the first signal is them saying so.
 *
 * Measured 2026-09-18: `hasMerchantPaymentInfo` asked "are any account details
 * filled in?" and two pages printed the number on the strength of it.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..');

/* ── THE DECISION, EXECUTED ──────────────────────────────────────────────── */

test('a closed rail is closed however its details are configured', () => {
  // Every combination of details a real settings row can hold. None of them
  // may reopen a rail the owner switched off.
  const details = [
    { gcash_number: '09178807163' },
    { gcash_qr_url: 'https://r2/gcash.png' },
    { gcash_number: '09178807163', gcash_qr_url: 'https://r2/gcash.png' },
  ];
  for (const d of details) {
    assert.equal(
      isChannelOpen({ ...d, gcash_enabled: false }, 'gcash'),
      false,
      `a closed GCash reopened via ${JSON.stringify(d)}`,
    );
  }
});

test('fail-open survives — a null flag still reads as enabled', () => {
  // The direction that matters: guessing wrong here empties checkout of
  // payment options, which is worse than showing one option too many.
  for (const flag of [undefined, null]) {
    assert.equal(
      // BDO, the one rail a payer is offered (owner 2026-11-17).
      isChannelOpen({ bdo_enabled: flag, bdo_account_number: '0065' }, 'bdo'),
      true,
      'a transient/missing flag closed a rail — that takes payments down',
    );
  }
});

/* ── NO SECOND SPELLING OF THE RULE ──────────────────────────────────────── */

function sourceFiles(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, acc);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) acc.push(full);
  }
  return acc;
}

test('no surface re-spells "is this rail open" with the switch dropped out', () => {
  // `settings.gcash_number || settings.gcash_qr_url` IS `isChannelOpen` with
  // the kill switch missing. It reads as a completeness check and behaves as a
  // permission check, which is why it survived a review: the account number is
  // on screen, so the door looks shut.
  const offenders: string[] = [];
  for (const file of sourceFiles(join(WEB, 'app')).concat(sourceFiles(join(WEB, 'components')))) {
    const src = readFileSync(file, 'utf8');
    for (const [num, qr] of [
      ['gcash_number', 'gcash_qr_url'],
      ['bdo_account_number', 'bdo_qr_url'],
    ] as const) {
      const re = new RegExp(`${num}[^\\n]{0,40}\\|\\|[^\\n]{0,40}${qr}`);
      if (re.test(src)) offenders.push(`${relative(WEB, file)} (${num} || ${qr})`);
    }
  }
  assert.deepEqual(
    offenders,
    [],
    'These render the rail on a completeness check instead of isChannelOpen(), ' +
      'so switching the rail off leaves the account number on screen:\n  ' +
      offenders.join('\n  '),
  );
});

test('the shared helper asks the resolver, not the columns', () => {
  const src = readFileSync(join(WEB, 'lib/platform-settings.ts'), 'utf8');
  const body = src.slice(src.indexOf('export function hasMerchantPaymentInfo'));
  const fn = body.slice(0, body.indexOf('\n}') + 2);
  assert.match(
    fn,
    /openChannels\(/,
    'hasMerchantPaymentInfo stopped delegating to openChannels — it is back to ' +
      'answering "are any details filled in?", which ignores the kill switch',
  );
  assert.doesNotMatch(fn, /_enabled/, 'it re-implemented the switch instead of delegating');
});

test('both rail vocabularies are one vocabulary', () => {
  // A second list of which rails exist is the defect, not a style question:
  // two mechanisms that disagree about one fact each pass their own suite.
  assert.deepEqual([...PAY_CHANNELS], ['gcash', 'bdo']);
  assert.equal(openChannels({}).length, 0);
});

/* ── THE SUPPLIER SURFACES (S2 · 2026-09-18) ─────────────────────────────── */
//
// Measured before this was written: the handoff said "4 supplier surfaces, one
// already done". The real count was 8 pickers that hard-coded BOTH rails
// (including the one called done — its switch was the 3D one, not this one),
// 9 actions that minted an order with no rail check, 2 panels that printed
// both account numbers straight from settings, and the shared /pay page, which
// with both rails off still defaulted to the BDO tab and printed BDO's number.

test('openRailDetails prints nothing for a closed rail, and agrees with openChannels', () => {
  const full = {
    gcash_number: '09178807163',
    gcash_account_name: 'G Name',
    bdo_account_number: '0012 3456 7890',
    bdo_account_name: 'B Name',
  };
  const numberOf = (d: ReturnType<typeof openRailDetails>, id: string) =>
    d.accounts.find((a) => a.id === id)?.number ?? null;
  const gOff = openRailDetails({ ...full, gcash_enabled: false });
  assert.equal(numberOf(gOff, 'gcash'), null, 'a closed GCash still handed out its number');
  assert.equal(gOff.accounts.find((a) => a.id === 'gcash'), undefined, 'a closed GCash still handed out its name');
  assert.equal(numberOf(gOff, 'bdo'), '0012 3456 7890', 'closing GCash hid an OPEN BDO');
  assert.deepEqual(gOff.open.map((r) => r.id), ['bdo']);

  const allOff = openRailDetails({ ...full, gcash_enabled: false, bdo_enabled: false });
  assert.deepEqual(
    [allOff.accounts.length, allOff.open.length],
    [0, 0],
    'with every rail switched off, a number still reached the page',
  );
  // The same property for an account that exists only in the LIST (owner
  // 2026-10-01: "add a mari bank or uno bank").
  const listed = {
    receiving_accounts: [
      { id: 'maribank-7k2q', kind: 'bank', label: 'Maribank', number: '1234', enabled: false },
      { id: 'gcash', kind: 'ewallet', label: 'GCash', number: '0917', enabled: true },
    ],
  };
  assert.equal(numberOf(openRailDetails(listed), 'maribank-7k2q'), null, 'a closed listed account printed its number');
  assert.deepEqual(openRailDetails(listed).open.map((r) => r.id), openChannels(listed));
  for (const flags of [{}, { gcash_enabled: false }, { bdo_enabled: false }]) {
    assert.deepEqual(
      openRailDetails({ ...full, ...flags }).open.map((r) => r.id),
      openChannels({ ...full, ...flags }),
    );
  }
});

const VD = join(WEB, 'app', 'vendor-dashboard');
const rel = (f: string) => relative(WEB, f);

test('every supplier action that mints a payment asks the rail switch first', () => {
  const minting = sourceFiles(VD).filter((f) =>
    /\.from\('payments'\)\s*\.insert\(/.test(readFileSync(f, 'utf8')),
  );
  const offenders: string[] = [];
  for (const f of minting) {
    const src = readFileSync(f, 'utf8');
    if (!/\brailForNewOrder\(/.test(src)) offenders.push(`${rel(f)} (no railForNewOrder)`);
    // A local re-spelling of "which rail" is the switch dropped out again.
    if (/===\s*'gcash'\s*\?\s*'gcash'\s*:\s*'bdo'/.test(src) || /function parseChannel\b/.test(src)) {
      offenders.push(`${rel(f)} (re-spells the channel instead of resolving it)`);
    }
  }
  console.log(`# supplier actions that mint a payment: ${minting.length}`);
  assert.deepEqual(offenders, [], 'These mint an order a closed rail cannot receive:\n  ' + offenders.join('\n  '));
  // Floor, not a ceiling: an empty sweep (moved folder, broken regex) must not
  // read as "nothing to check". Raise it when a new paid action lands.
  // 8, not 9, since 2026-11-06: the Custom plan's checkout action was DELETED with the Custom plan (owner: "from
  // the app") — one fewer paid action exists, not one fewer is seen.
  assert.ok(minting.length >= 8, `only ${minting.length} minting actions found — the sweep went blind`);
});

test('every supplier "Pay with" choice offers only the open rails', () => {
  const pickers = sourceFiles(VD).filter((f) => readFileSync(f, 'utf8').includes('name="channel"'));
  const offenders: string[] = [];
  for (const f of pickers) {
    const src = readFileSync(f, 'utf8');
    if (/value="(bdo|gcash)"/.test(src)) offenders.push(`${rel(f)} (hard-codes a rail)`);
    // ✏️ RE-ANCHORED 2026-10-01: the rails became a LIST (owner: "add a mari
    // bank or uno bank"), so a picker no longer asks `.includes('gcash')` of two
    // fixed ids — it draws its options FROM the open list. Same property.
    if (!/\b(openRails|pay\.open)\.(includes|map)\(/.test(src)) offenders.push(`${rel(f)} (never asks which rails are open)`);
    if (!/<PaymentsPausedNote\b/.test(src)) offenders.push(`${rel(f)} (says nothing when every rail is closed)`);
  }
  console.log(`# supplier pay pickers: ${pickers.length}`);
  assert.deepEqual(offenders, [], 'These offer a rail the owner switched off:\n  ' + offenders.join('\n  '));
  // 5 since 2026-11-14: the AI chatbot, 3D booth and Papic Challenges add-on cards (three pickers) were deleted when
  // those add-ons folded into the plans ("SIMPLER SUPPLIER PLANS"). The count measured 6 that day; 5 keeps a margin.
  // 4 since 2026-12-08: the branch add form's "Pay with" was DELETED (owner "BRANCHES: PAPERS FIRST, ONE AT A TIME,
  // NO LIMIT" — a branch asks for its papers, not a fee; no plan has bought a branch since 2026-11-22, so `createBranch`
  // refused before it ever read the channel). One fewer picker exists, not one fewer is seen: the 4 left are the
  // wallet sheet, portfolio credits, the gift store and the shop's gifts.
  assert.ok(pickers.length >= 4, `only ${pickers.length} pickers found — the sweep went blind`);
});

test('no page copies an account number out of settings without the switch', () => {
  const offenders: string[] = [];
  for (const f of sourceFiles(join(WEB, 'app')).concat(sourceFiles(join(WEB, 'components')))) {
    const src = readFileSync(f, 'utf8');
    if (/(bdo|gcash)Number:\s*settings\??\./.test(src)) offenders.push(rel(f));
  }
  assert.deepEqual(
    offenders,
    [],
    'These copy a number into props straight from settings — use openRailDetails():\n  ' +
      offenders.join('\n  '),
  );
});

test('/pay asks the one rule, and hands out nothing when every rail is closed', () => {
  const page = readFileSync(join(WEB, 'app/pay/[reference]/page.tsx'), 'utf8');
  assert.doesNotMatch(page, /_enabled\s*!==\s*false/, '/pay reads the flag alone again');
  // ✏️ RE-ANCHORED 2026-10-01: /pay renders every account in the LIST, so it
  // asks the one rule for the open accounts instead of two fixed ids.
  // ⚖ 2026-11-18: one QR — `payerAccountsFor` narrows `openAccounts` to the ONE account the rule picked.
  assert.match(page, /payerAccountsFor\(settings, railPick\)/, '/pay stopped asking the one rule which accounts are open');

  const panel = readFileSync(join(WEB, 'app/pay/[reference]/_components/pay-panel.tsx'), 'utf8');
  /**
   * ✏️ RE-ANCHORED 2026-09-20, AND WIDENED RATHER THAN RELAXED. This looked for
   * the literal `!gcash.enabled && !bdo.enabled ? (` — one ternary, because the
   * page had one place that printed an account number. It has TWO now (the
   * owner's step-by-step ruling added a "Show all the payment details" opener
   * on stage 1), so the condition was lifted into `railsClosed` and BOTH sites
   * are checked. A guard that kept pointing at the old literal would have gone
   * red while the new site — the one that could newly leak a switched-off
   * number — went unexamined.
   */
  assert.match(
    panel,
    /const railsClosed = info === null;/,
    'the all-closed rule is gone — BDO becomes the fallback tab and prints its number',
  );
  const gates = [...panel.matchAll(/railsClosed \? \(/g)].map((m) => m.index ?? -1);
  console.log(`# /pay sites gated on every rail being closed: ${gates.length}`);
  assert.ok(gates.length >= 2, `only ${gates.length} of /pay's number-printing sites ask the rule`);
  // ⚠ EVERY site answers the paused message FIRST. A site whose true arm is
  // anything else is a site that hands out an account the bank will refuse.
  for (const g of gates) {
    const paused = panel.indexOf('{PAYMENTS_PAUSED_MESSAGE}', g);
    assert.ok(paused > g, `a railsClosed site at ${g} does not say payments are paused`);
  }
  // Stage 1's opener: the paused message comes before any number it would show.
  const number1 = panel.indexOf('{c.number}', gates[0]!);
  assert.ok(number1 > -1, 'stage 1 no longer offers the account details — re-anchor this');
  assert.ok(
    panel.indexOf('{PAYMENTS_PAUSED_MESSAGE}', gates[0]!) < number1,
    'the account number escaped the all-closed branch on stage 1',
  );
  /**
   * Stage 2's order: paused FIRST, then whatever prints a code or a number.
   *
   * ✏️ RE-ANCHORED 2026-09-20, AND THE TWO ANCHORS BECAME ONE BECAUSE THE TWO
   * THINGS DID. This read `<QrTile` then `'or send manually to'` — the code and
   * the manual fallback, which were separate in this file. Both now come from
   * `<PaymentDetailsBlock>`, the shared rails the checkout drawer renders too,
   * so a single anchor covers the code AND the account rows. The property is
   * unchanged: with every rail closed, the paused message is what stage 2 says,
   * and nothing below it is reached.
   */
  const g2 = gates[1]!;
  const paused2 = panel.indexOf('{PAYMENTS_PAUSED_MESSAGE}', g2);
  const rails = panel.indexOf('<PaymentDetailsBlock', g2);
  assert.ok(rails > -1, 'stage 2 no longer renders the shared rails — re-anchor this');
  assert.ok(
    paused2 > g2 && paused2 < rails,
    'the QR or the number escaped the all-closed branch',
  );
});
