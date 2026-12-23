/**
 * THE WAY FROM ONE ROOM TO ANOTHER.
 *
 * ── THE DEFECT, MEASURED 2026-08-17 ─────────────────────────────────────────
 * The Event Hub is thirteen addresses. Before this, **not one of them linked to
 * any other**:
 *
 *   · the bottom bar exists on the EVENT PAGE ONLY — `SiteMenuBar` had exactly
 *     one importer, and none of the eleven sub-rooms mounted it
 *   · seat · find-seat · find-my-table · venue · gifts · recap — their ONLY
 *     outbound link was back to the event page
 *   · welcome · invite · live-wall · print — NO outbound links at all
 *
 * A hub and spoke with no rim. A guest standing in the venue looking at their
 * seat had to go back to the event page and find their way again — and the
 * owner had guessed this was true without checking, then asked for it to be
 * verified before anything was built. It was true, and worse than he put it.
 *
 * ── WHY THIS IS NOT "MOUNT THE BAR IN EVERY ROOM" ───────────────────────────
 * 🚨 THE BAR'S SLOTS ARE IN-PAGE ANCHORS. `resolveSiteNav` returns `#site-home`,
 * `#site-details`, `#site-story` — they scroll the EVENT PAGE. Mounting that bar
 * on `/seat` would produce five taps that do nothing, which is precisely the
 * dead-anchor failure `site-nav.ts` exists to prevent ("a tab that leads
 * nowhere teaches people the bar is unreliable"). A room needs links that LEAVE,
 * so it gets its own resolver rather than a borrowed one.
 *
 * ── THE RULES, INHERITED NOT REINVENTED ─────────────────────────────────────
 * 🔒 **Announce features, hide content.** A room is listed only when it would
 * actually let this visitor in. Nothing is ever drawn greyed: a greyed "Album"
 * would announce that photographs exist and are being withheld, which is the
 * couple's to disclose. Same rule the bar and the doorway cards already obey.
 *
 * 🔒 **A doorway is gated on what the DESTINATION demands.** Every condition
 * below restates the target route's own gate — `/venue` answers "not ready yet"
 * until the floor plan is published, `/pabuya` answers "hasn't set up e-gifts"
 * until a destination is enabled. Linking without those checks would trade an
 * invisible page for a visible dead end, and a guest turned away once stops
 * tapping.
 *
 * ⛔ **The two DOOR screens are deliberately excluded** — `/welcome` (a plus-one
 * confirming their name) and `/invite` (asking to be let in) wear the
 * owner-locked door register: one paper card, ONE terracotta action, the
 * wordmark as the way out. A list of other rooms on those screens would break a
 * design that was settled across thirteen pages, and both are mid-task screens
 * where a side exit is a distraction rather than a service.
 */

export type RoomKey = 'home' | 'seat' | 'venue' | 'gifts' | 'album' | 'hub';

export type RoomLink = {
  key: RoomKey;
  /** Short, one or two words. These sit in a row on a phone. */
  label: string;
  href: string;
};

export type RoomLinksInput = {
  /** The event's own address. Absent → no links; we cannot build one. */
  slug: string | null | undefined;
  /** Which room the visitor is standing in, so it is not offered to itself. */
  current: RoomKey | null;
  /** The visitor's personal invitation token, when they hold one. It makes the
   *  3D room show THEIR seat, exactly as the doorway cards already pass it. */
  guestToken?: string | null;

  /** Does this event TYPE have seating at all? (`event_type_profiles`.) */
  seatingSurfaceEnabled: boolean;
  /** May guests see their seats? `guestsMaySeeSeatsFor` (lib/guests-may-see-seats.ts) — on the
   *  event's day, or earlier by the couple's switch. The seat rooms' own gate. */
  seatingPublished: boolean;
  /** Has The Day closed (`theDayClosed`)? Then there is no seat left to find; the 3D room and the rest stay. */
  dayOver: boolean;
  /** Is a room plan posted? The 3D room's second question (`loadDoorwayFacts.venueRoomPosted`); the finder's is not. */
  venueRoomPosted: boolean;
  /** `PABUYA_PUBLIC_ROUTE_ENABLED`. Off ⇒ the route 404s, so never listed. */
  pabuyaRouteEnabled: boolean;
  /** How many e-gift destinations are ENABLED. Zero ⇒ the page is an apology. */
  enabledEgiftCount: number;
  /** May THIS viewer open the money-gift page? The page applies the RAW
   *  visibility column, which is not the effective one the event page uses —
   *  see `resolveGuestDoorways`, which had the same trap. */
  pabuyaViewerAllowed: boolean;
  /** Is the written story published? `/recap` 404s until it is. */
  recapPublished: boolean;
  /** Is the live hub reachable — i.e. is the event running or just finished?
   *  Its entry chip exists only in those windows (owner-settled vocabulary). */
  liveHubOpen: boolean;
};

/**
 * THE ONE PLACE THAT DECIDES WHETHER THE ALBUM DOOR IS OFFERED.
 *
 * ── THE DRIFT, MEASURED 2026-08-27 ──────────────────────────────────────────
 * THREE surfaces offered a way into the couple's recap album and only ONE of
 * them asked whether the album exists:
 *
 *   · the rooms footer (`resolveRoomLinks`, below) asked `recapPublished` ✅
 *   · the live hub's photos panel asked `dayOfPhase === 'post'`             ❌
 *   · the PUBLIC event-day bar on the invitation page asked the same        ❌
 *
 * The phase was standing in for "the album is out", and it is wrong in BOTH
 * directions. `post` is only T+36h → T+60h (`lib/day-of-mode.ts`), so the two
 * phase-gated doors offered the album during the ~24 hours when the couple has
 * almost certainly NOT published it yet — a guest tapped through and was told
 * "The recap isn't ready yet" — and then went dark FOREVER at T+60h, hiding a
 * genuinely published album that the rooms footer beside them still offered.
 *
 * 🔑 `loadRoomLinks`' own docblock predicted this exactly: gathering the facts
 * once avoids "six copies of the same reads and six chances for one of them to
 * drift into asking a slightly different question." These were the seventh and
 * eighth copies.
 *
 * 🔒 The rule restated, not re-decided: a doorway is gated on what the
 * DESTINATION demands. `/[slug]/recap` renders "The recap isn't ready yet"
 * until the couple publishes, so publication — and nothing else — opens this
 * door. The FACT behind it (and its fail-closed read) lives in
 * `album-door.server.ts`; this is the rule the fact is fed to.
 *
 * ⚠ The LABEL is deliberately not shared. Each surface names this door in its
 * own voice ("The album" in the rooms footer, "See the recap gallery" in the
 * hub, "Photos" on the event-day bar). What must never diverge again is
 * WHETHER the door is offered and WHERE it points — callers that only need the
 * address take `.href` and supply their own words.
 */
export function albumRoomLink(
  slug: string | null | undefined,
  recapPublished: boolean,
): RoomLink | null {
  const clean = (slug ?? '').trim();
  if (!clean || !recapPublished) return null;
  return { key: 'album', label: 'The album', href: `/${encodeURIComponent(clean)}/recap` };
}

/**
 * The rooms this visitor can actually reach from where they are standing.
 * Order is fixed and deliberate: where you are → what you need in the room →
 * what you do afterwards. Never re-sorted per viewer; a list that reorders
 * itself is a list nobody learns.
 */
export function resolveRoomLinks(input: RoomLinksInput): RoomLink[] {
  const slug = (input.slug ?? '').trim();
  if (!slug) return [];
  const base = `/${encodeURIComponent(slug)}`;
  const token = (input.guestToken ?? '').trim();

  const all: RoomLink[] = [];

  // The event page itself — always reachable, and the only entry that is not
  // conditional. It is the address the guest was given.
  all.push({ key: 'home', label: 'The invitation', href: base });

  // The seat rooms. `/find-seat` is the FREE public finder, so it is the honest
  // one to offer a visitor who may hold no token; the paid map and the personal
  // pass are reached from it. Gone once The Day has closed: it would only say "No table was set for you".
  if (input.seatingSurfaceEnabled && input.seatingPublished && !input.dayOver) {
    all.push({ key: 'seat', label: 'Find your seat', href: `${base}/find-seat` });
  }

  // The 3D walk-through. All three conditions are the RPC's own, restated — the room plan row included.
  if (input.seatingSurfaceEnabled && input.seatingPublished && input.venueRoomPosted) {
    all.push({
      key: 'venue',
      label: 'Walk the room',
      href: token ? `${base}/venue?t=${encodeURIComponent(token)}` : `${base}/venue`,
    });
  }

  // The money gift. Three gates, all the destination's own.
  if (input.pabuyaRouteEnabled && input.enabledEgiftCount > 0 && input.pabuyaViewerAllowed) {
    all.push({ key: 'gifts', label: 'E-Gifts', href: `${base}/pabuya` });
  }

  // The live hub — only while the event is running or has just finished. 🧭 Since 20 Nov 2026 (one bar per stage)
  // it is the event page's own Live tab, not the `/hub` second screen.
  if (input.liveHubOpen) {
    all.push({ key: 'hub', label: 'Happening now', href: `${base}?tab=live` });
  }

  // The story afterwards — THE shared rule, so this footer, the live hub and
  // the public event-day bar cannot drift apart again.
  const album = albumRoomLink(input.slug, input.recapPublished);
  if (album) all.push(album);

  // Never offer a room to itself — that is the one link on the page that is
  // guaranteed to do nothing.
  return all.filter((r) => r.key !== input.current);
}
