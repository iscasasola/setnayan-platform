import { formatCount } from '@/lib/format-number';
/**
 * HOW A CELEBRATION'S CREDITS ARE DIVIDED — one rule, one reader.
 *
 * ── WHAT THE COUPLE DECIDES ─────────────────────────────────────────────────
 * Named guests get a specific number each. Everyone else splits what is left,
 * equally. Whatever does not divide evenly is spare, and the spare is anyone's.
 * A button — and an automatic release late in the celebration — opens the rest
 * to everyone.
 *
 * ⚠ OWNER RULINGS, ALREADY MADE. Do not re-open any of them:
 *   • Unused credits are freed by a BUTTON plus an automatic late release.
 *     Sharing only among guests who have already started shooting was OFFERED
 *     AND REJECTED — a number that shrinks as more people join is a broken
 *     promise, and a guest who arrives late would watch their own allowance
 *     fall while they queued for the buffet.
 *   • A NAMED guest's unused credits STAY HERS. The release opens the other
 *     two tiers only. This is the whole reason naming somebody means anything.
 *   • A guest who buys chooses: keep them, or add them to the celebration.
 *
 * ── WHY THE ARITHMETIC LIVES HERE AND NOWHERE ELSE ──────────────────────────
 * The couple's sheet draws this split live, and the database enforces it at
 * capture time. Those are two readers of one rule, and this project has already
 * paid for a screen and a ledger that derived the same money twice and drifted
 * — `setCameraShots`' docblock says it plainly: *"the screen is the one people
 * believe."* So the split is written ONCE, here, as pure arithmetic with no
 * imports, and the sheet renders what this returns rather than doing its own.
 *
 * ⚠ NO IMPORTS, deliberately — same reason as `papic-guest-cap.ts`. The guard
 * has to EXECUTE this rule rather than match its text, and every richer module
 * on this surface reaches `server-only` or a Supabase client, neither of which
 * loads under `node:test`.
 *
 * ── THE THREE WORDS, AND WHICH ONE GOES WHERE ───────────────────────────────
 * ⚠ POINTS ON THE WIRE, CREDITS ON THE SCREEN. This is an existing deliberate
 * convention, NOT drift: the schema in this family says `points` (212
 * occurrences across the migrations — `points_used`, `floor_points`,
 * `ceiling_points`, `points_cost`) while its own comments and every host-facing
 * string say "credit". Do not "fix" either half, and do not introduce a third
 * word. This module is where the translation happens.
 *
 * ⚠ AND A PHOTOGRAPH IS STILL A SHOT. `32df56e81` ("the unit is a credit
 * everywhere a customer reads it", 2026-08-29) moved the CURRENCY meaning only.
 * "Take the shot", "Next shot", the vendor's shot list — all correct English,
 * all deliberately untouched. Sweeping them would have hit 440 occurrences and
 * corrupted the capture screens. So: currency → credits, photograph → shot.
 *
 * ── 🚨 THREE NUMBERS CALL THEMSELVES "PER GUEST", AND TWO OF THEM ARE 150 ────
 * This is the trap this control walks into, and it has already cost one shipped
 * defect:
 *
 *   1. `papic_event_pool_config.points_per_guest` (DEFAULT 150) — the POOL
 *      MULTIPLIER. It SIZES the pot: pool = clamp(guest_count ×
 *      points_per_guest, floor_points, ceiling_points). It is not a ceiling on
 *      anybody.
 *   2. `GUEST_CAPTURE_CREDITS = 150` (`papic-guest.ts`, spec § 8) — what one
 *      guest may SPEND.
 *   3. What this module adds: the number the COUPLE chooses for a guest.
 *
 * (1) and (2) are different quantities that happen to hold the same value, so
 * they have never visibly disagreed — and the capture pool's own migration
 * comment conflates them outright, calling the multiplier *"EXACTLY the
 * credits-per-guest already SHIPPED"* (20270826385580:20). The browser then
 * counted every guest down from a hardcoded 150 against a ceiling the database
 * was not applying at all — the defect `papic-guest-cap.ts` exists to kill.
 *
 * 🔑 THE MOMENT A COUPLE SETS (3) TO ANYTHING BUT 150, ALL THREE DIVERGE. So
 * the copy this module produces never says a bare "per guest" — it says what
 * the number DOES, and it never renders the pool multiplier and a spend ceiling
 * in the same breath.
 */

/**
 * ⛔ THE STORAGE IS NOT THIS SESSION'S TO NAME — it lands with the ceiling
 * migration, and this module must adopt whatever that migration calls things.
 *
 * 🔑 IT IS COLLECTED HERE, IN ONE PLACE, ON PURPOSE. Every write in this
 * feature reads its column name from this object, so adopting the real names is
 * an edit to THIS FILE and nothing else. Scattering the strings through the
 * action and the component is how a rename half-lands.
 *
 * 🚨 UNTIL THE CEILING MIGRATION IS APPLIED, THESE COLUMNS DO NOT EXIST and
 * every write below fails at runtime. That is not a bug to route around — it is
 * why this work must not merge before the ceiling does. A control that saves a
 * number nothing enforces is the `papic_uploads_open` defect this tree has
 * already paid for once: gate the write, not the button.
 *
 * ⚠ THESE NAMES SAY `points`, NOT `credits`, ON PURPOSE — see the convention
 * above. If the ceiling migration lands different names, change them HERE and
 * nowhere else.
 *
 * ⚠ AND NOT A BARE `points_per_guest` — that name is TAKEN, by the pool
 * multiplier, and means something else entirely. `ceiling` is the word that
 * distinguishes a limit on spending from a term that sizes the pot.
 */
/**
 * 🗣 THE PUBLIC LINE FOR THESE CONTROLS — /help, the AI answers and llms.txt all print this one string.
 *
 * Google's AI Overview (2026-12-08) told hosts "one or two guests can burn through hundreds of credits in minutes",
 * because every public answer said only "one pot for the whole event". The controls exist and are live: the
 * "Credits per guest" switch in Papic's camera settings (guest-allotments-choice.tsx) and "Stop … shooting · this
 * event only" in Memories (memories-photo-viewer.tsx). It says "can use up to", never "gets": the share is a LIMIT, not
 * a reservation (see `Split` below), and the switch is OFF until the host turns it on (`papic_guest_spend_ceiling`).
 */
export const PAPIC_CREDIT_CONTROL_LINE =
  'You decide how the credits are shared. Turn on Credits per guest and each guest can use up to an equal share, or give someone their own number. You can also stop one guest shooting.';

export const ALLOTMENT_STORAGE = {
  /** `events` — is a per-guest ceiling in force at all? */
  enabled: 'papic_guest_spend_ceiling_on',
  /** `events` — the points each un-named guest gets when the couple sets one
   *  explicitly. NULL means "derive the equal share". */
  everyoneElse: 'papic_guest_spend_ceiling_points',
  /** `events` — stamped when the rest is opened to everyone. NULL = held back. */
  releasedAt: 'papic_guest_spend_ceiling_released_at',
  /**
   * `events` — the LEAST any guest may spend. NULL = no minimum.
   *
   * ⚠ IT IS THE OPPOSITE SEMANTIC TO EVERY OTHER KEY HERE, which is why it gets
   * the word `floor`: those are ceilings, the most somebody may take. This is a
   * promise, the least they are guaranteed. A ceiling nobody reaches costs
   * nothing; a floor the pot cannot cover is a lie told to every guest at once,
   * so it is the one number on this control whose payability is checked — see
   * {@link guestMinimumVerdict}.
   */
  floor: 'papic_guest_spend_floor_points',
  /** One row per NAMED guest. ⛔ RLS-on and REVOKEd from anon and authenticated
   *  — never reachable from a browser. Server-side reads go through the admin
   *  client, which service_role still holds. */
  table: 'papic_guest_spend_ceilings',
} as const;

/**
 * ⚠ READ THE THREE `events` COLUMNS ON THEIR OWN ROUND TRIP. `events` revokes
 * table-level SELECT and re-grants a per-column allowlist, so folding these
 * into the page's main event select makes PostgREST refuse the WHOLE query —
 * and the page then answers notFound() on a live celebration.
 *
 * 🔑 THE WRITES ARE RPCs, NOT TABLE WRITES. All three are service_role-only and
 * hold the rules under a row lock; re-implementing any of them in TypeScript
 * would be the second copy of a money rule this file exists to prevent.
 */
export const ALLOTMENT_RPC = {
  /** (p_event_id, p_guest_id, p_points, p_actor) → INTEGER. A TARGET, not a
   *  delta — p_points NULL un-names her, so naming and un-naming are the SAME
   *  call rather than two code paths that can disagree. */
  setOne: 'papic_set_guest_spend_ceiling',
  /** (p_event_id, p_released, p_actor) → TIMESTAMPTZ. TRUE is IDEMPOTENT and
   *  returns the ORIGINAL stamp, so the button cannot lie about when it opened.
   *  Never touches a named guest's allotment (owner ruling 7c). */
  release: 'papic_set_guest_spend_ceiling_release',
  /** (p_guest_id) → INTEGER. The ONE resolver. NULL = no ceiling binds. */
  resolve: 'papic_guest_spend_ceiling',
  /** (p_event_id) → INTEGER. The head count BOTH sides divide by.
   *  🪤 NOT `papic_event_pool_status.guest_count` — see `splitTheRest`. */
  headcount: 'papic_event_guest_headcount',
} as const;

/**
 * 🧱 THE MOST GUESTS ONE `setGuestAllotment` CALL SETS (review 2026-10-23). The action sends one RPC per guest, in turn,
 * under its own row lock — uncapped, a 400-guest selection was one request holding a server for minutes and dying of its
 * timeout half-way with nothing said. The bulk sheet sends its selection in chunks of this many and says "X of N set";
 * the action refuses a bigger list (`too_many`) rather than start it.
 */
export const ALLOTMENT_BATCH_MAX = 50;

/** A list cut into the chunks one call may set (`ALLOTMENT_BATCH_MAX`), in order. PURE. */
export function allotmentChunks<T>(ids: readonly T[], size: number = ALLOTMENT_BATCH_MAX): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < ids.length; i += size) out.push(ids.slice(i, i + size));
  return out;
}

/** The sponsor roles that earn a bigger default. Mirrors `SponsorTier`. */
export type AllotmentRole = 'principal' | 'cord' | 'veil' | 'coin' | 'candle' | 'guest';

/**
 * SPONSORS DEFAULT TO A BIGGER SHARE — how many equal shares a role is worth.
 *
 * A ninong or ninang is photographed all night and asked to photograph all
 * night; a cord, veil, coin or candle sponsor stands up during the ceremony
 * itself. Handing them the same allowance as a plus-one is the kind of default
 * that makes a couple edit every row by hand.
 *
 * ⚖ A MULTIPLIER, NOT AN AMOUNT. The pot varies by an order of magnitude
 * between a 40-guest civil ceremony and a 400-guest reception, so a hard-coded
 * "give a ninong 60" is either extravagant or insulting depending on the event.
 * This scales whatever the ordinary share turns out to be.
 *
 * 🔑 SINCE 2026-09-11 THE DATABASE APPLIES IT — `papic_share_weight` (migration
 * 20271220526938) counts an un-named sponsor as this many heads in the division
 * and hands her this many shares, so a ninong gets her bigger number without
 * the couple naming her. A named guest's saved number still always wins.
 *
 * ⚠ THIS TABLE AND THAT FUNCTION ARE ONE RULE WRITTEN TWICE, so they are held
 * together by `tests/db/papic-sponsors-get-a-bigger-share.db.test.ts`, which
 * walks every value of the `guest_role` enum through both. Change one, and
 * that test fails until the other matches.
 */
export const ROLE_MULTIPLIER: Record<AllotmentRole, number> = {
  principal: 3,
  cord: 2,
  veil: 2,
  coin: 2,
  candle: 2,
  guest: 1,
};

const SPONSOR_GUEST_ROLES: Record<string, AllotmentRole> = {
  // 🔴 ALL THREE PRINCIPAL ROLES, AND THE TWO NEW ONES WERE MISSING FOR A DAY.
  //
  // The 2026-09-14 Ninong/Ninang split did not reach this map, so a ninong fell
  // through to `'guest'` — the 1× multiplier. The docblock above says handing
  // them "the same allowance as a plus-one is the kind of default that makes a
  // couple edit every row by hand"; that is precisely what shipped.
  //
  // Measured on the live roster 2026-09-15, and it was not merely a shortfall
  // but an INVERSION: all 38 principal sponsors weighed 1 while the 6 cord /
  // veil / coin / candle sponsors weighed 2, so the couple's godparents ranked
  // BELOW the secondary sponsors in the photo division.
  //
  // 🔑 AND THE TEST THAT EXISTS TO CATCH EXACTLY THIS STAYED GREEN. The docblock
  // above is right that this table and `papic_share_weight()` are one rule
  // written twice and are held together by a db test — but the split missed BOTH
  // halves identically, and a test that compares two mechanisms to EACH OTHER
  // cannot see an omission they share. Consistency is not correctness. That is
  // why the guard added alongside this fix asserts the PROPERTY (roles in a
  // group are worth the same) against the role vocabulary itself, not one half
  // against the other.
  principal_sponsor: 'principal',
  principal_sponsor_ninong: 'principal',
  principal_sponsor_ninang: 'principal',
  cord_sponsor: 'cord',
  veil_sponsor: 'veil',
  coin_sponsor: 'coin',
  candle_sponsor: 'candle',
};

/**
 * Which sponsor a guest is, read off the GUEST LIST — `guests.role` plus
 * `guests.extra_roles` — which is exactly what the database reads.
 *
 * 🪤 NOT `event_sponsors.linked_guest_id`. The sponsors page stamps the role on
 * the guest it creates when a sponsor accepts, so every accepted sponsor is on
 * the list with it — but a couple who marks a guest a ninong straight on the
 * guest list never touches that page. Measured in production 2026-09-11: 8
 * guests carry a sponsor role and 0 `event_sponsors` rows exist, so the sheet
 * that read the link recognised none of them.
 *
 * The biggest role wins: a principal sponsor also listed as a cord sponsor is a
 * principal sponsor — same as `papic_share_weight`.
 */
export function allotmentRoleOf(
  role: string | null | undefined,
  extraRoles: readonly string[] | null | undefined,
): AllotmentRole {
  const all = [role, ...(extraRoles ?? [])]
    .map((r) => (r ? SPONSOR_GUEST_ROLES[r] : undefined))
    .filter((r): r is AllotmentRole => r !== undefined);
  if (all.length === 0) return 'guest';
  return all.reduce((best, r) => (ROLE_MULTIPLIER[r] > ROLE_MULTIPLIER[best] ? r : best));
}

/**
 * What a guest in a given role gets, given one ordinary share: that many
 * shares. Rounded up, so a role that earns more never lands on less through
 * flooring. The database multiplies an integer share, so for any share it
 * could produce this is exact.
 */
export function suggestedAllotment(role: AllotmentRole, perHead: number): number {
  if (!Number.isFinite(perHead) || perHead <= 0) return 0;
  return Math.ceil(perHead * (ROLE_MULTIPLIER[role] ?? 1));
}

/**
 * IS THE MINIMUM PAYABLE? — pure, and the reason the minimum needed a build.
 *
 * ── WHY A CEILING NEEDED NO SUCH CHECK AND A FLOOR DOES ────────────────────
 * A ceiling is a LIMIT. Set it higher than the pot can reach and nothing
 * happens: it simply never binds, and nobody was told anything. A MINIMUM is a
 * SENTENCE SPOKEN TO EVERY GUEST — "you will get at least this many" — so a
 * minimum the celebration cannot cover is not an inert setting, it is a promise
 * broken simultaneously for all of them, discovered one at a time at the party.
 *
 * So the arithmetic is stated rather than assumed: `minimum × guests` against
 * what the celebration holds, with the SHORTFALL named. A couple who is 4,000
 * credits short can buy 4,000 credits; a couple told only "that will not work"
 * can do nothing with the sentence.
 *
 * ⚠ THIS CANNOT LIVE IN A CHECK CONSTRAINT and it would be worse if it did.
 * Both inputs move without the minimum being touched — a top-up raises the pot,
 * an RSVP raises the head count — so a constraint would either refuse a save
 * that is about to become affordable or pass a save that stops being
 * affordable the next minute. It is re-derived on every render.
 *
 * 🔑 IT COMPARES AGAINST THE WHOLE POT, NOT THE REMAINDER after the named
 * guests. The minimum applies to every guest INCLUDING the named ones — it
 * raises a named number that sits below it — so the promise is genuinely
 * `guests × minimum`, and checking it against a remainder would understate what
 * has been promised.
 */
export type MinimumVerdict =
  /** No minimum set. Say nothing at all. */
  | { status: 'none' }
  /** The celebration can cover it. */
  | { status: 'payable'; promised: number; pot: number }
  /** It cannot: `shortfall` credits would have to be added. */
  | { status: 'short'; promised: number; pot: number; shortfall: number }
  /** Not knowable yet — no guests, or no pot to compare against. */
  | { status: 'unknown' };

export function guestMinimumVerdict(i: {
  /** The couple's minimum, or null when they have not set one. */
  floorPoints: number | null;
  /** How many guests are on the list. */
  guestCount: number;
  /** Everything the celebration holds. */
  pot: number;
}): MinimumVerdict {
  if (i.floorPoints == null) return { status: 'none' };
  if (!Number.isFinite(i.floorPoints) || i.floorPoints <= 0) return { status: 'none' };
  if (!Number.isFinite(i.guestCount) || i.guestCount <= 0) return { status: 'unknown' };
  if (!Number.isFinite(i.pot) || i.pot < 0) return { status: 'unknown' };

  const promised = Math.floor(i.floorPoints) * Math.floor(i.guestCount);
  const pot = Math.floor(i.pot);
  if (promised <= pot) return { status: 'payable', promised, pot };
  return { status: 'short', promised, pot, shortfall: promised - pot };
}

/**
 * The line under the minimum box. Empty string when there is nothing to say —
 * a control that narrates its own silence is noise.
 */
export function summariseMinimum(v: MinimumVerdict): string {
  switch (v.status) {
    case 'none':
    case 'unknown':
      return '';
    case 'payable':
      return `Promising ${v.promised.toLocaleString('en-PH')} credits in total, and this event holds ${v.pot.toLocaleString('en-PH')}.`;
    case 'short':
      // 🔑 THE SHORTFALL, NAMED. "That will not work" is not something a couple
      // can act on; "add 4,000 credits" is.
      return `This promises ${v.promised.toLocaleString('en-PH')} credits between your guests and the event holds ${v.pot.toLocaleString('en-PH')} — ${v.shortfall.toLocaleString('en-PH')} short. Lower the minimum, or add ${v.shortfall.toLocaleString('en-PH')} credits.`;
  }
}

export type SplitInputs = {
  /** Everything the celebration holds to give away. */
  pot: number;
  /** How many guests are on the list. */
  guestCount: number;
  /** The named guests' allotments — one entry each, already chosen. */
  named: number[];
  /**
   * The couple's explicit number for everyone else, or null to let the
   * remainder divide itself equally.
   *
   * ⚠ NULL IS NOT ZERO. A blank box means "work it out for me"; zero means
   * "nobody but my named guests shoots". Collapsing them would silently mute
   * every un-named guest at a celebration where somebody just cleared the field
   * to retype it — the same defect `setCameraShots` guards with
   * *"a blank box is not zero."*
   */
  everyoneElse: number | null;
  /**
   * The roles of the UN-NAMED guests who are still coming — only sponsors
   * matter, a plain guest adds nothing. Each sponsor counts as
   * `ROLE_MULTIPLIER[role]` heads in the division, exactly as
   * `papic_guest_spend_ceiling` counts her. Omit it and every head counts once.
   */
  sponsors?: readonly AllotmentRole[];
};

/**
 * ⚠ THIS IS A SUGGESTION ENGINE, NOT AN ALLOCATION — measured 2026-09-16.
 *
 * `papic_guest_spend_ceilings.ceiling_points` is a CEILING: the most one guest
 * may take. ⚠ UPDATED 2026-09-23: it used to say the pool "subtracts
 * `papic_seat_allocations`" — that table and its mover are DROPPED (migration
 * 20271243295861, owner: no dedicated shots individually), so the pool no
 * longer subtracts anything of the kind. The point below is UNCHANGED and is
 * why this note stays: `papic_event_pool_status` takes nothing out of
 * the shared pot and NOTHING ELSE — no named guest's number is ever held back
 * for her. Every credit comes out of the one pot, first come first served, and
 * a guest who arrives late finds whatever is left regardless of her number.
 *
 * So read `perHead` and `spare` as "the limit we suggest" and "how much of the
 * pot no limit covers" — never as "what she gets" and "what remains after
 * everyone has been given theirs". The names predate the measurement and are
 * kept because renaming them touches every reader; the meaning is here.
 *
 * 🔑 Whether these numbers SHOULD reserve is an open owner decision — the
 * screen used to say they did, which is the reason this note exists.
 */
export type Split = {
  /** The limit we suggest for each un-named guest — NOT what she is given. */
  perHead: number;
  /** How much of the pot no limit covers. Not "left over": nothing was taken. */
  spare: number;
  /** Guests who are not named. */
  unnamedCount: number;
  /** The named allotments' total. */
  namedTotal: number;
  /**
   * How many MORE heads the un-named sponsors add to the division — a ninong
   * counts as three, so she adds two. 0 on a list with no sponsors.
   */
  extraHeads: number;
  /**
   * The named allotments alone exceed the pot.
   *
   * 🔑 REPORTED, NEVER CLAMPED. Quietly capping it would show the couple a
   * sheet that adds up while the database refuses guests all night, and they
   * would have no way to learn why. The sheet says so and the couple fixes it.
   */
  overCommitted: boolean;
};

/**
 * Divide the pot: named guests first, then everyone else equally, then spare.
 *
 * Worked example — the line the couple reads:
 *   120 guests, 8 named holding 32 between them, a pot of 1,632
 *   → 1,600 left over 112 un-named guests → 14 each, 32 spare.
 */
export function splitTheRest(i: SplitInputs): Split {
  const namedTotal = i.named.reduce((sum, n) => sum + (Number.isFinite(n) && n > 0 ? n : 0), 0);
  const unnamedCount = Math.max(0, i.guestCount - i.named.length);
  const remaining = i.pot - namedTotal;
  // Σ (weight − 1) — the SAME sum `papic_guest_spend_ceiling` adds to its
  // divisor. Nobody is left out of the pot for it: a sponsor's extra shares
  // come out of the one division, so the shares still add up to what is there.
  const extraHeads =
    unnamedCount === 0
      ? 0
      : (i.sponsors ?? []).reduce((sum, r) => sum + (ROLE_MULTIPLIER[r] ?? 1) - 1, 0);

  // ⚠ OVER-COMMITTED STILL YIELDS 1, BECAUSE THE DATABASE DOES. S2 clamps with
  // GREATEST(total - named, 0) before dividing, then floors at 1 — so an
  // un-named guest at an over-committed celebration is still given their first
  // photograph. The flag is reported so the SHEET can say so; it does not
  // change the number, because the number is not ours to change.
  if (remaining < 0) {
    return {
      perHead: unnamedCount === 0 ? 0 : 1,
      spare: 0,
      unnamedCount,
      namedTotal,
      extraHeads,
      overCommitted: true,
    };
  }

  // No un-named guests left to divide among: the whole remainder is spare.
  if (unnamedCount === 0) {
    return { perHead: 0, spare: remaining, unnamedCount, namedTotal, extraHeads, overCommitted: false };
  }

  // 🔑 THIS MIRRORS THE DATABASE EXACTLY — `papic_guest_spend_ceiling` ends
  // with GREATEST(1, FLOOR(GREATEST(total - named, 0) / (heads + extra))). If
  // the two ever disagree the couple is shown one number and their guests are
  // given another, and the screen is the one people believe.
  //
  // ⚠ THE FLOOR OF 1 IS DELIBERATE, NOT DEFENSIVE. A 200-guest celebration
  // holding only the free grant divides to 0, and a ceiling of 0 would refuse
  // every guest their FIRST photograph. The pot is the money gate; this is a
  // fairness rule. Nothing here may ever render "0 credits each".
  const shares = unnamedCount + extraHeads;
  const derived = Math.max(1, Math.floor(remaining / shares));
  // A typed number is AT MOST the share — the database's
  // `LEAST(v_everyone, COALESCE(v_share, v_everyone))` (20271221350945). It can
  // lower what each guest gets, never raise it past what the pot divides to.
  const perHead =
    i.everyoneElse === null ? derived : Math.max(0, Math.min(i.everyoneElse, derived));

  return {
    perHead,
    // ⚠ Floored at 0: the floor of one share can hand out more than a thin
    // pot holds (the pot refuses on its own), and "−150 spare" is not a number
    // a couple can act on.
    spare: Math.max(0, remaining - perHead * shares),
    unnamedCount,
    namedTotal,
    extraHeads,
    overCommitted: false,
  };
}

/**
 * The live line under the controls:
 *   "120 guests · 8 named · everyone else gets 14 each · 32 spare"
 *
 * ⚠ IT SAYS THE HONEST THING WHEN THE NUMBERS DO NOT WORK. An over-committed
 * sheet reads as over-committed rather than quietly showing zeroes.
 */
export function summariseAllotments(i: SplitInputs): string {
  const split = splitTheRest(i);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  if (split.overCommitted) {
    return `${plural(i.guestCount, 'guest', 'guests')} · ${i.named.length} named · your named guests' limits add up to ${formatCount(split.namedTotal - i.pot)} credits more than this event holds, so they cannot all take their full amount`;
  }

  // Sponsors get their own clause, so the couple can see a ninong's bigger
  // number without opening her row — and "everyone else" then means what it says.
  const sponsors = split.unnamedCount === 0 ? [] : (i.sponsors ?? []).filter((r) => ROLE_MULTIPLIER[r] > 1);
  const sponsorAmounts = [...new Set(sponsors.map((r) => suggestedAllotment(r, split.perHead)))].sort(
    (a, b) => b - a,
  );
  const sponsorClause =
    sponsors.length === 0
      ? null
      : `${plural(sponsors.length, 'sponsor capped at', 'sponsors capped at')} ${sponsorAmounts.join(' or ')}${
          sponsorAmounts.length === 1 && sponsors.length > 1 ? ' each' : ''
        }`;

  return [
    plural(i.guestCount, 'guest', 'guests'),
    `${i.named.length} named`,
    sponsorClause,
    split.unnamedCount === 0
      ? 'everyone on your list is named'
      : `everyone else capped at ${split.perHead} credits each`,
    `${split.spare} covered by no limit`,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
}

/* ── Finding one guest among two hundred ────────────────────────────────────
 *
 * Owner, 2026-08-31: *"there might be over 200 guests, and we should not list
 * them all. or let the user search a guest from the list and show what they
 * have?"* The picker rendered every guest in first-name order inside a ~288px
 * scroll box — fine for a dozen, a haystack for a real Filipino guest list.
 *
 * Pure, and here rather than inside the client component, for the same reason
 * the offer decider sits beside its window rules: it is a DECISION about what
 * the couple sees, and a decision that cannot be unit-tested is a decision
 * nobody can defend later.
 */

export type AllotmentPickerRow = {
  guestId: string;
  name: string;
  /** The saved allotment, or null when this guest has never been named. */
  saved: number | null;
};

/**
 * The rows to show, in order: guests the couple has ALREADY NAMED first, then
 * everyone else, each group keeping the caller's incoming order (the server
 * sorts by first name).
 *
 * 🔑 `saved === 0` IS A NAMED GUEST. Zero is a real, deliberate choice — "this
 * guest may not spend", the documented way to exclude somebody — so the test is
 * `!= null`, never truthiness. Sorting a zero in with the un-named would hide
 * the couple's most surprising decision at the bottom of a 200-row list.
 *
 * An empty query returns everybody. Matching is case-insensitive substring on
 * the displayed name, which is what somebody typing "lola" expects.
 */
export function orderAllotmentPickerRows<T extends AllotmentPickerRow>(
  guests: readonly T[],
  query: string,
): T[] {
  const q = query.trim().toLowerCase();
  const matches = q ? guests.filter((g) => g.name.toLowerCase().includes(q)) : [...guests];
  // A STABLE partition, not a comparator sort: `Array.prototype.sort` is stable
  // in every engine we ship to, but expressing it as two filters says the intent
  // outright and cannot be broken by somebody "simplifying" the comparator.
  return [...matches.filter((g) => g.saved != null), ...matches.filter((g) => g.saved == null)];
}

/**
 * SHOULD THE COUPLE'S ALLOTMENT ROW DRAW NUMBERS AT ALL? One decision, executed
 * by its guard rather than grepped for.
 *
 * The row reads five things: whether guest cameras are on, the pot, the head
 * count, the guest list and the named allotments. Every number it shows
 * (`N each`, the live summary, each guest's grey suggestion) is arithmetic over
 * all five. Before this, a refused read quietly became a real-looking value:
 *   • a refused guest list read `[]`, and the sheet told a couple with 180 names
 *     "Your guest list is empty";
 *   • refused allotments read as "nobody named", so the named guests' own numbers
 *     vanished and the per-head share was worked out as if they did not exist;
 *   • a refused pot read `0`, so every guest was shown "0 credits each";
 *   • a refused camera check hid the whole row, which looks the same as a
 *     celebration with no guest cameras.
 * The database still enforces the real numbers at capture time. The screen was
 * the only thing that was wrong, and it was wrong in the direction a couple
 * acts on: they would "fix" a share that was never the one being applied.
 *
 * 🔑 'hidden' is only for a camera check that answered "off". Any read that did
 * not answer is 'unknown', and the row then says so and offers no control, so a
 * couple cannot save a number worked out from a failed read.
 */
export type AllotmentReads = {
  /** `eventPapicGuestAccess` — three states, never the boolean. */
  access: 'on' | 'off' | 'unknown';
  poolOk: boolean;
  headcountOk: boolean;
  guestsOk: boolean;
  allotmentsOk: boolean;
};

export function allotmentRowState(r: AllotmentReads): 'show' | 'hidden' | 'unknown' {
  if (r.access === 'off') return 'hidden';
  if (r.access !== 'on') return 'unknown';
  if (!r.poolOk || !r.headcountOk || !r.guestsOk || !r.allotmentsOk) return 'unknown';
  return 'show';
}

/**
 * 🏷 THE "CREDITS PER GUEST" ROW'S VALUE — what the number IS, said on the row (owner 2026-10-23, of
 * "How many credits each guest gets · 319 each ›": *"we can improve these"*).
 *
 * The 319 was `split.perHead`: a per-guest CEILING (the most one guest may take, never credits held back
 * for her) that is an EQUAL SHARE of the shared pot worked out by `splitTheRest` — unless the couple typed
 * a LOWER "everyone else" number, which then binds. "319 each" said neither, so a computed number read as
 * one the couple chose. 🔑 Never show a computed number as if the host chose it: the row now names which.
 *
 *   · limits off ............................ "Shared, no limit"
 *   · over-committed (named > pot) .......... "More than you hold"
 *   · everyone is named ..................... "Set guest by guest"
 *   · the couple's typed number binds ....... "Up to 50 · your limit"
 *   · the equal share binds ................. "Up to 319 · equal share"
 *
 * `shareEach` is `splitTheRest` with `everyoneElse: null` — the equal share on its own — so "your limit"
 * is claimed only when the typed number is what actually applies (the database's `LEAST(...)`).
 */
export function allotmentRowValue(i: {
  enabled: boolean;
  split: Split;
  shareEach: number;
  everyoneElse: number | null;
}): string {
  if (!i.enabled) return 'Shared, no limit';
  if (i.split.overCommitted) return 'More than you hold';
  if (i.split.unnamedCount === 0) return 'Set guest by guest';
  const each = i.split.perHead.toLocaleString('en-PH');
  const yours = i.everyoneElse !== null && i.everyoneElse <= i.shareEach;
  return `Up to ${each} · ${yours ? 'your limit' : 'equal share'}`;
}
