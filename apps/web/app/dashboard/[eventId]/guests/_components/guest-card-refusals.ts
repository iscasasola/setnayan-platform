import { THIS_IS_ME_REFUSAL_COPY } from '@/lib/creator-couple-row';

export const GUEST_CARD_ERROR_COPY: Record<string, string> = {
  missing_name: 'Please enter both first and last name.',
  // ✉ "Invited to ▾" (owner 2026-11-02) — a guest is on at least one part of the day.
  invited_to_none: 'Keep at least one part of the day ticked — to take them off the list, use Delete.',
  invited_to_failed: 'Which parts they are invited to could not be saved just now — the rest was saved. Please try again.',
  // 🔒 The hosts' private note (lib/guest-private-note.server.ts): it goes first, so nothing else was written either.
  note_failed: 'Your private note could not be saved just now, and nothing else on this card was changed. Please try again.',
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
  // Their old link already stopped working by then, so it never says "nothing was changed".
  swap_half: 'Their old link and QR no longer work, but the spot was not given away yet. Please press Give again.',
  release_failed: 'This seat could not be taken back just now — nothing was changed. Please try again.',
  release_half: 'Their old link and QR no longer work, but their account still holds the seat. Please try again.',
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
