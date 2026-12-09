import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { stripComments } from '@/lib/strip-comments';

/**
 * EVERY PER-EVENT SUPPLIER WRITE ASKS THE FEE, ONE FUNCTION AT A TIME.
 *
 * `the-fee-unlocks-the-event.test.ts` proves a gated MODULE calls the gate somewhere. That let a module with one gated
 * action carry ten ungated ones (a code map on 9 Dec 2026 found the Song Desk, the band's sets, the cocktail booths,
 * the editorial media, the script, the schedule, the album share, the Papic import and the timeline file all open to a
 * shop whose fee was unsettled, every page in front of them locked). A hidden button is not a gate: a server action is
 * a public endpoint.
 *
 * So this reads each listed module and names EVERY export in it: either it is in `GATED` (and its own body, or the one
 * helper it names, acts on `eventFeeBlocksAction`), or it is in `OPEN` with the reason it stays open. A new export in a
 * listed module that is in neither list fails here, so it gets decided, not forgotten.
 *
 * Comments are stripped with the repo's `stripComments`, so prose about the gate never stands in for a call.
 */

const WEB = path.resolve(__dirname, '../..');

function read(rel: string): string {
  const full = path.join(WEB, rel);
  assert.ok(statSync(full).isFile(), `${rel} is not a file — the guard would prove nothing`);
  const src = readFileSync(full, 'utf8');
  assert.ok(src.length > 200, `${rel} is empty or a stub — the guard would pass on nothing`);
  return stripComments(src);
}

/** The body of a top-level function: from its declaration to the first closing brace at column 0. */
function bodyOf(src: string, rel: string, fn: string): string {
  const m = new RegExp(`(?:^|\\n)(?:export )?async function ${fn}\\b`).exec(src);
  assert.ok(m, `${rel} has no function ${fn} — moved or renamed? Update this list.`);
  const end = src.indexOf('\n}', m.index + 1);
  assert.ok(end > m.index, `${rel}: could not find the end of ${fn}`);
  return src.slice(m.index, end);
}

/** The three calls that ARE the gate. `callerEventFeeBlocksAction` and `crewFeeBlocksAction` end in the first. */
const GATE_CALL = /\b(?:eventFeeBlocksAction|callerEventFeeBlocksAction|crewFeeBlocksAction)\(/;

/** The gate's answer is taken AND acted on — a call whose result is dropped is the sabotage that beat guards here. */
function actsOnTheGate(body: string): boolean {
  const assign = /const feeBlocked =([^;]*);/.exec(body);
  if (!assign || !GATE_CALL.test(assign[1] ?? '')) return false;
  return /if \(feeBlocked\)/.test(body.slice(assign.index));
}

type Gated = { fn: string; via?: string };

/**
 * Per module: what must refuse a locked event, and what stays open on purpose (with why).
 * `via` names the one helper the action delegates the gate to; that helper's body is checked instead.
 */
const MODULES: { rel: string; gated: Gated[]; open: Record<string, string> }[] = [
  {
    rel: 'app/vendor-dashboard/on-the-day/actions.ts',
    gated: [
      // 🎵 The Song Desk (the paywall): every read and write goes through its one gate.
      { fn: 'fetchActSongRequests', via: 'requireSongDeskAct' },
      { fn: 'decideActSongRequest', via: 'requireSongDeskAct' },
      { fn: 'setSongRequestsOpen', via: 'requireSongDeskAct' },
      { fn: 'saveDayOfModules' },
      { fn: 'getDayRequestsView', via: 'requireBookedVendor' },
      { fn: 'submitVendorStatusPreset', via: 'requireBookedVendor' },
      { fn: 'submitDayRequest', via: 'requireBookedVendor' },
      // The hosts' own lane runs first and is never the supplier's gate; the shop's path is `requireBookedVendor`.
      { fn: 'setDayRequestStatus', via: 'requireBookedVendor' },
      { fn: 'setEventAccessGrant' },
      // 🎶 The band's sets for this event.
      { fn: 'createVendorEventSet' },
      { fn: 'updateVendorEventSet' },
      { fn: 'deleteVendorEventSet' },
      { fn: 'addSongToVendorEventSet' },
      { fn: 'hubToolEntry' },
    ],
    open: {},
  },
  {
    rel: 'app/vendor-dashboard/on-the-day/shot-list-actions.ts',
    gated: ['loadShotList', 'replaceShotList', 'addShot', 'setShotCaptured', 'removeShot'].map((fn) => ({
      fn,
      via: 'requireShotListVendor',
    })),
    open: {},
  },
  {
    rel: 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/actions.ts',
    gated: [
      { fn: 'floorAdvanceBlock', via: 'requireCoordinator' },
      // Both doors: the coordinator's own shop, and the crew phone through the shop behind its pass.
      { fn: 'floorChangeSchedule' },
      { fn: 'floorSeatByQr' },
    ],
    open: {},
  },
  {
    rel: 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/access-actions.ts',
    gated: [{ fn: 'askHostForAccess' }],
    open: {},
  },
  {
    rel: 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/stage-notes-actions.ts',
    gated: [{ fn: 'sendStageNote' }],
    open: { markStageNoteSeen: 'a read receipt on a note already sent to this shop; writes nothing about the event' },
  },
  {
    rel: 'app/vendor-dashboard/on-the-day/live/[eventId]/papic/portfolio-pack-actions.ts',
    gated: [],
    open: {
      buyVendorPapicPortfolioPack:
        'a SHOP purchase with no event on its order (owner option A, 2026-10-23); the event’s Papic page is gated',
    },
  },
  {
    rel: 'app/vendor-dashboard/clients/[eventId]/cocktail/actions.ts',
    gated: [
      'upsertCocktailBooth',
      'moveCocktailBooth',
      'deleteCocktailBooth',
      'upsertSign',
      'moveSign',
      'deleteSign',
      'setBoothPoster',
      'setBoothStudioContent',
    ].map((fn) => ({ fn })),
    open: {},
  },
  {
    rel: 'app/vendor-dashboard/clients/[eventId]/editorial-media/actions.ts',
    gated: [{ fn: 'submitVendorEditorialMedia' }, { fn: 'deleteVendorEditorialMedia' }],
    open: {},
  },
  {
    rel: 'app/vendor-dashboard/clients/[eventId]/script-actions.ts',
    gated: [{ fn: 'saveBlockScript' }],
    open: {},
  },
  {
    rel: 'app/vendor-dashboard/clients/[eventId]/production-sheet/actions.ts',
    gated: [],
    open: {
      addPortionRule: 'portion rules belong to the SHOP, reused on every event; no event row is written',
      deletePortionRule: 'portion rules belong to the SHOP, reused on every event; no event row is written',
    },
  },
  {
    rel: 'app/vendor-dashboard/clients/[eventId]/mood-board/suggestion-actions.ts',
    gated: [],
    open: {
      suggestInspirationPhoto: 'gated in SQL: vendor_begin_inspiration_suggestion asks vendor_event_fee_gate_stage',
      withdrawInspirationSuggestion: 'taking back your own suggestion',
      listShopPhotosForSuggestion: 'reads the shop’s own photos, not the event',
    },
  },
  {
    rel: 'app/vendor-dashboard/clients/[eventId]/finalization-actions.ts',
    gated: [],
    open: {
      vendorAgreeToPart: 'answers the couple’s ask by finalization id; the gate is the RPC’s (SQL follow-up)',
      vendorDeclinePart: 'answers the couple’s ask by finalization id; the gate is the RPC’s (SQL follow-up)',
      vendorAnswerPartReopen: 'answers the couple’s ask by finalization id; the gate is the RPC’s (SQL follow-up)',
    },
  },
  {
    rel: 'app/vendor-dashboard/clients/[eventId]/report-actions.ts',
    gated: [],
    open: { submitSupplierReport: 'a report to Setnayan admin — help is never locked' },
  },
  {
    rel: 'app/vendor-dashboard/clients/[eventId]/booth-event-actions.ts',
    gated: [],
    open: { buyBoothBrandingForEvent: 'a purchase from Setnayan, gated on booked + plan + verified by its own rules' },
  },
  {
    rel: 'app/vendor-dashboard/clients/[eventId]/actions.ts',
    gated: [
      // Item 1 · actual updates of the event: the Schedule tab's one writer (the chat time-ask card included).
      { fn: 'suggestScheduleChange' },
      // Item 3 · Papic for that event.
      { fn: 'createVendorChallengeAction' },
    ],
    open: {
      // 🔒 ALWAYS OPEN (lib/event-access-stage.ts ALWAYS_OPEN_SURFACES): this booking's own money and its handshake.
      vendorAcknowledgeDeposit: 'this booking’s money — always open',
      vendorRejectDeposit: 'this booking’s money — always open',
      vendorRaiseChangeOrder: 'this booking’s money — always open',
      vendorRespondChangeOrder: 'this booking’s money — always open',
      vendorWithdrawChangeOrder: 'this booking’s money — always open',
      vendorAgreeToLock: 'the lock is where the fee is MADE — gating it would lock the door to its own key',
      vendorDeclineLock: 'the booking handshake — always open',
      vendorAnswerDateChange: 'the booking handshake — always open',
      vendorAgreeToDeletion: 'the booking handshake — always open',
      vendorDeclineDeletion: 'the booking handshake — always open',
      vendorAskForPayment: 'this booking’s money — always open',
      vendorWithdrawPaymentAsk: 'this booking’s money — always open',
      vendorWaitlistTheAsk: 'the booking handshake — always open',
      resolveOwnBookingId: 'a lookup, writes nothing',
      // What the couple is OWED: locking it would punish the couple for their supplier's bill.
      vendorPostHandover: 'delivers the couple’s files — the couple is never blocked by a supplier’s unpaid fee',
      vendorMarkServiceComplete: 'marks the couple’s service delivered — the couple is never blocked',
      // The shop's own notebook about its client.
      createClientNote: 'the shop’s private notes; no event row is written',
      toggleClientNoteDone: 'the shop’s private notes; no event row is written',
      deleteClientNote: 'the shop’s private notes; no event row is written',
    },
  },
];

/** Route handlers and dispatchers whose gate is one block, not one function per write. */
const ROUTES: { rel: string; fn: string }[] = [
  { rel: 'app/vendor-dashboard/clients/[eventId]/calendar.ics/route.ts', fn: 'GET' },
  { rel: 'app/api/vendor/papic-portfolio-import/route.ts', fn: 'POST' },
  { rel: 'app/_actions/event-files-actions.ts', fn: 'eventFilesAction' },
];

test('every listed supplier write refuses a locked event, and every export is decided', () => {
  let checked = 0;
  for (const { rel, gated, open } of MODULES) {
    const src = read(rel);
    const exported = [...src.matchAll(/(?:^|\n)export async function (\w+)/g)].map((m) => m[1] ?? '');
    const decided = new Set([...gated.map((g) => g.fn), ...Object.keys(open)]);
    const undecided = exported.filter((fn) => !decided.has(fn));
    assert.deepEqual(
      undecided,
      [],
      `${rel} exports ${undecided.join(', ')} with no decision. A server action is a public endpoint: put it in ` +
        `GATED (and gate it) or in OPEN with the reason it stays open.`,
    );
    for (const { fn, via } of gated) {
      const body = bodyOf(src, rel, fn);
      if (via) {
        assert.ok(new RegExp(`\\b${via}\\(`).test(body), `${rel} · ${fn} no longer calls ${via} — its fee gate is gone.`);
        assert.ok(
          actsOnTheGate(bodyOf(src, rel, via)),
          `${rel} · ${via} (the gate for ${fn}) no longer takes and acts on the booking fee's answer.`,
        );
      } else {
        assert.ok(
          actsOnTheGate(body),
          `${rel} · ${fn} writes event data and no longer refuses a locked event. Call ` +
            `eventFeeBlocksAction / callerEventFeeBlocksAction and return its words when it answers.`,
        );
      }
      checked += 1;
    }
  }
  const expected = MODULES.reduce((n, m) => n + m.gated.length, 0);
  assert.equal(checked, expected, `expected ${expected} gated writes, checked ${checked}`);
  assert.ok(checked >= 37,`the list shrank to ${checked} gated writes — was a module dropped?`);
});

test('the route handlers and the files dispatcher ask the fee before they act', () => {
  for (const { rel, fn } of ROUTES) {
    const body = bodyOf(read(rel), rel, fn);
    assert.ok(actsOnTheGate(body), `${rel} · ${fn} no longer refuses a locked event.`);
  }
  // The files dispatcher gates what ADDS to the event, and only that: each adding op is named in its condition.
  const files = bodyOf(read('app/_actions/event-files-actions.ts'), 'event-files-actions.ts', 'eventFilesAction');
  const cond = /const addsToTheEvent =([^;]*);/.exec(files);
  assert.ok(cond, 'event-files-actions.ts lost the addsToTheEvent condition');
  for (const op of ['file', 'map', 'filechat', 'tag', 'wrapup']) {
    assert.ok((cond[1] ?? '').includes(`op === '${op}'`), `the '${op}' op no longer waits for the fee`);
  }
  assert.match(cond[1] ?? '', /op === 'albumshare' && [^|]*=== 'on'/, 'sharing the album ON no longer waits for the fee');
  assert.match(files, /if \(addsToTheEvent\) \{\s*const feeBlocked/, 'addsToTheEvent is computed and never used');
});

test('the two gate wrappers end in the one gate, and fail open the way it does', () => {
  const lib = read('lib/vendor-event-fee-access.server.ts');
  const caller = bodyOf(lib, 'lib/vendor-event-fee-access.server.ts', 'callerEventFeeBlocksAction');
  assert.match(caller, /return eventFeeBlocksAction\(profile\.vendor_profile_id, eventId\);/);
  // Booked first, then the fee — the order every per-event action uses. Not booked is not this gate's answer.
  assert.match(caller, /if \(!bookings\.some\(\(b\) => b\.eventId === eventId\)\) return null;/);

  const floor = 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/floor-command/actions.ts';
  const crew = bodyOf(read(floor), floor, 'crewFeeBlocksAction');
  assert.match(crew, /eventFeeBlocksAction\(pass\.vendor_profile_id, eventId\)/, 'the crew gate is not the shop’s fee');
  assert.match(crew, /if \(error\) \{[\s\S]*?return null;/, 'an unread crew pass must fail open, never lock');
});
