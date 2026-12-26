import Link from 'next/link';
import { GuestNick } from '@/app/_components/guest-nick';
import { composeFormalName } from '@/lib/formal-name';
import { seatWhyWords } from '@/lib/seat-why';
import { LINKED_NAME_WORDS, PROFILE_NAME_WORDS, plusOneHasNoName, seatNameAsTyped } from '@/lib/extra-seats';
import { pickItems } from '@/lib/role-alternatives';
import { InfoTip } from '@/app/_components/info-tip';
import {
  guestDisplayName,
  GROUP_CATEGORY_LABELS,
  MEAL_LABELS,
  guestRoleLabel,
  guestRolePickLabel,
  SIDE_LABELS,
  SINGLETON_GUEST_ROLES,
  REQUEST_ENTRY_SOURCE,
  type GuestGroupCategory,
  type GuestRole,
  type InvitedToBlock,
  type GuestSide,
  type MealPreference,
  type RsvpStatus,
  RSVP_LIST_WORDS,
  replyMarkedByHost,
  PLUS_ONE_CHOICES,
  A_PLUS_ONE_BRINGS_NO_ONE,
  isAPlusOne,
  plusOneSeats,
  guestNameAsGiven,
  guestNameWithNick,
  guestHasTicket,
} from '@/lib/guests';
import { choicesOfTitle, genderOfTitle, needsWomanOrMan, titleButtonText, titleChoices, titleKey } from '@/lib/guest-title';
import { SubmitButton } from '@/app/_components/submit-button';
import { InvitedToChips } from './invited-to-chips';
import { GuestCallButtons, GuestCallQuick } from './guest-call-buttons';
import { GuestCardOpenRow, GuestQuickRow } from './guest-card-quick';
import { FormPick, FormSplitPick } from './card-fields';
import { GROUP_OWN_HEADING, GROUP_STANDARD_HEADING, ROLE_DONE_NOTE, rolePillWord } from '@/lib/guest-group-role-pick';
import { groupLabelWithSide, sidesForNamesakes } from '@/lib/groups-for-side';
/* ⚡ TYPE ONLY, like SendInvite below: the ticket view and the ⋯ are handed in
   by the pages that draw them (the Guest list, the standalone card). The Maker's
   parent cards pass neither — they get a plain server-drawn ticket and no ⋯ —
   so the NFC writer and the confirm sheets never enter the Maker's first load
   (`check-maker-js-budget.mjs`). Not a lazy import either: an async chunk adds
   an entry to the every-page webpack runtime, measured +58 B against a shared
   bundle with 20 B to spare. */
import type { GuestDeleteControl, GuestMoreMenu, GuestTicketThumb } from './guest-ticket-parts';
/* ⚡ TYPE ONLY, the same seam: "Their camera ▾" is handed in by the Guests pages (the Maker's cards hand none). */
import type { GuestPapicCamera } from './guest-papic-camera';
import type { GuestAccessPick } from './guest-access-pick';
/* ⚡ TYPE ONLY, the same seam: "Proxy ▾" is handed in by `GuestCard` (the Maker's first load never carries it). */
import type { GuestProxyRow } from './guest-proxy-row';
import { proxyForWords, representedByWords } from '@/lib/guest-proxy';
import { guestCameraSummary, type GuestPapicState } from '@/lib/papic-guest-camera';
/* ⚡ TYPE ONLY. The Invite pair is handed in by the page that draws it
   (\`SendInvite\` below): the Guest list passes the real one, and the Maker —
   whose parent cards never show it — passes nothing, so its code stays out of
   the Maker's first load (\`check-maker-js-budget.mjs\`). */
import type { GuestInviteCell } from './guest-invite-cell';
// A server component: the route comes from its own module (a constant imported
// from a 'use client' file would arrive here as a client reference, not a string).
import { PASS_CARD_ROUTE } from '@/lib/pass-card';
import type { InviteSetup } from './invite-message-setup';
import { GuestCardAvatar, guestCardEyebrow, guestCardNick, guestCardReply, guestCardTitle } from './guest-card-head';
import type { CardBoxProps, CardDoorProps, CardFactProps, CardFieldProps, CardFoldProps, CardGroupProps, CardInvitedToProps, CardKit, CardRolesProps, CardLockedProps, CardPickProps, CardSubmitProps, CardTipProps, CardTitleProps, CardToggleProps } from './guest-card-kit';
import type { ComponentType } from 'react';
import { AutosaveForm } from './guest-card-autosave';
import { TEMPLATE_KIT } from './guest-card-template-kit';
import { GuestAccessControl } from './guest-access-control';
import { GuestSeatDoors } from './guest-seat-doors';
import { FormRow } from '@/app/_components/form-row';
import { accessWordFor, cardAccessView } from '@/lib/guest-access';
import { THIS_IS_ME_REFUSAL_COPY } from '@/lib/creator-couple-row';
import type { GuestCardData } from './guest-card-data';
import { inviteGuestByEmailAction, releaseGuestClaim, updateGuest } from '../[guestId]/actions';
import { invitationLinkOn } from '@/lib/invitation-link';
import { seatWords, tableWords } from '@/lib/table-words';
import { GuestSeatPreview } from './guest-seat-preview';
import { GuestCardSeat } from './guest-card-seat';
import { HOST_NOTE_MAX } from '@/lib/guest-host-note';
import { COUNTED_FOR_ALL, NOT_COUNTED_ABOUT, NOT_COUNTED_FIELD, NOT_COUNTED_POSTED } from '@/lib/guest-not-counted';
import { serviceHint } from '@/lib/supplier-count';
import { NotCountedResult } from './not-counted-result';

/**
 * guest-card-body.tsx — ONE card per guest: the personal QR AND every editable
 * field, in one place, saving itself.
 *
 * ── What it replaced ────────────────────────────────────────────────────────
 * Until 2026-09-22 a guest had TWO surfaces. A read-only quick view (the sheet
 * below xl, the `?inspect=` column at ≥xl) carried the QR, and a standalone
 * route carried the form. The only way from one to the other was a link called
 * "Open full details" — a page navigation to change one RSVP. Owner, verbatim:
 * *"can we just open all of these in one pop up (mobile) and a window opens
 * from the right for desktop? so less clicks easier access."*
 *
 * ── THE 20 NOV 2026 CARD (owner: "Yes, build it"; drawing `guests_redesign_2026-11-20_fable.html` § 3) ──────────────
 * The arrangement below was RE-DRAWN, nothing in it re-made:
 *   TOP    four quick actions with words — Send invite (the card's ONE send) · Call ("Add mobile" until there is one) ·
 *          Seat · Note — then "Their ticket", ONE row with its state in words; NFC · New QR · Unlink account are
 *          labelled buttons inside the opened ticket (no ⋯).
 *   then three short groups, in sentence case:
 *     About          Name and contact (was Basic Info) · Role and group (Details) · Plus-ones (Additional Guests)
 *     For the event  Reply (RSVP Status) · Seat (Seat Plan) · Photos (Papic) · Notes (Note for them · Private note) · Access
 *     More           ONE row that opens: Not counted for · Passed away · Reset or delete — each with its ⓘ
 *   Missing things show in colour ("Add a mobile"); filled things stay grey. EVERY FIELD INSIDE EACH ROW IS UNCHANGED —
 *   the rows kept their handles (`handle`), open in place and save by themselves; the posted form is byte-for-byte the
 *   golden (`the-card-posts-the-same-form.test.ts`). On a phone the card rises full screen (`guest-card-rise.tsx`).
 *   🔒 the-guest-card-is-the-20-nov-card.test.ts. What follows is the history the rows came from.
 *
 * ── The arrangement (owner 2026-09-30, the approved Fable designs) ──────────
 * `Setnayan-specs/prototypes/guest_card_invite_simple_2026-09-30_fable.html` +
 * `guest_card_details_2026-09-30_fable.html`, DECISION_LOG "APPROVED — THE
 * FABLE DESIGNS FOR THE GUEST CARD, THE GUEST LIST ROWS AND THE GUEST LANDING
 * PAGE":
 *
 *   TOP    their Digital ticket, small (tap → full view + Save ticket) · ONE
 *          Invite · ⋯ (Write to NFC · New QR · Unlink account) · the status
 *          line (Not sent · Not linked / ✓ Sent Sep 30 · Linked). The QR's look
 *          left the card — it is the whole event's (Maker › Details › Look).
 *   then the groups, CLOSED, each ONE row (label · one-line summary · ⌄), a divider between them and no box around
 *   any — in the OWNER'S ORDER (2026-10-23, `Setnayan-specs/prototypes/guest_card_groups_and_papic_2026-10-23.html`):
 *     1 Basic Info (the name + mobile; the mobile is in its summary)  · 2 Details (side, group, role)
 *     3 Additional Guests (extra seats + one line per +1)              · 4 RSVP Status (reply, to what, meal +
 *       dietary, and the guest's own note — it opens by itself when there is one)
 *     5 Papic (their camera + the three face switches, ALWAYS; while the event's is off the camera alone becomes ONE line
 *       "Papic is off · Turn on ›")
 *     6 Seat Plan (table + attire)  · 7 Note for them · Private note  · 8 Access  · 8b Not counted for ▾ (2026-11-02)
 *     · 9 Passed Away  · 10 Delete.
 *   One open at a time (a native exclusive details-element accordion (`name`) — no script). Yes/No = a toggle, one
 *   choice = one dropdown, several = a dropdown with checkmarks. TAGS ARE GONE: their words were the eyebrow and the
 *   summaries again. Delete left the ⋯ for its own group.
 *
 * ✉ No email anywhere: the guest's address is CARRIED (hidden), never shown or
 * offered — Setnayan sends guests nothing. 🚶 "Walks with" is not on the card:
 * who walks beside whom is set in the Maker's Wedding March only (DECISION_LOG
 * 2026-09-30 "WALKING TOGETHER IS NOT BEING A COUPLE").
 *
 * 🔑 DIETARY SITS WITH MEAL. It used to live under "More details" beside email
 * and mobile; the owner's words were *"these are not contact information.
 * Dietary and meal goes together."* Same review removed the free-text
 * Relationship field from this card — `guests.relation` still exists, is still
 * written by `/guests/new`, and is still READ by the tea-ceremony page, which
 * prints it beside each elder. It simply can no longer be corrected here.
 *
 * ⚠ Nothing was dropped to shorten the card. Twelve sections became eight by
 * merging ("Invited to" is part of the RSVP question), not by deleting controls —
 * and the 2026-10-23 regroup MOVED every control (the PR lists each one's old →
 * new group); the read-only Tags line is the one thing removed, on the owner's yes.
 */

const SIDE_OPTIONS: GuestSide[] = ['bride', 'groom', 'both'];
const MEAL_OPTIONS: MealPreference[] = [
  'no_preference',
  'beef',
  'chicken',
  'fish',
  'vegetarian',
  'vegan',
  'kids',
];
const RSVP_OPTIONS: RsvpStatus[] = ['attending', 'pending', 'maybe', 'declined'];

/** The card's words for an answer (owner 2026-09-30: "no reply" / "not coming"). */
/* 💬 THE CARD SAYS WHAT THE LIST SAYS (Guests redesign drawing § 3, 20 Nov: the card reads "✓ Coming" and Reply
   "Coming"; § 1's summary and rows already speak `RSVP_LIST_WORDS`). One set of words for one answer, so the row a guest
   was opened from and their card can never disagree ("Coming" on the row, "Attending" on the card). */
const CARD_RSVP_WORDS: Record<RsvpStatus, string> = RSVP_LIST_WORDS;


/* 🪪 The card's head — eyebrow · name · reply and the face — lives in its own small module (`guest-card-head.tsx`) so the
   Guest list can draw it AT THE TAP from the row already on screen, without carrying this whole body into the list's
   first load (guest card opens fast, 2026-10-28). Re-exported here: every surface still reads them from the card. */
export { GuestCardAvatar, guestCardEyebrow, guestCardNick, guestCardReply, guestCardTitle } from './guest-card-head';

export const GUEST_CARD_ERROR_COPY: Record<string, string> = {
  missing_name: 'Please enter both first and last name.',
  // ✉ "Invited to ▾" (owner 2026-11-02) — a guest is on at least one part of the day.
  invited_to_none: 'Keep at least one part of the day ticked — to take them off the list, use Delete.',
  invited_to_failed: 'Which parts they are invited to could not be saved just now — the rest was saved. Please try again.',
  missing_side: 'Choose which side this guest is on.',
  missing_group: 'Choose a group category for this guest.',
  invalid_role: 'Invalid role selection.',
  invalid_rsvp: 'Invalid RSVP status.',
  invalid_meal: 'Invalid meal preference.',
  // "Give this spot to someone else" (guestId/actions.ts giveSpotToSomeoneElse).
  swap_replied: 'Only a guest who has not replied can give their spot away — this guest already answered.',
  swap_needs_name: 'Type the name of the person taking the spot.',
  swap_after_day: 'The day has passed — this spot can no longer be given away.',
  swap_failed: 'The spot could not be given away just now — nothing was changed. Please try again.',
  // "Unlink" (lib/seat-unlink.ts).
  unlink_not_allowed: 'Only the couple can unlink an account from an invitation.',
  unlink_nothing_linked: 'No account holds this invitation — there is nothing to unlink.',
  unlink_holds_access:
    'That account is a Co-host or helper through this guest. Set their Access back to None first, then unlink. (On the bride, groom or celebrant row a Co-host cannot be removed here — ask Setnayan support.)',
  unlink_failed: 'The account could not be unlinked just now — nothing was changed. Please try again.',
  // The card's Table dropdown (updateGuest › syncCardTable).
  seat_failed: 'The table could not be changed just now — the rest was saved. Please try again.',
  // 🔒 #17: the seat is locked in the seat plan (the words are `SEAT_LOCKED_WORDS`, lib/seat-list-drop.ts).
  seat_locked: 'Locked · Unlock to move',
  // ⋯ › New QR (releaseGuestClaim › newGuestQr).
  new_qr_failed: 'A new QR could not be made just now — the old one still works. Please try again.',
  new_qr_rate_limited: 'This QR was already replaced 3 times in the last 24 hours — try again later.',
  // 🪪 "This is me" (releaseGuestClaim › thisIsMe › claim_my_couple_row).
  ...THIS_IS_ME_REFUSAL_COPY,
};

/**
 * The three writes the card's own forms post — the SHIPPED server actions, bound to this guest, unless a page hands others in.
 * Only the dev lab does (its stand-ins write nothing, so its card can be pressed); every real page leaves it out. A prop,
 * not an import of the lab's: this file is drawn inside the Maker's first load and must not learn about it.
 */
export type GuestCardActions = {
  /** A QUIET save (the autosave's) RETURNS `{ refused }` for a refusal; every other post redirects, as before. */
  update: (formData: FormData) => void | { refused: string } | Promise<void | { refused: string }>;
  release: (formData: FormData) => void | Promise<void>;
  partnerLink: () => void | Promise<void>;
};

export function GuestCardBody({
  eventId,
  data,
  invitationBase,
  photoDisplayUrl,
  variant,
  headerShown = false,
  returnTo,
  errorMessage,
  inviteFlash,
  inviteSetup,
  SendInvite,
  TicketThumb,
  MoreMenu,
  DeleteControl,
  papic,
  PapicCamera,
  AccessPick,
  ProxyRow,
  storeShell = false,
  helperAccess,
  actions,
  ticketVersion,
}: {
  eventId: string;
  data: GuestCardData;
  /** The event's public address WITHOUT the guest's token. Null before the
   *  event has a slug — then there is no link to send, write to a tag or copy. */
  invitationBase: string | null;
  photoDisplayUrl: string | null;
  /**
   * Which frame is rendering.
   *   'page'  — the standalone route. The card owns the page heading, so the
   *             identity row carries an <h1>. Its `loading.tsx` reserves a
   *             title, and a route whose skeleton promises a heading it never
   *             draws jumps upward on land (the-skeleton-promises-only-what-
   *             the-page-draws.test.ts).
   *   'panel' — the roster's card. `InspectorColumn` already prints the name in
   *             its own header, so repeating it here would say it twice; the
   *             row keeps the face and the status line, which the header has
   *             neither of.
   */
  variant: 'page' | 'panel';
  /** The panel's sticky header already shows the eyebrow, name and reply. */
  headerShown?: boolean;
  /** Where a FAILED save should land — the surface this card is open on. */
  returnTo: string;
  errorMessage: string | null;
  inviteFlash: { ok: boolean; msg: string } | null;
  /** The event's facts and the couple's wording for Invite, read once by the page. */
  inviteSetup?: InviteSetup | null;
  /** The Invite pair itself — given with \`inviteSetup\` by the pages that draw it. */
  SendInvite?: typeof GuestInviteCell;
  /** Their ticket, small (tap → full view + Save ticket). Absent (the Maker) → a plain ticket image. */
  TicketThumb?: ComponentType<Parameters<typeof GuestTicketThumb>[0]>;
  /**
   * 🎟 The ticket's version (`passCardTicketVersion`), handed in as a PROMISE so the card never waits for it:
   * it streams in after the card, and the ticket is then asked for at its year-long cached address — once
   * per version, never again on a later open (owner 2026-10-16).
   */
  ticketVersion?: Promise<string | null> | null;
  /** The ⋯ (Write to NFC · New QR · Unlink). Absent (the Maker) → none; the Guest list has it. */
  MoreMenu?: ComponentType<Parameters<typeof GuestMoreMenu>[0]>;
  /** 🗑 The card's own Delete (out of the ⋯, owner 2026-10-23). Absent (the Maker) → no Delete group, as before. */
  DeleteControl?: ComponentType<Parameters<typeof GuestDeleteControl>[0]>;
  /**
   * 📸 The event's Papic and this guest's camera, read by the page (`guest-papic-read.ts`). Absent (the Maker) → the Papic
   * group holds the three face switches only, as the Photos row did.
   */
  papic?: GuestPapicState | null;
  /** "Their camera ▾" (`guest-papic-camera.tsx`) — handed in with `papic` by the Guests pages. */
  PapicCamera?: ComponentType<Parameters<typeof GuestPapicCamera>[0]>;
  /** "Access ▾" for a linked guest (`guest-access-pick.tsx`, owner 24 Oct) — handed in by the Guests pages; the Maker hands none. */
  AccessPick?: ComponentType<Parameters<typeof GuestAccessPick>[0]>;
  /** 🧍 "Proxy ▾" on a role holder's card (`guest-proxy-row.tsx`) — handed in by `GuestCard`; the Maker hands none. */
  ProxyRow?: ComponentType<Parameters<typeof GuestProxyRow>[0]>;
  /**
   * 🍎 Drawn in the iPhone / Android app (`isStoreShellRequest`). Papic is a paid service the app never names
   * (`lib/the-app-names-no-paid-service.test.ts`), so there the group stays the shipped "Photos" row — the three face switches.
   */
  storeShell?: boolean;
  /**
   * A limited helper's grants, colour domains and activity — the Hosts pieces
   * that moved under the Access line (build F2, `guest-helper-access.tsx`).
   * Rendered by the Guest list's card screens; absent (the Maker) → none.
   */
  helperAccess?: React.ReactNode;
  /** Other writes for the card's forms — the dev lab's stand-ins. Absent = the shipped actions. */
  actions?: GuestCardActions;
}) {
  const {
    guest,
    isCouple,
    inviteClosed,
    hasSides,
    availableRoles,
    groupOptions,
    isIncWedding,
    showTeaCeremony,
    plusOneLines,
    plusOnePeople,
    initialInvited,
    inviteChapters,
    seatedAt,
    seatNumber,
    seatUnread,
    customGroups,
    recordedAt,
    access,
    canManageAccess,
    offersThisIsMe,
    nameLinked,
    linkedAccount,
    profileName,
    roleNames,
    tables,
    seatTableId,
    groupChoices,
    outfit,
    proxy = null,
    notCounted = null,
  } = data;
  /* 🧍‍♀️➡️🧍 THE PROXY, BOTH WAYS (owner 2026-10-27). `representedBy` — this ROLE HOLDER sends someone in their place;
     `standingInFor` — THIS guest is that someone, and wears the role they stand in for (read-only here). */
  const representedBy = proxy?.representedBy ?? null;
  const standingInFor = proxy?.standingInFor ?? null;
  /* 👤 Whose words the name is (owner 2026-09-30): a linked account's profile
     name is fixed here — "From their account" for the couple, a way to the
     profile for the person themself. A plus-one's link keeps its own words. */
  const nameLockWords = profileName ? (profileName.isYou ? null : PROFILE_NAME_WORDS) : nameLinked ? LINKED_NAME_WORDS : null;
  const nameLocked = Boolean(profileName) || nameLinked;
  // The five parts as one line — the same formal name the list prints.
  const lockedName = composeFormalName(guest) ?? guestDisplayName(guest);
  // 🪪 The Title's stored pick, and its words while it is not an entry ("Atty." · "Atty. — Woman or Man?").
  const titleNow = titleKey(guest.name_prefix, guest.gender);
  const needsTitle = needsWomanOrMan(guest);
  const titleText = titleButtonText(guest.name_prefix, guest.gender, needsTitle);

  /* 🪪 ONE CARD, ONE KIT (owner 2026-10-24): the leaves are the app's templates everywhere — the Maker's hand-drawn kit,
     which drew the Wedding March's and the parents' cards as a second-looking card, is gone. */
  const K: CardKit = TEMPLATE_KIT;
  const updateAction = actions?.update ?? updateGuest.bind(null, eventId, guest.guest_id);
  const releaseAction = actions?.release ?? releaseGuestClaim.bind(null, eventId, guest.guest_id);
  const partnerLinkAction = actions?.partnerLink ?? inviteGuestByEmailAction.bind(null, eventId, guest.guest_id);

  const name = guestDisplayName(guest);
  /* 🪪 AN UNNAMED +1 HAS NO NAME YET (owner 2026-10-21: "Why is the +1 listed as the +1's last name? when there is no last
     name yet until we type on it or it is filled up by the guest via RSVP"). Their name boxes draw EMPTY — "Add" — never
     the stored stand-ins "TBA" · "+1" · "+1 · TBA"; the card's title keeps "dally BIR’s +1 · TBA" (the seat's label,
     ruled 2026-09-29). Their sentences speak of them as their guest's +1. 🔒 lib/an-unnamed-plus-one-has-no-name.test.ts */
  const typedName = seatNameAsTyped(guest);
  const isSeat = Boolean(guest.plus_one_of_guest_id);
  const callName = typedName.first_name || (data.plusOneOf ? `${data.plusOneOf.hostName}’s ${data.plusOneOf.mark}` : isSeat ? 'Their +1' : guest.first_name);
  const inviteUrl = invitationBase && guest.qr_token ? invitationLinkOn(invitationBase, guest.qr_token) : null;
  // Linked is known only to the couple (it reads another account); anyone else is told nothing either way.
  const linked: boolean | null = canManageAccess ? Boolean(linkedAccount) : null;
  const hasTicket = guestHasTicket(guest);
  const seats = plusOneSeats(guest);
  /** This guest IS a +1 — they bring nobody (`isAPlusOne`, owner 2026-10-21). */
  const plusOne = isAPlusOne(guest);
  // The creator is the Host; a couple row someone chose is a Co-host (owner 2026-10-04).
  const hostWord = access?.level === 'co_host' ? accessWordFor(access) : 'Host';

  const more = MoreMenu ? (
    <MoreMenu
      eventId={eventId}
      guestId={guest.guest_id}
      guestName={name}
      nfcUrl={inviteUrl}
      linked={Boolean(linkedAccount)}
      returnTo={returnTo}
    />
  ) : null;

  // ── the one-line summaries of the closed rows ──
  const roleWord = guestRoleLabel(guest.role, roleNames);
  // 🎭 Their extra roles — offered roles only, never the main one twice, never plain "Guest" nor a one-per-event role
  // (the same set "Also serves as" offered; `updateGuest` keeps that rule). With the main one they are ONE dropdown now.
  const extraRolesNow = isCouple
    ? []
    : (guest.extra_roles ?? []).filter((r) => r !== guest.role && r !== 'guest' && !SINGLETON_GUEST_ROLES.includes(r) && availableRoles.includes(r));
  const rolesWords = [roleWord, ...extraRolesNow.map((r) => guestRoleLabel(r, roleNames))].map(rolePillWord).join(' · ');
  /* 📱 BASIC INFO IS CLOSED, AND STILL SAYS HOW TO REACH THEM (owner, live iPhone test 2026-10-02: "the guest's mobile number
     is hard to find on the guest card"): the mobile is the row's own summary, beside their title. */
  const basicSummary = [guest.name_prefix?.trim() ? titleText : null, guest.mobile?.trim() || null].filter(Boolean).join(' · ') || null;
  /* "Best man · Friends" (drawing § 3): the role first, then their groups. The side left this line — it is in the card's
     head, under the name, and still set inside this row. */
  const detailsSummary = [
    isCouple ? `${roleWord} · locked` : rolesWords,
    [GROUP_CATEGORY_LABELS[guest.group_category], ...customGroups.map((g) => g.label)].join(' · '),
  ]
    .filter(Boolean)
    .join(' · ');
  // 🪑 Their extra seats and who fills them — a refused read says only the number it knows, never "no +1".
  const extraSummary =
    seats > 0
      ? [`+${seats}`, plusOneLines && plusOneLines.length > 0 ? plusOneLines.join(', ') : null].filter(Boolean).join(' · ')
      : plusOne
        ? 'None · a +1 brings no one'
        : 'None';
  const rsvpSummary = isCouple
    ? `${CARD_RSVP_WORDS.attending} · always`
    : representedBy
      ? representedByWords(representedBy.name)
      : [
        CARD_RSVP_WORDS[guest.rsvp_status],
        // 🖐 A reply the host set says so — "Attending · Marked by you" (owner 2026-10-21).
        replyMarkedByHost(guest) ? 'Marked by you' : null,
        // ✉ A partial invite says so in the row's own words ("After party only", owner 2026-11-02).
        inviteChapters?.tag ?? null,
        guest.meal_preference && guest.meal_preference !== 'no_preference' ? MEAL_LABELS[guest.meal_preference] : null,
        guest.guest_note?.trim() ? 'a note from them' : null,
      ]
        .filter(Boolean)
        .join(' · ');
  /* 📸 PAPIC, ONE GUEST AT A TIME (owner 2026-10-23: "set papic setting per guest on each guest card"). Their camera's words
     when the page read it; a check or a read that did not answer SAYS so — never a camera worked out from a failure. */
  const faceWords = `Tagging ${guest.photo_consent ? 'on' : 'off'}${guest.faceblock_enabled ? ' · Blurred' : ''}`;
  /* 🍎 The app never names Papic, and the Maker's cards hand no `papic`: in both the group is the shipped "Photos" row. */
  const papicRow = papic && !storeShell ? papic : null;
  const cameraUnread = papicRow?.access === 'on' && papicRow.ceiling === undefined && canManageAccess;
  const papicSummary = storeShell || !papicRow
    ? faceWords
    : papicRow.access === 'off'
      ? `Papic is off · ${faceWords}`
      : papicRow.access === 'unknown'
      ? 'Couldn’t check Papic'
      : cameraUnread
        ? 'Couldn’t read their camera'
        : papicRow.ceiling === undefined
          ? faceWords
          : [guestCameraSummary(papicRow.ceiling), guest.faceblock_enabled ? 'Blurred' : null].filter(Boolean).join(' · ');
  /* 🪑 "Entourage · Seat 2" (drawing § 3) — the table, then their chair. 🔴 A REFUSED seat read says so: it used to fall
     to "Not seated", telling the couple a seated guest had no seat (the honest read, guests-read-is-honest.test.ts). */
  const seatSummary = representedBy
    ? `${representedBy.name} sits in their seat`
    : seatUnread
      ? 'Couldn’t read their seat'
      : seatedAt
        ? [tableWords(seatedAt), typeof seatNumber === 'number' ? seatWords(seatNumber) : null].filter(Boolean).join(' · ')
        : guest.rsvp_status === 'declined' && !proxy?.namedByGuest
          ? CARD_RSVP_WORDS.declined
          : 'Not seated';
  const notesSummary = [guest.host_note_for_guest?.trim() ? 'A note for them' : null, guest.notes?.trim() ? 'A private note' : null].filter(Boolean).join(' · ') || null;
  const accessSummary = [
    linked === null ? null : linked ? 'Linked' : 'Not linked',
    access && cardAccessView(access, linked, canManageAccess) !== 'none' ? accessWordFor(access) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  /** 🕯 Passed Away sits below Access, whose own small forms cannot nest in the autosave form — so it posts with it by `form=`. */
  const formId = `guest-card-${guest.guest_id}`;
  /* 🕯 A GUEST WHO PASSED AWAY: THE CARD SHOWS ONLY WHAT STILL APPLIES (owner 2026-11-04: "if passed away, there are parts in
     the guest card that doesn't need to show. Additional Guest, RSVP, Photos, Seat Plan, Note, Access and QR"). Kept: the name,
     the status line, Basic Info, Details, the Passed Away switch (so it can be switched off) and Delete. NOTHING IS DELETED —
     the hidden parts' saved values ride as hidden inputs (`AwayCarriers`), because the autosave compares each save with the
     card it last SENT: a part that stopped posting would read as cleared and be written as cleared. Never the couple.
     🔒 a-guest-who-passed-away-shows-only-what-applies.test.ts */
  const away = guest.passed_away === true && !isCouple;
  const seatWithNoName = plusOneHasNoName(guest);
  /* 🔄 Reset is offered on a guest's own card (owner 2026-10-26) — never the couple (always attending), never a +1 seat
     (it answers through its guest), and only where the card hands a Delete (the Maker's cards hand none). */
  const canReset = !isCouple && !guest.plus_one_of_guest_id;

  /* 🎭 ONE Role dropdown (owner 2026-10-20: "Roles doesn't need also serves as… they can have multiple row in that Role in
     Wedding"): the Role picker's own list — each either-or pair under ONE heading (owner 2026-09-30) — with several ticked.
     Their own role is always on it, so the first tick can never be a role the list cannot draw. */
  const roleChoices = availableRoles.includes(guest.role) ? availableRoles : [guest.role, ...availableRoles];
  const roleOptions = pickItems(roleChoices).flatMap((it) =>
    it.kind === 'pair'
      ? it.roles.map((v) => ({ key: v, label: guestRolePickLabel(v, roleNames), group: it.heading }))
      : [{ key: it.role, label: guestRolePickLabel(it.role, roleNames) }],
  );
  /* 👥 ONE Group dropdown (owner 2026-10-20: "there are 2 groups."): the standard groups, then the couple's own — their
     memberships in the list's order, so the posted value never depends on what the database read first. */
  const ownGroups = groupChoices ? groupChoices.options : null;
  const ownPicked = groupChoices ? groupChoices.options.map((g) => g.groupId).filter((id) => groupChoices.memberIds.includes(id)) : [];

  /* ⚡ THE QUICK ACTIONS (drawing § 3, 20 Nov 2026) after Send invite: Call — "Add mobile" until there is one — · Seat · Note.
     Each only opens the row that already holds it (`guest-card-quick.tsx`). None for a guest who passed away. */
  const quick = away ? null : (
    <>
      <GuestCallQuick mobile={guest.mobile} name={name} />
      <GuestCardOpenRow row="seat" name={name} />
      <GuestCardOpenRow row="note" name={name} />
    </>
  );
  /* 🎟 "Their ticket" — ONE row, its state in words; NFC · New QR · Unlink account are labelled buttons inside it (`more`). */
  const ticketRow = (status?: string) =>
    away ? null : TicketThumb ? (
      <TicketThumb
        guestId={guest.guest_id}
        name={name}
        available={hasTicket}
        version={ticketVersion ?? undefined}
        tools={more}
        status={status}
        about={isCouple ? 'A host — nothing to send.' : 'What they see on their phone.'}
        closed={isCouple ? null : inviteClosed}
      />
    ) : hasTicket ? (
      // eslint-disable-next-line @next/next/no-img-element -- the guest's own ticket route, drawn by the server
      <img
        src={`${PASS_CARD_ROUTE}?guest=${encodeURIComponent(guest.guest_id)}`}
        alt={`${name}'s ticket`}
        width={92}
        height={123}
        loading="lazy"
        className="aspect-[3/4] w-[92px] shrink-0 rounded-lg bg-raised object-cover ring-1 ring-ink/10"
      />
    ) : null;

  /** The identity block has something the sheet's header does not already say. */
  const identityShown = !headerShown || isCouple || (seats > 0 && !isCouple) || Boolean(standingInFor);
  return (
    <div className="space-y-4" data-guest-card-root="">
      {errorMessage ? (
        <p
          role="alert"
          className="text-sm font-semibold text-danger-700"
        >
          {errorMessage}
        </p>
      ) : null}
      {inviteFlash ? (
        <p
          role={inviteFlash.ok ? 'status' : 'alert'}
          className={
            inviteFlash.ok
              ? 'rounded-md border border-success-300/60 bg-success-50 px-4 py-2.5 text-sm text-success-800'
              : 'text-sm font-semibold text-danger-700'
          }
        >
          {inviteFlash.msg}
        </p>
      ) : null}

      {/* ══ 1 · PROFILE · QR · BASIC INFO ═══════════════════════════════════════════════════════════════════════════════
          Identity — who, whose side, and the answer at a glance. Over the Guest list the sheet's header already says who
          and their reply; this block is drawn only when it has more to say (+N seats · Host · Proxy for…), never as a row
          that holds nothing but "✓ Saved" (drawing v4 § 3: the quick actions sit right under the head). */}
      {identityShown ? (
      <div className="flex items-center gap-3">
        {/* 👤 Over the Guest list the face is in the sticky header, LEFT of the name (owner 2026-10-26: "Move profile photo
            beside the name on the top? Left side") — `GuestCard` hands it to `InspectorColumn`'s `lead`. The standalone page
            has no header, so it keeps it here. */}
        {headerShown ? null : <GuestCardAvatar guest={guest} photoDisplayUrl={photoDisplayUrl} />}
        <div className="min-w-0 flex-1">
          {/* Over the Guest list the eyebrow, the name and the reply live in
              the panel's STICKY header (`headerShown`, InspectorColumn) — drawn
              there once, not twice. The standalone page and the Maker's parent
              cards have no such header, so they draw them here. */}
          {headerShown ? null : (
            <p className="sn-eye">
              {guestCardEyebrow(guest, { hasSides, roleNames, plusOneOf: data.plusOneOf })}
            </p>
          )}
          {variant === 'page' ? (
            /* A seat named by its guest is long ("Rose Marie Buanhug’s +1 · TBA") — it wraps, never cut to "…+1 · T…". */
            <h1 className="font-display text-2xl tracking-tight text-ink [overflow-wrap:anywhere]">{guestCardTitle(guest, data.plusOneOf)}<GuestNick nick={guestCardNick(guest, data.plusOneOf)} /></h1>
          ) : null}
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            {!headerShown ? (
              <span className="rounded-full bg-success-50 px-2 py-0.5 font-medium text-success-800 ring-1 ring-success-200">
                {guestCardReply(guest, proxy)}
              </span>
            ) : null}
            {seats > 0 && !isCouple ? (
              <span className="rounded-full px-2 py-0.5 text-ink/70 ring-1 ring-ink/15">+{seats}</span>
            ) : null}
            {isCouple ? <span className="rounded-full px-2 py-0.5 text-ink/70 ring-1 ring-ink/15">Host</span> : null}
            {/* 🧍 "Proxy for Mrs. Ma. Theresa Sacdalan-Tria ›" — tap opens the role holder's card. */}
            {standingInFor ? (
              <Link
                href={variant === 'panel' ? `/dashboard/${eventId}/guests?inspect=${standingInFor.guestId}` : `/dashboard/${eventId}/guests/${standingInFor.guestId}`}
                className="sn-press rounded-full bg-sn-accent/10 px-2 py-0.5 font-medium text-sn-accent ring-1 ring-sn-accent/25"
                data-guest-proxy-for={standingInFor.guestId}
              >
                {proxyForWords(standingInFor.name)} ›
              </Link>
            ) : null}
            {/* ✓ Saved, at the right of the reply (owner-approved prototype `guest_card_groups_and_papic_2026-10-23.html`): the
                autosave form's own save line is drawn HERE (`CardSaveState` portals into this slot; the form sits below). */}
            <span id={`${formId}-saved`} className="ml-auto" data-guest-card-save-slot="" />
          </p>
        </div>
      </div>
      ) : null}

      {/* ── TOP · WHAT YOU DO MOST (owner-approved drawing `guests_redesign_2026-11-20_fable.html` § 3, "Yes, build it" 20 Nov
          2026): four quick actions with words — Send invite · Call · Seat · Note — then "Their ticket", ONE row you tap to
          view, with its state in words. Outside the autosave form: Send invite and the ticket's buttons bring their own
          actions. `data-menus-open-below` (lib/menu-place.ts): the invite list opens UNDER this block, inside the card. */}
      <section className="space-y-3 pb-1" data-guest-card-top="" data-menus-open-below="">
          {/* 🕯 Nothing is offered for a guest marked Passed away, and the couple
              do not invite themselves. */}
          {inviteSetup && SendInvite && !inviteClosed && !guest.passed_away && !isCouple ? (
            <SendInvite
              eventId={eventId}
              layout="card"
              quick={quick}
              ticket={ticketRow()}
              linked={linked}
              guest={{
                guestId: guest.guest_id,
                formalName: guestNameAsGiven(guest, inviteSetup.facts.nameStyle),
                firstName: typedName.first_name,
                fullName: name,
                inviteUrl,
                sentAt: guest.invitation_sent_at,
                hasTicket,
                ticketVersion: ticketVersion ?? undefined,
              }}
              facts={inviteSetup.facts}
              template={inviteSetup.template}
            />
          ) : (
            (() => {
              const words =
                [
                  linked === null ? null : linked ? '✓ Linked' : 'Not linked',
                  isCouple ? hostWord : guest.passed_away ? 'Not sent · passed away' : TicketThumb ? null : inviteClosed,
                ]
                  .filter(Boolean)
                  .join(' · ') || '—';
              const row = ticketRow(words);
              return (
                <div className="space-y-3">
                  {/* No Send invite here (a host — nothing to send): the other quick actions keep the row. */}
                  {quick ? <GuestQuickRow>{quick}</GuestQuickRow> : null}
                  {row}
                  {/* With no ticket row to hold them (🕯 or a surface that hands no ticket), the words stand as a line. */}
                  {row && TicketThumb ? null : (
                    <div className="space-y-1">
                      {away || TicketThumb ? null : more}
                      <p className="text-xs text-ink/60" data-guest-invite-status="">
                        {words}
                      </p>
                    </div>
                  )}
                  {/* 🪪 The creator's own unlinked bride / groom row (owner 2026-10-04):
                      one action, in place — it attaches the creator's membership to
                      this row (claim_my_couple_row re-checks everything). */}
                  {offersThisIsMe ? (
                    <form action={releaseAction} data-this-is-me="">
                      <input type="hidden" name="this_is_me" value="1" />
                      <input type="hidden" name="return_to" value={returnTo} />
                      <K.Submit pendingLabel="Saving…">This is me</K.Submit>
                    </form>
                  ) : null}
                </div>
              );
            })()
          )}
      </section>

      {/* ══ THE GROUPS — ONE list, a divider between them, no box around any (owner's order, 2026-10-23) ════════════════
          1–7 save themselves (the autosave form); 8 Access and 10 Delete bring their own actions, so they sit OUTSIDE it (a
          nested <form> is invalid HTML), and 9 Passed Away — between them — posts with the form by `form=`. */}
      <div className="border-b border-ink/10" data-guest-card-groups="">
      <AutosaveForm action={updateAction} returnTo={returnTo} id={formId}>
        {/* The save line — Saving… · Saved · Couldn’t save, Try again (no caption — owner 2026-10-03). */}
        <div className="flex justify-end" data-guest-card-save="">
          <K.SaveState copy={GUEST_CARD_ERROR_COPY} />
        </div>
        {/* 🪑 The couple has no extra seats to pick — their number is carried, so a save never clears it. */}
        {isCouple ? <input type="hidden" name="plus_one_count" value={String(seats)} /> : null}
        <div className="border-t border-ink/10">
          {/* ── BASIC INFO — the name and the mobile, CLOSED (owner 2026-10-23); the mobile is its summary ──────── */}
          {/* 🗂 THREE SHORT GROUPS — About · For the event · More (drawing § 3, 20 Nov 2026), in plain sentence case. The rows
              kept their handles (`handle`) and every field inside them; only their words changed: Basic Info → Name and
              contact · Details → Role and group · Additional Guests → Plus-ones · RSVP Status → Reply · Seat Plan → Seat ·
              Papic → Photos · Note for them · Private note → Notes. */}
          <p className="sn-eye flex items-center px-0.5 pb-1 pt-4" data-card-group="about">
            About
            {/* ✓ Saved (owner-approved 2026-10-23) — here, at the head of the rows that save themselves, when the identity
                block above is not drawn. One slot either way. */}
            {identityShown ? null : <span id={`${formId}-saved`} className="ml-auto normal-case tracking-normal" data-guest-card-save-slot="" />}
          </p>
          {/* 🎨 Missing shows in colour: with no mobile the row says "Add a mobile", in the accent; filled, it is grey. */}
          <K.Fold summary="Name and contact" handle="Basic Info" value={guest.mobile?.trim() ? basicSummary : null} emptyValue="Add a mobile" missing={!guest.mobile?.trim()}>
            {/* 🪪 A +1 seat's name boxes may post empty — `updateGuest` then asks the row (`plusOneNameSave`). */}
            {isSeat ? <input type="hidden" name="plus_one_seat" value="1" /> : null}
            {/* 🔒 A linked person keeps their own name — a plus-one who linked
                (owner 2026-09-29, OWNER ANSWERS (10)) or any row whose account's
                profile holds a formal name (owner 2026-09-30): read-only here, and
                `updateGuest` leaves the name out of its write. The stored parts
                still post, so the form's own checks are satisfied. */}
            <div data-guest-card-name="">
            <K.List>
            {nameLocked ? (
              <div data-guest-name-linked="">
                <p className="text-sm text-ink">
                  <span className="font-medium">{lockedName}</span>
                  {nameLockWords ? <span className="text-ink/60"> · {nameLockWords}</span> : null}
                  {profileName?.isYou ? (
                    <>
                      {' · '}
                      <Link href="/dashboard/profile" className="text-sn-accent underline-offset-2 hover:underline">
                        Edit on your profile ›
                      </Link>
                    </>
                  ) : null}
                </p>
                <input type="hidden" name="first_name" value={guest.first_name} />
                <input type="hidden" name="last_name" value={guest.last_name} />
                <input type="hidden" name="name_prefix" value={guest.name_prefix ?? ''} />
                <input type="hidden" name="middle_name" value={guest.middle_name ?? ''} />
                <input type="hidden" name="name_suffix" value={guest.name_suffix ?? ''} />
                <input type="hidden" name="display_name" value={guest.display_name ?? ''} />
                {/* 🪪 Their name is theirs, but whether "Atty." is a woman or a man is still the host's to say — the
                    same Title pick, narrowed to their own title's entries; `updateGuest` writes only the gender. */}
                {needsTitle || (guest.gender && !genderOfTitle(guest.name_prefix)) ? (
                  <div className="mt-2 max-w-[12rem]">
                    <K.Title label="Title" value={titleNow} current={guest.name_prefix} options={choicesOfTitle(guest.name_prefix ?? '')} unlisted={{ key: titleNow, text: titleText }} narrow />
                  </div>
                ) : null}
              </div>
            ) : (
              <>
                {/* 🪪 THE TITLE CARRIES WOMAN OR MAN (owner 2026-10-17: "let them choose Atty (Female) or Atty (Male)"
                    → "so no need to choose"). One dropdown — "Atty. (Woman)" · "Atty. (Man)" — posting `name_title`;
                    `updateGuest` stores the title that prints and the gender that never does. A stored neutral title
                    whose printed word waits on it reads "Atty. — Woman or Man?" until it is picked again here.
                    Wider than the old Prefix box so "Atty. (Woman)" reads whole at 375; Middle moves down a row. */}
                <K.Cols className="grid grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)] gap-2">
                  <K.Title label="Title" value={titleNow} current={guest.name_prefix} options={titleChoices({ current: guest.name_prefix })} unlisted={{ key: titleNow, text: titleText }} />
                  <K.Field id="first_name" label="First" required={!isSeat} defaultValue={typedName.first_name} />
                </K.Cols>
                <K.Cols className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,4.5rem)] gap-2">
                  <K.Field id="middle_name" label="Middle" defaultValue={guest.middle_name ?? ''} />
                  <K.Field id="last_name" label="Last" required={!isSeat} defaultValue={typedName.last_name} />
                  <K.Field id="name_suffix" label="Suffix" defaultValue={guest.name_suffix ?? ''} placeholder="—" />
                </K.Cols>
                <K.Field
                  id="display_name"
                  label="Shown as (optional)"
                  defaultValue={typedName.display_name}
                />
              </>
            )}
            {/* 📱 THEIR MOBILE (owner, live iPhone test 2026-10-02: "the guest's mobile number is hard to find on the guest
                card") — the row's closed summary says it, and it is the first thing in the row. */}
            <K.Field id="mobile" label="Mobile" type="tel" defaultValue={guest.mobile ?? ''} placeholder="+63 …" />
            </K.List>
            {/* 📞 Call · Viber call, under the saved mobile (owner 2026-11-04 "Guest card 1. Yes.") — nothing without one. */}
            <GuestCallButtons mobile={guest.mobile} name={name} />
            </div>
          </K.Fold>

          {/* ══ 2 · DETAILS — side, ONE group dropdown, ONE role dropdown ═════════════════════════════════════════ */}
          <K.Fold summary="Role and group" handle="Details" value={detailsSummary}>
            {hasSides ? (
              <K.Pick
                name="side"
                label="Side"
                value={guest.side}
                options={SIDE_OPTIONS.map((v) => ({ key: v, label: SIDE_LABELS[v] }))}
              />
            ) : null}
            {/* 👥 ONE Group dropdown, several ticked (owner 2026-10-20): Standard · one of these (`group_category`) → Your
                groups · as many as apply (memberships, `group_ids`) → ＋ New group… — the "Groups" row is gone. */}
            <K.Group
              eventId={eventId}
              label="Group"
              std={guest.group_category}
              standard={groupOptions.map((v) => ({ key: v, label: GROUP_CATEGORY_LABELS[v] }))}
              own={ownGroups}
              ownPicked={ownPicked}
              side={hasSides ? guest.side : undefined}
            />
            {/* The memberships post only while they could be READ — a refusal can never unTick them (`*_posted`). */}
            {groupChoices ? (
              <input type="hidden" name="groups_posted" value="1" />
            ) : customGroups.length > 0 ? (
              <p className="text-sm text-ink/70">Groups: {customGroups.map((g) => g.label).join(', ')}</p>
            ) : null}
            {isCouple ? (
              <>
                <K.Locked label={hasSides ? 'Role in wedding' : 'Role'} value={roleWord} note="Foundation · locked" />
                <input type="hidden" name="role" value={guest.role} />
              </>
            ) : standingInFor ? (
              /* 🧍 A PROXY WEARS THE ROLE THEY STAND IN FOR — shown as inherited, read-only on this card (controller's design:
                 "role, dress code and call time shown as inherited, from <role holder>'s role"). Their own stored role is
                 carried, never rewritten; the extras are not posted, so `updateGuest` leaves them as they are. */
              <>
                <K.Locked
                  label={hasSides ? 'Role in wedding' : 'Role'}
                  value={standingInFor.roleWord}
                  note={`Standing in · from ${standingInFor.name}’s role`}
                />
                <input type="hidden" name="role" value={guest.role} />
              </>
            ) : (
              <K.Cols className="space-y-1">
                {/* 🎭 ONE Role dropdown, several ticked (owner 2026-10-20): the first is `role` (main — it decides the
                    section), the rest `extra_roles` — "Also serves as" is gone. */}
                <input type="hidden" name="extra_roles_posted" value="1" />
                <K.Roles
                  label={hasSides ? 'Role in wedding' : 'Role'}
                  about={isIncWedding ? 'INC note: non-member principal sponsors (Ninong/Ninang) are limited to one pair. Member sponsors aren’t capped.' : undefined}
                  value={[guest.role, ...extraRolesNow].join(',')}
                  options={roleOptions}
                  solo={SINGLETON_GUEST_ROLES}
                />
                {/* 🏷 The role's and the section's own words are renamed on the List's selected header now (R4 slice 4,
                    owner 2026-10-29: "the renaming of that group will be removed since it will be set on when the
                    highlighted group/role is pressed") — `section-head-toolbar.tsx`. The card keeps the role PICK. */}
                {/* 🧍 "Proxy ▾" — only for a guest who HOLDS A ROLE (owner: "this only works if they have role and not guest"). */}
                {ProxyRow && proxy && (proxy.offer || representedBy || proxy.unread) ? (
                  <ProxyRow eventId={eventId} guestId={guest.guest_id} firstName={callName} proxy={proxy} variant={variant} />
                ) : null}
              </K.Cols>
            )}
            {/* ✉ Carried, never shown: no email to guests (owner 2026-09-30).
                `updateGuest` writes every column it reads, so a dropped input
                would erase the address a guest's own account linked with. */}
            <input type="hidden" name="email" value={guest.email ?? ''} />
            {/* Chinese / Tsinoy rites only. Fails CLOSED: a refused ceremony read
                degrades to null and this hides. */}
            {showTeaCeremony ? (
              <K.Field
                id="seniority_rank"
                label="Tea-ceremony order"
                type="number"
                defaultValue={guest.seniority_rank !== null ? String(guest.seniority_rank) : ''}
                placeholder="Lower serves first"
              />
            ) : (
              // Hidden ≠ cleared: this form posts every column, so a field that
              // is not rendered is a field that gets written as null.
              <input
                type="hidden"
                name="seniority_rank"
                value={guest.seniority_rank !== null ? String(guest.seniority_rank) : ''}
              />
            )}
            {/* 🚨 RELATION IS CARRIED, NOT EDITED (owner 2026-09-22) — the
                tea-ceremony page still reads it; see the-card-posts-every-column. */}
            <input type="hidden" name="relation" value={guest.relation ?? ''} />
          </K.Fold>

          {/* 🕯 3–7 are not drawn for a guest who passed away — what they post is carried, unchanged (`AwayCarriers`). */}
          {away ? (
            <AwayCarriers
              guest={guest}
              plusOneCount={plusOne ? '0' : String(seats)}
              initialInvited={initialInvited}
              chapters={inviteChapters && inviteChapters.chapters.length > 0 ? inviteChapters : null}
            />
          ) : (
          <>
          {/* ══ 3 · ADDITIONAL GUESTS — their extra seats and who fills them (out of RSVP, owner 2026-10-23) ══════════ */}
          {isCouple ? null : (
            <K.Fold summary="Plus-ones" handle="Additional Guests" value={extraSummary}>
              {/* ⚖ Owner 2026-09-21: "+1 per guest can be up to number 4". */}
              {plusOne ? (
                /* 🚫 A +1 CANNOT HAVE THEIR OWN +1 (owner 2026-10-21) — no Extra seats pick, one quiet line, and 0 is
                   posted (the server refuses more: `checkExtraSeats`). lib/a-plus-one-brings-no-plus-one.test.ts */
                <>
                  <input type="hidden" name="plus_one_count" value="0" />
                  <K.Fact field="plus_one_count" label="Extra seats" value="None" where={A_PLUS_ONE_BRINGS_NO_ONE} />
                </>
              ) : (
                <K.Pick
                  name="plus_one_count"
                  label="Extra seats"
                  value={String(seats)}
                  options={PLUS_ONE_CHOICES.map((n) => ({ key: String(n), label: n === 0 ? 'None' : `+${n}` }))}
                />
              )}
              {/* 🪑 EVERY SEAT IS A LINE (2026-10-22: a guest with two +1s read "no +1 added yet"), numbered by seat; a
                  refused read says so — a failure is never drawn as the empty state (`plusOneLines`, guest-card-data.ts). */}
              {plusOne ? null : plusOneLines === null ? (
                <p className="rounded-lg bg-warn-50/70 px-3 py-2 text-xs text-warn-900">Couldn’t read this guest’s +1s — refresh to see them.</p>
              ) : plusOnePeople && plusOnePeople.length > 0 ? (
                /* 🪪 ONE CARD PER +1 (owner-approved prototype `guest_card_groups_and_papic_2026-10-23.html`): their initials, their
                   name — or that it is still to come — "+1 of <their guest> · <their reply>", and a tap opens THEIR card. */
                <ul className="divide-y divide-ink/10" data-guest-plus-ones="">
                  {plusOnePeople.map((seat) => (
                    <li key={seat.guestId}>
                      <Link
                        href={variant === 'panel' ? `/dashboard/${eventId}/guests?inspect=${seat.guestId}` : `/dashboard/${eventId}/guests/${seat.guestId}`}
                        className="sn-press flex min-h-[52px] items-center gap-2.5 py-2"
                        data-guest-plus-one={seat.guestId}
                      >
                        <span aria-hidden className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-sn-accent/10 text-xs font-semibold text-sn-accent">
                          {seat.name ? seatInitials(seat.name) : '+1'}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink">{seat.name ?? 'Name to come'}</span>
                          <span className="block truncate text-xs text-ink/55">
                            +1 of {callName} · {CARD_RSVP_WORDS[seat.status]}
                          </span>
                        </span>
                        <span aria-hidden className="text-ink/40">
                          ›
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : plusOneLines.length > 0 ? (
                <div className="space-y-0.5 rounded-lg bg-success-50/70 px-3 py-2 text-xs text-success-900">
                  {plusOneLines.map((line, i) => (
                    <p key={i}>
                      +{i + 1}: {line}
                    </p>
                  ))}
                </div>
              ) : guest.plus_one_allowed ? (
                <p className="rounded-lg bg-warn-50/70 px-3 py-2 text-xs text-warn-900">Allowed, but no +1 added yet.</p>
              ) : null}
            </K.Fold>
          )}

          {/* ══ 4 · RSVP STATUS — the answer, to what, what they eat, and what they wrote ══════════════════════════════
              🔴 It OPENS BY ITSELF when the guest wrote a note, so a host never has to guess to open it (owner 2026-10-23:
              the note left its block outside the rows for this one; the promise is the same). */}
          <p className="sn-eye px-0.5 pb-1 pt-4" data-card-group="event">
            For the event
          </p>
          <K.Fold summary="Reply" handle="RSVP Status" value={rsvpSummary} open={Boolean(guest.guest_note?.trim())}>
            {isCouple ? (
              <>
                <p className="text-sm font-medium text-success-800">Attending · always</p>
                <p className="text-xs text-ink/50">The couple is the foundation of the event.</p>
                {/* 🔴 AND NO "Answer recorded" LINE: the action coerces bride and
                    groom to attending, so their stamp only says when a host saved. */}
                <input type="hidden" name="rsvp_status" value="attending" />
              </>
            ) : representedBy ? (
              /* 🧍 THE PAIR'S ANSWER IS THE PROXY'S — "Represented by <proxy> ›" (tap opens their card). The holder's own stored
                 answer is carried unchanged, so removing the proxy restores it exactly. */
              <>
                <div className="flex min-h-[52px] items-center gap-2.5" data-guest-represented-by={representedBy.guestId}>
                  <span className="text-sm text-ink/70">Reply</span>
                  <Link
                    href={variant === 'panel' ? `/dashboard/${eventId}/guests?inspect=${representedBy.guestId}` : `/dashboard/${eventId}/guests/${representedBy.guestId}`}
                    className="sn-press ml-auto min-w-0 truncate text-sm font-medium text-sn-accent"
                  >
                    {representedByWords(representedBy.name)} ›
                  </Link>
                </div>
                <p className="text-xs text-ink/50">
                  Counted once, as {representedBy.name} · {CARD_RSVP_WORDS[representedBy.rsvp]}
                </p>
                <input type="hidden" name="rsvp_status" value={guest.rsvp_status} />
              </>
            ) : (
              /* Attending · No reply · Not coming (owner 2026-09-30 — no Maybe).
                 A guest who already answered Maybe keeps it listed, so opening
                 the card never rewrites their answer. */
              <K.Pick
                name="rsvp_status"
                label="Reply"
                value={guest.rsvp_status}
                options={RSVP_OPTIONS.filter((v) => v !== 'maybe' || guest.rsvp_status === 'maybe').map((v) => ({
                  key: v,
                  label: CARD_RSVP_WORDS[v],
                }))}
              />
            )}
            {/* "Recorded", not "replied" — three of the column's four writers are
                host-side. Only when there IS one, and 🔴 never for the couple. */}
            {!isCouple && recordedAt ? (
              <p className="text-xs text-ink/50" data-reply-set-by={guest.rsvp_set_by ?? ''}>
                Answer recorded {recordedAt}
                {replyMarkedByHost(guest) ? ' · Marked by you' : ''}
              </p>
            ) : null}

            {inviteChapters === undefined || (inviteChapters && inviteChapters.chapters.length === 0) ? (
              /* Smart defaults by role · locked 2026-05-23 PM — changing the
                 Role snaps these to that role's usual set. An event with no chapter on its invitation (and the Maker's
                 cards, which read none) keeps the five fixed chips. */
              <K.InvitedTo roleSelectId="role" initialRole={guest.role} initialBlocks={initialInvited} />
            ) : (
              <>
                {/* ✉ INVITED TO ▾ — THE EVENT'S CHAPTERS (owner 2026-11-02, DECISION_LOG "PER-GUEST "INVITED TO" CHAPTERS").
                    Ticked = on their invitation; default all, so a guest nobody touched keeps all. The five fixed chips are
                    not chapters: carried unchanged, so a save never clears them. */}
                {initialInvited.map((b) => (
                  <input key={b} type="hidden" name={`invited_${b}`} value="on" />
                ))}
                {inviteChapters ? (
                  <>
                    <input type="hidden" name="invited_chapters_posted" value="1" />
                    <K.Pick
                      name="invited_chapters"
                      label="Invited to"
                      multi
                      value={inviteChapters.chapters
                        .filter((c) => !inviteChapters.notInvited.includes(c.block_id))
                        .map((c) => c.block_id)
                        .join(',')}
                      options={inviteChapters.chapters.map((c) => ({ key: c.block_id, label: c.label }))}
                      emptyText="Pick a part"
                      about="The parts of the day on their invitation. They reply to, see and are counted for only the parts ticked — untick one they are not coming to (e.g. after party only)."
                    />
                  </>
                ) : (
                  <K.Fact field="invited_chapters" label="Invited to" value="Couldn’t read" where="Refresh to change which parts they are invited to." />
                )}
              </>
            )}

            {/* 🔑 DIETARY BELONGS WITH MEAL — owner 2026-09-22. */}
            <K.Cols className="grid grid-cols-2 gap-2.5">
              <K.Pick
                name="meal_preference"
                label="Meal"
                value={guest.meal_preference ?? 'no_preference'}
                options={MEAL_OPTIONS.map((v) => ({ key: v, label: MEAL_LABELS[v] }))}
              />
              <K.Field
                id="dietary_restrictions"
                label="Dietary"
                defaultValue={guest.dietary_restrictions ?? ''}
                placeholder="halal · nut allergy · …"
              />
            </K.Cols>

            {/* 🔴 The guest's own message. Read-only: it is theirs, not yours to edit — and the row it is in opens by itself. */}
            {guest.guest_note?.trim() ? (
              <div className="space-y-1.5 border-l-2 border-ink/15 pl-3" data-guest-own-note="">
                <span className="block text-[11px] font-semibold uppercase tracking-[0.08em] text-ink/50">
                  A note from {callName}
                </span>
                <p className="whitespace-pre-wrap font-display text-[15px] italic text-ink/80">“{guest.guest_note}”</p>
                <p className="text-xs text-ink/50">They wrote this when they replied. Only they can change it.</p>
              </div>
            ) : null}
          </K.Fold>

          {/* ══ 6 · SEAT PLAN — the table, in place (never "go edit elsewhere") ════════════════════════════════════════ */}
          <K.Fold summary="Seat" handle="Seat Plan" value={seatSummary} unread={seatUnread === true}>
            {representedBy ? (
              /* 🧍 The role's seat moved to the proxy (`the_proxy_takes_the_seat`) — the holder is not seated twice. */
              <p className="text-sm text-ink/70" data-guest-seat-is-the-proxys="">
                {representedBy.name} sits in this seat — change it on their card.
              </p>
            ) : tables && !guest.passed_away && (guest.rsvp_status !== 'declined' || proxy?.namedByGuest) ? (
              <>
                {/* 🪑 "Table 1 · Seat 2 · At their table: …" + Seating ›, the Table dropdown (kept) and Priority (seat plan 2a,
                    drawing `guest-card-light`). Inside seating its picks wait for Done (`guest-card-seat.tsx`). */}
                <GuestCardSeat
                  guestId={guest.guest_id}
                  seatedAt={seatedAt}
                  seatNumber={typeof seatNumber === 'number' ? seatNumber : null}
                  seatTableId={seatTableId}
                  tables={tables}
                  priority={guest.seating_priority ?? null}
                  Pick={K.Pick}
                />
                {/* 🪑 Who placed this seat (owner 2026-10-29, lib/seat-why.ts): "You placed Ana here · yesterday" ·
                    "Auto arrange placed Ana here · today". Not recorded → nothing. */}
                {seatTableId && data.seatPlaced ? (
                  <p className="text-xs text-ink/60" data-guest-seat-placed-by={data.seatPlaced.by}>
                    {seatWhyWords({ placed_by: data.seatPlaced.by, placed_at: data.seatPlaced.at }, typedName.first_name || 'them')}
                  </p>
                ) : null}
                {/* 🪑 Their seat, the way THEY will see it (owner 2026-11-01): the couple's 2D · 3D · Both, their table lit, tap for
                    full screen — read when drawn, never with the card. */}
                {seatTableId ? <GuestSeatPreview eventId={eventId} guestId={guest.guest_id} firstName={typedName.first_name || 'They'} /> : null}
              </>
            ) : (
              <p className="text-sm text-ink/70">{seatSummary}</p>
            )}
            {/* 👗 NO ATTIRE PICK (owner 2026-10-20: "the attire depends on the dress code of their role"). What they wear
                in the 3D seat plan is said, read from their role's dress code (`guestOutfitWords`) — where it is set is
                plain words, never a link. Nothing is posted: `guests.attire` stays as stored. A refused read says nothing. */}
            {outfit ? <K.Fact field="attire" label="Attire · 3D seat plan" value={outfit.wear} where={outfit.from} /> : null}
            {/* 🧍 A proxy arrives at the role's call time — said where it comes from. */}
            {standingInFor?.callTime ? (
              <K.Fact field="call_time" label="Call time" value={standingInFor.callTime} where={`From ${standingInFor.name}’s role`} />
            ) : null}
          </K.Fold>

          {/* ══ 5 · PAPIC — their camera and their face (owner 2026-10-23; today's "Photos" folds in here) ════════════════
              🔒 THE THREE FACE SWITCHES ALWAYS SHOW AND ALWAYS SAVE (owner 2026-10-23, "Always show them"). They are not
              Papic's: they also govern the public story and recap (`consent-veto.ts`) and the withdrawal blur
              (`face-blur.ts`), and `updateGuest` is the ONLY writer of `photo_consent = false` in the product. The event's
              Papic OFF replaces ONLY "Their camera ▾" — with one line, "Papic is off · Turn on ›", whose door lands on the
              switch (`papicSwitchHref`) and is drawn only for a viewer who can press it (`forTheCouple`). */}
          <K.Fold summary="Photos" handle={papicRow ? 'Papic' : 'Photos'} value={papicSummary}>
            {!storeShell && papicRow?.access === 'off' ? (
              <K.Door label="Their camera" value="Papic is off" href={papicRow.door ?? null} action="Turn on" data="card-papic-off" />
            ) : !storeShell && papicRow?.access === 'unknown' ? (
              <p className="rounded-lg bg-warn-50/70 px-3 py-2 text-xs text-warn-900" data-papic-unknown="">
                Couldn’t check whether Papic is on — refresh to see their camera.
              </p>
            ) : cameraUnread ? (
              <p className="rounded-lg bg-warn-50/70 px-3 py-2 text-xs text-warn-900" data-papic-camera-unread="">
                Couldn’t read their camera — refresh to set it.
              </p>
            ) : papicRow?.access === 'on' && papicRow.ceiling !== undefined && PapicCamera ? (
              /* "Their camera ▾" — Shares with everyone · A set number · No camera (`papic_set_guest_spend_ceiling`). */
              <PapicCamera eventId={eventId} guestId={guest.guest_id} ceiling={papicRow.ceiling} />
            ) : null}
            {/* 📐 THE PROTOTYPE'S ORDER (`guest_card_groups_and_papic_2026-10-23.html`, frame 3): Blur · Tag · Keep out — the
                guest's own wishes, said as theirs (owner review 2026-10-23: "Wants to be tagged in photos", not "Tag them").
                Salamisim P2 (iteration 0012) — the Live Photo Wall then needs a
                server-baked blur on EVERY projected photo, fail-closed.
                🍎 `data-web-only`: the Live Photo Wall is a paid web extra the
                iPhone app does not offer (its page is refused there), so the app
                does not name it. The switch stays in the form, so its saved
                answer still posts. Held by `lib/the-app-names-no-paid-service.test.ts`. */}
            <div data-web-only="">
              <K.Toggle
                name="faceblock_enabled"
                defaultChecked={guest.faceblock_enabled}
                label="Wants their face blurred on Memory lane"
                note="FaceBlock — blurs every face in the shot"
              />
            </div>
            <K.Toggle
              name="photo_consent"
              defaultChecked={guest.photo_consent}
              label="Wants to be tagged in photos"
              note="Their consent (RA 10173)"
            />
            {/* Minor safeguard (DPIA BV-8, 2026-07-05) — a host attestation. */}
            <K.Toggle
              name="face_recognition_excluded"
              defaultChecked={guest.face_recognition_excluded}
              label="Stays out of face recognition"
              note="e.g. a minor"
            />
          </K.Fold>

          {/* ══ 7 · NOTE FOR THEM · PRIVATE NOTE — one group, two fields, as the owner wrote it ═══════════════════════════
              💌 The note FOR them (owner 2026-10-20, DECISION_LOG "A NOTE FOR ONE GUEST"): shown on their own Me, under Your
              role — to them and nobody else (`lib/guest-host-note.ts`). Beside it the couple's own, said plainly which one the
              guest reads. */}
          <K.Fold summary="Notes" handle="Note for them · Private note" value={notesSummary} emptyValue="None">
            <K.Field
              id="host_note_for_guest"
              long
              maxLength={HOST_NOTE_MAX}
              label="Note for them · they see it"
              defaultValue={guest.host_note_for_guest ?? ''}
              about={`${callName} sees this on their invitation, under their role. No other guest does.`}
            />
            <K.Field
              id="notes"
              long
              label="Private note · only you"
              defaultValue={guest.notes ?? ''}
              about={`Only you and your co-hosts see this. ${callName} never sees it.`}
            />
            {/* Said out loud (behind the row's ⓘ), because until 2026-08-06 it was the opposite of true. */}
          </K.Fold>
          </>
          )}
        </div>
      </AutosaveForm>

        {/* ══ 8 · ACCESS — its own actions, so OUTSIDE the autosave form (a nested <form> is invalid HTML). ══════════
            🕯 Not drawn for a guest who passed away — the Account row and the Give / Take back doors with it. It posts nothing
            with the card, so nothing needs carrying. */}
        {away ? null : (
        <K.Fold summary="Access" value={accessSummary || null} emptyValue="—">
          {/* A refused read (access === null) shows nothing, never "Guest only". */}
          {access ? (
            <GuestAccessControl
              eventId={eventId}
              guestId={guest.guest_id}
              firstName={callName}
              initial={access}
              canManage={canManageAccess}
              linked={linked}
              Pick={AccessPick}
            />
          ) : null}
          {helperAccess ?? null}
          {/* 🔑 ACCOUNT, ONE LINE (owner 2026-11-02) — what it means is the ⓘ. */}
          {linked === null ? null : (
            <FormRow
              name="Account"
              about={{ words: linked ? 'Unlink account is in the ⋯ menu at the top.' : 'When they link their Setnayan account, it shows here — and Access opens on this card.' }}
              data="card-account"
              attrs={{ 'data-unlink-account': '' }}
            >
              <span className="min-w-0 truncate text-[14px] text-ink/70">
                {linked ? `Linked${linkedAccount?.email ? ` — ${linkedAccount.email}` : ''}` : 'Not linked'}
              </span>
            </FormRow>
          )}

          {/* ── The careful actions — explicit, never autosaved, each its own
              <form>. THE SECOND TAP IS THE GUARD on Remove. */}
          {isCouple ? (
            /* ✉ THE ONE EMAIL LEFT, AND ONLY HERE — a couple row (owner
               2026-09-30: no email to GUESTS). It is the only way the
               partner's own bride / groom row can be claimed by their
               account (a couple seat refuses every other link;
               lib/seat-link-approval.ts). Never offered while linked. */
            canManageAccess && !linkedAccount && guest.email ? (
              <div className="space-y-2 border-t border-ink/10 pt-3">
                <form action={partnerLinkAction} data-partner-sign-in="">
                  <K.Submit pendingLabel="Sending…">{`Send ${guest.first_name} their sign-in link`}</K.Submit>
                </form>
              </div>
            ) : null
          ) : (
            /* 🔁 GIVE THIS SPOT (owner 2026-09-26) and TAKE THIS SEAT BACK (owner ruling 2026-08-06: "the couple has full
               control of their guests") — one line, side by side, Give opening on a tap and only while they have not
               replied (owner 2026-11-02). Both ride the release door (`swap_name` = give the spot). */
            <GuestSeatDoors name={name} canGive={guest.rsvp_status === 'pending'} releaseAction={releaseAction} />
          )}
        </K.Fold>
        )}

        {/* ══ MORE — the rare and heavy things, in ONE row that opens (owner-approved drawing `guests_redesign_2026-11-20_fable.html`
            § 3, "Yes, build it" 20 Nov 2026: *"Rare and heavy things sit under More: Not counted for, Passed away, Reset or
            delete"* — each with its ⓘ). Moved, not re-made: every control below is the shipped one, and the two that post
            with the card still do, by `form=` (a closed fold is out of reach, never out of the form). 🕯 It opens by itself
            for a guest who passed away — the switch that brings them back is the first thing there.
            🤫 NOTHING on its right (owner, 29 Nov 2026, C12a): no "Not counted · Passed away · Delete", no "Can't be removed".
            The row is a door, not a list of what is behind it. Held by `the-guest-card-is-the-20-nov-card.test.ts` (test 4). ══ */}
        <K.Fold
          summary="More"
          value=""
          open={away}
          last
        >
        {/* ══ 8b · NOT COUNTED FOR ▾ — a guest who COMES but is left out of one booked service's headcount (owner 2026-11-02:
            "a dropdown above passed away … it will list all booked services to pick if they are not counted"). Directly ABOVE
            Passed Away and, like it, outside the autosave form, posting with it by `form=`. Ticks keep the list open; Done
            closes it (the shared PickMenu). Never for the couple, nor a guest already not counted at all (passed away);
            not drawn while nothing is booked, nor when the read was refused — no marker then, so nothing is changed. ═══ */}
        {/* 🔒 GREYED, NEVER HIDDEN (owner 2026-11-13, "same on guest card"): with no supplier priced per head yet — or the
            read refused, said as such — the row still shows, greyed and unpressable. It posts NOTHING: a decoy name, a
            form id that does not exist, and no NOT_COUNTED_POSTED marker, so no save can clear what is stored. */}
        {!isCouple && !guest.passed_away && (!notCounted || notCounted.services.length === 0) ? (
          <div aria-disabled="true" className="pointer-events-none select-none opacity-50" data-card-not-counted-none="">
            <K.Pick
              name="not_counted_unavailable"
              label="Not counted for"
              form="guest-not-counted-unavailable"
              value=""
              options={[]}
              emptyText={notCounted ? 'Shows once a supplier is priced per guest' : 'Couldn’t load your suppliers'}
            />
          </div>
        ) : null}
        {isCouple || guest.passed_away || !notCounted || notCounted.services.length === 0 ? null : (
          <div data-card-not-counted="">
            {/* 📏 The row FIRST, its marker after it (owner 2026-11-04: "i see a double line in between access and not counted
                for"): a Form row drops its own top rule only as its box's first child (`first:border-t-0`). Behind the hidden
                marker it was not first, so its rule drew under Access's — two hairlines. The Pick is the first child of the
                result's own box, and the marker follows that box. */}
            {/* 🧮 Every supplier on the event priced per head, booked or not (owner 2026-11-04) — the hint says which: "<shop> ·
                Booked" · "<shop> · Quoted · applies once booked". The line under it is the count the tick makes. */}
            <NotCountedResult
              services={notCounted.services}
              saved={notCounted.picked}
              field={NOT_COUNTED_FIELD}
              meal={guest.meal_preference ?? null}
              mealForm={formId}
              self={{
                attending: guest.rsvp_status === 'attending' && !guest.represented_by_guest_id, // passed_away is already ruled out above
                roles: [guest.role, ...(guest.extra_roles ?? [])],
                groupIds: ownPicked,
                firstName: guest.first_name?.trim() || name,
              }}
            >
              <K.Pick
                name={NOT_COUNTED_FIELD}
                label="Not counted for"
                multi
                form={formId}
                value={notCounted.picked.join(',')}
                options={notCounted.services.map((s) => ({ key: s.id, label: s.label, hint: serviceHint(s) }))}
                emptyText={COUNTED_FOR_ALL}
                about={NOT_COUNTED_ABOUT}
              />
            </NotCountedResult>
            <input type="hidden" name={NOT_COUNTED_POSTED} value="1" form={formId} />
          </div>
        )}

        {/* ══ 9 · PASSED AWAY — listed, never counted (owner 2026-09-25; out of Details, 2026-10-23). Never offered for the
            couple — `updateGuest` refuses it for them too. It posts with the autosave form (`form={formId}`). ═════════ */}
        {isCouple ? null : (
          /* 📐 THE SWITCH IS THE ROW (owner-approved prototype `guest_card_groups_and_papic_2026-10-23.html`): no fold to open —
             one yes / no, drawn where the row is, a hairline under it like every group — but only while a group follows: the
             Maker's cards hand no Delete, and there the card's own bottom rule is the line (two would touch). */
          <div data-card-passed-away="">
            <K.Toggle
              name="passed_away"
              form={formId}
              defaultChecked={guest.passed_away === true}
              label="Passed away"
              note="Kept on the list as “the late …”. Not counted, seated or sent an invitation."
              soft
            />
          </div>
        )}

        {/* ══ RESET OR DELETE — the last row of More (out of the ⋯, owner 2026-10-23; into More, 20 Nov 2026): the shipped
            warning, its button the second tap, and Undo. The couple's rows say why they stay. A surface that hands no
            Delete draws none. What each does is the row's ⓘ. ══ */}
        {isCouple ? (
          <FormRow name="Reset or delete" about={{ words: 'Foundation of the event — can’t be reset or removed.' }} data="card-delete">
            <span className="min-w-0 truncate text-[14px] text-ink/60">Can’t be removed</span>
          </FormRow>
        ) : DeleteControl ? (
          /* 🔄 RESET OR DELETE (owner 2026-10-26: "(RESET) (DELETE)"; one dropdown since the 20 Nov drawing). A +1 seat
             answers through its guest, so its card keeps Delete / Release alone. */
          <FormRow
            name={seatWithNoName ? 'Release seat' : canReset ? 'Reset or delete' : 'Delete'}
            data={canReset ? 'card-reset-delete' : 'card-delete'}
            about={
              seatWithNoName
                ? { words: 'Their seat goes at once, and their guest’s +1 count goes down by one. You can undo it right after.' }
                : {
                    words: (
                      <span className="block space-y-1.5" data-card-delete-says="">
                        {canReset ? <span className="block">Both ask first, and both can be undone right after.</span> : null}
                        {canReset ? (
                          <span className="block" data-card-reset-says="">
                            Reset: Their reply and what they typed in it are cleared, as if never opened. Their link, QR and seat stay.
                          </span>
                        ) : null}
                        <span className="block">
                          {canReset ? 'Delete: ' : null}
                          {seats > 0
                            ? 'Their QR and link stop working. Their +1’s seat goes too. You can undo it right after.'
                            : 'Their QR and link stop working. You can undo it right after.'}
                        </span>
                      </span>
                    ),
                  }
            }
          >
            {/* The prototype's words (`guest_card_groups_and_papic_2026-10-23.html`), inside the ⓘ — all but its last clause:
                the prototype says "This can be undone for a day", and the shipped Undo is the toast's, open for SIX SECONDS
                (`undo-store.ts` UNDO_WINDOW_MS). A promise of a day would be false, so it says what is true. */}
            <DeleteControl eventId={eventId} guestId={guest.guest_id} guestName={name} seatWithNoName={seatWithNoName} resettable={canReset} />
          </FormRow>
        ) : null}
        </K.Fold>
      </div>
    </div>
  );
}

// ── local pieces ────────────────────────────────────────────────────────────

/**
 * 🕯 WHAT THE HIDDEN PARTS POST, CARRIED (a guest who passed away — `away` above). The very names and values their controls
 * post when drawn, so the card's form is the same form either way: a save while they are hidden, and the save that switches
 * Passed Away back off, write nothing over what is stored. Not carried: the Table (never drawn for them —
 * `updateGuest` will not seat them either) and Papic's camera (its own action, never the form).
 */
function AwayCarriers({
  guest,
  plusOneCount,
  initialInvited,
  chapters,
}: {
  guest: GuestCardData['guest'];
  plusOneCount: string;
  initialInvited: readonly string[];
  chapters: { chapters: { block_id: string }[]; notInvited: string[] } | null;
}) {
  return (
    <div hidden data-guest-card-away-carriers="">
      <input type="hidden" name="plus_one_count" value={plusOneCount} />
      <input type="hidden" name="rsvp_status" value={guest.rsvp_status} />
      {initialInvited.map((b) => (
        <input key={b} type="hidden" name={`invited_${b}`} value="on" />
      ))}
      {chapters ? (
        <>
          <input type="hidden" name="invited_chapters_posted" value="1" />
          <input
            type="hidden"
            name="invited_chapters"
            value={chapters.chapters
              .filter((c) => !chapters.notInvited.includes(c.block_id))
              .map((c) => c.block_id)
              .join(',')}
          />
        </>
      ) : null}
      <input type="hidden" name="meal_preference" value={guest.meal_preference ?? 'no_preference'} />
      <input type="hidden" name="dietary_restrictions" value={guest.dietary_restrictions ?? ''} />
      {guest.faceblock_enabled ? <input type="hidden" name="faceblock_enabled" value="on" /> : null}
      {guest.photo_consent ? <input type="hidden" name="photo_consent" value="on" /> : null}
      {guest.face_recognition_excluded ? <input type="hidden" name="face_recognition_excluded" value="on" /> : null}
      <input type="hidden" name="host_note_for_guest" value={guest.host_note_for_guest ?? ''} />
      <input type="hidden" name="notes" value={guest.notes ?? ''} />
    </div>
  );
}

/** A +1's initials for their card's avatar — the first letter of the first and the last word ("Ana Cruz" → "AC"). */
function seatInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase() || '+1';
}
