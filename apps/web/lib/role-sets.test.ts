import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  WEDDING_ROLE_SET,
  MUSLIM_ROLE_SET,
  GENERIC_ROLE_SET,
  SIMPLE_ROLE_SET,
  BIRTHDAY_ROLE_SET,
  CHRISTENING_ROLE_SET,
  DEBUT_ROLE_SET,
  HANGOUT_ROLE_SET,
  resolveRoleSet,
} from './role-sets';
import { roleTier, ROLE_TIER_LABELS } from './seating';
import { SINGLETON_GUEST_ROLES } from './guests';

// --- resolveRoleSet routing ------------------------------------------------
test('resolveRoleSet routes wedding → wedding, muslim → muslim, simple → simple, birthday → birthday, hangout → hangout, debut → debut, christening → christening, everything else → generic', () => {
  assert.equal(resolveRoleSet('wedding'), WEDDING_ROLE_SET);
  assert.equal(resolveRoleSet('wedding_muslim'), MUSLIM_ROLE_SET);
  assert.equal(resolveRoleSet('generic'), GENERIC_ROLE_SET);
  assert.equal(resolveRoleSet('simple'), SIMPLE_ROLE_SET);
  assert.equal(resolveRoleSet(null), GENERIC_ROLE_SET);
  assert.equal(resolveRoleSet(undefined), GENERIC_ROLE_SET);
  // G1 (migration 20271258536791): birthday and hangout/date have their own sets now.
  assert.equal(resolveRoleSet('birthday'), BIRTHDAY_ROLE_SET);
  assert.equal(resolveRoleSet('hangout'), HANGOUT_ROLE_SET);
  // Migration 20271417500494: a debut and a christening too.
  assert.equal(resolveRoleSet('debut'), DEBUT_ROLE_SET);
  assert.equal(resolveRoleSet('christening'), CHRISTENING_ROLE_SET);
  assert.equal(resolveRoleSet('graduation'), GENERIC_ROLE_SET); // no row yet → generic
});

// --- MUSLIM_ROLE_SET: Nikah cast, no Catholic sponsors ---------------------
test('MUSLIM_ROLE_SET swaps Catholic sponsors for the Nikah principals', () => {
  // Adds the Nikah cast.
  for (const r of ['wali', 'witness', 'imam', 'wakil'] as const) {
    assert.ok(MUSLIM_ROLE_SET.offeredRoles.includes(r), `offers ${r}`);
  }
  // Drops the Catholic-specific roles.
  for (const r of [
    'principal_sponsor',
    'candle_sponsor',
    'veil_sponsor',
    'cord_sponsor',
    'coin_sponsor',
    'bible_bearer',
    'coin_bearer',
    'reader_lector',
    'officiant',
  ] as const) {
    assert.ok(!MUSLIM_ROLE_SET.offeredRoles.includes(r), `drops ${r}`);
  }
  // Keeps the couple + Filipino entourage.
  for (const r of ['bride', 'groom', 'maid_of_honor', 'groomsman'] as const) {
    assert.ok(MUSLIM_ROLE_SET.offeredRoles.includes(r), `keeps ${r}`);
  }
  // wali/imam/wakil are one-per-event; witness is NOT (a nikah needs ≥2).
  assert.deepEqual(MUSLIM_ROLE_SET.singletonRoles, [
    'bride',
    'groom',
    'wali',
    'imam',
    'wakil',
  ]);
  assert.ok(!MUSLIM_ROLE_SET.singletonRoles.includes('witness' as never));
  // Officials are host-assigned, never self-claimed.
  for (const r of ['wali', 'imam', 'wakil', 'witness'] as const) {
    assert.ok(!MUSLIM_ROLE_SET.selfClaimableRoles.includes(r), `${r} not self-claim`);
  }
  // Nikah principals seat in tier 1.
  assert.ok(MUSLIM_ROLE_SET.tier1Roles.has('wali'));
  assert.ok(MUSLIM_ROLE_SET.tier1Roles.has('imam'));
  assert.equal(MUSLIM_ROLE_SET.tierLabels[1], 'Family & Nikah principals');
  assert.deepEqual([...MUSLIM_ROLE_SET.coupleRoles].sort(), ['bride', 'groom']);
});

// --- WEDDING_ROLE_SET stays byte-identical (Muslim work must not touch it) --
test('adding MUSLIM_ROLE_SET leaves WEDDING_ROLE_SET untouched', () => {
  // No Nikah principal ever leaks into the Catholic/civil wedding cast. The
  // count assertion that used to stand here is gone on purpose: a bare number
  // goes red for ANY change and cannot say WHICH, so it fired on a deliberate
  // owner-requested addition and said nothing about wali. The exclusions below
  // are what this test was actually protecting.
  for (const nikahOnly of ['wali', 'imam', 'witness', 'wakil']) {
    assert.ok(
      !WEDDING_ROLE_SET.offeredRoles.includes(nikahOnly as never),
      `${nikahOnly} must not be offered at a Catholic/civil wedding`,
    );
  }
  assert.deepEqual(WEDDING_ROLE_SET.singletonRoles, ['bride', 'groom']);
});

// --- SIMPLE_ROLE_SET: a single flat 'guest' role ---------------------------
test('SIMPLE_ROLE_SET offers only guest and has no tiers/singletons', () => {
  assert.deepEqual(SIMPLE_ROLE_SET.offeredRoles, ['guest']);
  assert.deepEqual(SIMPLE_ROLE_SET.selfClaimableRoles, ['guest']);
  assert.deepEqual(SIMPLE_ROLE_SET.singletonRoles, []);
  assert.equal(SIMPLE_ROLE_SET.tier1Roles.size, 0);
  assert.equal(SIMPLE_ROLE_SET.tier2Roles.size, 0);
  assert.equal(SIMPLE_ROLE_SET.tier3Roles.size, 0);
  assert.equal(SIMPLE_ROLE_SET.coupleRoles.size, 0);
  // No ROLE promotes anyone (all tier sets empty), so guests fall to tier 4 —
  // except the universal group_category==='family' → tier 3 rule in roleTier,
  // which is role-set-independent (same as wedding/generic).
  assert.equal(roleTier('guest', 'friends', SIMPLE_ROLE_SET), 4);
  assert.equal(roleTier('guest', 'family', SIMPLE_ROLE_SET), 3);
});

// --- WEDDING_ROLE_SET byte-identity anchors --------------------------------
test('WEDDING_ROLE_SET reproduces the pre-0053 wedding role data', () => {
  // The pre-0053 wedding cast was 24 offered / 18 self-claimable. The ONLY
  // sanctioned change since is the 2026-09-14 Ninong/Ninang split (owner
  // directive), which added exactly two roles to each. Asserting the DELTA
  // rather than a new magic number keeps this guard able to say WHAT changed:
  // any further addition fails here and must be justified the same way.
  const SANCTIONED_ADDITIONS = [
    'principal_sponsor_ninong',
    'principal_sponsor_ninang',
  ] as const;
  // …and on 2026-09-15 the owner RETIRED the role they split from: "we can now
  // successfully remove the Principal Sponsor role since we already alloted the
  // Ninong and Ninang to each Principal Sponsor. This will be the same rule
  // across all other weddings." Measured that day: 0 live rows still held it.
  const SANCTIONED_RETIREMENTS = ['principal_sponsor'] as const;

  // ⚖ …and on 2026-09-30 the owner added the best man's alternative: "We can
  // pick either best man or best woman and maid or matron of honor." It stands
  // where the best man stands — tier 2, beside him — so it is checked against
  // HIM below rather than against the sponsors' tier-1 rule.
  // 🤵‍♂️ …and on 2026-10-19 the bride's side gained its man's word: "we give them
  // a choice maid/matron/man of honor. so they can have male/female version like
  // bestman and best woman". He stands where the maid and the matron stand —
  // tier 2, offered right after the matron.
  const SANCTIONED_ALTERNATIVES = [['best_woman', 'best_man'], ['man_of_honor', 'matron_of_honor']] as const;

  // 👵 …and on 2026-10-17 the owner gave grandparents their own roles ("the 2
  // grandparents should not be named immediate family on the wedding march
  // list"; "Okay" to two roles the same way Parents works). Each stands beside
  // its side's parents — offered right after them, tier 1, NOT self-claimable
  // (the VIP-family rule) — so each is checked against its parent role.
  const SANCTIONED_KIN = [
    ['bride_grandparents', 'bride_parents'],
    ['groom_grandparents', 'groom_parents'],
  ] as const;

  assert.equal(
    WEDDING_ROLE_SET.offeredRoles.length,
    24 +
      SANCTIONED_ADDITIONS.length +
      SANCTIONED_ALTERNATIVES.length +
      SANCTIONED_KIN.length -
      SANCTIONED_RETIREMENTS.length,
  );
  for (const [kin, of] of SANCTIONED_KIN) {
    assert.ok(WEDDING_ROLE_SET.offeredRoles.includes(kin), `${kin} must be offered`);
    assert.equal(WEDDING_ROLE_SET.selfClaimableRoles.includes(kin), WEDDING_ROLE_SET.selfClaimableRoles.includes(of));
    assert.equal(WEDDING_ROLE_SET.tier1Roles.has(kin), WEDDING_ROLE_SET.tier1Roles.has(of));
  }
  for (const [alt, of] of SANCTIONED_ALTERNATIVES) {
    assert.ok(WEDDING_ROLE_SET.offeredRoles.includes(alt), `${alt} must be offered`);
    assert.equal(WEDDING_ROLE_SET.selfClaimableRoles.includes(alt), WEDDING_ROLE_SET.selfClaimableRoles.includes(of));
    assert.equal(WEDDING_ROLE_SET.tier2Roles.has(alt), WEDDING_ROLE_SET.tier2Roles.has(of));
    assert.equal(WEDDING_ROLE_SET.offeredRoles.indexOf(alt), WEDDING_ROLE_SET.offeredRoles.indexOf(of) + 1);
  }
  assert.equal(WEDDING_ROLE_SET.offeredRoles[0], 'guest');
  assert.ok(WEDDING_ROLE_SET.offeredRoles.includes('bride'));
  assert.ok(WEDDING_ROLE_SET.offeredRoles.includes('groom'));
  for (const added of SANCTIONED_ADDITIONS) {
    assert.ok(WEDDING_ROLE_SET.offeredRoles.includes(added), `${added} must be offered`);
    assert.ok(
      WEDDING_ROLE_SET.selfClaimableRoles.includes(added),
      `${added} must be self-claimable`,
    );
    assert.ok(WEDDING_ROLE_SET.tier1Roles.has(added), `${added} seats at tier 1`);
  }

  // 🔒 THE RETIREMENT, AND THE TWO HALVES THAT MUST NOT MOVE TOGETHER.
  //
  // Not offered, not self-claimable: nothing in the product may MINT it again.
  for (const retired of SANCTIONED_RETIREMENTS) {
    assert.ok(
      !WEDDING_ROLE_SET.offeredRoles.includes(retired),
      `${retired} is retired and must not be offered`,
    );
    assert.ok(
      !WEDDING_ROLE_SET.selfClaimableRoles.includes(retired),
      `${retired} is retired and must not be self-claimable`,
    );
    // …but STILL UNDERSTOOD. Postgres cannot drop an enum value, so a row
    // written before the ruling can still arrive. If it stops seating at
    // tier 1 it silently drops below the couple's friends — and because no
    // live row holds it today, nothing on screen would reveal that. This
    // assertion is the only thing standing between a tidy-up and that.
    assert.ok(
      WEDDING_ROLE_SET.tier1Roles.has(retired),
      `${retired} is retired, not forgotten — a legacy row still seats at tier 1`,
    );
  }

  // Self-claim: excludes couple + the 4 VIP-family roles.
  assert.equal(
    WEDDING_ROLE_SET.selfClaimableRoles.length,
    18 + SANCTIONED_ADDITIONS.length + SANCTIONED_ALTERNATIVES.length - SANCTIONED_RETIREMENTS.length,
  );
  for (const excluded of [
    'bride',
    'groom',
    'bride_parents',
    'groom_parents',
    'bride_grandparents',
    'groom_grandparents',
    'bride_immediate_family',
    'groom_immediate_family',
  ]) {
    assert.ok(!WEDDING_ROLE_SET.selfClaimableRoles.includes(excluded as never));
  }
  // Singletons + tier labels verbatim.
  assert.deepEqual(WEDDING_ROLE_SET.singletonRoles, ['bride', 'groom']);
  assert.equal(WEDDING_ROLE_SET.tierLabels[1], 'Family & principal sponsors');
  assert.equal(WEDDING_ROLE_SET.tierLabels[2], 'Entourage');
  assert.equal(WEDDING_ROLE_SET.tierLabels[3], 'Extended family');
  assert.equal(WEDDING_ROLE_SET.tierLabels[4], 'Friends & others');
  // Tier sets: spot-check membership + the empty tier3 invariant.
  assert.ok(WEDDING_ROLE_SET.tier1Roles.has('principal_sponsor'));
  assert.ok(WEDDING_ROLE_SET.tier1Roles.has('bride_parents'));
  assert.ok(WEDDING_ROLE_SET.tier2Roles.has('bridesmaid'));
  assert.equal(WEDDING_ROLE_SET.tier3Roles.size, 0);
  assert.deepEqual([...WEDDING_ROLE_SET.coupleRoles].sort(), ['bride', 'groom']);
});

test('seating ROLE_TIER_LABELS is the wedding labels (re-export unchanged)', () => {
  assert.deepEqual(ROLE_TIER_LABELS, WEDDING_ROLE_SET.tierLabels);
});

// --- roleTier with the wedding (default) set: byte-identical ---------------
test('roleTier default (wedding) tiers are unchanged', () => {
  assert.equal(roleTier('principal_sponsor', 'family'), 1);
  assert.equal(roleTier('bridesmaid', 'friends'), 2);
  assert.equal(roleTier('guest', 'family'), 3); // group_category drives tier 3
  assert.equal(roleTier('guest', 'friends'), 4);
});

// --- roleTier with the generic set -----------------------------------------
test('roleTier with the generic set tiers host/vip→1, family→3, rest→4', () => {
  const g = GENERIC_ROLE_SET;
  assert.equal(roleTier('host', 'friends', g), 1);
  assert.equal(roleTier('vip', 'friends', g), 1);
  // 'family' role lands in tier 3 via tier3Roles WITHOUT a family group_category.
  assert.equal(roleTier('family', 'friends', g), 3);
  // group_category 'family' still maps to tier 3 too.
  assert.equal(roleTier('guest', 'family', g), 3);
  assert.equal(roleTier('helper', 'friends', g), 4);
  assert.equal(roleTier('guest', 'friends', g), 4);
});

/*
  ⚖ OWNER RULING 2026-09-14 — "no need to make them 1 each. they can do as much
  as they want."

  A couple may name as many Best Men, Maids and Matrons of Honour as they like.
  Cale & Ice already carries two Maids of Honour, and that is correct.

  🔑 THIS GUARD EXISTS BECAUSE THE ABSENCE LOOKS LIKE AN OVERSIGHT. `SINGLETON_GUEST_ROLES`
  had no test of its contents at all, so adding a role to it went unnoticed — and
  the obvious "fix" on seeing two Best Men listed on one invitation is to make it
  one-per-event. It was proposed twice, to the owner, before he ruled against it.
  Without this, that ruling is indistinguishable from nobody having got round to
  it.
*/
test('⚖ the honour attendants are NOT one-per-event — owner ruling, not an oversight', () => {
  // best_woman joins them (owner 2026-09-30) — the same ruling covers her.
  for (const role of ['best_man', 'best_woman', 'maid_of_honor', 'matron_of_honor'] as const) {
    assert.ok(
      !SINGLETON_GUEST_ROLES.includes(role),
      `${role} was made one-per-event. The owner ruled on 2026-09-14 that a couple may have as many as they want ` +
        '("no need to make them 1 each"). Reverse it only with a newer ruling, and update this test when you do.',
    );
  }
});

test('the singleton list is exactly the roles that are genuinely one-per-event', () => {
  /* Asserted as a SET so a new singleton cannot be slipped in unnoticed either:
     the couple, and the three Nikah principals that the marriage contract
     itself admits only one of. `witness` is deliberately absent — a nikah needs
     at least two. */
  assert.deepEqual(
    [...SINGLETON_GUEST_ROLES].sort(),
    ['bride', 'groom', 'imam', 'wakil', 'wali'],
  );
});
