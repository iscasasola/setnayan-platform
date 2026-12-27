import { PapicStayForm } from './papic-stay-form';
import { readWhole } from '@/lib/read-whole';
// 🔒 THE READ BELOW IS SERVER-SIDE ONLY, AND IT IS ALREADY ENFORCED — this line
// is defence in depth, not the thing that creates the property.
//
// `papic_guest_spend_ceilings` is RLS-on and REVOKEd from PUBLIC, anon and
// authenticated; service_role reaches it, and service_role only exists on the
// server. `lint-server-only-boundary.mjs` already treats `lib/supabase/admin.ts`
// as a boundary — not because that file declares `server-only` (it does not),
// but because it is named in that script's EXTRA_BOUNDARY_MODULES, whose own
// comment says the entry "is what makes that a mechanism instead of a sentence".
// Measured: a 'use client' file importing this component fails the guard with or
// without the line below.
//
// ⚠ SO WHY KEEP IT. The guard's chain runs through the admin import. If this
// component ever stops importing the admin client directly — a helper, a
// refactor, a split — that edge disappears and the boundary goes with it. This
// line is local and survives that. It costs nothing and it does not depend on
// another file's allowlist staying correct.
import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import 'server-only';

import Link from 'next/link';
import { Coins } from 'lucide-react';

import { SubmitButton } from '@/app/_components/submit-button';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { eventPapicGuestAccess } from '@/lib/papic-guest';
import { readEventPoolStatus } from '@/lib/papic-event-pool';
import { logQueryError } from '@/lib/supabase/error-detect';
import {
  ALLOTMENT_RPC,
  ALLOTMENT_STORAGE,
  allotmentRoleOf,
  allotmentRowState,
  suggestedAllotment,
  splitTheRest,
  allotmentRowValue,
  summariseAllotments,
  guestMinimumVerdict,
  summariseMinimum,
  type AllotmentRole,
} from '@/lib/papic-guest-allotments';
import { setGuestAllotment, setGuestAllotments, releaseTheRest } from '../actions';
import { SettingRow } from './setting-row';
import { GuestAllotmentPicker } from './guest-allotment-picker';
import { formatCount } from '@/lib/format-number';
import { InfoTip } from '@/app/_components/info-tip';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import type { PapicCardSeat } from '@/lib/papic-home-href';
import { someoneStillAsks } from '@/lib/let-in-first';

/**
 * "HOW MANY CREDITS EACH GUEST GETS" — the couple's own numbers, one row.
 *
 * Named guests get a specific number. Everyone else splits what is left,
 * equally. Whatever does not divide evenly is spare. A button opens the rest to
 * everyone, and an automatic release does the same late in the celebration.
 *
 * ── THE ROW IS ABSENT WHEN THERE IS NOTHING TO DECIDE ───────────────────────
 * Two ways, and both are deliberate:
 *
 *   1. **No guest cameras on this event** → `eventPapicGuestActive` is false and
 *      this returns null. Dividing an allowance among guests who cannot shoot
 *      is a control that governs nothing — the empty-promise shape this project
 *      keeps getting caught by. Same rule as `GuestCamerasChoice`.
 *   2. **The ceiling storage is not there yet** → the SELECT below refuses and
 *      this returns null.
 *
 * 🔑 (2) IS THE MERGE GATE, ENFORCED BY THE CODE RATHER THAN BY A PROMISE. The
 * per-guest ceiling's columns land with the ceiling migration, which is being
 * built in parallel. Until it is applied, PostgREST refuses the whole query for
 * an unknown column and no row is drawn — so if this were to reach production
 * early, a couple would see NOTHING rather than a control that saves a number
 * the database ignores. That is the `papic_uploads_open` defect this tree has
 * already paid for once, and the honest failure is the absent row.
 *
 * ⚠ The refusal is LOGGED rather than swallowed. `GuestCamerasChoice`'s own
 * docblock records what silence cost there: `papic_guest_capture_early` carried
 * no SELECT grant, so the host's switch was never once on screen for weeks and
 * nothing anywhere said so.
 */
export async function GuestAllotmentsChoice({
  eventId,
  variant = 'card',
  eventWide = false,
  returnTo = null,
}: {
  eventId: string;
  variant?: 'card' | 'row';
  /**
   * 👥 THE EVENT-WIDE LIMIT ONLY (owner ruling 2026-10-24: "the event-wide 'Each guest, at most ___' moves INTO the Home
   * Papic card's settings; guest cards override per person"): the switch, everyone's number, the least anybody gets
   * and the release — and NOT the named list, which is each guest card's own Papic group (#6854).
   */
  eventWide?: boolean;
  /** 🖼 The Papic card's seat ('memories' since 2026-11-08) when drawn inside it — a save lands back there. */
  returnTo?: PapicCardSeat | null;
}) {
  const supabase = await createClient();
  const admin = createAdminClient();

  const { data, error } = await supabase
    .from('events')
    .select(
      `${ALLOTMENT_STORAGE.enabled}, ${ALLOTMENT_STORAGE.everyoneElse}, ${ALLOTMENT_STORAGE.releasedAt}, ${ALLOTMENT_STORAGE.floor}`,
    )
    .eq('event_id', eventId)
    .maybeSingle();

  // 🔴 THE CEILING COLUMNS ARE LIVE NOW, so a refusal here is no longer the
  // "storage not there yet" merge gate described above. It is a failed read,
  // and a failed read says so instead of making the row vanish.
  if (error) {
    logQueryError('GuestAllotmentsChoice.event', error, { eventId }, 'graceful_degrade');
    return <AllotmentsCouldNotLoad variant={variant} />;
  }
  if (!data) return null;

  // Nothing to divide if guests cannot shoot at all. THREE states: 'off' hides
  // the row, and 'unknown' (a failed check) says so rather than hiding it.
  const access = await eventPapicGuestAccess(await eventEntitlementClient(eventId), eventId);
  if (access === 'off') return null;

  const row = data as Record<string, unknown>;
  const enabled = row[ALLOTMENT_STORAGE.enabled] === true;
  const storedEveryoneElse = row[ALLOTMENT_STORAGE.everyoneElse];
  const everyoneElse =
    typeof storedEveryoneElse === 'number' ? storedEveryoneElse : null;
  const releasedAt =
    typeof row[ALLOTMENT_STORAGE.releasedAt] === 'string'
      ? (row[ALLOTMENT_STORAGE.releasedAt] as string)
      : null;
  const storedFloor = row[ALLOTMENT_STORAGE.floor];
  const floorPoints = typeof storedFloor === 'number' ? storedFloor : null;

  // The pot, the head count, and the allotments already chosen.
  //
  // 🪤 THE HEAD COUNT COMES FROM `papic_event_guest_headcount`, NOT FROM
  // `papic_event_pool_status.guest_count`. That field is set to a literal 0 on
  // every event that is NOT flat-pass — `v_guests := 0` in the ELSE branch — and
  // the free grant is armed on render, so in practice that is every celebration
  // we will ever draw this row on. Dividing by it gives a nonsense share, and
  // the couple would be shown one number while their guests were given another.
  // The database divides by this function; so do we.
  const [pool, headcountResult, guestsResult, allotmentsResult] = await Promise.all([
    readEventPoolStatus(admin, eventId).catch(() => ({ ok: false as const, status: null })),
    admin.rpc(ALLOTMENT_RPC.headcount, { p_event_id: eventId }),
    readWhole(() =>
      admin
        .from('guests')
        .select('guest_id, first_name, last_name, display_name, rsvp_status, role, extra_roles, entry_source', { count: 'exact' })
        .eq('event_id', eventId)
        .is('deleted_at', null)
        .order('first_name', { ascending: true })
        .order('id'),
    ),
    // ⛔ RLS-on and REVOKEd from anon and authenticated — unreachable from a
    // browser. This is the server-side admin client, which service_role still
    // holds, and it is the only way to show WHICH guests are named and with
    // what number. The resolver answers "what does this guest get", not "did
    // somebody choose it", so it cannot drive this list on its own.
    readWhole(() =>
      admin.from(ALLOTMENT_STORAGE.table).select('guest_id, ceiling_points', { count: 'exact' }).eq('event_id', eventId).order('guest_id'),
    ),
  ]);

  // 🔴 EVERY NUMBER BELOW IS ARITHMETIC OVER ALL FIVE READS. If any did not
  // answer, draw none of them. See `allotmentRowState`.
  const rowState = allotmentRowState({
    access,
    poolOk: pool.ok === true,
    headcountOk: !headcountResult.error,
    guestsOk: !guestsResult.error,
    allotmentsOk: !allotmentsResult.error,
  });
  if (rowState === 'hidden') return null;
  if (rowState === 'unknown') {
    if (guestsResult.error) {
      logQueryError('GuestAllotmentsChoice.guests', guestsResult.error, { eventId }, 'graceful_degrade');
    }
    if (allotmentsResult.error) {
      logQueryError('GuestAllotmentsChoice.allotments', allotmentsResult.error, { eventId }, 'graceful_degrade');
    }
    if (headcountResult.error) {
      logQueryError('GuestAllotmentsChoice.headcount', headcountResult.error, { eventId }, 'graceful_degrade');
    }
    return <AllotmentsCouldNotLoad variant={variant} />;
  }

  // Whoever still asks to join is let in before they are given a camera (`setGuestAllotment` asks the same).
  const guests = ((guestsResult.data ?? []) as Array<{
    guest_id: string;
    first_name: string | null;
    last_name: string | null;
    display_name: string | null;
    rsvp_status: string | null;
    role: string | null;
    extra_roles: string[] | null;
    entry_source: string | null;
  }>).filter((g) => !someoneStillAsks([g]));
  const allotments = new Map<string, number>(
    (
      (allotmentsResult.data ?? []) as Array<{ guest_id: string; ceiling_points: number }>
    ).map((a) => [a.guest_id, a.ceiling_points]),
  );

  /**
   * 🔑 ONLY THE NAMED GUESTS WHO ARE STILL COMING COUNT — the same predicate
   * `papic_event_guest_headcount` uses, and the one the ceiling resolver gained
   * in review (it JOINs `guests` and excludes `deleted_at IS NOT NULL` and
   * `rsvp_status = 'declined'`).
   *
   * ⚠ A CEILING ROW SURVIVES ITS GUEST BEING REMOVED OR DECLINING. Counting it
   * would subtract an absent person's credits from the pot AND shrink the
   * divisor — quietly making everybody else's share smaller than the arithmetic
   * the couple was shown. The sheet must exclude them exactly as the database
   * does, or the two disagree the moment somebody declines.
   *
   * ⚠ THE PICKER STILL LISTS THEM. A guest who has declined can still be named
   * — plans change — they simply do not count until they are coming.
   */
  const stillComing = new Set(
    guests.filter((g) => (g.rsvp_status ?? '') !== 'declined').map((g) => g.guest_id),
  );

  // 🔑 SPONSORS ARE READ OFF THE GUEST LIST — the same `role` + `extra_roles`
  // the database's `papic_share_weight` reads, so the sheet and the ceiling
  // agree on who is a sponsor. (It used to read `event_sponsors.linked_guest_id`,
  // which recognised none of the 8 sponsors in production on 2026-09-11 — see
  // `allotmentRoleOf`.) A saved allotment still always wins.
  const roleOf = new Map<string, AllotmentRole>(
    guests.map((g) => [g.guest_id, allotmentRoleOf(g.role, g.extra_roles)]),
  );

  // ⚠ `pool.status.totalPoints` is the POT. It is NOT `points_per_guest`, which
  // sizes the pot (guest_count × points_per_guest, clamped) and is a different
  // number wearing a similar phrase — see `papic-guest-allotments.ts`.
  const pot = pool.status?.totalPoints ?? 0;
  const guestCount =
    typeof headcountResult.data === 'number' && headcountResult.data > 0
      ? headcountResult.data
      : guests.length;
  const named = [...allotments.entries()]
    .filter(([guestId]) => stillComing.has(guestId))
    .map(([, points]) => points);
  // Un-named and still coming — the same three conditions the resolver's
  // extra-heads sum applies (not deleted, not declined, not named).
  const sponsors = guests
    .filter((g) => stillComing.has(g.guest_id) && !allotments.has(g.guest_id))
    .map((g) => roleOf.get(g.guest_id) ?? 'guest')
    .filter((r) => r !== 'guest');
  const inputs = { pot, guestCount, named, everyoneElse, sponsors };
  const split = splitTheRest(inputs);
  const summary = summariseAllotments(inputs);
  /*
    ⚠ THE MINIMUM IS CHECKED AGAINST THE WHOLE POT, not the remainder after the
    named guests — it applies to every guest INCLUDING them, raising a named
    number that sits below it. Checking a remainder would understate what has
    been promised.
  */
  const minimum = guestMinimumVerdict({ floorPoints, guestCount, pot });
  const minimumLine = summariseMinimum(minimum);

  const nameOf = (g: (typeof guests)[number]) =>
    g.display_name?.trim() || [g.first_name, g.last_name].filter(Boolean).join(' ').trim() || 'Guest';

  const control = (
    <div className="space-y-5">
      <p className="text-sm text-ink/70">
        {enabled
          ? 'Each guest has their own LIMIT. Name anyone you want to let take more, and everyone else shares what is left. Every credit still comes out of the one pot, first come first served — a limit caps what one guest may take; it does not hold credits back for her.'
          : 'Right now every guest draws from the same pot until it runs out, with no limit on any one of them. Turn this on to cap how much each guest may take.'}
      </p>

      {/* The switch — two explicit buttons, never a flip. */}
      <PapicStayForm door="setGuestAllotments" action={setGuestAllotments} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="event_id" value={eventId} />
        <input type="hidden" name="enabled" value={enabled ? '0' : '1'} />
        {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
        {/* ⚠ CARRY BOTH NUMBERS THROUGH EVERY FORM. `setGuestAllotments` writes
            all three fields on one UPDATE, so a form that posts only its own box
            silently clears the other — the switch would wipe the minimum. */}
        {enabled ? (
          <>
            <input type="hidden" name="everyone_else" value={everyoneElse ?? ''} />
            <input type="hidden" name="minimum_each" value={floorPoints ?? ''} />
          </>
        ) : null}
        <SubmitButton className={enabled ? 'ab ab-neutral inline-flex min-h-11 items-center justify-center' : 'ab ab-brand ab-main inline-flex min-h-11 items-center justify-center'}>
          {enabled ? 'Turn this off' : 'Turn this on'}
        </SubmitButton>
        <span className="text-[12px] uppercase tracking-[0.14em] text-ink/70">
          {enabled ? 'On' : 'Off'}
        </span>
      </PapicStayForm>

      {/* ⚖ "DON'T MAKE IT JUMP" (owner 2026-09-22). This block used to be
          `{enabled ? … : null}` — switching the limits OFF deleted every control
          below it and moved every block after it up the page. 🔑 HIDDEN IS A
          LAYOUT EVENT: the couple presses a switch to answer one question and
          the whole screen rearranges under their thumb.

          So the controls STAY and go QUIET. `inert` takes them out of the tab
          order and stops every press without a `disabled` prop threaded through
          each field, and the numbers read "No limit" / "No minimum" where the
          figures were — which is also the honest answer to what is in force.

          ⚠ NOT `hidden`, NOT `display:none`, and not a height animation. The
          point is that nothing below moves. */}
      <div
        inert={!enabled}
        aria-hidden={!enabled}
        className={`flex flex-col gap-5 transition-opacity ${enabled ? '' : 'opacity-45'}`}
      >
        <>
          {/* THE LIVE LINE — what the couple's choices actually add up to. */}
          <p
            className={`rounded-lg px-3 py-2 text-[13px] tabular-nums ${
              split.overCommitted ? 'bg-terracotta/10 text-terracotta' : 'bg-ink/5 text-ink/70'
            }`}
          >
            {summary}
          </p>

          {/* Everyone else. Blank is not zero — it means "work it out for me". */}
          <PapicStayForm door="setGuestAllotments" action={setGuestAllotments} className="space-y-2">
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="enabled" value="1" />
            {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
            <label className="block text-sm font-medium text-ink">
              Everyone you have not named
            </label>
            <input type="hidden" name="minimum_each" value={floorPoints ?? ''} />
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                name="everyone_else"
                min={1}
                step={1}
                defaultValue={enabled ? everyoneElse ?? '' : ''}
                placeholder={enabled ? String(split.perHead) : 'No limit'}
                className="w-28 rounded-lg border border-ink/15 px-3 py-1.5 text-sm"
              />
              <SubmitButton className="ab ab-neutral inline-flex min-h-11 items-center justify-center">Save</SubmitButton>
            </div>
            {/* A TYPED NUMBER IS "AT MOST" (migration 20271221350945): the
                database holds it to the equal share, exactly as `splitTheRest`
                does. Without this line the couple types 50, reads 14, and has
                no idea why their number was not the one that applied. */}
            {everyoneElse !== null && everyoneElse > split.perHead ? (
              <InfoTip labelAs="p" label="Your event holds enough for credits each right now, so that is what each guest gets." labelNode={<>Your event holds enough for {formatCount(split.perHead)} credits each right now, so that is what each guest gets.</>} labelClassName="text-xs text-terracotta" align="start">
                Add credits and it rises on its own, up to your {everyoneElse}.
              </InfoTip>
            ) : null}
            <InfoTip labelAs="p" label="Leave this empty and their limit is an equal share of what is left — credits each right now." labelNode={<>Leave this empty and their limit is an equal share of what is left —{' '} {formatCount(split.perHead)} credits each right now.</>} labelClassName="text-xs text-ink/70" align="start">
              The smallest you can set is 1. To stop one
              person taking anything, name them below and set them to 0.
              {sponsors.length > 0
              ? ' Your sponsors get more than this without being named — three times as much for a principal sponsor, twice as much for a cord, veil, coin or candle sponsor.'
              : null}
            </InfoTip>
          </PapicStayForm>

          {/* ══ THE LEAST ANYBODY GETS ═══════════════════════════════════════
              🔑 EVERY OTHER NUMBER ON THIS SHEET IS A CEILING. Until now
              nothing guaranteed any guest anything: the pot is first come,
              first served, and a limit caps what one person may take without
              holding a single credit back for anybody. A couple could cap a
              loud uncle at 40 and still have their mother arrive at 10pm to an
              empty pot.

              ⚠ AND THAT IS WHY THIS ONE IS CHECKED AND THE OTHERS ARE NOT. An
              unreachable ceiling costs nobody anything — it simply never binds.
              A minimum is a sentence spoken to every guest, so one the
              celebration cannot cover is a promise broken for all of them at
              once, discovered one at a time at the party. The shortfall is
              NAMED, because "add 4,000 credits" is something a couple can do
              and "that will not work" is not. */}
          <PapicStayForm door="setGuestAllotments" action={setGuestAllotments} className="space-y-2">
            <input type="hidden" name="event_id" value={eventId} />
            <input type="hidden" name="enabled" value="1" />
            {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
            <input type="hidden" name="everyone_else" value={everyoneElse ?? ''} />
            <label className="block text-sm font-medium text-ink">
              The least anybody gets
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                name="minimum_each"
                min={1}
                step={1}
                defaultValue={enabled ? floorPoints ?? '' : ''}
                placeholder="No minimum"
                className="w-28 rounded-lg border border-ink/15 px-3 py-1.5 text-sm"
              />
              <SubmitButton className="ab ab-neutral inline-flex min-h-11 items-center justify-center">Save</SubmitButton>
            </div>
            {minimumLine ? (
              <p
                className={`text-xs ${
                  minimum.status === 'short' ? 'text-terracotta' : 'text-ink/70'
                }`}
              >
                {minimumLine}
              </p>
            ) : null}
            <InfoTip labelAs="p" label="Every guest is promised at least this many credits" labelClassName="text-xs text-ink/70" align="start">
              including anyone you have
              named below for less, whose number rises to meet it. Leave it empty for no
              minimum.
              {everyoneElse !== null
              ? ` It cannot be more than the ${everyoneElse} you set above.`
              : ''}
            </InfoTip>
          </PapicStayForm>

          {/* NAMING GUESTS — the real new control. */}
          {eventWide ? (
            <Link
              href={`/dashboard/${eventId}/guests`}
              className="flex min-h-11 items-center justify-between gap-3 text-[14px] text-ink/70"
              data-allotment-guest-cards=""
            >
              <span>Someone gets their own number on their guest card</span>
              <span aria-hidden>›</span>
            </Link>
          ) : (
          <div className="space-y-2">
            <p className="text-sm font-medium text-ink">Give someone their own number</p>
            {/* ⚖ THE COUPLE DOES NOT ADD GUESTS HERE (owner, 2026-09-22, asked
                exactly that on this screen: *"how to add guests?"*). THIS LIST
                IS THE GUEST LIST — the same people, read from the same table —
                so a second way to add somebody would be a second place their
                name could exist. The panel says so, and carries the door.

                🔑 A DEAD END IS THE DEFECT, NOT THE ABSENCE OF A CONTROL. The
                honest answer to "how do I add a guest" is a link to where guests
                are added, not an Add button that writes a second roster. */}
            <InfoTip labelAs="p" label="These are the people on your guest list" labelClassName="text-xs text-ink/70" align="start">
              you add and remove them{' '}
              <Link
              href={`/dashboard/${eventId}/guests`}
              className="font-medium text-mulberry underline-offset-2 hover:underline"
              >
              on your guest list
              </Link>
              , and whoever is there appears here.
            </InfoTip>
            {guests.length === 0 ? (
              <p className="text-xs text-ink/70">
                Your guest list is empty. Add guests there and you can name them here.
              </p>
            ) : (
              /*
                THE ROWS MOVED INTO A CLIENT COMPONENT so the couple can SEARCH
                them (owner 2026-08-31 — "there might be over 200 guests, and we
                should not list them all"). Every row is still its own <form>
                posting this same server action, so naming a guest works exactly
                as before, JavaScript or not; the client only decides which rows
                are visible and puts already-named guests first.

                The suggested opening number is still computed HERE, from
                `split.perHead`, so the client never re-derives a figure.
              */
              <GuestAllotmentPicker
                eventId={eventId}
                action={setGuestAllotment}
                guests={guests.map((g) => {
                  const role = roleOf.get(g.guest_id) ?? 'guest';
                  return {
                    guestId: g.guest_id,
                    name: nameOf(g),
                    role,
                    saved: allotments.get(g.guest_id) ?? null,
                    suggested: suggestedAllotment(role, split.perHead),
                  };
                })}
              />
            )}
            <InfoTip labelAs="p" label="The grey number is each guest’s limit now" labelClassName="text-xs text-ink/70" align="start">
              sponsors already get a bigger one. Type
              a number to set it yourself; clear the box to go back. A limit a named guest does
              not use is not held for her: it stays in the pot and anybody may take it.
            </InfoTip>
          </div>
          )}

          {/* THE RELEASE. */}
          <PapicStayForm door="releaseTheRest" action={releaseTheRest} className="space-y-2 border-t border-ink/10 pt-4">
            <input type="hidden" name="event_id" value={eventId} />
            {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
            <p className="text-sm font-medium text-ink">Open the rest to everyone</p>
            <p className="text-xs text-ink/70">
              {releasedAt
                ? 'Already open — every limit is lifted and the whole pot is anyone’s.'
                : 'Lifts every limit so any guest can keep taking from the pot for as long as it lasts. This happens automatically late in your event too.'}
            </p>
            {releasedAt ? null : (
              <SubmitButton className="ab ab-neutral inline-flex min-h-11 items-center justify-center">Open the rest to everyone</SubmitButton>
            )}
          </PapicStayForm>
        </>
      </div>
    </div>
  );

  // 🏷 Says WHICH number it is — the couple's own limit or an equal share (`allotmentRowValue`).
  const value = allotmentRowValue({
    enabled,
    split,
    shareEach: splitTheRest({ ...inputs, everyoneElse: null }).perHead,
    everyoneElse,
  });

  if (eventWide) {
    // 📷 IN THE PAPIC CARD, INLINE (owner 2026-10-24, the approved sketch): "Credits per guest" and its switch, then
    // "Each guest, at most" and "The least anybody gets", each a box saved on its own — the same three fields of the
    // same action, every form carrying the others (`setGuestAllotments` writes all three on one UPDATE). Off, the boxes
    // stay and go quiet (they never jump). Each guest's own number is on their guest card.
    const carry = (
      <>
        <input type="hidden" name="event_id" value={eventId} />
        {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
      </>
    );
    return (
      <div className="flex flex-col gap-1 py-2" data-papic-setting="credits-per-guest">
        <div className="flex items-center gap-3">
          <span className="min-w-0 flex-1">
            <InfoTip label="Credits per guest" labelClassName="text-[15px] font-semibold text-ink" align="start">
              Off, every guest draws from the one pot until it runs out. On, each guest may take up to the number below —
              an equal share of what is left when you leave it blank. A guest&rsquo;s own number is on their guest card.
              Every credit still comes out of the one pot, first come first served.
            </InfoTip>
            <span className="block text-[12.5px] text-ink/70">{value}</span>
          </span>
          <PapicStayForm door="setGuestAllotments" action={setGuestAllotments} className="shrink-0">
            {carry}
            <input type="hidden" name="enabled" value={enabled ? '0' : '1'} />
            {enabled ? (
              <>
                <input type="hidden" name="everyone_else" value={everyoneElse ?? ''} />
                <input type="hidden" name="minimum_each" value={floorPoints ?? ''} />
              </>
            ) : null}
            <button type="submit" role="switch" aria-checked={enabled} aria-label="Credits per guest" className={SWITCH_BUTTON}>
              <SwitchTrack on={enabled} />
            </button>
          </PapicStayForm>
        </div>
        <div inert={!enabled} aria-hidden={!enabled} className={`flex flex-col transition-opacity ${enabled ? '' : 'opacity-45'}`}>
          <PapicStayForm door="setGuestAllotments" action={setGuestAllotments} className="flex items-center gap-3 py-2" data-allotment-at-most="">
            {carry}
            <input type="hidden" name="enabled" value="1" />
            <input type="hidden" name="minimum_each" value={floorPoints ?? ''} />
            <label className="min-w-0 flex-1 text-[14px] text-ink">
              Each guest, at most
              <span className="block text-[12.5px] text-ink/70">Leave it empty to share what is left equally</span>
            </label>
            <input
              type="number"
              name="everyone_else"
              min={1}
              step={1}
              defaultValue={enabled ? (everyoneElse ?? '') : ''}
              placeholder={enabled ? String(split.perHead) : '—'}
              aria-label="Each guest, at most"
              className="h-10 w-24 rounded-full border border-ink/15 bg-paper px-3 text-right text-[14px] text-ink"
            />
            <SubmitButton className="inline-flex h-10 shrink-0 items-center rounded-full border border-ink/15 px-4 text-[13px] font-medium text-ink hover:bg-ink/5 disabled:opacity-45">Save</SubmitButton>
          </PapicStayForm>
          <PapicStayForm door="setGuestAllotments" action={setGuestAllotments} className="flex items-center gap-3 py-2" data-allotment-least="">
            {carry}
            <input type="hidden" name="enabled" value="1" />
            <input type="hidden" name="everyone_else" value={everyoneElse ?? ''} />
            <label className="min-w-0 flex-1 text-[14px] text-ink">
              The least anybody gets
              <span className="block text-[12.5px] text-ink/70">Leave it empty for no minimum</span>
            </label>
            <input
              type="number"
              name="minimum_each"
              min={1}
              step={1}
              defaultValue={enabled ? (floorPoints ?? '') : ''}
              placeholder="—"
              aria-label="The least anybody gets"
              className="h-10 w-24 rounded-full border border-ink/15 bg-paper px-3 text-right text-[14px] text-ink"
            />
            <SubmitButton className="inline-flex h-10 shrink-0 items-center rounded-full border border-ink/15 px-4 text-[13px] font-medium text-ink hover:bg-ink/5 disabled:opacity-45">Save</SubmitButton>
          </PapicStayForm>
          {minimumLine ? <p className="pb-1 text-[12.5px] text-ink/70">{minimumLine}</p> : null}
        </div>
      </div>
    );
  }

  if (variant === 'row') {
    return (
      <SettingRow
        icon={<Coins aria-hidden className="h-4 w-4" strokeWidth={1.75} />}
        label={eventWide ? 'Each guest, at most' : 'Each guest'}
        value={value}
        sheetTitle="Credits for each guest"
      >
        {control}
      </SettingRow>
    );
  }

  return (
    <section className="border-t border-ink/10 space-y-3 py-5 sm:p-6">
      <div className="space-y-1">
        <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <Coins aria-hidden className="h-5 w-5 text-terracotta" strokeWidth={1.75} />
          How many credits each guest gets
        </h2>
      </div>
      {control}
    </section>
  );
}

/**
 * What the row says when it could not read what it needs. No numbers and no
 * controls: a share worked out from a failed read is a wrong number, and a
 * couple who "corrects" it saves a limit nobody chose.
 */
function AllotmentsCouldNotLoad({ variant }: { variant: 'card' | 'row' }) {
  const body = (
    <InfoTip labelAs="p" label="We couldn&rsquo;t load your guest list and credit limits just now, so we won&rsquo;t show numbers that might be wrong." labelClassName="text-sm text-ink/70" align="start">
      Nothing you set before has changed. Reload the page to try
      again.
    </InfoTip>
  );
  if (variant === 'row') {
    return (
      <SettingRow
        icon={<Coins aria-hidden className="h-4 w-4" strokeWidth={1.75} />}
        label="Each guest"
        value="Couldn’t load"
        sheetTitle="Credits for each guest"
      >
        {body}
      </SettingRow>
    );
  }
  return (
    <section className="border-t border-ink/10 space-y-3 py-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        <Coins aria-hidden className="h-5 w-5 text-terracotta" strokeWidth={1.75} />
        How many credits each guest gets
      </h2>
      {body}
    </section>
  );
}
