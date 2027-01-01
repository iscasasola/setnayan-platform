/**
 * Vendor day-of console frame — the structure tests.
 *
 * `buildDayOfFrame()` is the whole decision surface behind the restyled live
 * console: the page is `model.specialization ? <section/> : null` plus markup.
 * So this suite carries the claims the PR is accountable for.
 *
 *   1. THE GENERIC KIT IS UNTOUCHABLE. Free-during-launch is active and every
 *      production vendor is on a free tier, so a frame that removed even one
 *      existing tool would be a regression. `genericModuleIds` must come back
 *      IDENTICAL — same ids, same order — on every access path, including the
 *      below-floor one. This is asserted against every `VendorSpecializationReason`
 *      below, which is the mechanical guarantee that the gate governs the new
 *      specialization section and nothing else.
 *   2. THE SLOT TRACKS THE ENTITLEMENT. A held set gets a section; a locked set
 *      gets no section and a quiet upsell; an unmapped category gets neither.
 *   3. NO BROKEN SECTION, EVER. A held-but-unbuilt set renders `coming_soon`
 *      rather than an error or a dead tab, and every nav href points at a
 *      section this same model renders.
 *
 * The access values are built by the REAL gate (`resolveVendorSpecializationAccess`)
 * from real taxonomy tiles and real tier strings, not by hand-written literals —
 * so these tests break if the gate's meaning changes underneath the frame.
 *
 * Gate-neutralisation check (2026-07-27): forcing `access.unlockedSet` to null
 * at the top of `buildDayOfFrame` fails the four "held set gets its section"
 * tests while every "generic kit intact" test still passes — the proof that the
 * slot is driven by the entitlement and that the generic kit is not.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildDayOfFrame, SPECIALIZATION_UPGRADE_HREF } from './vendor-dayof-frame';
import {
  resolveVendorSpecializationAccess,
  type VendorSpecializationAccess,
  type VendorSpecializationReason,
  type VendorSpecializationSet,
} from './vendor-specialization-gate';
import type { DayOfModuleId } from './vendor-dayof-modules';
import { bookedForOf, type BookedFor } from './vendor-event-roles';

/** A realistic enabled-module list, in the console's own order. The exact
 *  contents do not matter — the point is that it comes back unchanged. */
const GENERIC: readonly DayOfModuleId[] = [
  'run_of_show',
  'pax_headcount',
  'delivery_handover',
  'review_qr',
  'live_reviews',
  'issues_log',
];

/**
 * 🧰 THE PAYWALL FIXTURE. Since 2026-11-09 (owner, Build 4 — the free tier of Specialized tools) every
 * specialization set is free, so production has no paid set left for the frame's LOCKED / upsell branches to
 * draw. Those branches still exist for the next paid set, so these tests keep exercising them against the
 * pre-ruling free set (the floor-command desk only). `the free tier: every set is free in production` below
 * pins what production actually does.
 */
const PAYWALL_FIXTURE_FREE_SETS: ReadonlySet<VendorSpecializationSet> = new Set<VendorSpecializationSet>(['floor_command']);

/** Build access the way production does: real tiles through the real gate. */
function accessFor(
  services: readonly string[],
  tier: string | null,
  expiry: string | null = null,
  verified: boolean | null = true,
  booked?: BookedFor,
): VendorSpecializationAccess {
  return resolveVendorSpecializationAccess({
    subscription: tier === null ? null : { tier_state: tier, tier_expires_at: expiry },
    services,
    freeSets: PAYWALL_FIXTURE_FREE_SETS,
    verified,
    booked,
  });
}

function frame(
  access: VendorSpecializationAccess,
  registeredSets?: ReadonlySet<VendorSpecializationSet>,
) {
  return buildDayOfFrame({ access, genericModuleIds: GENERIC, registeredSets });
}

/** One access value per reason, so the invariant below is exhaustive. */
const ONE_PER_REASON: Record<VendorSpecializationReason, VendorSpecializationAccess> = {
  unlocked: accessFor(['live_band'], 'solo'),
  free_set: accessFor(['coordinator'], 'free'),
  not_verified: accessFor(['coordinator'], 'free', null, false),
  below_tier_floor: accessFor(['live_band'], 'free'),
  subscription_lapsed: accessFor(['live_band'], 'pro', '2020-01-01T00:00:00Z'),
  no_specialization_for_category: accessFor(['florist'], 'pro'),
  booking_unread: accessFor(['live_band'], 'pro', null, true, 'unread'),
  booking_names_no_service: accessFor(['band_dj', 'host_emcee'], 'pro', null, true, bookedForOf({ categories: ['misc'] })),
};

// ─── 1. The generic kit is untouchable ──────────────────────────────────────

test('THE INVARIANT — the generic kit comes back verbatim for EVERY reason', () => {
  for (const [reason, access] of Object.entries(ONE_PER_REASON)) {
    assert.equal(access.reason, reason, `fixture for ${reason} drifted`);
    const model = frame(access);
    assert.deepEqual(
      model.genericModuleIds,
      GENERIC,
      `${reason} altered the generic kit — the gate must govern the specialization section ONLY`,
    );
  }
});

test('the generic kit is the SAME REFERENCE, not a filtered copy', () => {
  // Stronger than deepEqual: proves no filter/map ran over it at all, so a
  // future "just one small exclusion" cannot slip in unnoticed.
  for (const access of Object.values(ONE_PER_REASON)) {
    assert.equal(frame(access).genericModuleIds, GENERIC);
  }
});

test('a below-floor vendor keeps every tool a free vendor has today', () => {
  const model = frame(accessFor(['live_band'], 'free'));
  assert.deepEqual(model.genericModuleIds, GENERIC);
  assert.equal(model.genericModuleIds.length, GENERIC.length);
  // ...and gets no specialization section.
  assert.equal(model.specialization?.state, 'locked');
});

test('an empty generic kit stays empty rather than being invented into', () => {
  const model = buildDayOfFrame({
    access: accessFor(['live_band'], 'solo'),
    genericModuleIds: [],
  });
  assert.deepEqual(model.genericModuleIds, []);
});

// ─── 2. The slot tracks the entitlement ─────────────────────────────────────

test('UNLOCKED + REGISTERED → the section renders ready, no upsell', () => {
  const model = frame(accessFor(['live_band'], 'solo'), new Set(['song_desk']));
  assert.equal(model.specialization?.set, 'song_desk');
  assert.equal(model.specialization?.state, 'ready');
  assert.equal(model.upsell, null);
});

test('every set unlocks its own section for a subscribed vendor', () => {
  const cases: [string, VendorSpecializationSet][] = [
    ['live_band', 'song_desk'],
    ['choir', 'song_desk'],
    ['host_mc', 'stage_script'],
    ['coordinator', 'floor_command'],
  ];
  for (const [tile, expected] of cases) {
    const model = frame(accessFor([tile], 'solo'), new Set([expected]));
    assert.equal(model.specialization?.set, expected, `${tile} → ${expected}`);
    assert.equal(model.specialization?.state, 'ready');
  }
});

test('BELOW FLOOR → no section state other than locked, and a quiet upsell', () => {
  const model = frame(accessFor(['host_mc'], 'free'), new Set(['stage_script']));
  assert.equal(model.specialization?.state, 'locked');
  assert.equal(model.upsell?.set, 'stage_script');
  assert.equal(model.upsell?.lapsed, false);
  assert.equal(model.upsell?.href, SPECIALIZATION_UPGRADE_HREF);
});

test('being REGISTERED does not unlock — only the entitlement does', () => {
  // The registry is a presentation input. A free vendor with every surface
  // built still gets `locked`.
  // (A host/MC, not a coordinator: the coordinator's floor desk is free since 2026-11-05.)
  const model = frame(
    accessFor(['host_mc'], 'free'),
    new Set(['floor_command', 'song_desk', 'stage_script']),
  );
  assert.equal(model.specialization?.state, 'locked');
  assert.notEqual(model.specialization?.state, 'ready');
});

test('🆓 a FREE coordinator gets the floor desk ready, with no upsell (owner 2026-11-05, "keep it free")', () => {
  const model = frame(accessFor(['coordinator'], 'free'), new Set(['floor_command']));
  assert.equal(model.specialization?.set, 'floor_command');
  assert.equal(model.specialization?.state, 'ready');
  assert.equal(model.upsell, null);
});

test('🆓 an UNVERIFIED free coordinator → locked, and the door is Verify, never the plans (owner 23 Nov)', () => {
  const model = frame(accessFor(['coordinator'], 'free', null, false), new Set(['floor_command']));
  assert.equal(model.specialization?.state, 'locked');
  assert.equal(model.upsell?.needsVerified, true);
  assert.equal(model.upsell?.lapsed, false);
  assert.equal(model.upsell?.href, '/vendor-dashboard/profile#docs'); // straight to Your documents, never via the /verify stub
});

test('LAPSED mid-event → locked + a renew-flavoured upsell, kit intact', () => {
  const model = frame(accessFor(['host_mc'], 'pro', '2020-01-01T00:00:00Z'));
  assert.equal(model.specialization?.state, 'locked');
  assert.equal(model.upsell?.lapsed, true);
  assert.deepEqual(model.genericModuleIds, GENERIC);
});

test('the upsell quotes the floor from the gate constant, not a literal', () => {
  const model = frame(accessFor(['live_band'], 'free'));
  assert.equal(model.upsell?.minTierLabel, 'Plus');
});

test('the upsell wording comes from the gate registry — one source of truth', () => {
  const model = frame(accessFor(['host_mc'], 'free'));
  assert.equal(model.upsell?.label, 'Script & cues');
  assert.equal(model.upsell?.label, model.specialization?.label);
  assert.equal(model.upsell?.blurb, model.specialization?.blurb);
});

// ─── 3. Unknown category, and no broken section ever ────────────────────────

test('UNKNOWN / UNMAPPED CATEGORY → generic only: no section, no upsell, no nav', () => {
  for (const services of [['florist'], ['caterer', 'photographer'], [], ['not_a_real_tile']]) {
    const model = frame(accessFor(services, 'pro'));
    assert.equal(model.specialization, null, JSON.stringify(services));
    assert.equal(model.upsell, null);
    assert.deepEqual(model.nav, []);
    assert.deepEqual(model.genericModuleIds, GENERIC);
  }
});

test('HELD BUT UNBUILT → coming_soon, named, never an error or a dead section', () => {
  const model = frame(accessFor(['host_mc'], 'pro')); // registry empty
  assert.equal(model.specialization?.state, 'coming_soon');
  assert.equal(model.specialization?.label, 'Script & cues');
  assert.ok(model.specialization!.blurb.length > 0, 'placeholder must name what is coming');
  assert.equal(model.upsell, null, 'they already hold it — nothing to sell');
});

test('a registry holding OTHER sets leaves this one coming_soon', () => {
  const model = frame(accessFor(['host_mc'], 'pro'), new Set(['song_desk', 'floor_command']));
  assert.equal(model.specialization?.state, 'coming_soon');
});

test('NO DEAD LINKS — every nav href targets a section this model renders', () => {
  for (const access of Object.values(ONE_PER_REASON)) {
    const model = frame(access);
    const ids = new Set([model.genericDomId]);
    if (model.specialization) ids.add(model.specialization.domId);
    for (const item of model.nav) {
      assert.equal(item.href, `#${item.id}`, 'nav href must be its own anchor');
      assert.ok(ids.has(item.id), `nav points at a section that does not render: ${item.id}`);
    }
  }
});

test('the nav is empty with one section and two-up with two — never one-item chrome', () => {
  assert.deepEqual(frame(accessFor(['florist'], 'pro')).nav, []);
  assert.equal(frame(accessFor(['live_band'], 'solo')).nav.length, 2);
  // Locked vendors still get the nav: the section exists, it just carries the
  // upsell instead of the desk.
  assert.equal(frame(accessFor(['live_band'], 'free')).nav.length, 2);
});

test('section DOM ids are stable and distinct', () => {
  const model = frame(accessFor(['live_band'], 'solo'));
  assert.equal(model.genericDomId, 'day-of-generic');
  assert.equal(model.specialization?.domId, 'day-of-specialization');
  assert.notEqual(model.genericDomId, model.specialization?.domId);
});

test('never throws, and always yields a generic section, on any input', () => {
  const wild = [
    accessFor([], null),
    accessFor(['live_band'], 'not-a-tier'),
    accessFor(['live_band'], 'solo', 'not-a-date'),
    accessFor(['coordinator', 'live_band', 'host_mc'], 'enterprise'),
  ];
  for (const access of wild) {
    const model = frame(access);
    assert.ok(model.genericDomId);
    assert.deepEqual(model.genericModuleIds, GENERIC);
  }
});

// ═══════════════════════════════════════════════════════════════════════════
// THE ROLE PICKER — one person, one desk, chosen (owner concept 2026-08-01)
// ═══════════════════════════════════════════════════════════════════════════
//
// A supplier can be two trades at one wedding. Which one they are RUNNING is a
// fact about the person on the floor tonight, not about the company — so the
// frame lets them say, and validates what they say against the entitlement.

const ALL_REGISTERED = new Set<VendorSpecializationSet>([
  'floor_command',
  'song_desk',
  'stage_script',
]);

const pick = (
  access: VendorSpecializationAccess,
  activeSet?: string | null,
) => buildDayOfFrame({ access, genericModuleIds: GENERIC, registeredSets: ALL_REGISTERED, activeSet });

test('one held set offers NO picker — a one-item chooser is chrome with no job', () => {
  assert.deepEqual(pick(accessFor(['host_mc'], 'solo')).roleChoices, []);
});

test('two held sets offer both, with the priority winner active by default', () => {
  const m = pick(accessFor(['live_band', 'host_mc'], 'solo'));
  assert.deepEqual(
    m.roleChoices.map((c) => [c.set, c.active]),
    [['song_desk', true], ['stage_script', false]],
  );
  assert.equal(m.specialization?.set, 'song_desk', 'default is unchanged');
});

test('choosing the second trade mounts it — the case that was unreachable', () => {
  const m = pick(accessFor(['live_band', 'host_mc'], 'solo'), 'stage_script');
  assert.equal(m.specialization?.set, 'stage_script');
  assert.equal(m.specialization?.state, 'ready');
  assert.deepEqual(
    m.roleChoices.map((c) => [c.set, c.active]),
    [['song_desk', false], ['stage_script', true]],
  );
});

test('🔴 a set the vendor does NOT hold is IGNORED — the URL selects, it never grants', () => {
  // A band only. Asking for the script desk by hand must not mount it.
  const m = pick(accessFor(['live_band'], 'solo'), 'stage_script');
  assert.equal(m.specialization?.set, 'song_desk', 'falls back to what they hold');
  assert.deepEqual(m.roleChoices, []);
});

test('🔴 a LOCKED vendor cannot select their way in', () => {
  for (const tier of [null, 'free']) {
    const m = pick(accessFor(['live_band', 'host_mc'], tier), 'stage_script');
    assert.equal(m.specialization?.state, 'locked', `${tier} must stay locked`);
    assert.deepEqual(m.roleChoices, [], 'nothing held means nothing to choose between');
    assert.ok(m.upsell, 'they get the upsell instead');
  }
});

test('a lapsed subscription falls back rather than erroring — a stale bookmark still renders', () => {
  const m = pick(accessFor(['live_band', 'host_mc'], 'pro', '2020-01-01T00:00:00Z'), 'stage_script');
  assert.equal(m.specialization?.state, 'locked');
  assert.ok(m.upsell?.lapsed, 'and it says renew, not subscribe');
});

test('garbage in the role param is ignored, never thrown on', () => {
  for (const junk of ['', '   ', 'not_a_set', '../admin', null, undefined]) {
    assert.doesNotThrow(() => pick(accessFor(['live_band', 'host_mc'], 'solo'), junk));
    const m = pick(accessFor(['live_band', 'host_mc'], 'solo'), junk);
    assert.equal(m.specialization?.set, 'song_desk', `${JSON.stringify(junk)} → default`);
  }
});

test('the section heading follows the CHOSEN desk, so the label can never lie', () => {
  const m = pick(accessFor(['live_band', 'host_mc'], 'solo'), 'stage_script');
  assert.equal(m.specialization?.label, 'Script & cues');
  assert.equal(m.nav.at(-1)?.label, 'Script & cues', 'the jump-nav follows too');
});

test('the generic kit is still untouched by every picker path', () => {
  for (const active of [undefined, 'stage_script', 'not_a_set']) {
    assert.deepEqual(
      pick(accessFor(['live_band', 'host_mc'], 'solo'), active).genericModuleIds,
      GENERIC,
    );
  }
});

// ─── 🧰 The free tier (owner 2026-11-09) ────────────────────────────────────

test('the free tier: every set is free in production — a Free band and a Free host get their desk', () => {
  // Owner, Build 4: Song Desk and Emcee script (Script & cues) are in the free tier with Floor Command —
  // every supplier, no purchase. The production default is passed nothing, exactly as the console does.
  for (const services of [['live_band'], ['host_mc'], ['coordinator']]) {
    const access = resolveVendorSpecializationAccess({
      subscription: { tier_state: 'free', tier_expires_at: null },
      services,
      verified: true,
    });
    assert.equal(access.reason, 'free_set', services.join());
    assert.equal(frame(access, new Set(access.unlockedSets)).specialization?.state, 'ready', services.join());
  }
});
