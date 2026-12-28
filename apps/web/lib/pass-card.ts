/**
 * apps/web/lib/pass-card.ts — THE PASS CARD A GUEST SAVES, the pure half.
 *
 * Owner, verbatim 2026-09-29, pointing at the guest's Me screen: *"make sure
 * the file they save the QR Card with the information of the guest. so when
 * they save multiple QR Codes, it is easy. this should be a 4:3 portrait
 * digital image. which can also be added on the prints"* — and, the same
 * thread: *"only accepted accounts get their images"* · *"no pass for those
 * who cannot come"* · *"can we also create a zip file to download all? (PRO
 * feature)"* · *"downloading them individually is free"*. The zip is FREE since
 * 2026-10-22 (owner "yes", DECISION_LOG "THE DIGITAL TICKET ZIP IS FREE": it is
 * how couples hand out tickets — readiness, not personalization).
 *
 * So "Save" hands over a CARD, not a bare QR: 1080 × 1440 px (3 wide × 4 tall),
 * the couple's mark and names, the event and date, the guest's name big, their
 * facts (`lib/guest-pass.ts` — never an invented table), the QR large, "Scans
 * once at the door". The SAME drawing is a print format (`PRINT_FORMATS
 * ['phone-card']`) — one layout, two outputs (`layoutPassCard` in
 * lib/print-layout.ts), never two drawings.
 *
 * This file decides, and draws nothing:
 *   · WHO GETS A CARD (`passCardEligibility`) — accepted, and coming;
 *   · WHO MAY FETCH ONE (`decidePassCardAccess`) — that guest, or the guest who
 *     brought them;
 *   · WHAT THE FILE IS CALLED (`passCardFileName`, `passCardsZipFileName`).
 *
 * Pure: no I/O, no clock — the Node test runner executes every branch.
 */
import { knownEventDay } from '@/lib/event-date-words';

/** Where a guest's (or a host's) card is fetched — `?guest=<id>` for a plus-one. */
export const PASS_CARD_ROUTE = '/api/guest/pass-card';
/** The guest's bare QR code (cookie- or seat-authenticated PNG). */
export const GUEST_QR_ROUTE = '/api/guest/qr';

/**
 * 🔑 A4-B11 (owner, final check Add 34): a pass route that names its event, so a SIGNED-IN account holding the seat
 * (and no invite-link cookie) gets its own card or code — `readGuestSessionForPassRoute`. Keeps any query already on it.
 */
export function passRouteForEvent(route: string, eventId: string): string {
  return `${route}${route.includes('?') ? '&' : '?'}event=${encodeURIComponent(eventId)}`;
}
/** The couple's zip of every card (free since 2026-10-22) — `?event=<id>`. */
export const PASS_CARDS_ZIP_ROUTE = '/api/guest/pass-card/all';

/**
 * 🔤 EVERY USER-FACING WORD FOR THE CARD, IN ONE PLACE — a rename is a change to
 * this object and nothing else: the buttons, the lines, the filenames and the
 * zip's name all read it.
 *
 * 🎫 IT IS A TICKET (owner 2026-09-29, DECISION_LOG "OWNER ANSWERS — TEN OPEN
 * QUESTIONS" (4): *"Digital ticket"*): the saved PNG is a **Digital ticket**,
 * the PDF a **Printed ticket**; the guest reads "Your ticket" / "Save my
 * ticket"; the couple "Download all tickets (.zip)". Never "pass", "pass image"
 * or "QR card" (prototype guest_ticket_flow_2026-09-29.html, rule 9).
 */
export const PASS_CARD_WORDS = {
  /** The thing, singular / plural ("ticket" / "tickets"). */
  noun: 'ticket',
  plural: 'tickets',
  /** The saved PNG, and the printed PDF. */
  digitalTicket: 'Digital ticket',
  printedTicket: 'Printed ticket',
  /** The guest's own heading. */
  yours: 'Your ticket',
  /** The ticket design's corner label. */
  kind: 'Guest ticket',
  saveOwn: 'Save my ticket',
  saveAll: 'Save all tickets',
  saveOf: (first: string) => `Save ${first}’s ticket`,
  /** The couple's per-guest download (free). */
  downloadOne: 'Download ticket (PNG)',
  /** The couple's zip of every card (free since 2026-10-22). */
  downloadAll: 'Download all tickets (.zip)',
  /** The Prints panel's block and its two outputs (owner: "print outs are PDF. digital versions are png"). */
  section: 'The ticket guests save',
  style: 'Ticket style',
  digital: 'Digital ticket (PNG)',
  print: 'Printed ticket (PDF)',
  /**
   * 🍎 The Apple Wallet pass (lib/wallet-pass.ts). The button is Apple's own
   * badge, unmodified (Apple's rules); this is its accessible name and the
   * words of the plain button shown until the badge artwork is in the repo.
   */
  appleWallet: 'Add to Apple Wallet',
  /** Inside Messenger on an iPhone: the Add-pass sheet does not open there. */
  appleWalletInApp: 'Open in Safari to add to Apple Wallet',
  /** Inside the Setnayan iOS app: the ticket opens in the app's browser sheet, where Wallet's Add sheet works. */
  appleWalletInAppSheet: 'Open my ticket to add to Apple Wallet',
  /** The route could not sign a pass (owner 2026-10-25: never a broken download) — said on its own page. */
  walletFailed: 'Couldn’t make your Wallet pass — Save my ticket instead.',
  /**
   * The guest's sign-in on this phone ended before "Add to Apple Wallet" (the route's no-session case) — the SAME words
   * "Save my ticket" says in that case (owner 2026-10-25, #6910 `PASS_REENTRY_WORDS`): one way back in, nothing bare.
   */
  walletSignedOut: 'Your sign-in on this phone ended.',
  walletGetBackIn: 'Get back in',
  walletGetBackInWhy: 'Nothing you sent is lost. Open your invitation again with your QR or by signing in, then save your ticket.',
  /** Me, from 00:00 Manila on the date (Phase A has no pushes). */
  walletTableToday: 'Your table is on your ticket now — tap Add to Apple Wallet again to put it on your pass.',
  /** The back of the pass. */
  walletAtTheDoor: 'Show this at the door.',
  walletTableLater: 'Your table appears here on the event day.',
  walletRemove: 'Tap ··· on this pass, then Remove Pass.',
} as const;

/** Where a guest's OWN Apple Wallet pass is fetched (no query — never someone else's). */
export const APPLE_WALLET_ROUTE = '/api/guest/wallet/apple';

/** The three looks, as the couple reads them in the one dropdown. */
export const PASS_CARD_DESIGN_LABEL: Record<PassCardDesignKey, string> = {
  classic: 'Classic',
  ticket: 'Ticket',
  poster: 'Photo poster',
};

/** The saved picture, in pixels. 3 : 4 portrait. */
export const PASS_CARD_PX = { w: 1080, h: 1440 } as const;

/** The print format the card is (lib/print-pieces.ts `PRINT_FORMATS`). */
export const PASS_CARD_FORMAT_ID = 'phone-card' as const;

/**
 * THE CARD'S LOOK IS ONE SWAPPABLE KEY (controller 2026-09-29: the owner is
 * choosing between three drawn designs — classic card, ticket stub,
 * photo-poster). Every caller passes a key; the layout dispatches on it
 * (`PASS_CARD_LAYOUTS` in lib/print-layout.ts). Adding a design is adding a
 * key here and a row there — the route, the filename, the access rule and the
 * print format do not change.
 */
export const PASS_CARD_DESIGNS = ['classic', 'ticket', 'poster'] as const;
export type PassCardDesign = (typeof PASS_CARD_DESIGNS)[number];
type PassCardDesignKey = PassCardDesign;
export const DEFAULT_PASS_CARD_DESIGN: PassCardDesign = 'classic';

export function passCardDesignFrom(v: unknown): PassCardDesign {
  return typeof v === 'string' && (PASS_CARD_DESIGNS as readonly string[]).includes(v)
    ? (v as PassCardDesign)
    : DEFAULT_PASS_CARD_DESIGN;
}

// ─── Who gets a card ─────────────────────────────────────────────────────────

/** The `entry_source` of a guest who asked to join and is not yet accepted
 *  (mirrors `REQUEST_ENTRY_SOURCE` in lib/guests.ts, which is server-shaped). */
const REQUEST = 'self_added_unlisted';

export type PassCardRow = {
  guest_id: string;
  event_id: string;
  deleted_at?: string | null;
  entry_source?: string | null;
  passed_away?: boolean | null;
  rsvp_status?: string | null;
  plus_one_of_guest_id?: string | null;
  qr_token?: string | null;
  /** A plus-one seat still waiting for its name ("+ TBA") — nobody to put on a card. */
  tba?: boolean;
  /** 🧍 A role holder someone stands in for — their seat is the proxy's, and so is the ticket (owner 2026-10-27). */
  represented_by_guest_id?: string | null;
};

/**
 *   pass       — accepted, and not "can't come": the card, the Save button.
 *   awaiting   — waiting in the couple's Requests (Keep or Link not pressed yet),
 *                or brought by someone who is.
 *   cannotCome — replied "can't come" (a plus-one: their own reply, else the
 *                reply of the guest who brought them). Nothing is stored or
 *                deleted — change the reply and the card comes back.
 *   none       — no such seat any more (removed, declined by the couple, passed
 *                away) or no code to put on it.
 */
export type PassCardEligibility = 'pass' | 'awaiting' | 'cannotCome' | 'none';

/** What a guest sees in the card's place. */
export const PASS_CARD_AWAITING_LINE = `Your ${PASS_CARD_WORDS.noun} appears once the couple confirms you.`;
export const PASS_CARD_CANNOT_COME_LINE = `Changed your plans? Update your reply and your ${PASS_CARD_WORDS.noun} will appear.`;

/** 🚫 Can't come, and the reply cannot be changed right now (replies not open yet, or closed): no promise to update it
 *  (walk fault F6, 8 Dec 2026 — the old line offered an update the reply form then refused). */
export const PASS_CARD_DECLINED_LINE = 'You said you can’t make it.';

export function passCardLine(e: PassCardEligibility, replyChangeable = true): string | null {
  if (e === 'cannotCome') return replyChangeable ? PASS_CARD_CANNOT_COME_LINE : PASS_CARD_DECLINED_LINE;
  return e === 'awaiting' ? PASS_CARD_AWAITING_LINE : null;
}

/**
 * 🛂 ONLY AN ACCEPTED GUEST WHO IS COMING GETS A CARD.
 *
 * `bringer` is the row of the guest who brought a plus-one — required for a
 * plus-one (a plus-one whose bringer is gone or unread has no card: we cannot
 * say they were accepted). Ignored for everybody else.
 */
export function passCardEligibility(
  row: PassCardRow | null | undefined,
  bringer?: PassCardRow | null,
): PassCardEligibility {
  if (!row || row.deleted_at || row.passed_away === true || !row.qr_token || row.tba === true) return 'none';
  // 🧍 Represented: the proxy checks in with THEIR OWN ticket; the role holder's seat is theirs now.
  if (row.represented_by_guest_id) return 'none';
  if (row.entry_source === REQUEST) return 'awaiting';
  let reply = row.rsvp_status ?? 'pending';
  if (row.plus_one_of_guest_id) {
    if (!bringer || bringer.guest_id !== row.plus_one_of_guest_id || bringer.event_id !== row.event_id) return 'none';
    if (bringer.deleted_at || bringer.passed_away === true) return 'none';
    // Plus-ones minted by an ACCEPTED bringer count as accepted; a pending
    // bringer's plus-ones wait with them.
    if (bringer.entry_source === REQUEST) return 'awaiting';
    // A plus-one follows their OWN reply when they gave one; a seat the bringer
    // named was minted `pending` — that is no reply, so the bringer's stands.
    if (reply === 'pending') reply = bringer.rsvp_status ?? 'pending';
  }
  if (reply === 'declined') return 'cannotCome';
  return 'pass';
}

/**
 * THE ZIP'S SET — every row of a list that HAS a card, each plus-one judged
 * against its own bringer found in the same list (a bringer missing from it —
 * removed, or a pending request the read left out — means no card).
 * `toRow` supplies what the raw row cannot say by itself (a "+ TBA" seat).
 */
export function filterPassCardRows<T extends PassCardRow>(rows: readonly T[], toRow: (r: T) => PassCardRow = (r) => r): T[] {
  const byId = new Map(rows.map((r) => [r.guest_id, r]));
  return rows.filter((r) => {
    const b = r.plus_one_of_guest_id ? byId.get(r.plus_one_of_guest_id) : undefined;
    return passCardEligibility(toRow(r), b ? toRow(b) : null) === 'pass';
  });
}

/**
 * 🪑 THE TABLE ON A CARD — only once the couple has PUBLISHED the seat plan to
 * guests (`event_floor_plan.published_at`: the one flag Find your seat and the
 * seat pass read, set by `publishSeating`, cleared by `unpublishSeating`).
 * Unpublished, every card omits the table exactly as it omits an unknown one.
 * A numeric table reads "Table 7"; a named one (a linked group) keeps its name.
 */
export function seatLabelsFrom(
  published: boolean,
  seats: ReadonlyArray<{ guest_id: string; table_id: string }>,
  tables: ReadonlyArray<{ table_id: string; table_label: string | null; link_group_label?: string | null }>,
): Map<string, string> {
  const out = new Map<string, string>();
  if (!published) return out;
  const label = new Map(tables.map((t) => [t.table_id, t.link_group_label ?? t.table_label]));
  for (const s of seats) {
    const l = label.get(s.table_id)?.trim();
    if (l) out.set(s.guest_id, /^\d+$/.test(l) ? `Table ${l}` : l);
  }
  return out;
}

// ─── Who may fetch one ──────────────────────────────────────────────────────

export type PassCardVerdict =
  /** `pending: true` — the guest's OWN seat while it waits in the couple's
   *  Requests: the "Request pending" ticket (never a host's, never anyone else's). */
  | { allow: true; as: 'guest' | 'host'; pending?: true }
  | { allow: false; status: 401 | 404 | 503; message: string };

/**
 * 🔒 THE WHOLE GATE of the card route, as a pure function.
 *
 *   · a guest session may fetch ITS OWN card, and the card of a plus-one it
 *     brought (the owner's ruling: "the guest who brings plus-ones hands each
 *     one their own key") — nobody else's;
 *   · a host of the event may fetch any of its guests' cards (owner: "downloading
 *     them individually is free");
 *   · and in every case only a card that EXISTS (`passCardEligibility === 'pass'`)
 *     — save one: a guest's own seat still waiting in the couple's Requests
 *     draws its "Request pending" ticket (`pending: true`), to that guest only.
 *
 * ⚖ EVERY REFUSAL AFTER SIGN-IN IS THE SAME 404 WITH THE SAME WORDS — "not
 * yours", "pending", "can't come" and "no such guest" are indistinguishable, so
 * the route cannot be used to learn whether a name is on a list or what they
 * replied (the `/api/og` existence-oracle lesson). The page, which already
 * knows who is asking, says the plain line.
 */
export const PASS_CARD_REFUSED = `No ${PASS_CARD_WORDS.noun} here.`;

export function decidePassCardAccess(input: {
  session: { guest_id: string; event_id: string } | null;
  /** The caller is a host of `target.event_id` (asked by the route, never assumed). */
  isHost: boolean;
  target: PassCardRow | null;
  bringer: PassCardRow | null;
  readFailed: boolean;
}): PassCardVerdict {
  const { session, isHost, target, bringer, readFailed } = input;
  if (!session && !isHost) return { allow: false, status: 401, message: 'Open your invitation link first.' };
  if (readFailed) return { allow: false, status: 503, message: 'Could not reach your invitation. Try again.' };
  if (!target) return { allow: false, status: 404, message: PASS_CARD_REFUSED };
  let as: 'guest' | 'host' | null = null;
  if (
    session &&
    session.event_id === target.event_id &&
    (target.guest_id === session.guest_id || target.plus_one_of_guest_id === session.guest_id)
  ) {
    as = 'guest';
  } else if (isHost) {
    as = 'host';
  }
  if (!as) return { allow: false, status: 404, message: PASS_CARD_REFUSED };
  const eligibility = passCardEligibility(target, bringer);
  // 🔓 A WAITING GUEST'S OWN SEAT DRAWS THE "REQUEST PENDING" TICKET (owner
  // 2026-09-29, DECISION_LOG "IT IS THEIR DIGITAL TICKET, IN A 'REQUEST PENDING'
  // STATE"; 2026-09-30 on the Event Hub's pass: "i thought this will be the
  // digital ticket"). Only the session that holds that seat (or brought it) —
  // they already know they are waiting, so nothing is disclosed. A host still
  // gets the one 404: there is no real ticket to download yet.
  if (eligibility === 'awaiting' && as === 'guest') return { allow: true, as, pending: true };
  if (eligibility !== 'pass') return { allow: false, status: 404, message: PASS_CARD_REFUSED };
  return { allow: true, as };
}

// ─── What the file is called ────────────────────────────────────────────────

/**
 * A name reduced to what a filename and a response header can carry: accents
 * folded (Peñafiel → Penafiel), every other run of characters one hyphen.
 * 🔒 Interpolated into `Content-Disposition` — a quote or CR/LF cannot survive.
 */
export function fileSafe(raw: string | null | undefined, max = 40): string {
  return (raw ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[øØ]/g, 'o')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

/** `2026-12-18` stays; anything else is dropped rather than guessed. */
function isoDay(d: string | null | undefined): string | null {
  return d && /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null;
}

/**
 * `Maria-Santos-ticket-Indalecio-Claire-2026-12-18.png` — the PERSON first, so a
 * camera roll holding six of them reads as six people. The couple's "&" is a
 * separator, not a word.
 */
export function passCardFileName(input: {
  guestName: string | null | undefined;
  eventName: string | null | undefined;
  eventDate: string | null | undefined;
}): string {
  const who = fileSafe(input.guestName) || 'Guest';
  const couple = fileSafe((input.eventName ?? '').replace(/\s*(?:&|\+|\band\b)\s*/gi, ' '));
  const day = isoDay(input.eventDate);
  return [who, fileSafe(PASS_CARD_WORDS.noun), couple || null, day].filter(Boolean).join('-') + '.png';
}

/** `Indalecio-Claire-2026-12-18-tickets.zip` — the couple's own download of every card. */
export function passCardsZipFileName(eventName: string | null | undefined, eventDate: string | null | undefined): string {
  const couple = fileSafe((eventName ?? '').replace(/\s*(?:&|\+|\band\b)\s*/gi, ' ')) || 'Event';
  const day = isoDay(eventDate);
  return [couple, day, fileSafe(PASS_CARD_WORDS.plural)].filter(Boolean).join('-') + '.zip';
}

/** The same, read off an event row. */
export function passCardsZipFileNameOf(ev: { display_name: string | null; event_date: string | null; event_date_precision?: string | null }): string {
  return passCardsZipFileName(ev.display_name, knownEventDay(ev.event_date, ev.event_date_precision));
}

/**
 * Two guests with the same name in one zip must not overwrite each other: the
 * second becomes `…-2.png`. Order-stable.
 */
export function uniqueFileNames(names: readonly string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const k = n.toLowerCase();
    const count = (seen.get(k) ?? 0) + 1;
    seen.set(k, count);
    return count === 1 ? n : n.replace(/(\.[a-z0-9]+)$/i, `-${count}$1`);
  });
}

/** The most cards one zip request draws. Past this the route says so — it never truncates. */
export const PASS_CARD_ZIP_MAX = 600;

/* 🎟 `PASS_CARD_ZIP_PRO_MESSAGE` (the zip route's 403 to a free couple) was retired on 2026-10-22 — the zip is free for every event
   (owner "yes", DECISION_LOG "THE DIGITAL TICKET ZIP IS FREE"). */
