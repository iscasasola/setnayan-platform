/**
 * command-data.ts — the ONE index the shared top bar's search reads.
 *
 * ─── WHY THIS FILE EXISTS ────────────────────────────────────────────────
 * Until 2026-08-14 the app had TWO searches wearing the same shape:
 *
 *   the front door's box   a GET form to /explore — the SUPPLIER MARKETPLACE
 *   the launcher's ⌘K      a palette over the person's OWN events + spaces
 *
 * They answer different questions, and the launcher's was reachable on
 * exactly one screen out of ~300. One shell means one top bar, and one top
 * bar means one search — so the question had to be settled rather than
 * inherited from whichever was easier to wire.
 *
 * 🔑 THE PALETTE WINS, AND IT CARRIES THE MARKETPLACE AS AN ESCAPE ROW.
 * Every surface this bar mounts on is INSIDE the person's own app: their
 * events board, their Alaala, a wedding, their shop, HQ. Someone typing into
 * a box at the top of their own dashboard is asking "where is my thing" —
 * a guest's name, an event, their photos. The marketplace form cannot answer
 * that at all; the palette CAN answer the marketplace question, because a
 * synthetic last row hands the typed words to /explore (see
 * `marketplaceEscapeItem`). One mechanism, both questions, nothing guessed.
 *
 * The reverse was never possible: a GET form to /explore has no way to reach
 * your own wedding, so choosing it would have DELETED the launcher's palette
 * — an existing door — to make the bar consistent. That is the trade this
 * repo keeps paying for and it is not paid again here.
 *
 * ─── AND IT IS ONE BUILDER, NOT TWO ──────────────────────────────────────
 * The launcher used to build this list inline from data its page had already
 * loaded. That list now lives here and the launcher imports the labels back,
 * because a second builder is a second answer: the palette would have listed
 * different things on `/dashboard` than inside a wedding, with no error.
 *
 * 💸 COST: ZERO EXTRA ROUND TRIPS ON THE LAUNCHER. Every read below is React
 * `cache()`d at its source (`fetchUserEvents`, `fetchUserCommunities`,
 * `fetchUserRoleSummary`), and the launcher page already calls all three, so
 * the request de-dupes. On the other four trees this is 3 small reads that
 * were not made before — named, measured, and the price of the bar carrying
 * a real index instead of a link.
 */
import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import 'server-only';
import { cache } from 'react';

import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { chromeSnapshot } from '@/lib/chrome-snapshot';
import { fetchUserEvents, type EventWithRole } from '@/lib/events';
import { fetchUserCommunities } from '@/lib/communities';
import { fetchUserRoleSummary } from '@/lib/roles';
import {
  eventBoardHref,
  eventStance,
  manilaTodayISO,
  mergeBoardMemberships,
  splitEventBoard,
} from '@/lib/event-board';

import type { HomeCommandItem } from './command-item';
import { ownSupplierItems, type OwnSupplierRow } from '@/lib/own-supplier-items';
import { logQueryError } from '@/lib/supabase/error-detect';

/*
  THE EVENT VOCABULARY MOVED to `lib/event-vocabulary.ts` and is re-exported
  here, so every existing importer (`(launcher)/page.tsx`) is untouched.

  🔑 IT LEFT BECAUSE THIS MODULE IS `server-only`. Nothing in it could be
  called by a test, so the rule that badge words and searchable words must not
  drift apart could only ever have been "checked" by matching the comment that
  explains it. It is a pure function over a string and a date; it belongs where
  a guard can run it.
*/
export {
  EVENT_TYPE_BADGE,
  EVENT_TYPE_TERMS,
  eventTypeBadge,
  eventSearchTerms,
} from '@/lib/event-vocabulary';
import { eventSearchTerms, eventTypeBadge, parseEventDate } from '@/lib/event-vocabulary';
import { formatCount } from '@/lib/format-number';

/**
 * Short "Mon D" date matching the mockup (tz-safe, date-only).
 *
 * 🔑 PARSED FIELD-BY-FIELD, NEVER `new Date(iso)`. `events.event_date` is a
 * DATE; `new Date('2026-12-12')` is midnight UTC, which is the 11th west of
 * Greenwich — the bug that printed a 12 Dec wedding as 11 Dec on 41 screens
 * (`DECISION_LOG.md` 2026-08-04).
 */
export function shortDate(iso: string | null, precision?: string | null): string | null {
  // Only a month or a year picked: "July 2027" · "2027", never the first day it is stored as.
  if (iso && !knownEventDay(iso, precision)) return eventDateWords(iso, precision) || null;
  // ONE PARSER for this column — see `parseEventDate`. A second copy of the
  // field-by-field rule here is how the UTC off-by-one comes back.
  return (
    parseEventDate(iso)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) ?? null
  );
}

/** Best-effort place for the meta line. venue_name when set, else a leading
 *  segment of the free-text address (there is no venue_city column). */
export function placeLabel(event: EventWithRole): string | null {
  if (event.venue_name?.trim()) return event.venue_name.trim();
  const addr = event.venue_address?.trim();
  if (!addr) return null;
  return addr.split(',')[0]?.trim() || null;
}

/**
 * ⚠ THE MARKETPLACE ESCAPE ROW LIVES IN `command-escape.ts`, NOT HERE. It is
 * built on the CLIENT from the live query, and this module is `server-only` —
 * folding it back in would break the build for a reason the diff cannot show.
 */

/**
 * The person's own things, as the shared top bar's palette lists them.
 *
 * Everything is best-effort: a failed read must degrade to a shorter list,
 * never to a bar with no search in it. The underlying helpers already
 * graceful-degrade to `[]`, so the try/catch here is the outer belt.
 */
export const resolveCommandItems = cache(async (): Promise<HomeCommandItem[]> => {
  /* ⚡ THE ONE VERIFIED USER OF THIS REQUEST (`getCurrentUser`, cache()d) — this asked the auth
     server itself, one more `/auth/v1/user` round trip on every signed-in render and every
     prefetch (measured 2026-10-16). And an in-app request reuses this person's search index from
     their last render (≤ 20 s, never across people, never an empty answer) — `lib/chrome-snapshot.ts`. */
  const user = await getCurrentUser().catch(() => null);
  if (!user) return [];
  return chromeSnapshot('command-items', user.id, () => loadCommandItems(user.id), (items) => items.length > 0);
});

async function loadCommandItems(userId: string): Promise<HomeCommandItem[]> {
  const user = { id: userId };
  {
    try {
      const supabase = await createClient();

      const [organiser, invited, helping, communities, roles, chapters] =
        await Promise.all([
          fetchUserEvents(supabase, user.id, 'couple'),
          fetchUserEvents(supabase, user.id, 'guest'),
          // A helper's seat — the SAME three reads the board makes, so search
          // finds exactly the cards the board shows.
          fetchUserEvents(supabase, user.id, 'coordinator'),
          fetchUserCommunities(supabase, user.id),
          fetchUserRoleSummary(supabase, user.id),
          supabase
            .from('creator_chapters')
            .select('chapter_id', { count: 'exact', head: true })
            .eq('user_id', user.id)
            .eq('is_journal', false), // 📰 the Journal is Setnayan's, not this person's chapters
        ]);

      const { comingUp, finished } = splitEventBoard(
        mergeBoardMemberships(organiser, invited, helping),
        manilaTodayISO(),
      );
      // ⚠ A REJECTED QUERY IS NOT A THROWN ERROR. `error` is checked, not
      // caught — a phantom column would otherwise print "0 chapters" as if
      // it were measured.
      const chapterCount = chapters.error ? null : (chapters.count ?? 0);

      const items: HomeCommandItem[] = [
        /*
          ⚠ THE JUMP TARGET IS `eventBoardHref`, NOT `/dashboard/${event_id}`.
          The couple dashboard admits ORGANISERS ONLY, so hardcoding that path
          puts a 404 behind a search result offered to the very person who was
          told they belong. An invited event whose host has opened no public
          page has nowhere to jump, so it is DROPPED rather than listed with a
          dead href. See `lib/event-board.ts` — never re-derive this.
        */
        ...[...comingUp, ...finished]
          .map((e) => ({ e, href: eventBoardHref(e) }))
          .filter((x): x is { e: EventWithRole; href: string } => x.href !== null)
          .map(({ e, href }): HomeCommandItem => {
            const dateLabel = shortDate(e.event_date, e.event_date_precision);
            const place = placeLabel(e);
            const stance = eventStance(e.member_type);
            return {
              id: `event-${e.event_id}`,
              label: e.display_name,
              sublabel: [
                eventTypeBadge(e.event_type),
                dateLabel ?? 'Date to be set',
                place,
                stance === 'invited'
                  ? 'You’re invited'
                  : stance === 'helper'
                    ? 'You help with this'
                    : null,
              ]
                .filter(Boolean)
                .join(' · '),
              href,
              kind: 'event',
              icon: 'calendar',
              // The words the DATA has — never the words the card renders.
              terms: eventSearchTerms(e.event_type, e.event_date, place, stance),
            };
          }),
      ];

      /*
        🏪 THE SUPPLIERS ALREADY ON YOUR EVENTS (owner 2026-10-22: he searched
        "seda", a supplier he had booked, and search could not find it). Every
        supplier row on an event you organise — booked or hand-added, published
        or not — is findable by its name, tagged "On your event". The decision
        is `ownSupplierItems` (pure, guarded); this is only the read. RLS fences
        it to the couple's own events; a refused read is logged and costs the
        supplier rows, never the rest of the index.
      */
      if (organiser.length > 0) {
        const { data: supplierRows, error: supplierErr } = await supabase
          .from('event_vendors')
          .select('vendor_id, event_id, vendor_name, archived_at, marketplace_vendor_id')
          .in('event_id', organiser.map((e) => e.event_id))
          .order('created_at', { ascending: true });
        if (supplierErr) {
          logQueryError('app/_components/frontdoor/command-data.ts: own suppliers event_vendors', supplierErr);
        } else {
          items.push(...ownSupplierItems(organiser, (supplierRows ?? []) as OwnSupplierRow[]));
        }
      }

      /*
        WHAT YOU RUN — the same membership rule the rail uses, from the same
        resolver. `hasVendorAccess` covers a hired TEAM MEMBER who owns no
        shop row; gating on ownership instead would offer the console to
        nobody who was hired into it.
      */
      if (roles.hasVendorAccess) {
        items.push({
          id: 'space-shop',
          label: roles.vendorProfiles[0]?.business_name ?? 'Your shop',
          sublabel: 'Your business on Setnayan',
          href: '/vendor-dashboard',
          kind: 'space',
          icon: 'store',
        });
      }
      if (roles.hasAdminAccess) {
        items.push({
          id: 'space-hq',
          label: 'Setnayan HQ',
          sublabel: 'The internal console',
          href: '/admin',
          kind: 'space',
          icon: 'shield',
        });
      }

      // Samahan jump items — one per community, findable by name.
      // RA 10173: only display name + role + count reach the DOM.
      items.push(
        ...communities.map(
          (c): HomeCommandItem => ({
            id: `samahan-${c.community_id}`,
            label: c.name,
            sublabel:
              c.role === 'organizer'
                ? `Organizer · ${formatCount(c.member_count)} ${c.member_count === 1 ? 'member' : 'members'}`
                : 'Member',
            href: `/dashboard/samahan/${c.community_id}`,
            kind: 'space',
            icon: 'users',
          }),
        ),
      );

      items.push(
        {
          id: 'action-new-event',
          label: 'New event',
          sublabel: 'Start planning a new event',
          href: '/dashboard/create-event',
          kind: 'action',
          icon: 'plus',
        },
        {
          id: 'action-new-samahan',
          label: 'Create a group',
          sublabel: 'A shared space for your barkada, parish, or clan',
          href: '/dashboard/samahan/new',
          kind: 'action',
          icon: 'users',
        },
        {
          // The destination page is titled Alaala (owner 2026-07-31), so the
          // palette says Alaala — not the retired "Memories Hub".
          id: 'action-library',
          label: 'Memories',
          sublabel: 'Photos · videos · editorials',
          href: '/dashboard?seg=memories',
          kind: 'action',
          icon: 'sparkles',
        },
        {
          id: 'action-saved-vendors',
          label: 'Saved suppliers',
          sublabel: 'Your shortlist',
          href: '/dashboard?seg=memories&tab=vendors',
          kind: 'action',
          icon: 'heart',
        },
        {
          id: 'action-people',
          label: 'People',
          sublabel: 'Everyone across your events',
          href: '/dashboard?seg=people',
          kind: 'action',
          icon: 'users',
        },
        // 'Your year' IS RETIRED (owner 2026-08-21: *"remove the your year…
        // we already have the your year inside my events"*). Its contents are
        // the "Worth planning" shelf on My Events, holidays included, and
        // /dashboard/year now redirects there — a palette row pointing at a
        // redirect is a door that lies about where it goes.
        // 'Your Story' IS RETIRED (owner 2026-08-21: *"remove … your story.
        // we already have your story on untold"*). The ROUTE is untouched and
        // the account menu still carries the door.
        // ⚠ CORRECTED 2026-08-22 — this said My Events carried two doors to it.
        // It no longer does: Untold opens the EVENT'S OWN story page and Told
        // points at Memories. Those two links going to the chapter composer is
        // what made one wedding look like it had two different "stories".
        {
          id: 'action-profile',
          label: 'Profile & account',
          sublabel: 'Personal info · security · privacy',
          href: '/dashboard/profile',
          kind: 'action',
          icon: 'user',
        },
        // 🔒 NO ACCOUNT-LEVEL "Setnayan AI" ROW (removed 2026-08-01). Setnayan
        // AI is PER EVENT (owner: "it is per event"), so an account-level
        // doorway is a door to nothing. It is reached from inside an event.
        {
          id: 'action-notifications',
          label: 'Notifications',
          sublabel: 'Everything waiting for you',
          href: '/dashboard/notifications',
          kind: 'action',
          icon: 'bell',
        },
      );

      return items;
    } catch {
      return [];
    }
  }
}
