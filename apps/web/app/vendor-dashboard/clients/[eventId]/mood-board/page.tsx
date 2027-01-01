import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import { readShopPlaces } from '@/lib/shop-places.server';
import { shopPlaceNames } from '@/lib/shop-places';
import type { RedactableBrief } from '@/lib/event-access-stage';
import { getCurrentUser } from '@/lib/auth';
import { ReadFailedBody } from '../../../_components/set-two/read-failed';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { TheirEventLine } from '../_components/their-event-line';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { CLIENTS_CLOSED_HREF, CLIENT_ONLY_READ, clientChangeRefusal, clientsAreClosed } from '@/lib/vendor-role';
import { clientHolderName } from '@/lib/handled-by.server';
import { shopFeePayer } from '@/lib/shop-money-people.server';
import { PALETTE_LIMITS, PALETTE_ORDER, sanitizeRolePalette, type PaletteKey } from '@/lib/mood-board';
import {
  renderVenueSvg,
  sanitizeReceptionDesign,
  type ReceptionDesign,
  type RoleColors,
} from '@/lib/reception-scene';
import { fetchDecorLayerCatalog, renderDecorLayerDataUrl } from '@/lib/reception-decor-layers-server';
import { PILOT_DECOR_ZONES } from '@/lib/reception-decor-layers';
import { isMoodboardStyleFamily } from '@/lib/moodboard-templates';
import type { PartId } from '@/lib/reception-scene';
import { renderPartLabel } from '@/lib/moodboard-finalization';
import { VendorPartSignoff, type VendorSignoffRow } from '../_components/vendor-part-signoff';
import { ColourLaneEditor } from '../_components/colour-lane-editor';
import { editableSwatches, isColourDomain, type ColourDomain, type EditableSwatch } from '@/lib/colour-access';
import { applyColourChange } from '@/app/dashboard/[eventId]/colour-access-actions';
import {
  vendorAgreeToPart,
  vendorAnswerPartReopen,
  vendorDeclinePart,
} from '../finalization-actions';
import { resolveEventFeeGate } from '@/lib/vendor-event-fee-access.server';
import { EventLockedPage } from '@/app/vendor-dashboard/_components/event-locked-by-fee';
import { vendorClientSurfaceHref } from '@/lib/vendor-client-return';
import { isRelationshipWorkspaceEnabled } from '@/lib/relationship-workspace-flag';
import { SupplierSuggestBoard } from '../_components/supplier-suggest-board';
import { listShopPhotosForSuggestion, suggestInspirationPhoto, withdrawInspirationSuggestion } from './suggestion-actions';
import { buildSupplierBoard, firstOwnPart, ownLaneWords } from '@/lib/supplier-suggest-board';
import { suggestablePartsForShop, supplierTradeWord } from '@/lib/inspiration-suggestion-parts';
import { getInspirationParts } from '@/lib/inspiration-parts-db';
import { settledValue } from '@/lib/settled-read';
import { supplierRoleLine, type SupplierSuggestion } from '@/lib/inspiration-suggestions';
import { shownMainFive } from '@/lib/mood-board-studio';
import { themeSeedPalette } from '@/lib/mood-board-palette-set';
import { logQueryError } from '@/lib/supabase/error-detect';
import { createAdminClient } from '@/lib/supabase/admin';
import { shopCardChoices } from '@/lib/inspiration-card-link.server';
import {
  TEMPLATE_SUBLINE,
  TemplateEmpty,
  TemplateRow,
  TemplateRows,
  TemplateSection,
} from '@/app/_components/template-rows';
import { MANILA_TZ } from '@/lib/manila-clock';

export const metadata = { title: 'Mood Board · Supplier' };

/**
 * Read-only mood board for booked vendors — lets them align their booth,
 * decor, florals, or styling to the couple's palette + reception design.
 *
 * Booked-gate lives in the get_vendor_mood_board SECURITY DEFINER RPC:
 * raises if the calling vendor isn't in event_vendors for this event.
 *
 * No guest data, no PII — only palette colors, reception design choices,
 * and uploaded inspiration reference images.
 */

type MoodBoardData = {
  display_name: string | null;
  role_palette: Record<string, string[]>;
  reception_design: ReceptionDesign;
  mood_board_updated_at: string | null;
  theme_name: string | null;
  theme_description: string | null;
  /** `events.moodboard_style_family` — added to the RPC by 20271197327520.
   *  Typed `string | null` (not the narrow union) because it arrives from
   *  jsonb: it is re-validated against the shipped vocabulary before use. */
  style_family: string | null;
  inspirations: Array<{ slot_key: string; slot_position: number; image_url: string }>;
};

type Props = { params: Promise<{ eventId: string }>; searchParams?: Promise<{ door?: string }> };

/** Opened from "Their event": its one line with Close. Else the way back to the client. */
function BoardTop({ eventId, fromTheirEvent, eventName }: { eventId: string; fromTheirEvent: boolean; eventName: string | null }) {
  if (fromTheirEvent) return <TheirEventLine eventId={eventId} eventName={eventName} />;
  return (
    <div className="px-4 tab:px-8">
      <Link
        href={`/vendor-dashboard/clients/${eventId}?tab=details`}
        className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-[color:var(--m-slate-2)] hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        Back to event brief
      </Link>
    </div>
  );
}

/** The page when there is no board to draw: one sentence, with the same way back. */
function BoardSentence({ eventId, fromTheirEvent, children }: { eventId: string; fromTheirEvent: boolean; children: ReactNode }) {
  return (
    <div data-set-two="mood-board">
      <BoardTop eventId={eventId} fromTheirEvent={fromTheirEvent} eventName={null} />
      <div className="px-4 pt-2 tab:px-8">{children}</div>
    </div>
  );
}

/** Whoever has the client, by name; else the shop's owner. */
async function whoHasTheClient(vendorProfileId: string, eventId: string): Promise<string> {
  return (await clientHolderName(createAdminClient(), vendorProfileId, eventId)) ?? (await shopFeePayer(vendorProfileId)).name;
}

export default async function VendorMoodBoardPage({ params, searchParams }: Props) {
  const { eventId } = await params;
  // 🚪 Opened from "Their event" (owner 2026-11-21): the part alone, with the one line on top and ✕ Close.
  const fromTheirEvent = (await searchParams)?.door === 'their-event';
  const supabase = await createClient();

  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');

  // 🔑 The board opens for whoever works this client for the shop: its owner, a Shop Manager, the person who has the
  // client (`get_vendor_mood_board` asks the same). A Helper reads who can; a role without clients has no client page.
  if (await clientsAreClosed(supabase, user.id, profile.vendor_profile_id)) redirect(CLIENTS_CLOSED_HREF);
  const refusal = await clientChangeRefusal(supabase, user.id, profile.vendor_profile_id, eventId);
  if (refusal) {
    const holder = refusal === CLIENT_ONLY_READ ? await whoHasTheClient(profile.vendor_profile_id, eventId) : null;
    return (
      <BoardSentence eventId={eventId} fromTheirEvent={fromTheirEvent}>
        {holder ? (
          <TemplateEmpty data="mood-board-not-yours">{holder} can open their mood board.</TemplateEmpty>
        ) : (
          <ReadFailedBody mark="mood-board">We couldn&rsquo;t load their mood board right now.</ReadFailedBody>
        )}
      </BoardSentence>
    );
  }
  // ── THE BOOKING FEE UNLOCKS THE EVENT (owner, 2026-09-20) ────────────────
  // A per-event workroom is item 1/5/6/7 of the ruling. Flag OFF ⇒ the stage is
  // always 'unlocked' and this is a no-op. Flag ON and the fee unsettled ⇒ a
  // PAGE that says the amount, the due date and where to pay — never a redirect
  // and never a 404.
  const feeGate = await resolveEventFeeGate(profile.vendor_profile_id, eventId);
  if (feeGate.stage !== 'unlocked') {
    return <EventLockedPage eventId={eventId} gate={feeGate} />;
  }

  const { data, error } = await supabase.rpc('get_vendor_mood_board', {
    p_event_id: eventId,
  });
  // A shop that is not on this event's list of suppliers is told so: the read answered, and the answer was no.
  if (error?.message === 'not_booked') {
    return (
      <BoardSentence eventId={eventId} fromTheirEvent={fromTheirEvent}>
        <TemplateEmpty data="mood-board-not-booked">Their mood board opens once they book you.</TemplateEmpty>
      </BoardSentence>
    );
  }
  // 🧾 A6-55 (final check 25 Nov): only the RPC's own refusals (42501 · P0002: not booked, fee, not published …) send
  // the supplier back to the brief; any other error is a read that did not answer — said here, never a silent bounce.
  if (error && error.code !== '42501' && error.code !== 'P0002') {
    logQueryError('vendorMoodBoard.board', error, { eventId }, 'graceful_degrade');
    return (
      <BoardSentence eventId={eventId} fromTheirEvent={fromTheirEvent}>
        <ReadFailedBody mark="mood-board">We couldn&rsquo;t load their mood board right now.</ReadFailedBody>
      </BoardSentence>
    );
  }
  if (error || !data) redirect(vendorClientSurfaceHref(eventId, 'brief', { shellOn: isRelationshipWorkspaceEnabled() }));

  const board = data as MoodBoardData;

  // ⏱ ONE ROUND TRIP for every read below that asks only of this event and this shop — none needs the board above or
  // another's answer: the sign-off rows (MB12), the decor catalog, the colour grants (MB16), the waiting suggestions +
  // the brief. They start after the board read on purpose: a board this shop may not open redirects first, as before.
  // SETTLED, not Promise.all — the decor catalog can throw, and `settledValue` meets that failure at the line that used
  // to await it, after the sign-off log before it. (The live parts stay their own read below: a guard pins that line.)
  const [signoffRead, decorRead, grantRead, suggestionsRead] = await Promise.allSettled([
    supabase
      .from('moodboard_part_finalizations')
      .select('finalization_id, part_id, state, expires_at, reopen_state, reopen_expires_at')
      .eq('event_id', eventId)
      .in('state', ['pending', 'agreed'])
      .order('created_at', { ascending: true }),
    fetchDecorLayerCatalog(supabase),
    supabase.from('event_colour_grants').select('domain, is_active').eq('event_id', eventId).eq('is_active', true),
    Promise.all([
      supabase
        .from('event_inspiration_suggestions')
        .select('suggestion_id, slot_key, image_url, state')
        .eq('event_id', eventId)
        .eq('state', 'waiting')
        .order('created_at', { ascending: true }),
      supabase.rpc('get_vendor_event_brief', { p_event_id: eventId }),
      // How far the brief's date is known; the brief itself says only the stored day.
      createAdminClient().from('events').select('event_date_precision').eq('event_id', eventId).maybeSingle(),
    ]),
  ]);

  // ── MB12: what this supplier has been asked to sign off on ───────────────
  // Read with the supplier's OWN client, through
  // `moodboard_part_finalizations_vendor_read`, which is scoped to the BOOKING
  // (`current_vendor_event_vendor_ids`) rather than to the event — so a shop
  // sees the parts it was asked about and nothing else on this board.
  //
  // ⚠ A REFUSED READ IS NOT "NOTHING TO ANSWER". An error renders identically
  // to a board with no open asks, and the supplier would simply never answer.
  // Logged, and the section is omitted only when the read genuinely returned
  // nothing.
  const { data: signoffRows, error: signoffError } = settledValue(signoffRead);
  if (signoffError) {
    console.error(
      `[vendorMoodBoard] sign-off rows unreadable for event_id=${eventId}:`,
      signoffError.message,
    );
  }
  const signoffs: VendorSignoffRow[] = (signoffRows ?? []).map((r) => {
    const row = r as {
      finalization_id: string;
      part_id: string;
      state: string;
      expires_at: string | null;
      reopen_state: string | null;
      reopen_expires_at: string | null;
    };
    return {
      finalizationId: row.finalization_id,
      partLabel: renderPartLabel(row.part_id),
      state: row.state,
      expiresAt: row.expires_at,
      reopenState: row.reopen_state,
      reopenExpiresAt: row.reopen_expires_at,
    };
  });
  // SANITIZE, never cast. `as RolePalette` asserted a shape nobody had checked:
  // the RPC hands back raw jsonb, and its hex strings land directly in a
  // `style={{ backgroundColor: hex }}` swatch below. Every other surface that
  // reads role_palette — the couple's own board, the venue walk, the QR and
  // PDF routes — runs it through sanitizeRolePalette first, so this mirror was
  // the one place a vendor could be shown a palette the couple's own board
  // would not draw. Two surfaces disagreeing about one fact is the exact
  // disease this repo keeps getting bitten by.
  //
  // Safe for couple-authored extras: sanitizeRolePalette preserves custom_roles
  // and room_dressing explicitly rather than letting the PALETTE_ORDER rebuild
  // drop them, and the rows below read palette.custom_roles.
  const palette = sanitizeRolePalette(board.role_palette ?? {});

  // Build palette rows — only keys that have at least one color saved.
  // Couple-authored `custom_roles` beyond the fixed taxonomy are appended
  // after the fixed rows, never replacing any of them.
  const paletteRows = [
    ...PALETTE_ORDER.map((key) => ({
      key: key as string,
      label: PALETTE_LIMITS[key as PaletteKey]?.label ?? key,
      colors: palette[key as PaletteKey] ?? [],
    })),
    ...(palette.custom_roles ?? []).map((r) => ({
      key: r.key,
      label: r.label,
      colors: r.colors,
    })),
  ].filter((r) => r.colors.length > 0);

  // Reception scene SVG — server-rendered, palette-tinted, read-only
  const roleColors: RoleColors = {
    bride: palette.bride?.[0],
    groom: palette.groom?.[0],
    party: palette.wedding_party?.[0],
    guest: palette.guest?.[0],
    guestPalette: palette.guest ?? [],
  };
  // Through the sanitizer, like every other reader: it enforces the
  // multi-select cap and the valid-option-id rule, so a hand-edited JSONB blob
  // can't draw nine ceiling treatments onto a supplier's screen.
  const receptionDesign = sanitizeReceptionDesign(board.reception_design);
  const receptionSvg = renderVenueSvg(receptionDesign, palette.reception ?? [], roleColors);

  // AI decor-image layer PILOT (backdrop + ceiling — see
  // @/lib/reception-decor-layers).
  //
  // ✅ `styleFamily` IS NO LONGER HARD-CODED NULL (2026-09-03). It used to be,
  // and this comment used to explain why: nothing anywhere persisted a style
  // family for an event, because applyMoodboardTemplate merged a template's
  // palette + reception_design in and discarded which family produced them.
  // `events.moodboard_style_family` (migration 20271197327520) is now that
  // record, and `get_vendor_mood_board` returns it as `style_family`.
  //
  // ⚠ ONE OF THE TWO PRECONDITIONS IS STILL OPEN, SO NOTHING RENDERS YET. The
  // 10 pilot asset rows migration 20271194970382 seeded carry approved_at =
  // NULL (the generated files were never uploaded to R2) and the catalog read
  // requires approved, so `fetchDecorLayerCatalog` still returns EMPTY here
  // and every zone still falls back to the flat SVG — now for the one
  // remaining reason (no approved images) rather than two.
  const decorCatalog = settledValue(decorRead);
  const styleFamily = isMoodboardStyleFamily(board.style_family) ? board.style_family : null;
  const decorLayerEntries = await Promise.all(
    PILOT_DECOR_ZONES.map(async (zone) => {
      const dataUrl = await renderDecorLayerDataUrl(
        zone,
        styleFamily,
        decorCatalog,
        palette.reception ?? [],
      );
      return [zone, dataUrl] as const;
    }),
  );
  const decorImages = Object.fromEntries(
    decorLayerEntries.filter((e): e is [PartId, string] => e[1] !== null),
  );
  // Same zone bounding boxes the couple-facing Reception Designer's HOTSPOTS
  // uses (app/dashboard/[eventId]/studio/mood-board/_components/reception-
  // designer.tsx) — reused, not redefined, so an image layer lands exactly
  // where the flat SVG drew that zone.
  const DECOR_ZONE_BOUNDS: Partial<Record<PartId, { l: number; t: number; w: number; h: number }>> = {
    ceiling: { l: 4, t: 0, w: 92, h: 20 },
    backdrop: { l: 33, t: 22, w: 34, h: 26 },
  };

  // ── MB16 · which colours, if any, this supplier may change ───────────────
  //
  // Read with the supplier's OWN client through
  // `event_colour_grants_vendor_read`, which is scoped to the BOOKING via
  // `current_vendor_event_vendor_ids()` — so a shop sees its own grant and
  // nothing else about this board's permissions.
  //
  // ⚠ A REFUSED READ RENDERS AS "NO GRANT", which is indistinguishable from
  // the couple never having given one. Logged. The consequence of getting it
  // wrong is mild in this direction (the supplier sees the board they saw
  // yesterday and the RPC would have let them write) — but it is still a
  // silence, and a silence is what this whole session is about.
  const { data: grantRows, error: grantError } = settledValue(grantRead);
  if (grantError) {
    console.error(
      `[vendorMoodBoard] colour grants unreadable for event_id=${eventId}:`,
      grantError.message,
    );
  }
  const grantedDomains: ColourDomain[] = [
    ...new Set(
      ((grantRows ?? []) as { domain: string }[])
        .map((r) => r.domain)
        .filter(isColourDomain),
    ),
  ];
  const colourSwatches: EditableSwatch[] =
    grantedDomains.length > 0 ? editableSwatches(grantedDomains, palette) : [];

  // ── 🤝🖼 THE COUPLE'S PALETTE, WITH "＋ SUGGEST A PHOTO" ON THIS SHOP'S OWN PARTS (owner 2026-10-19, option (b);
  // prototype supplier_inspiration_suggestions_2026-10-19.html frames 1–2). Which parts are this shop's is the ONE
  // slot→trade map (`suggestablePartsForShop`); the SQL door asks the same question again on every send.
  //
  // ⚠ A REFUSED READ OF ITS OWN WAITING PHOTOS IS SAID ON THE BOARD (`mine = null`) — drawn as "none sent", the
  // supplier would send the same photo twice and never know the first was waiting.
  const [mineRes, briefRes, precisionRes] = settledValue(suggestionsRead);
  if (precisionRes.error) logQueryError('vendorMoodBoard.datePrecision', precisionRes.error, { eventId }, 'graceful_degrade');
  const datePrecision = (precisionRes.data as { event_date_precision: string | null } | null)?.event_date_precision ?? null;
  if (mineRes.error) logQueryError('vendorMoodBoard.suggestions', mineRes.error, { eventId }, 'graceful_degrade');
  const mine: SupplierSuggestion[] | null = mineRes.error
    ? null
    : ((mineRes.data ?? []) as Array<{ suggestion_id: string; slot_key: string; image_url: string | null; state: string }>)
        .filter((r) => r.image_url)
        .map((r) => ({ id: r.suggestion_id, slotKey: r.slot_key, url: r.image_url!, state: 'waiting' as const }));
  /* The event's line — "Sat, Mar 13, 2027 · Tagaytay" — from the brief the customer page already reads; none = no line. */
  const briefEvent = (briefRes.data as { event?: { event_date?: string | null; venue_name?: string | null; region?: string | null } } | null)?.event ?? null;
  const places = await readShopPlaces(eventId, { booked: (briefRes.data as { stage?: string } | null)?.stage === 'booked', gate: feeGate, brief: briefRes.data as RedactableBrief | null });
  const eventLine =
    [
      knownEventDay(briefEvent?.event_date, datePrecision)
        ? new Date(briefEvent!.event_date!).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' })
        : eventDateWords(briefEvent?.event_date, datePrecision) || null,
      (places ? shopPlaceNames(places) : briefEvent?.venue_name) ?? briefEvent?.region ?? null,
    ]
      .filter(Boolean)
      .join(' · ') || null;
  const inspirationParts = await getInspirationParts();
  const suggestParts = suggestablePartsForShop(profile.services, inspirationParts);
  // 🔗 "Which of your services is this?" (owner 2026-10-30) — this shop's live cards per part it may suggest to. The
  // service role, scoped by the shop this session owns; the send re-checks against the shop the SQL door proves.
  const cardsByPart = await shopCardChoices(
    createAdminClient(),
    profile.vendor_profile_id,
    suggestParts.map((p) => p.key),
    inspirationParts,
  );
  const photosBySlot: Record<string, string[]> = {};
  for (const it of board.inspirations) (photosBySlot[it.slot_key] ??= [])[it.slot_position - 1] = it.image_url;
  const suggestBoard = buildSupplierBoard({
    palette,
    five: shownMainFive(palette, themeSeedPalette('house').reception),
    photosBySlot,
    suggestable: new Set(suggestParts.map((p) => p.key)),
  });
  const coupleName = board.display_name?.trim() || 'This client';
  /* The photos the board above already draws on their parts — the older grid below keeps only the rest. */
  const drawnSlots = new Set([suggestBoard.main.slotKey, ...suggestBoard.lanes.flatMap((l) => l.parts.map((p) => p.slotKey))]);
  const otherInspirations = board.inspirations.filter((it) => !drawnSlots.has(it.slot_key));

  const hasInspiration = otherInspirations.length > 0;
  const hasPalette = paletteRows.length > 0;
  const hasReception =
    board.reception_design && Object.keys(board.reception_design).length > 0;
  const nothingYet = !hasPalette && !hasReception && !hasInspiration;

  return (
    <div className="space-y-6">
      <BoardTop eventId={eventId} fromTheirEvent={fromTheirEvent} eventName={board.display_name} />
      <div className="space-y-6 px-4 tab:px-8">

      <SupplierSuggestBoard
        eventId={eventId}
        couple={coupleName}
        eventLine={eventLine}
        roleLine={supplierRoleLine(supplierTradeWord(profile.services, firstOwnPart(suggestBoard), inspirationParts), ownLaneWords(suggestBoard))}
        board={suggestBoard}
        mine={mine}
        actions={{ suggest: suggestInspirationPhoto, withdraw: withdrawInspirationSuggestion, listShopPhotos: listShopPhotosForSuggestion }}
        cardsByPart={cardsByPart}
      >
        {nothingYet ? (
          <TemplateEmpty data="mood-board">They haven&rsquo;t saved a mood board yet. These are the colours every board starts with.</TemplateEmpty>
        ) : null}
        {/* MB12 — the ask sits ABOVE the design, because it is the reason the
            supplier opened this page. Renders nothing when there is nothing
            to answer. */}
        <VendorPartSignoff
          rows={signoffs}
          unread={Boolean(signoffError)}
          agreeAction={vendorAgreeToPart}
          declineAction={vendorDeclinePart}
          answerReopenAction={vendorAnswerPartReopen}
        />

        {/* MB16 — the swatches this supplier may change, if the couple gave
            them any. Above the palette it changes, because a control
            underneath the thing it controls is one nobody finds; renders
            nothing at all without a grant. */}
        <ColourLaneEditor
          swatches={colourSwatches}
          applyAction={applyColourChange.bind(null, eventId)}
        />
      </SupplierSuggestBoard>

      {board.theme_name || board.mood_board_updated_at ? (
        <header className="space-y-1">
          {board.theme_name ? (
            <div className="pt-1">
              <p className="text-xl font-semibold text-ink">{board.theme_name}</p>
              {board.theme_description ? (
                <p className={`max-w-prose ${TEMPLATE_SUBLINE}`}>{board.theme_description}</p>
              ) : null}
            </div>
          ) : null}
          {board.mood_board_updated_at ? (
            <p className={TEMPLATE_SUBLINE}>
              Last updated by the hosts{' '}
              {new Date(board.mood_board_updated_at).toLocaleDateString('en-PH', {
                dateStyle: 'medium',
                timeZone: MANILA_TZ,
              })}
            </p>
          ) : null}
        </header>
      ) : null}

      {nothingYet ? null : (
        <div>
          {/* Palette */}
          {hasPalette ? (
            <TemplateSection label="Palette" first>
              <TemplateRows label="Palette">
                {paletteRows.map(({ key, label, colors }) => (
                  <TemplateRow
                    key={key}
                    data={key}
                    title={label}
                    right={
                      <span className="flex flex-wrap justify-end gap-1.5">
                        {colors.map((hex, i) => (
                          <span
                            key={`${hex}-${i}`}
                            title={hex}
                            className="h-7 w-7 rounded-full border border-[color:var(--m-line)]"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                    }
                  />
                ))}
              </TemplateRows>
            </TemplateSection>
          ) : null}

          {/* Reception scene — read-only SVG render */}
          {hasReception ? (
            <TemplateSection
              label="Reception design"
              tip="The hosts’ chosen materials and treatments — ceiling, backdrop, stage, tables, entrance — in their palette."
            >
              <div className="relative overflow-hidden rounded-xl">
                <div dangerouslySetInnerHTML={{ __html: receptionSvg }} />
                {/* AI decor-image layer pilot — composited on top of the flat
                    SVG at the exact zone bounds, only for zones that resolved
                    to a retinted image server-side this render. */}
                {(Object.entries(decorImages) as Array<[PartId, string]>).map(
                  ([zone, dataUrl]) => {
                    const bounds = DECOR_ZONE_BOUNDS[zone];
                    if (!bounds) return null;
                    return (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={zone}
                        src={dataUrl}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none absolute rounded-sm object-cover"
                        style={{
                          left: `${bounds.l}%`,
                          top: `${bounds.t}%`,
                          width: `${bounds.w}%`,
                          height: `${bounds.h}%`,
                        }}
                      />
                    );
                  },
                )}
              </div>
            </TemplateSection>
          ) : null}

          {/* Inspiration photos */}
          {hasInspiration ? (
            <TemplateSection
              label="More inspirations"
              tip="Reference images the hosts uploaded — venues, backdrops, florals, styling they love."
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {otherInspirations.map((item) => (
                  <div
                    key={`${item.slot_key}-${item.slot_position}`}
                    className="aspect-square overflow-hidden rounded-xl bg-[color:var(--m-paper-2)]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.image_url}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                ))}
              </div>
            </TemplateSection>
          ) : null}
        </div>
      )}
      </div>
    </div>
  );
}
