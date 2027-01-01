import { SelectArrow } from '@/app/_components/select-arrow';
import { PartClosed } from '@/app/dashboard/[eventId]/_components/part-closed';
import { toolIsClosed } from '@/lib/part-closed.server';
import { eventRowOnce } from '@/lib/event-row-once';
import Link from 'next/link';
import {
  fetchGuestsByEvent,
  fetchSingletonRoleHolders,
  GROUP_CATEGORY_LABELS,
  SINGLETON_GUEST_ROLES,
  MEAL_LABELS,
  guestRolePickLabel,
  RSVP_LABELS,
  SIDE_LABELS,
  type GuestGroupCategory,
  type GuestRole,
  type GuestSide,
  type MealPreference,
  type RsvpStatus,
  PLUS_ONE_CHOICES,
  defaultInvitedToForRole,
  singletonRoleDuplicateMessage,
} from '@/lib/guests';
import { createClient } from '@/lib/supabase/server';
import { loadRoleNames } from '@/lib/role-names.server';
import { RoleNamesProvider } from '../_components/role-names-context';
import { resolveRoleSetForEvent } from '@/lib/event-type-profile';
import { guestGroupsFor } from '@/lib/role-sets';
import { eventHasSides } from '@/lib/guest-side-question';
import { isChineseWedding } from '@/lib/chinese-wedding';
import { isHostOfEvent } from '@/lib/guest-private-note.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { SubmitButton } from '@/app/_components/submit-button';
import { InvitedToChips } from '../_components/invited-to-chips';
import { GuestNameFields, type NamePoolGuest } from '../_components/guest-name-fields';
import { NewGuestGroupField, NewGuestRolesField } from '../_components/new-guest-group-role';
import type { OwnGroup } from '../_components/guest-group-picker';
import { pickItems } from '@/lib/role-alternatives';
import { createGuest } from './actions';
import { newGuestErrorWords } from './error-words';
import { StayForm } from '@/app/_components/stay-form';
import { HOST_NOTE_MAX } from '@/lib/guest-host-note';

export const metadata = { title: 'Add guest' };

const SIDE_OPTIONS: GuestSide[] = ['bride', 'groom', 'both'];
const RSVP_OPTIONS: RsvpStatus[] = ['pending', 'attending', 'declined', 'maybe'];
const MEAL_OPTIONS: MealPreference[] = ['no_preference', 'beef', 'chicken', 'fish', 'vegetarian', 'vegan', 'kids'];
// Iteration 0053 P2: the offered role list is per event type — see
// roleSet.offeredRoles below (wedding resolves to today's 24-role list).

type Props = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ error?: string }>;
};

export default async function NewGuestPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  if (await toolIsClosed(eventId, 'guest_list')) return <PartClosed part="guest_list" />;
  const search = await searchParams;
  const errorMessage = search.error ? newGuestErrorWords(search.error) : null;

  // Hide bride/groom from the dropdown when already assigned in the event;
  // the DB partial unique indexes (migration 20260531010000) make a second
  // pick fail anyway, so don't offer the option in the first place.
  const supabase = await createClient();
  const singletonHolders = await fetchSingletonRoleHolders(supabase, eventId);
  // Bride & groom are set at event creation and are the foundation of the
  // event (owner directive 2026-06-03) — not assignable from the guest list,
  // so hide them from the role picker entirely.
  const roleSet = await resolveRoleSetForEvent(eventId);

  // Chinese/Tsinoy-only surfaces. Matches the guest DETAIL page's gate exactly —
  // the two screens edit the same columns, so a field offered on one and hidden
  // on the other is its own bug. Reads BOTH ceremony columns: the common Tsinoy
  // case is a church wedding with the tea ceremony as the overlay rite.
  const { data: ceremonyRow, error: ceremonyRowError } = await eventRowOnce(supabase, eventId, 'ceremony_type, secondary_ceremony_type', () =>
      supabase
    .from('events')
    .select('ceremony_type, secondary_ceremony_type')
    .eq('event_id', eventId)
    .maybeSingle());
  // ⚠ BIND THE ERROR. This read decides whether a field EXISTS, so a refusal
  // that degrades to null states an absence ("not a Chinese wedding") that was
  // never measured. Logged rather than thrown — the form must still render —
  // but the refusal is now visible instead of being indistinguishable from a
  // Catholic wedding.
  if (ceremonyRowError) {
    logQueryError(
      'NewGuestPage.ceremonyRow',
      ceremonyRowError,
      { eventId },
      'graceful_degrade',
    );
  }
  const host = await isHostOfEvent(eventId);
  const showTeaCeremony = isChineseWedding(ceremonyRow);
  // Sides are a wedding idea (Bride's side / Groom's side). The role set is
  // what knows — it names the side principals — so a birthday, a wake, a
  // corporate event or a Simple Event is never asked. See
  // lib/guest-side-question.ts; the server action stores 'both' for them, the
  // same value /guests/quick has always written.
  const hasSides = eventHasSides(roleSet);
  const availableRoles = roleSet.offeredRoles.filter(
    (r) => !roleSet.coupleRoles.has(r) && !(r in singletonHolders),
  );
  // 👥 The couple's own groups, for the ONE Group dropdown (owner 2026-10-20). Refused → null: the dropdown offers the
  // standard groups only and posts no memberships — never an empty "None yet." it did not measure.
  const { data: ownRows, error: ownError } = await supabase.from('guest_groups').select('group_id, label, team_side').eq('event_id', eventId);
  if (ownError) logQueryError('NewGuestPage.ownGroups', ownError, { eventId }, 'graceful_degrade');
  const ownGroups = ownError
    ? null
    : ((ownRows ?? []) as { group_id: string; label: string | null; team_side: string | null }[])
        .map((g): OwnGroup => ({ groupId: g.group_id, label: g.label?.trim() || 'Group', teamSide: g.team_side === 'bride' || g.team_side === 'groom' ? g.team_side : 'both' }))
        .sort((a, b) => a.label.localeCompare(b.label));

  // Existing-guest pool for live duplicate detection on the name fields.
  // Mapped down to the slim NamePoolGuest shape so guest PII (email /
  // mobile / notes) never serializes into the client island's props.
  const namePool: NamePoolGuest[] = (
    await fetchGuestsByEvent(supabase, eventId)
  ).map((g) => ({
    guest_id: g.guest_id,
    first_name: g.first_name,
    last_name: g.last_name,
    role: g.role,
    side: g.side,
    extra_roles: g.extra_roles,
  }));

  const action = createGuest.bind(null, eventId);
  // The couple's own words for roles (owner 2026-09-30) — the picker and the
  // duplicate warning say them.
  const roleNames = await loadRoleNames(supabase, eventId, 'NewGuestPage.roleNames');

  return (
    <RoleNamesProvider names={roleNames}>
    <div className="mx-auto w-full max-w-2xl tab:max-w-3xl space-y-6">
      <header className="space-y-1">
        <Link
          href={`/dashboard/${eventId}/guests`}
          className="sn-hit inline-block font-mono text-xs uppercase tracking-[0.2em] text-ink/50 hover:text-terracotta-700"
        >
          ‹ Back to guest list
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Add a guest</h1>
        <p className="text-sm text-ink/60">
          {hasSides
            ? 'First and last name + side + group are required. Everything else is optional.'
            : 'First and last name + group are required. Everything else is optional.'}
        </p>
      </header>

      {errorMessage ? (
        <p
          role="alert"
          className="rounded-md border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm text-terracotta-700"
        >
          {errorMessage}
        </p>
      ) : null}

      {/* Sent in place: with no signal, or refused, every field keeps what was typed and the reason is said by the button
          (couple walk, 24 Dec 2026 — a lost request emptied the whole form without a word). */}
      <StayForm door="guests.createGuest" action={action} resetOnSaved={false} className="space-y-5">
        <input type="hidden" name="event_id" value={eventId} />
        <GuestNameFields eventId={eventId} pool={namePool} hasSides={hasSides} />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {hasSides ? (
            <Select
              id="side"
              label="Side *"
              required
              options={SIDE_OPTIONS.map((v) => ({ value: v, label: SIDE_LABELS[v] }))}
            />
          ) : null}
          <NewGuestGroupField
            eventId={eventId}
            standard={guestGroupsFor(roleSet.key).map((v) => ({ key: v, label: GROUP_CATEGORY_LABELS[v] }))}
            groups={ownGroups}
            hasSides={hasSides}
          />
        </div>

        {/* 🎭 ONE Role dropdown, several ticked — the first is their main role (owner 2026-10-20). */}
        <NewGuestRolesField
          label={hasSides ? 'Role in wedding' : 'Role'}
          options={pickItems(availableRoles).flatMap((it) =>
            it.kind === 'pair'
              ? it.roles.map((v) => ({ key: v, label: guestRolePickLabel(v, roleNames), group: it.heading }))
              : [{ key: it.role, label: guestRolePickLabel(it.role, roleNames) }],
          )}
          solo={SINGLETON_GUEST_ROLES}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="email" label="Email" type="email" placeholder="maria@example.com" />
          <Field id="mobile" label="Mobile" placeholder="+63 …" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="rsvp_status"
            label="RSVP status"
            defaultValue="pending"
            options={RSVP_OPTIONS.map((v) => ({ value: v, label: RSVP_LABELS[v] }))}
          />
          <Select
            id="meal_preference"
            label="Meal preference"
            defaultValue="no_preference"
            options={MEAL_OPTIONS.map((v) => ({ value: v, label: MEAL_LABELS[v] }))}
          />
        </div>

        {/* Relationship is useful at any wedding and stays for everyone.
            Tea-ceremony order is Chinese/Tsinoy-only — it used to be shown
            everywhere as "harmless for non-Chinese events", and the owner found
            it on his Catholic wedding. Same gate as the detail page. */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field
            id="relation"
            label="Relationship"
          />
          {showTeaCeremony ? (
            <Field
              id="seniority_rank"
              label="Tea-ceremony order"
              type="number"
              placeholder="Lower serves first"
            />
          ) : null}
        </div>

        {/* The five words are a wedding's: no other event asks them. Posted as the form's own defaults. */}
        {hasSides ? (
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-ink">Invited to</label>
            {/*
              Smart defaults by role · locked 2026-05-23 PM. Inner-circle
              roles (couple, parents, immediate family, primary wedding
              party, principal sponsors) populate all 5 blocks; the rest
              populate ceremony + reception + cocktails. Snaps when the
              host changes the Role dropdown above — the client island
              listens to the role <select id="role"> on this page.
            */}
            <InvitedToChips roleSelectId="role" initialRole="guest" />
            <p className="text-xs text-ink/50">
              Picks smart defaults from the Role above. Toggle any block the guest
              isn&rsquo;t invited to.
            </p>
          </div>
        ) : (
          defaultInvitedToForRole('guest').map((b) => <input key={b} type="hidden" name={`invited_${b}`} value="on" />)
        )}

        <PlusOneToggle />

        {/* Custom tags input RETIRED — owner directive 2026-05-23 PM:
            "custom tags will be set by table, group, role, and side.
            no one will create a custom tag. just what is provided."
            Tags are now auto-derived from side / group / role / table
            (seating) / custom group memberships at render time on the
            guest detail page. The custom_tags TEXT[] column stays on
            the schema as legacy storage (no migration) but no longer
            accepts new writes from the host. */}

        <div className="space-y-2">
          <label className="flex items-center gap-3 text-sm text-ink">
            <input
              type="checkbox"
              name="photo_consent"
              defaultChecked
              className="h-5 w-5 rounded border-ink/30 text-terracotta focus:ring-terracotta"
            />
            <span>
              <span className="font-medium">Photo consent</span>{' '}
              <span className="text-ink/60">
                — guest agrees to be tagged in the event’s Memories (per RA 10173).
              </span>
            </span>
          </label>
        </div>

        {/* 🔒 The hosts' own note: drawn for a host only (`lib/guest-private-note.server.ts`). */}
        {host ? (
          <div className="space-y-1.5">
            <label htmlFor="notes" className="block text-sm font-medium text-ink">
              Notes
            </label>
            <textarea
              id="notes"
              name="notes"
              rows={3}
              placeholder="Private to you — dietary notes, mobility needs, anything else."
              className="input-field min-h-[88px] resize-y py-2"
            />
          </div>
        ) : null}

        {/* 💌 The hosts' note TO this guest (owner 2026-10-20) — the same field as the card's "Note for them · they see
            it": shown on their own invitation, under their role, and to no other guest. */}
        <div className="space-y-1.5">
          <label htmlFor="host_note_for_guest" className="block text-sm font-medium text-ink">
            Note for them · they see it
          </label>
          <textarea
            id="host_note_for_guest"
            name="host_note_for_guest"
            rows={3}
            maxLength={HOST_NOTE_MAX}
            placeholder="Shown on their invitation, under their role. No other guest sees it."
            className="input-field min-h-[88px] resize-y py-2"
          />
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <SubmitButton className="button-primary w-full sm:w-auto" pendingLabel="Saving…">
            Save guest
          </SubmitButton>
          <Link
            href={`/dashboard/${eventId}/guests`}
            className="button-secondary w-full sm:w-auto"
          >
            Cancel
          </Link>
        </div>
      </StayForm>
    </div>
    </RoleNamesProvider>
  );
}

/**
 * Plus-one toggle — owner directive 2026-05-23 PM:
 * "adding a plus one is a toggle to approve or not. they need to say
 * yes if they will bring on or before date."
 *
 * Was a `<details>` disclosure with first name / last name / access
 * mode fields the host filled in upfront. New shape: a single labeled
 * checkbox the host ticks to PERMIT this guest to bring a +1. The
 * guest's actual +1 name + confirmation lands on the public RSVP
 * widget (PR B follow-up) — the host doesn't pre-fill +1 names anymore
 * because they typically don't know them at create time.
 *
 * The auto-create-TBA-row behavior on the server action stays — when
 * `plus_one_allowed=on` is submitted, a second guests row gets created
 * with first_name='TBA' so it shows up in the host's list immediately
 * AND the guest can fill in the real name later via the unconfirmed-TBA
 * flow that's already wired on `[slug]/page.tsx` (redirects unconfirmed
 * TBA +1s to /[slug]/welcome to set their name). Access mode defaults
 * to 'limited' (safer — +1s are typically less-known to the couple, so
 * gating account creation behind explicit upgrade prevents accidental
 * accounts). Host can change the mode by editing the +1 guest row
 * directly from the guest list.
 */
function PlusOneToggle() {
  /* ⚖ Owner 2026-09-21: "+1 per guest can be up to number 4. can be
     +1/+2/+3/+4. these are for the additional seats." None is the old
     unticked box; any number is the old tick, and still creates the one TBA
     row described above. */
  return (
    <fieldset className="space-y-2 bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame p-4">
      <legend className="block text-sm font-medium text-ink">Extra seats</legend>
      <span className="flex flex-wrap gap-2">
        {PLUS_ONE_CHOICES.map((n) => (
          <label
            key={n}
            className="cursor-pointer rounded-lg border border-ink/15 px-3 py-1.5 text-sm text-ink/80 transition-colors has-[:checked]:border-terracotta has-[:checked]:bg-terracotta/5 has-[:checked]:font-medium has-[:checked]:text-ink hover:border-ink/30"
          >
            <input type="radio" name="plus_one_count" value={n} defaultChecked={n === 0} className="sr-only" />
            {n === 0 ? 'None' : `+${n}`}
          </label>
        ))}
      </span>
      <span className="block text-xs text-ink/60">
        Your guest confirms on their invitation, and fills in their plus-one&rsquo;s
        name when they RSVP.
      </span>
    </fieldset>
  );
}

function Field({
  id,
  label,
  required = false,
  type = 'text',
  placeholder,
}: {
  id: string;
  label: string;
  required?: boolean;
  type?: string;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-ink" htmlFor={id}>
        {label}
      </label>
      <input
        className="input-field"
        id={id}
        name={id}
        type={type}
        required={required}
        placeholder={placeholder}
      />
    </div>
  );
}

function Select({
  id,
  label,
  options,
  required = false,
  defaultValue,
}: {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  required?: boolean;
  defaultValue?: string;
}) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-ink" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          name={id}
          defaultValue={defaultValue}
          required={required}
          className="input-field appearance-none bg-cream pr-8"
        >
          {!required && !defaultValue ? <option value="">—</option> : null}
          {required && !defaultValue ? <option value="">Choose…</option> : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <SelectArrow />
      </div>
    </div>
  );
}
