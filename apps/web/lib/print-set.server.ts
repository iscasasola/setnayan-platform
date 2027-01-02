import 'server-only';
import { readTableNameGroups, shownNamesFrom, shownTableRows } from '@/lib/table-auto-name.server';
import { readWhole } from '@/lib/read-whole';
import { withDisplayNames } from '@/lib/table-auto-name';

import { eventSetnayanMark } from '@/lib/setnayan-mark-by-plan.server';
import { printBrandForMark } from '@/lib/setnayan-mark-by-plan';
import { startAhead } from '@/lib/start-ahead';
import { askedOnce } from '@/lib/request-once';
import { entourageWithProxies } from '@/lib/guest-proxy';
import { entourageProxyNames } from '@/lib/guest-proxy.server';
import { originalForPrint } from '@/lib/old-photo-copies.server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { parentNamesOffered } from '@/lib/details-your-event';
import { resolveRoleSetForEvent } from '@/lib/event-type-profile';
import { eventHubPartActive } from '@/lib/couple-website-pro';
import { knownEventDay } from '@/lib/event-date-words';
import { asViewed } from '@/lib/view-as-free.server';
import { INVITE_THEMES, normalizeThemeId, themeMediaKey, type InviteThemeId } from '@/lib/invite-themes';
import { publicUrlForStoredAsset } from '@/lib/uploads';
import { heroMarkSvg } from '@/lib/hero-monogram-data';
import { flattenSvgMark, rasterMarkPayload } from '@/lib/print-mark';
import { resolveMonogram, splitInitials } from '@/lib/monogram';
import { buildEntourage, ENTOURAGE_COLUMNS, ENTOURAGE_COUPLE_FIELDS, ENTOURAGE_PARENT_FIELDS, ENTOURAGE_ROLES, type EntourageGuestRow } from '@/lib/entourage';
import { loadVenueBookings, resolveEventVenues } from '@/lib/event-venues';
import { HERO_EVENT_COLUMNS, resolveHero } from '@/lib/event-hero';
import { heroGroundNeedsOwnership, heroMayBePageGround } from '@/lib/page-ground';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { guestsMaySeeSeatsFor } from '@/lib/guests-may-see-seats';
import { guestLookFrom, loadEntourageSectionOrder, type EventShellRow } from '@/app/[slug]/_lib/loaders';
import { resolveHubTheme } from '@/app/[slug]/_lib/hub-look';
import { mainGroundPictureFor } from '@/app/[slug]/_lib/main-ground-picture';
import { fixedSceneStyleOf } from '@/lib/fixed-scene-style-of';
import { printHubFonts, printLookForEvent, printLooksFor, type WornHub } from '@/lib/print-hub-look';
import { DAY_POSTER_TEMPLATES, drawnSupporting, type DayPoster, type DayPosterLook } from '@/lib/day-poster';
import { fetchBookedVendorsForBooths } from '@/lib/vendors';
import { eventWordsFor } from '@/app/[slug]/_lib/event-words';
import { dressCodeForEveryone, dressCodeLines } from '@/lib/dress-code-for-everyone';
import { resolveDisplayPalette } from '@/lib/room-palette';
import { sanitizeRolePalette, type RolePalette } from '@/lib/mood-board';
import { buildEventLandingUrl, renderEventLandingQrPng, renderInvitationQrPng } from '@/lib/qr';
import type { QrLook } from '@/lib/qr-look';
import { qrLookForHostDraft, resolveEventQrLook } from '@/lib/qr-look.server';
import { resolveEventOwnerSlug } from '@/lib/public-event-url';
import { askedPart, partMovedResponse, partsResponse, printParts } from '@/lib/print-parts';
import { printPreviewVersion } from '@/lib/print-preview-cache';
import { blocksWithDraftedCeremony } from '@/lib/ceremony-time';
import { overlayHubDraftEvent, type HubDraftEvents } from '@/lib/hub-draft';
import { standingOfSeat, type SeatRow } from '@/lib/events';
import { logQueryError } from '@/lib/supabase/error-detect';
import { GROUP_CATEGORY_LABELS, SIDE_LABELS, fetchGuestsByEventMeasured, guestPrintName, guestRoleLabel, type GuestGroupCategory, type GuestRole, type GuestSide } from '@/lib/guests';
import { createClient } from '@/lib/supabase/server';
import { fetchAssignments, fetchTables, isVipTable } from '@/lib/seating';
import { seatedGuestsOf, seatingUnits } from '@/lib/print-entrance-chart';
import { pickGuestRows } from '@/lib/print-picked-guests';
import type { RoleNames } from '@/lib/role-names';
import { readRoleNames } from '@/lib/role-names.server';
import type { DayPosterData, PrintEntourageStyle, PrintImages, PrintMonogram, PrintPass, PrintSetData } from '@/lib/print-layout';
import type { EntourageGroup } from '@/lib/entourage';
import {
  blockTime,
  ceremonyBlock,
  coupleNames,
  firstBlockOf,
  foodMoments,
  menuHasDishes,
  parsePrintDetails,
  printProgram,
  type MenuMoment,
  printedDate,
  printVenueLines,
  printBrandOf,
  type PrintLook,
  type PrintMode,
  type PrintParent,
  type RsvpChoice,
} from '@/lib/print-pieces';
import { fetchEgiftMethods } from '@/lib/egift';
import { loveStoryPartners, printStoryChapters } from '@/lib/love-story-moments';
import { bookedPackageItems, readAgreedPackage } from '@/lib/package-agreed-copy';
import { VENDOR_PACKAGE_ITEM_SELECT, keptItemRows, resolveVendorCategory, type VendorPackageItemRow } from '@/lib/vendor-packages';
import { PASSED_AWAY, REPRESENTED_BY, REQUEST_ENTRY_SOURCE } from '@/lib/guests';
import { filterPassCardRows, type PassCardRow } from '@/lib/pass-card';
import { nameStyleOfPrintDetails, ticketName, type NameStyle } from '@/lib/name-style';
import { displayPersonName } from '@/lib/person-name-case';
import { isPlaceholderSeat } from '@/lib/extra-seats';
import { seatNumberWords } from '@/lib/table-words';
import { readChairNumbering } from '@/lib/chair-numbers.server';

/**
 * lib/print-set.server.ts — everything a print piece needs, read ONCE.
 *
 * Every read goes through the ADMIN client, and every caller has proven the
 * viewer is a host of the event FIRST (the route handler and the Maker page
 * both do). Nothing here decides who may see it.
 *
 * 🔑 NOTHING IS INVENTED. A card prints only the facts the couple has: no
 * ceremony time when there is no ceremony block, no venue line when no venue is
 * known, no opening line they did not write. Each missing fact is simply not
 * drawn — a printed invitation is the worst place for a placeholder.
 */

// A PLAIN string literal on purpose: `select-column-scan.test.ts` can only check a
// select whose columns it can read. It carries the hero's columns
// (HERO_EVENT_COLUMNS, asserted below) so resolveHero() sees what it needs.
const EVENT_COLUMNS =
  'event_id, display_name, event_type, event_date, event_date_precision, slug, invite_theme, site_bg_color, site_button_color, site_button_style, site_font_key, site_roles, site_art_direction, venue_name, venue_address, venue_latitude, venue_longitude, std_film_ceremony_name, std_film_venue_name, ceremony_venue_address, ceremony_venue_latitude, ceremony_venue_longitude, dress_code_config, role_palette, ceremony_type, print_details, pabuya_message, special_message, love_story, landing_page_hero_image_url, landing_page_hero_video_r2_key, monogram_text, monogram_color, monogram_style, monogram_font_key, monogram_frame_key, monogram_custom_svg, monogram_uploaded_svg, rsvp_ask_config, style_preferences, role_names, qr_shown, papic_on, gifts_on, logo_wanted, cover_photo_wanted';

for (const c of HERO_EVENT_COLUMNS) {
  if (!EVENT_COLUMNS.includes(c)) throw new Error(`print-set: EVENT_COLUMNS is missing the hero column ${c}`);
}

export type PrintEventRow = {
  event_id: string;
  display_name: string | null;
  event_type: string | null;
  event_date: string | null;
  /** 📅 How precise the date is (`day` · `month` · `year`) — the print says it as the Event Hub does (`printedDate`). */
  event_date_precision?: string | null;
  slug: string | null;
  invite_theme: string | null;
  /** 🎨 The Look's own choices (Colours · Buttons · Font) — the guided Look step's "done" reads them (2026-10-05). */
  site_bg_color?: string | null;
  site_button_color?: string | null;
  site_button_style?: string | null;
  site_font_key?: string | null;
  /** 🔤 The Hub's Headings · Text · Labels & buttons fonts (`lib/site-roles.ts`) — a Pro print wears them (`hubPrintInput`). */
  site_roles?: unknown;
  /** 🕯 Daylight · Candlelight — the page's art direction, read by the guest page's own look (`guestLookFrom`). */
  site_art_direction?: 'daylight' | 'candlelight' | null;
  venue_name: string | null;
  venue_address: string | null;
  std_film_ceremony_name: string | null;
  std_film_venue_name: string | null;
  /** 📍 The rest of the Event Hub's venue columns — the print's venue lines are the Hub's own pick (`resolveEventVenues`). */
  venue_latitude?: number | string | null;
  venue_longitude?: number | string | null;
  ceremony_venue_address?: string | null;
  ceremony_venue_latitude?: number | string | null;
  ceremony_venue_longitude?: number | string | null;
  dress_code_config: unknown;
  role_palette: unknown;
  /** The ceremony (`muslim` adds the Nikah principals' row) — the dress code's rows are the guest page's. */
  ceremony_type?: string | null;
  print_details: unknown;
  pabuya_message: string | null;
  special_message: string | null;
  love_story: unknown;
  landing_page_hero_image_url: string | null;
  landing_page_hero_video_r2_key: string | null;
  monogram_text: string | null;
  monogram_color: string | null;
  monogram_style: string | null;
  monogram_font_key: string | null;
  monogram_frame_key: string | null;
  monogram_custom_svg: string | null;
  monogram_uploaded_svg: string | null;
  /** Which RSVP-form questions this couple still asks — Details panel toggle (lib/rsvp-ask.ts). */
  rsvp_ask_config: unknown;
  /** The couple's saved QR choices live under `.qr` (lib/qr-look.ts); the rest is onboarding's. */
  style_preferences: unknown;
  /** The couple's own words for roles (owner 2026-09-30 — "Bride's Crew"); read through `readRoleNames`. */
  role_names?: unknown;
  /**
   * 🗂 The onboarding's last answers, each in its one column (lib/event-answers.ts,
   * owner 2026-10-02): shown and changed in Your info, read by the guided flow.
   */
  papic_on?: boolean | null;
  /** 🔳 Info › Your Event Hub › QR (owner 2026-10-07): false = the event QR is left off every print. */
  qr_shown?: boolean | null;
  gifts_on?: boolean | null;
  logo_wanted?: boolean | null;
  cover_photo_wanted?: boolean | null;
};

export async function readPrintEvent(admin: SupabaseClient, eventId: string): Promise<PrintEventRow | null> {
  /* ⚡ ONE read per render (speed pass 2026-11-14): the Maker asks it twice (its own print inputs and
     `printInputsVersion`). Same row, same failure — `askedOnce` hands both callers one answer; each still logs. */
  const { data, error } = await askedOnce(admin, 'print-set.readPrintEvent', [eventId], () =>
    Promise.resolve(admin.from('events').select(EVENT_COLUMNS).eq('event_id', eventId).maybeSingle()),
  );
  if (error) logQueryError('print-set.readPrintEvent', error, { event_id: eventId }, 'graceful_degrade');
  return (data as PrintEventRow | null) ?? null;
}

/** Is Event Pro live for this event right now — the print-ready gate.
 *  👁 As the viewer is SHOWN it (`asViewed`): an internal viewer viewing as a
 *  free couple sees the free set. It gates what is drawn and served, never a
 *  write. */
export async function printOwnsPro(eventId: string): Promise<boolean> {
  // 💎 Prints in your Hub look, Pro-theme files and the whole set are the Prints part's (owner 2026-10-22, gates 33,
  // 34, 36a) — Full Pro and the cap included.
  return asViewed(eventHubPartActive(createAdminClient(), eventId, 'prints').catch(() => false));
}

/**
 * The theme on paper. The couple's SAVED theme (a retired id read as its alias:
 * `capiz` → Vintage), or a theme they are previewing in Prints & Tickets.
 *
 * ⚖ Not gated by Pro here, on purpose: everybody sees SAMPLES of their chosen
 * look — that IS the owner's "show them a sample" — and the print-ready file is
 * gated separately (`mayServe`: Classic free, a theme Pro). A preview never
 * writes the choice.
 */
export function printThemeFor(event: Pick<PrintEventRow, 'invite_theme'>, preview?: string | null): InviteThemeId {
  return normalizeThemeId(preview) ?? normalizeThemeId(event.invite_theme) ?? 'house';
}

/**
 * THE COUPLE'S LOGO ON PAPER — the ONE call every surface that stands for the
 * Event Hub hero makes (`heroMarkSvg`: the Maker's Logo composition, then an
 * upload, sanitised, in the couple's reception ink when the mark asks for the
 * palette), never a print-only read of the monogram columns. Owner 2026-09-28:
 * cale-ice's cards printed an "I & C" ring although the couple had made their
 * logo in the Maker — the old reader refused any `transform=`, which every
 * studio logo has. Outlines when the mark is vector (`lib/print-mark.ts`), the
 * uploaded picture when it is the raster wrapper, the initials otherwise.
 */
export async function printMarkFor(event: PrintEventRow): Promise<{ monogram: PrintMonogram | null; image: PrintImages[string] }> {
  const svg = heroMarkSvg(event);
  const raster = rasterMarkPayload(svg);
  if (raster) {
    try {
      const sharp = (await import('sharp')).default;
      const png = new Uint8Array(await sharp(raster.bytes).png().toBuffer());
      return { monogram: { kind: 'image', w: raster.w, h: raster.h }, image: { bytes: png, mime: 'image/png' } };
    } catch (err) {
      console.error('[print-set] raster logo unreadable', String(err));
      return { monogram: null, image: null };
    }
  }
  const flat = flattenSvgMark(svg);
  return { monogram: flat ? { kind: 'outline', ...flat } : null, image: null };
}

type BlockRow = { label: string | null; block_type: string | null; start_at: string | null; location: string | null; parent_block_id: string | null; is_public?: boolean | null; audience?: string | null; visibility?: string | null; time_tba?: boolean | null };

/** ⏰ A printed piece's time line: a Time-TBA chapter has none to print (its 00:00 is a placeholder), so it is left out. */
function printedTime(b: BlockRow | null): string | null {
  return b?.time_tba === true ? null : blockTime(b);
}

async function readBlocks(admin: SupabaseClient, eventId: string): Promise<BlockRow[]> {
  const { data, error } = await admin
    .from('event_schedule_blocks')
    // + `audience`, `visibility`: the programme prints only what guests may see (`printProgram`).
    // + `time_tba`: the ceremony and reception lines read ANY block, so a Time-TBA chapter's placeholder 00:00 is
    //   left off the print (`printedTime`) — never "Ceremony at 12:00 AM" (follow-up to #7158).
    .select('label, block_type, start_at, location, parent_block_id, is_public, audience, visibility, time_tba')
    .eq('event_id', eventId)
    .order('start_at', { ascending: true });
  if (error) logQueryError('print-set.readBlocks', error, { event_id: eventId }, 'graceful_degrade');
  return (data as BlockRow[] | null) ?? [];
}

async function readEntourage(
  admin: SupabaseClient,
  eventId: string,
  /** The couple's role words — the print says "Bride's Crew" where they do. */
  names?: RoleNames,
  /** The event's Name style (owner 2026-09-30) — the card prints the names in it. */
  style?: NameStyle,
): Promise<{ groups: ReturnType<typeof buildEntourage>; passedAway: ReadonlySet<string> }> {
  const { data, error } = await readWhole(() => admin
    .from('guests')
    // + `passed_away` for THIS reader only (ENTOURAGE_COLUMNS' own rule: never
    // widen the shared list for one reader) — the parents' "the late …".
    // + who is a real couple — the card prints a pair line exactly as the page does.
    // (the couple fields carry `represented_by_guest_id` — "… (represented by …)", owner 2026-10-27)
    .select(`${ENTOURAGE_COLUMNS}, ${PASSED_AWAY}, ${ENTOURAGE_COUPLE_FIELDS}, ${ENTOURAGE_PARENT_FIELDS}`, { count: 'exact' })
    .eq('event_id', eventId)
    .is('deleted_at', null)
    .or(`role.in.(${ENTOURAGE_ROLES.join(',')}),extra_roles.ov.{${ENTOURAGE_ROLES.join(',')}}`)
    .order('id'));
  if (error) {
    logQueryError('print-set.readEntourage', error, { event_id: eventId }, 'graceful_degrade');
    return { groups: [], passedAway: new Set() };
  }
  const rows = (data ?? []) as Array<EntourageGuestRow & { passed_away?: boolean | null; represented_by_guest_id?: string | null }>;
  const passedAway = new Set(rows.filter((r) => r.passed_away === true && r.guest_id).map((r) => r.guest_id as string));
  // The couple's own section order, read on ITS OWN (the loader's rule: an
  // unreadable preference prints the built-in order, never breaks the card).
  // 🧍 Who stands in for each represented role holder — started beside the order read, awaited after it.
  const proxiesAhead = startAhead(entourageProxyNames(admin, eventId, rows, style));
  const groups = buildEntourage(rows, await loadEntourageSectionOrder(admin, eventId), names, style);
  return { groups: entourageWithProxies(groups, await proxiesAhead), passedAway };
}

/** 👗 The print's dress code — the guest page's, read once (`dressCodeLines`, `lib/dress-code-for-everyone.ts`). */
function attireLines(raw: unknown, palette: unknown, ceremonyType: string | null | undefined, names?: RoleNames): Array<{ label: string; line: string }> {
  const stored = sanitizeRolePalette(palette);
  return dressCodeLines(dressCodeForEveryone({ config: raw, stored, board: resolveDisplayPalette(stored), ceremonyType: ceremonyType ?? null, names: names ?? null }));
}

function swatchesFrom(raw: unknown): string[] {
  const palette = sanitizeRolePalette(raw) as Record<string, string[] | undefined>;
  const seen = new Set<string>();
  for (const colors of Object.values(palette)) for (const c of colors ?? []) seen.add(c);
  return [...seen].slice(0, 6);
}


// ─── The words, each from its one home ──────────────────────────────────────

export type RsvpHostOption = { moderatorId: string; label: string; contact: string | null };

/**
 * The people a couple may name as "Kindly reply" — the event's accepted hosts,
 * coordinator included (owner 2026-09-25: *"will either be the host information
 * or coordinator they just pick"*). Name and a phone (else an email) from their
 * own account — read here, never copied into the event. `chosen` is the one already printed: they stay.
 */
export async function readRsvpHosts(eventId: string, chosen: RsvpChoice | null = null): Promise<RsvpHostOption[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from('event_moderators')
    .select('moderator_id, user_id, role_subtype, display_label, accepted_at, removed_at')
    .eq('event_id', eventId)
    .not('accepted_at', 'is', null)
    .is('removed_at', null);
  if (error) {
    logQueryError('print-set.readRsvpHosts', error, { event_id: eventId }, 'graceful_degrade');
    return [];
  }
  type M = SeatRow & { moderator_id: string; user_id: string | null; display_label: string | null };
  const offered = await Promise.all(
    ((data ?? []) as M[]).map(async (m) =>
      (chosen?.kind === 'host' && chosen.moderatorId === m.moderator_id) || (m.user_id && (await standingOfSeat(m.user_id, eventId, m)) === 'host') ? m : null,
    ),
  );
  const mods = offered.filter((m): m is M => m !== null);
  const ids = mods.map((m) => m.user_id).filter((v): v is string => Boolean(v));
  const users = new Map<string, { display_name: string | null; first_name: string | null; last_name: string | null; phone: string | null; email: string | null }>();
  if (ids.length) {
    const { data: rows } = await admin.from('users').select('user_id, display_name, first_name, last_name, phone, email').in('user_id', ids);
    for (const u of (rows ?? []) as Array<{ user_id: string; display_name: string | null; first_name: string | null; last_name: string | null; phone: string | null; email: string | null }>) users.set(u.user_id, u);
  }
  return mods.map((m) => {
    const u = m.user_id ? users.get(m.user_id) : undefined;
    const name = u?.display_name?.trim() || [u?.first_name, u?.last_name].filter(Boolean).join(' ').trim() || m.display_label?.trim() || 'Host';
    const role = m.role_subtype ? m.role_subtype.replace(/_/g, ' ') : null;
    return { moderatorId: m.moderator_id, label: role ? `${name} · ${role}` : name, contact: u?.phone?.trim() || u?.email?.trim() || null };
  });
}

/** The chosen reply line: a host's name and number, or the couple's own words. */
export function rsvpLine(choice: RsvpChoice | null, hosts: RsvpHostOption[]): string | null {
  if (!choice) return null;
  if (choice.kind === 'manual') return choice.text;
  const h = hosts.find((x) => x.moderatorId === choice.moderatorId);
  if (!h) return null;
  const name = h.label.split(' · ')[0]!;
  return h.contact ? `${name} · ${h.contact}` : name;
}

/** E-Gifts (the Pabuya page) → the printed gift lines, account digits masked by the layout. */
async function readGiftLines(admin: SupabaseClient, eventId: string): Promise<string[]> {
  const methods = await fetchEgiftMethods(admin, eventId, { enabledOnly: true });
  return methods
    .slice(0, 4)
    .map((m) => [m.label, m.account_name, m.handle].filter((v) => v && String(v).trim()).join(' · '))
    .filter(Boolean);
}

/** The couple's story in words — `events.love_story` (the Our Story editor's blob). */
function storyText(raw: unknown): string | null {
  if (typeof raw === 'string') return raw;
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  for (const k of ['how_we_met', 'spark', 'proposal']) {
    const v = r[k];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return null;
}

/** The first sentence or two of the couple's story — a card has room for a line, not a chapter. */
function excerpt(story: string | null): string | null {
  const t = story?.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  if (t.length <= 180) return t;
  const cut = t.slice(0, 180);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return stop > 60 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}


/**
 * The same parents, each with their GUEST ROW's id — the Maker's Details opens
 * a parent's own guest card from the invitation (a card, never a names-only
 * box: `updateGuest` writes every column). One read, the same groups the print
 * draws from, so the list and the card cannot disagree about who the parents are.
 */
export async function parentGuestsForEvent(eventId: string): Promise<Array<PrintParent & { guestId: string | null }>> {
  const admin = createAdminClient();
  const { groups, passedAway } = await readEntourage(admin, eventId);
  return parentsWithIds(groups, passedAway);
}

/** Does this event have a Mood Board palette to print? */
export function hasPalette(rolePalette: unknown): boolean {
  return swatchesFrom(rolePalette).length > 0;
}

/**
 * The parents, from the guest list's Parents group (groom's side, then bride's).
 * 🕯 A parent the couple marked "Passed away" on the guest card is still printed —
 * as "the late …" (`parentLine`) — never dropped.
 */
export function parentsFromEntourage(
  groups: ReturnType<typeof buildEntourage>,
  passedAway: ReadonlySet<string> = new Set(),
): PrintParent[] {
  return parentsWithIds(groups, passedAway).map(({ guestId: _id, ...p }) => p);
}

function parentsWithIds(
  groups: ReturnType<typeof buildEntourage>,
  passedAway: ReadonlySet<string>,
): Array<PrintParent & { guestId: string | null }> {
  const g = groups.find((x) => x.key === 'parents');
  if (!g) return [];
  const out: Array<PrintParent & { guestId: string | null }> = [];
  for (const row of g.rows) {
    for (const p of row) {
      if (!p) continue;
      out.push({
        guestId: p.id,
        name: p.name,
        deceased: p.id !== null && passedAway.has(p.id),
        side: p.role === 'bride_parents' ? 'bride' : 'groom',
      });
    }
  }
  return out;
}

// ─── The Menu's first source: a booked caterer ──────────────────────────────

/** The supplier kinds whose package lines are food and drink for the guests (crew meals are not). */
const MENU_CATEGORIES = new Set(['catering', 'cake_maker', 'mobile_bar']);

/**
 * THE CATERER'S MENU — owner 2026-09-28: *"from vendors from ceremony, to
 * cocktail to the buffet"*. The dishes a couple's BOOKED supplier sells them:
 * every LOCKED package's lines that survived the couple's own customisation
 * (`keptItemRows`, the one definition the budget uses), where the line is food
 * or drink (`resolveVendorCategory`). One moment per package, named as the
 * supplier named it, as agreed at booking (`bookedPackage`) — the couple's own typed
 * menu, when they have one, is what prints.
 *
 * A refused read is logged and reads as "no caterer menu" — the couple can
 * still type theirs; nothing here invents a dish.
 */
export async function readCatererMenu(admin: SupabaseClient, eventId: string): Promise<MenuMoment[]> {
  const { data: bookings, error } = await admin
    .from('event_vendor_packages')
    .select('booking_id, package_id, customizations_json')
    .eq('event_id', eventId)
    .eq('status', 'locked');
  if (error) {
    logQueryError('print-set.readCatererMenu', error, { event_id: eventId }, 'graceful_degrade');
    return [];
  }
  const rows = (bookings ?? []) as Array<{ booking_id: string; package_id: string; customizations_json: unknown }>;
  if (!rows.length) return [];
  const ids = [...new Set(rows.map((r) => r.package_id))];
  const [pkgRes, itemRes] = await Promise.all([
    admin.from('vendor_packages').select('package_id, package_name').in('package_id', ids),
    admin.from('vendor_package_items').select(VENDOR_PACKAGE_ITEM_SELECT).in('package_id', ids).order('display_order', { ascending: true }),
  ]);
  if (pkgRes.error) logQueryError('print-set.readCatererMenu.packages', pkgRes.error, { event_id: eventId }, 'graceful_degrade');
  if (itemRes.error) {
    // A booking with its own copy still prints; the others say nothing.
    logQueryError('print-set.readCatererMenu.items', itemRes.error, { event_id: eventId }, 'graceful_degrade');
  }
  const names = new Map(((pkgRes.data ?? []) as Array<{ package_id: string; package_name: string | null }>).map((p) => [p.package_id, p.package_name]));
  const items = (itemRes.data ?? []) as unknown as VendorPackageItemRow[];
  const out: MenuMoment[] = [];
  for (const b of rows) {
    const cj = b.customizations_json as { removed_item_ids?: unknown } | null;
    const removed = Array.isArray(cj?.removed_item_ids) ? (cj!.removed_item_ids as unknown[]).filter((v): v is string => typeof v === 'string') : [];
    const dishes = keptItemRows(bookedPackageItems(b, items.filter((i) => i.package_id === b.package_id)), removed)
      .filter((i) => MENU_CATEGORIES.has(resolveVendorCategory(i.canonical_service)))
      .map((i) => i.service_description?.replace(/\s+/g, ' ').trim())
      .filter((d): d is string => Boolean(d));
    if (dishes.length) out.push({ title: (readAgreedPackage(b)?.package.package_name ?? names.get(b.package_id))?.trim() || '', dishes });
  }
  return out;
}

/**
 * What the Menu editor opens with, beyond the couple's saved menu: their booked
 * caterer's lines (only read when they have typed none) and their schedule's
 * food moments to name the moments by (`foodMoments`).
 */
export async function readMenuSources(eventId: string, saved: readonly MenuMoment[]): Promise<{ caterer: MenuMoment[]; suggestions: string[] }> {
  const admin = createAdminClient();
  const [blocks, caterer] = await Promise.all([
    readBlocks(admin, eventId),
    menuHasDishes(saved) ? Promise.resolve([] as MenuMoment[]) : readCatererMenu(admin, eventId),
  ]);
  return { caterer, suggestions: foodMoments(blocks) };
}

// ─── Images ─────────────────────────────────────────────────────────────────

const stillCache = new Map<string, { at: number; bytes: Uint8Array }>();

/**
 * The theme's still (its loop's first frame), fetched from the public media
 * bucket and cached in memory for an hour. SCREEN and SAMPLE get a
 * recompressed, screen-resolution copy ("just compressed so not print ready");
 * PRINT gets the original bytes.
 */
async function themeStill(theme: InviteThemeId, mode: PrintMode): Promise<Uint8Array | null> {
  const media = INVITE_THEMES[theme].media;
  if (!media) return null;
  const key = themeMediaKey(media.poster);
  if (!key) return null;
  const cacheKey = `${key}:${mode === 'print' ? 'full' : 'low'}`;
  const hit = stillCache.get(cacheKey);
  if (hit && Date.now() - hit.at < 3_600_000) return hit.bytes;
  try {
    const url = publicUrlForStoredAsset(media.poster);
    if (!url) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    let bytes: Uint8Array = new Uint8Array(await res.arrayBuffer());
    const sharp = (await import('sharp')).default;
    if (mode !== 'print') {
      bytes = new Uint8Array(await sharp(bytes).resize({ width: 420, withoutEnlargement: true }).jpeg({ quality: 52 }).toBuffer());
    } else {
      // Normalise to baseline JPEG (pdf-lib embeds JPEG as-is).
      bytes = new Uint8Array(await sharp(bytes).jpeg({ quality: 92 }).toBuffer());
    }
    stillCache.set(cacheKey, { at: Date.now(), bytes });
    return bytes;
  } catch (err) {
    console.error('[print-set] theme still unavailable', { theme, err: String(err) });
    return null;
  }
}

/**
 * THE ONE HERO ON PAPER (Phase 6's resolver — never a hero read of our own).
 * A couple with their own hero photo prints IT where the theme puts its still;
 * `kind: 'card'` (no photo) keeps the theme's first frame. Classic stays paper
 * whatever the hero is (owner: "classic has no photo or video"). The couple's
 * own photo is Pro media — the page's one rule, `heroMayBePageGround`: it
 * prints in a Pro theme (the sample a free couple sees included, as before),
 * and in a free theme (Modern, Cyber Neon) only while the event OWNS Event Hub
 * Pro (`printOwnsPro`, as viewed). A free or lapsed couple's free-theme print
 * carries the theme's own still, the same as its page shows.
 */
async function heroStill(event: PrintEventRow, mode: PrintMode): Promise<Uint8Array | null> {
  const hero = resolveHero(event);
  if (hero.kind !== 'photo' || !hero.photoRef) return null;
  try {
    const url = await displayUrlForStoredAsset(hero.photoRef);
    if (!url) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const sharp = (await import('sharp')).default;
    const src = new Uint8Array(await res.arrayBuffer());
    const out = mode === 'print'
      ? await sharp(src).rotate().jpeg({ quality: 92 }).toBuffer()
      : await sharp(src).rotate().resize({ width: 420, withoutEnlargement: true }).jpeg({ quality: 52 }).toBuffer();
    return new Uint8Array(out);
  } catch (err) {
    console.error('[print-set] hero photo unavailable', String(err));
    return null;
  }
}

/** The couple's chosen poster photo, as the print needs it (screen: small; print: the full picture). */
async function posterPhotoBytes(ref: string, mode: PrintMode): Promise<Uint8Array | null> {
  try {
    const url = await displayUrlForStoredAsset(ref);
    if (!url) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const sharp = (await import('sharp')).default;
    const src = new Uint8Array(await res.arrayBuffer());
    const out = mode === 'print'
      ? await sharp(src).rotate().jpeg({ quality: 92 }).toBuffer()
      : await sharp(src).rotate().resize({ width: 420, withoutEnlargement: true }).jpeg({ quality: 52 }).toBuffer();
    return new Uint8Array(out);
  } catch (err) {
    console.error('[print-set] poster photo unavailable', String(err));
    return null;
  }
}

/**
 * 🖨 WHAT THE HUB ITSELF RESOLVED, FOR PAPER — read only behind the Pro door (`printLookForEvent`). Nothing here decides a
 * colour, a font or a background: the guest page's own look (`guestLookFrom` over `resolveHubTheme`, Pro already measured),
 * the couple's four fonts as the page reads them, and the Main background as the page draws it (`mainGroundPictureFor` —
 * the page's own `pictureOf`, its measured frame and scrim). The picture is fetched at the print's size.
 */
async function hubPrintInput(admin: SupabaseClient, event: PrintEventRow, mode: PrintMode): Promise<WornHub> {
  // ⚡ The hero row is read beside the Hub's theme (it needs nothing from it) — speed pass 2026-11-18. `readHeroConfig` never rejects.
  const [hub, storedHeroConfig] = await Promise.all([resolveHubTheme(event), readHeroConfig(admin, event.event_id)]);
  const page = guestLookFrom(event as unknown as EventShellRow, hub, true);
  // 🖨 A cover pointed at its small web copy prints from the ORIGINAL (`originalForPrint`, owner 2026-10-23).
  const heroConfig = mode === 'print' ? await printOriginalMain(admin, event.event_id, storedHeroConfig) : storedHeroConfig;
  const ground = await mainGroundPictureFor(
    { theme: hub.theme, heroConfig, event: event as unknown as Parameters<typeof mainGroundPictureFor>[0]['event'], viewerIsHost: true },
    { full: mode === 'print' },
  );
  const picture = ground.picture ? await pictureBytes(ground.picture.url, mode) : null;
  return {
    hub: {
      theme: hub.theme,
      rolePalette: event.role_palette,
      vars: page.vars,
      fonts: printHubFonts(event.site_font_key, event.site_roles),
      picture: ground.picture ? { samples: ground.picture.samples, scrim: ground.picture.scrim } : null,
      wearsThemeLoop: ground.wearsThemeLoop,
    },
    picture,
  };
}

/** The Hub's hero row's `config_json` — where the Main background is stored (`hubMainGround`). Refused → null: no picture. */
async function readHeroConfig(admin: SupabaseClient, eventId: string): Promise<unknown> {
  const { data, error } = await admin.from('invitation_widgets').select('config_json').eq('event_id', eventId).eq('widget_type', 'hero').maybeSingle();
  if (error) logQueryError('print-set.readHeroConfig', error, { event_id: eventId }, 'graceful_degrade');
  return (data as { config_json?: unknown } | null)?.config_json ?? null;
}

/** The hero row's config with its Main background swapped back from a web copy to the original — print size only. */
async function printOriginalMain(admin: SupabaseClient, eventId: string, config: unknown): Promise<unknown> {
  if (!config || typeof config !== 'object') return config;
  const main = (config as { main?: unknown }).main;
  if (!main || typeof main !== 'object') return config;
  const media = (main as { media?: unknown }).media;
  if (typeof media !== 'string') return config;
  const original = await originalForPrint(admin, eventId, media);
  return original && original !== media ? { ...(config as object), main: { ...(main as object), media: original } } : config;
}

/** The Hub's picture as the print needs it (screen: small; print: the full picture) — `heroStill`'s own sizes. */
async function pictureBytes(url: string, mode: PrintMode): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return null;
    const sharp = (await import('sharp')).default;
    const src = new Uint8Array(await res.arrayBuffer());
    const out = mode === 'print'
      ? await sharp(src).rotate().jpeg({ quality: 92 }).toBuffer()
      : await sharp(src).rotate().resize({ width: 600, withoutEnlargement: true }).jpeg({ quality: 60 }).toBuffer();
    return new Uint8Array(out);
  } catch (err) {
    console.error('[print-set] Hub picture unavailable', String(err));
    return null;
  }
}

/** 👫 The entourage style the Hub draws on its invitation stage, as paper can draw it — The march has no card of its own. */
function hubEntourageStyle(event: PrintEventRow): PrintEntourageStyle | undefined {
  const style = fixedSceneStyleOf(event.style_preferences, 'entourage', 'rsvp', event.event_type);
  return style === 'roll-call' || style === 'lines' ? style : undefined;
}

async function sepia(bytes: Uint8Array): Promise<Uint8Array> {
  const sharp = (await import('sharp')).default;
  return new Uint8Array(
    await sharp(bytes)
      .recomb([
        [0.393 * 0.55 + 0.45, 0.769 * 0.55, 0.189 * 0.55],
        [0.349 * 0.55, 0.686 * 0.55 + 0.45, 0.168 * 0.55],
        [0.272 * 0.55, 0.534 * 0.55, 0.131 * 0.55 + 0.45],
      ])
      .jpeg({ quality: 85 })
      .toBuffer(),
  );
}

// ─── The Our Day poster's own reads ─────────────────────────────────────────

/**
 * 🖼 "With thanks to …" — the booked suppliers, by the name the couple knows them by, through the ONE booked reader
 * (`fetchBookedVendorsForBooths`: `BOOKED_VENDOR_STATUSES`). Null = the read was refused: the preview says so and the
 * file is refused — never a poster quietly missing its credits.
 */
async function dayPosterCredits(admin: SupabaseClient, eventId: string): Promise<string[] | null> {
  try {
    const rows = await fetchBookedVendorsForBooths(admin, eventId);
    const seen = new Set<string>();
    return rows.map((r) => r.vendor_name?.trim()).filter((n): n is string => Boolean(n) && !seen.has(n!.toLowerCase()) && Boolean(seen.add(n!.toLowerCase())));
  } catch (err) {
    console.error('[print-set] day poster credits unavailable', String(err));
    return null;
  }
}

/** The day poster's photos, in order, at the print's size (`posterPhotoBytes`, the Our Story poster's own read); a ref that cannot be read is null. */
function dayPosterPhotoBytes(refs: ReadonlyArray<string | null>, mode: PrintMode): Promise<Array<Uint8Array | null>> {
  return Promise.all(refs.map((r) => (r ? posterPhotoBytes(r, mode) : Promise.resolve(null))));
}

/** The day poster's layout input: its photos into `images` (`dp-main`, `dp-0`…), its words already filtered by its switches. */
async function dayPosterData(
  record: DayPoster,
  r: { photos: Array<Uint8Array | null>; images: PrintImages; line: string | null; place: string | null; credits: string[] | null; groups: EntourageGroup[] },
): Promise<DayPosterData> {
  const [main, ...sup] = r.photos;
  if (main) r.images['dp-main'] = { bytes: main, mime: 'image/jpeg' };
  const supporting: string[] = [];
  sup.forEach((b, i) => {
    if (!b) return;
    r.images[`dp-${i}`] = { bytes: b, mime: 'image/jpeg' };
    supporting.push(`dp-${i}`);
  });
  const t = DAY_POSTER_TEMPLATES[record.template];
  return {
    record,
    main: main ? 'dp-main' : null,
    supporting,
    line: r.line,
    place: r.place,
    credits: r.credits ?? [],
    ...(record.show.credits && r.credits === null ? { creditsFailed: true as const } : {}),
    missingPhotos: r.photos.filter((b, i) => !b && (i === 0 ? Boolean(record.main) : true)).length,
    groups: t.rolls && (record.show.sponsors || record.show.entourage) ? r.groups : [],
  };
}

// ─── The one loader ─────────────────────────────────────────────────────────

export type LoadedPrintSet = {
  event: PrintEventRow;
  theme: InviteThemeId;
  look: PrintLook;
  data: PrintSetData;
  images: PrintImages;
  appUrl: string;
  ownerSlug: string | null;
  /** The look every code on the set wears — the event's QR look (lib/qr-look.ts),
   *  resolved ONCE here so the corner QR and 200 guest passes agree. */
  qrLook: QrLook;
};

/**
 * EVERY READ A PIECE IS DRAWN FROM, apart from the pictures — ONE function,
 * so `loadPrintSet` (which draws) and `printInputsVersion` (which names the
 * drawing for the browser's cache) can never read different things.
 */
async function readPrintSetInputs(admin: SupabaseClient, eventId: string, event: PrintEventRow) {
  const stored = parsePrintDetails(event.print_details);
  const [blocks, entourage, venues, ownerSlug, giftLines, hosts, catererMenu] = await Promise.all([
    readBlocks(admin, eventId),
    readEntourage(admin, eventId, readRoleNames(event.role_names), stored.nameStyle),
    // 📍 The Event Hub's own venue read — the print names the places the Hub's Venue scene names (`printVenueLines`).
    loadVenueBookings(admin, eventId),
    event.slug ? resolveEventOwnerSlug(admin, eventId).catch(() => null) : Promise.resolve(null),
    readGiftLines(admin, eventId),
    stored.rsvp?.kind === 'host' ? readRsvpHosts(eventId, stored.rsvp) : Promise.resolve([] as RsvpHostOption[]),
    // The menu's order of sources: the couple's own typed menu, else their booked caterer's lines.
    menuHasDishes(stored.menu) ? Promise.resolve([] as MenuMoment[]) : readCatererMenu(admin, eventId),
  ]);
  // 👪 Only on a type that has them to type: an event that changed its type keeps the names and prints none.
  const parentNames = stored.parentNames?.names.length && parentNamesOffered(await resolveRoleSetForEvent(eventId)) ? stored.parentNames : null;
  return { stored, blocks, entourage, venues, ownerSlug, giftLines, hosts, catererMenu, parentNames };
}

/**
 * ⚡ THE PREVIEWS' CACHE KEY (owner 2026-09-28: the boarding-pass preview took
 * ~8 s). A hash of the event row and of every read `loadPrintSet` draws from
 * (`readPrintSetInputs` — the same function), the QR's look, and the build
 * (`lib/print-preview-cache.ts`). The Maker puts it in each preview's address
 * as `v`, and a versioned address is answered `immutable`: any change to what
 * a piece is drawn from is a new address. The pictures are named by their refs
 * in the event row (the hero photo, the logo) and by the theme in the address.
 * Null when the event cannot be read — the previews then keep their 60 s.
 */
export async function printInputsVersion(eventId: string): Promise<string | null> {
  const admin = createAdminClient();
  const event = await readPrintEvent(admin, eventId);
  if (!event) return null;
  // ⚡ The plan's mark is read beside the rest (speed pass 2026-11-18) — awaited where it always was; it never rejects.
  const setnayanMarkRead = startAhead(eventSetnayanMark(admin, eventId));
  const [inputs, qrLook, ownsPro] = await Promise.all([
    readPrintSetInputs(admin, eventId, event),
    resolveEventQrLook(admin, eventId, event),
    printOwnsPro(eventId),
  ]);
  /* 🖨 A Pro print wears the Hub (`printLookForEvent`): its Main background is part of the drawing, and so is the entitlement
     itself — an unlock or a lapse is a new picture, never last week's cached one. */
  const hub = ownsPro ? { heroConfig: await readHeroConfig(admin, eventId) } : null;
  // 🏷 …and the plan's Setnayan mark (Build 6 Lane L): buying Plus or Pro is a new picture, never the cached one.
  const setnayanMark = await setnayanMarkRead;
  return printPreviewVersion({ event, inputs, qrLook, hub, setnayanMark });
}

export async function loadPrintSet(
  eventId: string,
  opts: {
    mode: PrintMode;
    previewTheme?: string | null;
    withEventQr?: boolean;
    /**
     * 🎨 The SAMPLE door only (`lib/print-sample-door.server.ts`): the palette
     * the gallery's sample prints wear — the couple's, or null for "no palette"
     * (each theme in its own colours). Absent = the event's own `role_palette`.
     */
    samplePalette?: RolePalette | null;
    /**
     * 🖼 THE OUR DAY POSTER (`lib/day-poster.ts`): its record (the saved one, or the builder's choice for a preview) and
     * the look it is saved in (the route picks Classic's plain look for "Save · Classic (PDF)" — `dayPosterLookFor`). The
     * poster's photos, line, place, credits and every entourage group are read.
     */
    dayPoster?: { record: DayPoster; look: DayPosterLook };
  },
  /**
   * ✍ THE HOST'S DRAFT, for the Maker's on-screen preview only (the route
   * passes it for `mode=screen&draft=…`, after its host gate): the drafted
   * names, date, name style and 🕒 ceremony time are drawn as they will be
   * after Apply. Never for a file that is saved or printed.
   */
  draft: HubDraftEvents | null = null,
): Promise<LoadedPrintSet | null> {
  const admin = createAdminClient();
  /* ⚡ READS THAT NEED NOTHING FROM EACH OTHER START TOGETHER (speed pass 2026-11-18 — a cold `/api/hub-print/invitation` took
     5.2 s on live c1f9e2f, most of it reads queued in single file behind the Hub picture's fetch). Each is started with
     `startAhead` and awaited on the line that always awaited it: the same values, the same failures, no read added.
     `readPrintEvent` never rejects (it logs and answers null). 🔒 `lib/print-set-starts-its-reads-together.test.ts`. */
  const liveEventRead = startAhead(readPrintEvent(admin, eventId));
  const ownsPro = await printOwnsPro(eventId);
  const liveEvent = await liveEventRead;
  if (!liveEvent) return null;
  const event = draft ? overlayHubDraftEvent(liveEvent, { events: draft, widgets: {} }) : liveEvent;
  const sampleGalleryEarly = opts.samplePalette !== undefined;
  const inputsRead = startAhead(readPrintSetInputs(admin, eventId, event));
  const printMarkRead = startAhead(printMarkFor(event));
  const planMarkRead = sampleGalleryEarly ? null : startAhead(eventSetnayanMark(admin, eventId));
  const draftedQrLook = qrLookForHostDraft(liveEvent, draft);
  const qrLookRead = draftedQrLook ? null : startAhead(resolveEventQrLook(admin, eventId, event));
  const isWeddingEarly = (event.event_type ?? 'wedding') === 'wedding';
  const wordsRead = isWeddingEarly ? null : startAhead(eventWordsFor(event.event_type));
  // The poster photo is named by the event row itself (`print_details`), the same value `readPrintSetInputs` parses.
  const posterRef = parsePrintDetails(event.print_details).posterPhoto?.ref ?? null;
  const posterRead = posterRef ? startAhead(posterPhotoBytes(posterRef, opts.mode)) : null;
  /* 🖼 The day poster's photos (the main one, then the ones its template draws) and its credits start beside the rest. */
  const dpRec = opts.dayPoster?.record ?? null;
  const dpPhotoRefs = dpRec ? [dpRec.main?.ref ?? null, ...drawnSupporting(dpRec).map((p) => p.ref)] : [];
  const dpPhotosRead = dpRec ? startAhead(dayPosterPhotoBytes(dpPhotoRefs, opts.mode)) : null;
  const dpCreditsRead = dpRec?.show.credits ? startAhead(dayPosterCredits(admin, eventId)) : null;
  const sampleGallery = opts.samplePalette !== undefined;
  /* 🤍 A FREE EVENT PRINTS PLAIN WHITE (owner 2026-10-21: *"Free version is the plain white. Themes that follows the event hub is
     pro"*) — Classic's type on white paper, whatever theme it saved: the set is drawn as Classic (its file name, its spot layers).
     The theme gallery's samples (`samplePalette`) still show each theme as the theme. */
  const theme = !sampleGallery && !ownsPro ? 'house' : printThemeFor(event, opts.previewTheme);
  // 🎨 The Mood Board palette dresses the theme (`lib/theme-colours.ts`, the resolver the guest page wears) — the ground a Pro
  // print's Hub look is laid on (`printLooksFor`).
  const looks = printLooksFor(theme, sampleGallery ? opts.samplePalette : event.role_palette, { sampleGallery });
  /* 🖨 EVERY PRINT WEARS THE EVENT'S OWN HUB LOOK — WITH EVENT PRO (owner 2026-10-21: *"shouldn't this mimic the event hub
     design? and so does the other prints?"* → *"yes wire all, and yes it's Pro"*). The ONE door (`printLookForEvent`): a free
     event gets plain white and its Hub is never read. The sample gallery draws each theme as the theme, never one couple's Hub.
     Pro is the EVENT's (`printOwnsPro`, as viewed) — the same for every host on it. */
  const worn = await printLookForEvent(looks, !sampleGallery && ownsPro, () => hubPrintInput(admin, event, opts.mode));
  /* 🏷 THE PLAN'S SETNAYAN MARK ON PAPER (Build 6 Lane L, DECISION_LOG 2026-11-04): Free = the line · Event Plus = the
     tiny quiet mark · Event Pro = none, on every print and pass — never louder than the look's own (a Prints-part print
     already carries the quiet mark). The theme gallery's samples keep their own. */
  const planMark = planMarkRead ? await planMarkRead : null;
  const look = planMark ? { ...worn.look, brand: printBrandForMark(planMark, printBrandOf(worn.look)) } : worn.look;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://setnayan-platform-web.vercel.app';

  const [{ stored, blocks: liveBlocks, entourage, venues, ownerSlug, giftLines, hosts, catererMenu, parentNames }, stillRaw, printMark] = await Promise.all([
    inputsRead,
    /* The Hub's own picture, when the print wears it; else the theme's still as it always was. */
    worn.picture
      ? Promise.resolve(worn.picture)
      : look.still !== 'none'
        ? heroMayBePageGround(theme, heroGroundNeedsOwnership(theme) ? ownsPro : false)
          ? heroStill(event, opts.mode).then((h) => h ?? themeStill(theme, opts.mode))
          : themeStill(theme, opts.mode)
        : Promise.resolve(null),
    printMarkRead,
  ]);
  const inc = stored.include;
  // 🕒 A drafted ceremony time stands where Apply will put it (`blocksWithDraftedCeremony`).
  const draftDay = knownEventDay(event.event_date as string | null, event.event_date_precision as string | null);
  const blocks = draft && 'ceremony_time' in draft ? blocksWithDraftedCeremony(liveBlocks, draft.ceremony_time, draftDay) : liveBlocks;

  const ceremony = ceremonyBlock(blocks);
  const hubVenues = printVenueLines(resolveEventVenues(venues, event));
  const reception = firstBlockOf(blocks, 'reception');
  const mark = resolveMonogram(event);
  const [a, b] = splitInitials(mark.text || event.display_name || '');
  const isWedding = (event.event_type ?? 'wedding') === 'wedding';
  // 🕊 A wake's printed card is never "The celebration of" (audit 2026-09-30) —
  // it takes the post-event cover's own words ("In loving memory", frontKicker).
  const solemn = isWedding || !wordsRead ? false : (await wordsRead).solemn;

  const images: PrintImages = {};
  // 🖼 The Our Story poster's own photo (owner 2026-09-29, OWNER ANSWERS (1)) —
  // only when the couple chose one; the theme's picture stays the default.
  const posterBg = stored.posterPhoto && posterRead ? await posterRead : null;
  if (posterBg) images.posterBg = { bytes: posterBg, mime: 'image/jpeg' };
  let still = stillRaw;
  if (still && look.sepia) still = await sepia(still);
  if (still) images.still = { bytes: still, mime: 'image/jpeg' };
  if (printMark.image) images.mark = printMark.image;

  // The look every code on this set wears (lib/qr-look.ts): the Setnayan mark
  // for a free event, the couple's own logo · shape · pattern · ink for Pro.
  // Resolved once, here, so the corner QR and every guest pass agree.
  // 💾 On the Maker's preview (a `draft` was handed in) a drafted QR look is the
  // one drawn, as the event QR beside the address draws it (`qrLookForHostDraft`).
  const qrLook = draftedQrLook ?? (await qrLookRead!);

  let hasEventQr = false;
  // 🔳 The couple switched the event QR OFF (Info › Your Event Hub › QR) — no print carries it.
  if (opts.withEventQr !== false && event.qr_shown !== false && event.slug) {
    try {
      const png = await renderEventLandingQrPng({ appUrl, slug: event.slug, ownerSlug, look: qrLook, width: opts.mode === 'print' ? 900 : 360 });
      images.eventqr = { bytes: new Uint8Array(png), mime: 'image/png' };
      hasEventQr = true;
    } catch (err) {
      console.error('[print-set] event QR failed', String(err));
    }
  }

  const hubAddress = event.slug
    ? buildEventLandingUrl({ appUrl, slug: event.slug, ownerSlug }).replace(/^https?:\/\//, '')
    : null;

  const data: PrintSetData = {
    names: coupleNames(event.display_name),
    eyebrow: isWedding ? 'The wedding of' : solemn ? 'In loving memory of' : 'Celebrating',
    // 🕯 The Entourage card and the poster's rolls read "The Pallbearers" at a wake (`entourageWord`).
    solemn,
    // 📅📍 The date and the places AS THE EVENT HUB HOLDS THEM — one value, two doors (owner 2026-10-21).
    dateLabel: printedDate(event.event_date, event.event_date_precision),
    ceremonyTime: printedTime(ceremony),
    ceremonyVenue: hubVenues.ceremony,
    receptionTime: printedTime(reception),
    receptionVenue: hubVenues.reception,
    monogram: printMark.monogram,
    initials: [a, b].filter(Boolean).join(' & ') || 'S',
    // 🔑 THE INCLUDE TOGGLES DECIDE WHAT IS HANDED TO THE LAYOUT — an unticked
    // source is not drawn because it is never passed, not because a layout
    // remembered to check a flag.
    details: {
      parents: inc.parents ? parentsFromEntourage(entourage.groups, entourage.passedAway) : [],
      // Typed on the event itself, so no switch: a name is there to be printed, and an emptied one prints nothing.
      parentNames,
      openingLine: inc.openingLine ? stored.openingLine : null,
      rsvpContact: inc.rsvp ? rsvpLine(stored.rsvp, hosts) : null,
      giftLines: inc.giftDetails ? giftLines : [],
      thankYou: inc.thankYou ? event.pabuya_message?.trim() || null : null,
      specialMessage: inc.specialMessage ? event.special_message?.trim() || null : null,
      // 🔒 Guests are handed this card: only the guests' schedule (`printProgram`).
      program: inc.schedule ? printProgram(blocks) : [],
      nfc: inc.nfc,
      storyExcerpt: inc.loveStory === 'excerpt' ? excerpt(storyText(event.love_story)) : null,
      guestNames: inc.guestNames,
      passCorners: inc.passCorners,
      // The couple's ONE pick of the pass card's look — the Phone card print
      // and every saved card draw it (lib/pass-card.ts).
      passDesign: stored.passDesign,
    },
    // The parents print on the Invitation card (the owner's sample), not twice.
    entourage: entourage.groups.filter((g) => g.key !== 'parents'),
    /* 👫 A Hub-worn print sets the Entourage as the Hub draws it (On the axis · Lines); the classic card keeps its own. */
    ...(worn.wearsHub && hubEntourageStyle(event) ? { entourageStyle: hubEntourageStyle(event) } : {}),
    attire: attireLines(event.dress_code_config, event.role_palette, event.ceremony_type, readRoleNames(event.role_names)),
    swatches: inc.moodBoard ? swatchesFrom(event.role_palette) : [],
    hubAddress,
    menu: menuHasDishes(stored.menu) ? stored.menu : catererMenu,
    // The Our Story poster — the Love Story's one source, read from the same row.
    story: printStoryChapters(event.love_story, loveStoryPartners(event.display_name, event.event_type)),
    hasStill: Boolean(images.still),
    hasPosterBg: Boolean(images.posterBg),
    hasEventQr,
    // ⭕ Every slot a code sits in follows the code's shape (`qrPlate`).
    qrShape: qrLook.shape,
    ...(dpRec
      ? {
          dayPoster: await dayPosterData(dpRec, {
            photos: dpPhotosRead ? await dpPhotosRead : [],
            images,
            line: dpRec.show.line ? dpRec.line ?? (event.special_message?.trim() || null) : null,
            place: dpRec.show.place ? hubVenues.ceremony ?? hubVenues.reception : null,
            credits: dpCreditsRead ? await dpCreditsRead : null,
            groups: entourage.groups,
          }),
        }
      : {}),
    // Paper says which day its facts are from (the pass card's "As of …").
    asOf: opts.mode === 'print' ? `As of ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' })}` : null,
  };
  return { event, theme, look, data, images, appUrl, ownerSlug, qrLook };
}

export type PassGuestRow = PassCardRow & { guest_id: string; first_name: string | null; middle_name: string | null; last_name: string | null; display_name: string | null; name_prefix: string | null; name_suffix: string | null; qr_token: string | null; plus_one_name_confirmed_at: string | null; side?: GuestSide | null; group_category?: GuestGroupCategory | null };

/** The guests a pass is printed for, in the files' order — ONE read and ONE rule for every guest's file, one guest's pass and the list that names them. */
export async function passGuestRows(eventId: string, ticketsOnly: boolean): Promise<{ rows: PassGuestRow[]; measured: boolean }> {
  const admin = createAdminClient();
  /* ⚡ ONE read per render (speed pass 2026-11-14): the pass list and the QR list ask the SAME query — `ticketsOnly`
     only filters afterwards — so both share one answer (`askedOnce`; a failure is handed to both, each still logs). */
  const { data, error } = await askedOnce(admin, 'print-set.passGuestRows', [eventId], () =>
    readWhole(() =>
      admin
        .from('guests')
        // The canonical entourage columns (the dup-rule guard's reference list) + the QR token.
        .select(`${ENTOURAGE_COLUMNS}, qr_token, event_id, rsvp_status, plus_one_of_guest_id, plus_one_name_confirmed_at, entry_source, passed_away, deleted_at, side, group_category`, { count: 'exact' })
        .eq('event_id', eventId)
        .is('deleted_at', null)
        // 🛂 No pass for a request until Keep or Link.
        .neq('entry_source', REQUEST_ENTRY_SOURCE).eq(PASSED_AWAY, false).is(REPRESENTED_BY, null)
        .order('last_name', { ascending: true })
        // Within one surname by first name, as the parts of a long list are named (`printParts`), then as they were added.
        .order('first_name', { ascending: true })
        .order('id'),
    ),
  );
  if (error) {
    logQueryError('print-set.loadGuestPasses', error, { event_id: eventId }, 'graceful_degrade');
    return { rows: [], measured: false };
  }
  type G = PassGuestRow;
  const listed = ((data ?? []) as unknown as G[]).filter((g) => g.qr_token);
  const all = ticketsOnly
    ? filterPassCardRows(listed, (g) => ({
        ...g,
        tba: Boolean(g.plus_one_of_guest_id) && isPlaceholderSeat({ guest_id: g.guest_id, first_name: g.first_name, confirmed_at: g.plus_one_name_confirmed_at }),
      }))
    : listed;
  return { rows: all, measured: true };
}

/** Where a guest who has a pass stands — the reply the pass rule reads (`passCardEligibility`): their own, or for a plus-one with no
 *  reply of their own, their bringer's. A pass is never printed for `declined`, so it is never one of these. */
export type PassGuestReply = 'attending' | 'pending' | 'maybe';
export function passGuestReply(row: { rsvp_status?: string | null; plus_one_of_guest_id?: string | null }, bringer: { rsvp_status?: string | null } | null): PassGuestReply {
  let reply = row.rsvp_status ?? 'pending';
  if (row.plus_one_of_guest_id && reply === 'pending') reply = bringer?.rsvp_status ?? 'pending';
  return reply === 'attending' ? 'attending' : reply === 'maybe' ? 'maybe' : 'pending';
}

/**
 * 🎟 WHO HAS A PASS, BY NAME (owner 2026-10-16, Studio › Prints' Event pass: "Pass for ▾" and the count over every guest's file) —
 * the SAME guests, order and name as the printed passes (`passGuestRows` · `ticketName`), each with where they stand
 * (`passGuestReply`), so the line over every guest's file says what the file holds: "109 passes · 6 coming, 103 not replied yet"
 * (coordinator 2026-10-16 — the 2026-09-29 rule stands: a pass for everyone who has not declined). `null` when the list could not be
 * read: never an empty list that would say nobody is coming.
 */
/** A guest's role in the couple's words, else the usual word (`guestRoleLabel`); null when none. */
function roleWord(role: string | null, names: RoleNames): string | null {
  return role ? guestRoleLabel(role as GuestRole, names) || null : null;
}

/** The couple's role words for the pass and QR pickers — ONE read per render for both (`askedOnce`). */
function passRoleNames(eventId: string) {
  const admin = createAdminClient();
  return askedOnce(admin, 'print-set.passRoleNames', [eventId], () =>
    Promise.resolve(admin.from('events').select('role_names').eq('event_id', eventId).maybeSingle()),
  ).then(({ data }) => readRoleNames((data as { role_names?: unknown } | null)?.role_names ?? null));
}

export async function loadPassGuestNames(
  eventId: string,
  /** The event's `print_details` (its Name style) — awaited beside the guests, so the caller's own event read is not waited on. */
  printDetails: PromiseLike<unknown>,
): Promise<Array<{ id: string; name: string; reply: PassGuestReply; side: string | null; group: string | null; role: string | null }> | null> {
  const [read, details, roleNames] = await Promise.all([
    passGuestRows(eventId, true),
    printDetails,
    // Role ▾ speaks the couple's words for roles (`events.role_names`, "Bride's Crew") — the usual word the fallback.
    passRoleNames(eventId),
  ]);
  if (!read.measured) return null;
  const style = nameStyleOfPrintDetails(details);
  const byId = new Map(read.rows.map((g) => [g.guest_id, g]));
  return read.rows.map((g) => ({
    id: g.guest_id,
    name: displayPersonName(ticketName(g, style)),
    reply: passGuestReply(g, g.plus_one_of_guest_id ? (byId.get(g.plus_one_of_guest_id) ?? null) : null),
    // 🎟 Pick guests' Side ▾ and Group ▾ (owner 2026-10-25) — the guest list's own words (`SIDE_LABELS`, `GROUP_CATEGORY_LABELS`).
    side: g.side ? (SIDE_LABELS[g.side] ?? null) : null,
    group: g.group_category ? (GROUP_CATEGORY_LABELS[g.group_category] ?? null) : null,
    // …and Role ▾ (owner 2026-10-25, "side group and role for pick guests?") — the shipped role words (`ROLE_LABELS`).
    role: roleWord((g as { role?: string | null }).role ?? null, roleNames),
  }));
}

/** Where a guest stands, said as it is — `declined` kept (the QR sheet and the place cards hold guests who cannot come). A plus-one
 *  with no reply of their own follows their bringer's, as the pass rule does. */
export function printGuestReply(row: { rsvp_status?: string | null; plus_one_of_guest_id?: string | null }, bringer: { rsvp_status?: string | null } | null): 'attending' | 'pending' | 'maybe' | 'declined' {
  let reply = row.rsvp_status ?? 'pending';
  if (row.plus_one_of_guest_id && reply === 'pending') reply = bringer?.rsvp_status ?? 'pending';
  return reply === 'attending' ? 'attending' : reply === 'maybe' ? 'maybe' : reply === 'declined' ? 'declined' : 'pending';
}

/**
 * 🔳 WHO IS ON THE GUEST QR SHEET, BY NAME (owner 2026-10-26, *"this should apply to all guest related prints"*) — the SAME read the
 * sheet draws from (`loadGuestPasses` without `ticketsOnly` → `passGuestRows(eventId, false)`): every listed guest with a QR, a guest
 * who can't come included (the sheet is not a ticket). Its View as ▾, its Pick guests and its count line read this, so the line says
 * what the sheet holds. `null` when the list could not be read — never an empty list that would say nobody is on it.
 */
export async function loadQrGuestNames(
  eventId: string,
  printDetails: PromiseLike<unknown>,
): Promise<Array<{ id: string; name: string; reply: 'attending' | 'pending' | 'maybe' | 'declined'; side: string | null; group: string | null; role: string | null }> | null> {
  const [read, details, roleNames] = await Promise.all([
    passGuestRows(eventId, false),
    printDetails,
    passRoleNames(eventId),
  ]);
  if (!read.measured) return null;
  const style = nameStyleOfPrintDetails(details);
  const byId = new Map(read.rows.map((g) => [g.guest_id, g]));
  return read.rows.map((g) => ({
    id: g.guest_id,
    name: displayPersonName(ticketName(g, style)),
    reply: printGuestReply(g, g.plus_one_of_guest_id ? (byId.get(g.plus_one_of_guest_id) ?? null) : null),
    side: g.side ? (SIDE_LABELS[g.side] ?? null) : null,
    group: g.group_category ? (GROUP_CATEGORY_LABELS[g.group_category] ?? null) : null,
    role: roleWord((g as { role?: string | null }).role ?? null, roleNames),
  }));
}

/**
 * 🪑 WHO HAS A PLACE CARD, BY NAME (owner 2026-10-26) — the seating pack's OWN read and grouping (`seating/print`: `fetchTables` ·
 * `fetchAssignments` · `fetchGuestsByEvent` on the signed-in member's client, `seatingUnits`, then `seatedGuestsOf`), each by the
 * name the card prints (`guestPrintName` — the full name, the nickname beside it). So the place cards' count line, View as ▾ and Pick guests list exactly the cards the
 * file draws — an unseated guest is never offered (their card would be refused). `null` when a read failed.
 */
export async function loadSeatedGuestNames(
  eventId: string,
): Promise<Array<{ id: string; name: string; reply: 'attending' | 'pending' | 'maybe' | 'declined'; side: string | null; group: string | null; role: string | null }> | null> {
  const supabase = await createClient();
  const [tables, assignments, guests] = await Promise.all([fetchTables(supabase, eventId), fetchAssignments(supabase, eventId), fetchGuestsByEventMeasured(supabase, eventId)]);
  if (!guests.measured) return null;
  const byId = new Map(guests.rows.map((g) => [g.guest_id, g]));
  return seatedGuestsOf(seatingUnits(tables, assignments, guests.rows)).map((g) => ({
    id: g.guest_id,
    name: guestPrintName(g),
    reply: printGuestReply(g, g.plus_one_of_guest_id ? (byId.get(g.plus_one_of_guest_id) ?? null) : null),
    side: g.side ? (SIDE_LABELS[g.side as GuestSide] ?? null) : null,
    group: g.group_category ? (GROUP_CATEGORY_LABELS[g.group_category as GuestGroupCategory] ?? null) : null,
    role: null,
  }));
}

/**
 * 👑 THE TABLES THAT PRINT PREMIUM (owner 5 Dec 2026, "VIP TABLES PRINT PREMIUM") — the seating pack's own units
 * (`seatingUnits`, under the name each table SHOWS, `tableDisplayNames`) whose Kind is VIP (`isVipTable`): the Prints row's VIP
 * line. A failed read rejects (the page says "Couldn't read your tables", never "none").
 */
export async function loadVipTableLabels(eventId: string): Promise<string[]> {
  const supabase = await createClient();
  const [tablesRead, assignments, nameGroups] = await Promise.all([fetchTables(supabase, eventId), fetchAssignments(supabase, eventId), readTableNameGroups(supabase, eventId)]);
  const tables = withDisplayNames(tablesRead, shownNamesFrom(nameGroups, tablesRead, assignments));
  return seatingUnits(tables, assignments, []).filter((u) => u.members.some(isVipTable)).map((u) => u.label);
}

/** Why there is no file of the guests: their list was not read, or one guest's code would not draw. Never a file without them. */
export function guestFileRefusal(loaded: { undrawn?: true }): string {
  return loaded.undrawn
    ? 'A guest’s QR code could not be drawn just now, so nothing was saved. Please try again.'
    : 'We could not read your guest list just now. Please try again.';
}

/**
 * Every guest's pass (the Pro batch) or every guest's QR (the free sheet) —
 * one QR per guest, the SAME invitation URL their own QR encodes
 * (`renderInvitationQrPng`, so a printed code opens that guest's pass).
 */
export async function loadGuestPasses(
  set: Pick<LoadedPrintSet, 'event' | 'appUrl' | 'ownerSlug' | 'qrLook'>,
  /** `limit` — the first N guests only (the Maker's thumbnail draws page 1, not 200 QRs). */
  opts: {
    width: number;
    limit?: number;
    /**
     * 🎟 PRINTED TICKETS ONLY FOR WHO IS COMING (owner 2026-09-29, DECISION_LOG
     * "OWNER ANSWERS — TEN OPEN QUESTIONS" (9)): the Printed ticket batch
     * (calling card · ticket · boarding · phone card) drops every guest who
     * can't come — the SAME rule the Digital ticket and the zip use
     * (`filterPassCardRows`, lib/pass-card.ts): a decline, a plus-one of a
     * declining bringer, a "+ TBA" seat. The free QR sheet is not a ticket and
     * keeps everyone.
     */
    ticketsOnly?: boolean;
    /**
     * 📄 ONE PAGE OF THE QR SHEET (owner 2026-10-14, Studio › Prints' preview: *"i cannot see what the different prints look
     * like"*): EVERY guest is listed — so the sheet lays out into its real pages and says how many there are — but a QR is
     * drawn only for the guests in this window (the page the preview shows). Never with `limit`.
     */
    drawOnly?: { from: number; count: number };
    /**
     * 🎟 ONE GUEST'S PASS (owner 2026-10-16, *"each guest's own pass one at a time, stay free"*): only this guest — when the
     * rules above give them a pass; its serial is still their place in the whole list, so it matches every guest's file.
     */
    onlyGuest?: string;
    /**
     * 🎟 PICKED GUESTS (owner 2026-10-25, *"allow me to pick multiple guests to compile together"*): only these guests, in the
     * file's own order — each still numbered by their place in the whole list. Any id not among this file's guests REFUSES the file
     * (`refused`, `pickGuestRows`): never dropped, never included. `null`/absent: every guest, unchanged.
     */
    onlyGuests?: ReadonlySet<string> | null;
    /**
     * 📑 A LONG LIST IN PARTS (`lib/print-parts.ts`): the request's own address names the part to draw. More guests than one file
     * holds, or a part that no longer starts where it did, is answered with `instead` and nothing is drawn. `tag` is the part's own
     * ending for the file's name. Never with picked guests: their file is the pick.
     */
    part?: { params: URLSearchParams; many: string; most: number };
  },
): Promise<{ passes: PrintPass[]; images: PrintImages; measured: boolean; undrawn?: true; refused?: string[]; instead?: Response; tag?: string }> {
  const admin = createAdminClient();
  const eventId = set.event.event_id;
  const read = await passGuestRows(eventId, Boolean(opts.ticketsOnly));
  if (!read.measured) return { passes: [], images: {}, measured: false };
  const all = read.rows;
  const pick = pickGuestRows(all, opts.onlyGuests ?? null);
  if (!pick.ok) return { passes: [], images: {}, measured: true, refused: pick.unknown };
  const cut = opts.part && !opts.onlyGuests ? askedPart(all, opts.part.params, opts.part.most) : null;
  if (cut && cut.k !== 'rows') return { passes: [], images: {}, measured: true, instead: cut.k === 'parts' ? partsResponse(printParts(all, opts.part!.many, undefined, opts.part!.most)) : partMovedResponse() };
  const guests = opts.onlyGuest ? all.filter((g) => g.guest_id === opts.onlyGuest) : opts.limit ? all.slice(0, opts.limit) : cut ? cut.rows : pick.rows;
  /** Each guest's place in the whole list — the serial every file prints (`Nº 0007`). */
  const place = new Map(all.map((g, i) => [g.guest_id, i + 1]));

  const seatOf = new Map<string, string>();
  const seatNumberOf = new Map<string, string>();
  // 🎟 A ticket carries the table ON THE DAY (owner 2026-09-30, "THE TICKET
  // GAINS THE SEAT ON THE DAY") — the ticket's half of the one seat rule
  // (`ticketShowsTable`), never the couple's "show early" switch.
  if (await guestsMaySeeSeatsFor(admin, eventId, { ticket: true })) {
    const [{ data: seats }, { data: tables }, chairs] = await Promise.all([
      readWhole(() => admin.from('event_seat_assignments').select('guest_id, table_id, seat_number', { count: 'exact' }).eq('event_id', eventId).order('assignment_id')),
      // 🪑 The name each table SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts).
      shownTableRows(admin, eventId),
      // 🪑 The chair's number on its whole table, in walking order (`readChairNumbering`); a refused read prints none.
      readChairNumbering(admin, eventId),
    ]);
    const label = new Map(((tables ?? []) as Array<{ table_id: string; table_label: string | null }>).map((t) => [t.table_id, t.table_label]));
    for (const s of (seats ?? []) as Array<{ guest_id: string; table_id: string; seat_number: number | null }>) {
      const chair = chairs?.of(s.table_id, s.seat_number) ?? null;
      if (chair !== null) seatNumberOf.set(s.guest_id, seatNumberWords(chair));
      const l = label.get(s.table_id);
      if (l) seatOf.set(s.guest_id, /^\d+$/.test(l) ? `Table ${l}` : l);
    }
  }

  const images: PrintImages = {};
  const passes: PrintPass[] = [];
  let n = 0;
  // 🔤 The event's Name style (owner 2026-09-30) — the ticket's ONE name rule,
  // shared with the Digital ticket (`passCardGuestName`) — `ticketName`.
  const style = nameStyleOfPrintDetails(set.event.print_details);
  const drawn = (i: number) => !opts.drawOnly || (i >= opts.drawOnly.from && i < opts.drawOnly.from + opts.drawOnly.count);
  for (const g of guests) {
    n = place.get(g.guest_id) ?? n + 1;
    // 🪪 Shown cased, as the Digital ticket is (`passCardGuestName`; guest_page_fixes_2_4 fix 3, owner yes to batches).
    const name = displayPersonName(ticketName(g, style));
    const ref = `qr-${g.guest_id}`;
    /* 📄 Outside the page being shown: listed (its name, its place on the sheet), its QR not drawn. */
    if (!drawn(n - 1)) {
      passes.push({ name, seat: seatOf.get(g.guest_id) ?? null, seatNumber: seatNumberOf.get(g.guest_id) ?? null, qrRef: ref, serial: `Nº ${String(n).padStart(4, '0')}` });
      continue;
    }
    const draw = () =>
      renderInvitationQrPng({
        appUrl: set.appUrl,
        slug: set.event.slug ?? eventId,
        qrToken: g.qr_token!,
        look: set.qrLook,
        ownerSlug: set.ownerSlug,
        width: opts.width,
      });
    try {
      const png = await draw().catch(draw);
      images[ref] = { bytes: new Uint8Array(png), mime: 'image/png' };
    } catch (err) {
      // Asked twice. A file without this guest would look whole, so there is no file (`guestFileRefusal`).
      console.error('[print-set] guest QR failed', { guest_id: g.guest_id, err: String(err) });
      return { passes: [], images: {}, measured: false, undrawn: true };
    }
    passes.push({ name, seat: seatOf.get(g.guest_id) ?? null, seatNumber: seatNumberOf.get(g.guest_id) ?? null, qrRef: ref, serial: `Nº ${String(n).padStart(4, '0')}` });
  }
  return { passes, images, measured: true, ...(cut?.tag ? { tag: cut.tag } : {}) };
}
