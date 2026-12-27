import { MANILA_TZ } from '@/lib/manila-clock';
import { NextResponse } from 'next/server';
import { renderStyledUrlQrPng, renderStyledUrlQrSvg } from '@/lib/qr';
import { QR_LOOK_COLUMNS, resolveEventQrLook } from '@/lib/qr-look.server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { guestListNotGivenResponse, guestListUnreadResponse, seatPlanNotGivenResponse } from '@/lib/guest-list-unread-response';
import { CARDS_WITHOUT_CODES, GUEST_NAMES_NOT_GIVEN, NAMES_NOT_SHOWN_CELL, guestNamesWithheld, seatPlanWithheld } from '@/lib/guest-names-not-given';
import { fetchEventViewer } from '@/lib/event-viewer.server';
import { mayHandOutGuestCodes } from '@/lib/host-gate';
import { readGuestCodes } from '@/lib/guest-codes.server';
import { fetchGuestsByEventMeasured, guestPrintName, type GuestRow } from '@/lib/guests';
import { readNoSeatGuestIds } from '@/lib/guest-chapter-invites';
import { fetchAssignments, fetchFloorPlanMeasured, fetchTables, roomBoxM } from '@/lib/seating';
import { blankSeatingCounts, blankSeatingRoom, blankSeatingUnits, layoutBlankSeatingSheet, BLANK_SEATING_NAME } from '@/lib/print-blank-seating';
import { seatPlanPrintModel } from '@/lib/seat-plan-print';
import { SHARE_PDF_DOCUMENT_PAPERS, sharePdfPaper, sheetPoints, type SharePdfNamedPaper } from '@/lib/share-pdf-papers';
import { withDisplayNames } from '@/lib/table-auto-name';
import { readTableNameGroups, shownNamesFrom } from '@/lib/table-auto-name.server';
import { publicEventUrl, resolveEventOwnerSlug } from '@/lib/public-event-url';
import { layoutSeatingPack, parseSeatingFold, seatingSignLine, type SeatingPackTheme, type SeatingPackUnit } from '@/lib/print-seating-pack';
import { seatingPackTier } from '@/lib/seating-pack-tier.server';
import { isVipTable } from '@/lib/seating';
import { parsePrintDetails, spotLayersFor } from '@/lib/print-pieces';
import {
  azEntries,
  chartFileStem,
  chartSizeSpec,
  chartUnits,
  entranceChartPreviewPng,
  entranceChartTooBigWords,
  layoutEntranceChart,
  parseChartLayout,
  parseChartSize,
  seatedGuestsOf,
  seatingUnits,
  unseatedCount,
  type SeatedUnit,
} from '@/lib/print-entrance-chart';
import { registryDate } from '@/lib/print-guest-registry';
import { printFileName } from '@/lib/print-report';
import { renderPrintPdf } from '@/lib/print-render-pdf';
import { bytesStream } from '@/lib/stream-file';
import { renderPrintSvg } from '@/lib/print-render-svg';
import type { PrintImages } from '@/lib/print-layout';
import { formatCount } from '@/lib/format-number';
import { eventWordsForEvent } from '@/app/[slug]/_lib/event-words';
import { PAPER_HOW, previewPage, printPaperHeader } from '@/lib/print-paper';
import { loadPrintSet, printThemeFor } from '@/lib/print-set.server';
import { PRINT_PART_LIGHT, askedPart, partMovedResponse, partsResponse, printParts } from '@/lib/print-parts';
import { PICKED_GUESTS_PARAM, PICKED_GUEST_REFUSAL, parsePickedGuests, pickGuestRows } from '@/lib/print-picked-guests';

export const dynamic = 'force-dynamic';
/* ⏱ 300 s, the shipped big-file route's ceiling (`/api/guest/pass-card/all`): a print file is drawn whole, then streamed
   (`lib/stream-file.ts`) — a buffered body over 4.5 MB is refused by Vercel (live fault 2026-10-17). */
export const maxDuration = 300;

/** ✍ The blank seating sheet's paper, in the sheet's own words ("6 A4 pages", "6 Long bond pages"). */
const BLANK_SHEET_PAPER_WORD: Record<SharePdfNamedPaper, string> = { a4: 'A4', letter: 'Letter', long: 'Long bond', a3: 'A3', a2: 'A2', a1: 'A1', a0: 'A0' };
/** ✍ Said when the seat plan could not be read — nothing is made, never a blank-looking sheet. */
const BLANK_SHEET_UNREAD_WORDS = "We couldn't read your seat plan just now, so nothing was made. Nothing has been lost — try again in a moment.";

const GUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The one card's guest, as a file word — `place-card-bea-santillan.pdf`. */
function placeCardWord(units: SeatingPackUnit[]): string {
  const name = units.find((u) => u.guests.length)?.guests[0]?.name ?? 'guest';
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'guest';
}

// ---------------------------------------------------------------------------
// Seating print pack — a self-contained printable HTML document (NOT a page
// under the dashboard layout, so no app chrome bleeds into the printout). The
// couple hits "Print → Save as PDF" in the browser dialog. Three parts:
//   1. Cover + table directory (who's at each table)
//   2. One full-page table SIGN per table — big label + the table's QR
//   3. Place cards (name · table · the guest's personal QR), 8 per page
// QR payloads point at the live event site; the opaque table/guest tokens ride
// along so the future find-my-seat + Papic fan-out can resolve a scan precisely.
// ---------------------------------------------------------------------------

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );

/** An inline SVG as an <img> source — the table signs and place cards below. */
const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

export async function GET(req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await ctx.params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('Unauthorized', { status: 401 });

  // ⚠ RLS SCOPES THIS TO A MEMBER, NOT TO THE COUPLE — the sentence that used
  // to sit here named the wrong audience. `events_moderator_read` admits every
  // accepted delegate, so a helper reaches this route; what they get back from
  // the guest read depends on whether the couple granted them the guest list,
  // and a refusal arrives as zero rows with no error.
  // 🙈 So the route ASKS (`guestNamesWithheld` — the Seat plan page's own
  // question, lib/guest-names-not-given.ts) and a helper holding the seat plan
  // alone gets the signs, the directory and the chart WITHOUT names and with
  // one line saying why — never a complete-looking, empty document. Refusing
  // would strip the table signs from somebody the couple DID give the seat plan
  // to; only a file that is nothing but names (one guest's card, a pick of
  // cards) is not made, and its answer says why.
  const { data: event } = await supabase
    .from('events')
    // + the QR look's columns: every code on the pack (table signs, place
    // cards) wears the event's look — lib/qr-look.ts.
    .select(`display_name, slug, event_date, event_type, invite_theme, print_details, ${QR_LOOK_COLUMNS}`)
    .eq('event_id', eventId)
    .maybeSingle();
  if (!event) return new NextResponse('Event not found', { status: 404 });

  // ── THE ENTRANCE SEATING CHART (owner 2026-10-13, "one seating chart for the
  // entrance"): `?chart=table|az&size=a3|a2|a1|24x36`, as `format=pdf` (the file) or
  // `format=preview` (its picture). ONE large sheet, no QR codes — so none of
  // the pack's QR work below runs for it. Same seat plan, same grouping
  // (`seatingUnits`), same name the place card prints. lib/print-entrance-chart.ts.
  const params = new URL(req.url).searchParams;

  // 🪑 Every sheet below is the seat plan. A helper the host did not give it is told that, never "No tables yet".
  if (seatPlanWithheld(await fetchEventViewer(supabase, eventId, user.id))) return seatPlanNotGivenResponse(params.get('format') === 'preview');

  // ── ✍ THE BLANK SEATING SHEET (owner 14 Dec 2026, *"is there a way to print the seatplan with blanks so i can list it?"*;
  // drawing build-sessions/2026-12-15-blank-seating-sheet): `?sheet=blank&names=0|1&paper=a4|letter|long&format=pdf|preview&page=N`.
  // Page 1 the room, then a box per table with a numbered line per chair (lib/print-blank-seating.ts). The lines are the seat
  // plan's own roster (`seatPlanPrintModel`); `names=1` prints the names seated so far — never for a helper not given the guest
  // list (`guestNamesWithheld`: Blank lines only, and the sheet says why). Free for every event, Plain only. A refused read is
  // said in words (503), never a blank-looking sheet.
  if (params.get('sheet') === 'blank') {
    const wantNames = params.get('names') === '1';
    const paperKey = sharePdfPaper(params.get('paper'), SHARE_PDF_DOCUMENT_PAPERS) as SharePdfNamedPaper;
    let read;
    try {
      read = await Promise.all([
        fetchTables(supabase, eventId),
        fetchAssignments(supabase, eventId),
        // The guest list is read only for "With names so far" — a blank sheet needs no names.
        wantNames ? fetchGuestsByEventMeasured(supabase, eventId) : Promise.resolve(null),
        readTableNameGroups(supabase, eventId),
        fetchFloorPlanMeasured(supabase, eventId),
        fetchEventViewer(supabase, eventId, user.id),
      ]);
    } catch {
      return new NextResponse(BLANK_SHEET_UNREAD_WORDS, { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
    const [bTablesRead, bAssignments, bGuestsRead, bNameGroups, bFloor, bViewer] = read;
    if (!bFloor.measured) return new NextResponse(BLANK_SHEET_UNREAD_WORDS, { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
    // 🔌 A refused guest read is never a "names so far" sheet of nobody (audit #14).
    if (bGuestsRead && !bGuestsRead.measured) return guestListUnreadResponse();
    const bTables = withDisplayNames(bTablesRead, shownNamesFrom(bNameGroups, bTablesRead, bAssignments));
    // 🙈 A helper the host did not give the guest list: Blank lines only, whatever was asked, and one line saying why.
    const bWithheld = guestNamesWithheld(bViewer);
    const names = wantNames && !bWithheld;
    const model = seatPlanPrintModel({
      tables: bTables,
      assignments: bAssignments,
      guests: names && bGuestsRead ? bGuestsRead.rows.map((g) => ({ guest_id: g.guest_id, name: guestPrintName(g), role: g.role, rsvp_status: g.rsvp_status })) : [],
      coupleRoles: new Set<string>(),
      // 🪑 The room, so a serpentine's lines run end to end in walking order (`unitChairs`) — the same chair 1 the room marks.
      room: roomBoxM(bFloor.plan),
    });
    const units = blankSeatingUnits(model, bTables, names);
    const untitledSheet = ((event as { event_type?: string | null }).event_type ?? 'wedding') === 'wedding' ? 'Our Wedding' : 'Our Event';
    const sheetTitle = event.monogram_text || event.display_name || untitledSheet;
    const docs = layoutBlankSeatingSheet({
      title: sheetTitle,
      dateLabel: registryDate(event.event_date as string | null),
      paper: sheetPoints(paperKey),
      units,
      names,
      namesWithheld: bWithheld && wantNames,
      room: bTables.length ? blankSeatingRoom({ tables: bTables, floorPlan: bFloor.plan, model }) : null,
    });
    const counts = blankSeatingCounts(units);
    if (params.get('format') === 'preview') {
      /* 📄 `?page=N` and the paper beside the picture (Studio › Prints, owner 2026-10-14): its own numbers, never a guess. */
      const page = previewPage(params, docs.length);
      return new NextResponse(renderPrintSvg(docs[page - 1]!, {}), {
        status: 200,
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'private, max-age=60',
          ...printPaperHeader({
            pages: docs.length,
            page,
            how: PAPER_HOW.blankSheet(docs.length, BLANK_SHEET_PAPER_WORD[paperKey], counts.boxes, counts.lines, names ? counts.named : null),
            empty: bTables.length === 0 ? 'tables' : null,
          }),
        },
      });
    }
    const bytes = await renderPrintPdf(docs, {}, {
      mode: 'plain',
      title: `${sheetTitle} — ${BLANK_SEATING_NAME.toLowerCase()}`,
      subject: `${BLANK_SHEET_PAPER_WORD[paperKey]} · ${formatCount(counts.boxes)} tables · ${formatCount(counts.lines)} lines${bWithheld && wantNames ? ` · ${GUEST_NAMES_NOT_GIVEN}` : ''}`,
    });
    /* 📤 Streamed — the same bytes, no Content-Length (`lib/stream-file.ts`). */
    return new NextResponse(bytesStream(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${printFileName(event.slug, 'blank-seating-sheet')}"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const chart = parseChartLayout(params.get('chart'));
  if (chart) {
    const size = parseChartSize(params.get('size'));
    const [cTablesRead, cAssignments, cGuestsRead, cNoSeat, cNameGroups, cViewer] = await Promise.all([
      fetchTables(supabase, eventId),
      fetchAssignments(supabase, eventId),
      fetchGuestsByEventMeasured(supabase, eventId),
      readNoSeatGuestIds(supabase, eventId),
      readTableNameGroups(supabase, eventId),
      fetchEventViewer(supabase, eventId, user.id),
    ]);
    // 🪑 Each table under the name it SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts).
    const cTables = withDisplayNames(cTablesRead, shownNamesFrom(cNameGroups, cTablesRead, cAssignments));
    // 🔌 A refused guest read is never an entrance chart of nobody (audit #14).
    if (!cGuestsRead.measured) return guestListUnreadResponse();
    // 🙈 A helper the host did not give the guest list: the sheet prints, says why it has no names, and holds none.
    const cWithheld = guestNamesWithheld(cViewer);
    // 🪑 The seat plan's own list (A2-E4): an "after party only" guest is never counted as "no seat yet".
    const cGuests: GuestRow[] = cWithheld ? [] : cNoSeat && cNoSeat.size > 0 ? cGuestsRead.rows.filter((g) => !cNoSeat.has(g.guest_id)) : cGuestsRead.rows;
    const cUnits = seatingUnits(cTables, cAssignments, cGuests);
    const untitledChart = ((event as { event_type?: string | null }).event_type ?? 'wedding') === 'wedding' ? 'Our Wedding' : 'Our Event';
    const coupleName = event.monogram_text || event.display_name || untitledChart;
    const result = layoutEntranceChart({
      coupleName,
      dateLabel: registryDate(event.event_date as string | null),
      layout: chart,
      size,
      units: chartUnits(cUnits),
      entries: azEntries(cUnits, cGuests),
      namesWithheld: cWithheld,
    });
    if (params.get('format') === 'preview') {
      // A picture, not the vector: a full chart's SVG is ~5 MB of letter outlines.
      /* 📄 Beside it (Studio › Prints' preview, owner 2026-10-14): how many names, who is not on it, and — the chart's own
         measure — whether every name fits on this size and which size does (`x-print-paper`). */
      const names = result.seated;
      const unseated = unseatedCount(cTables, cAssignments, cGuests);
      return new NextResponse(Buffer.from(await entranceChartPreviewPng(result.doc)), {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Cache-Control': 'private, no-store',
          ...printPaperHeader({
            pages: 1,
            page: 1,
            how: PAPER_HOW.chart(names, unseated),
            // 🙈 Nobody is "not seated yet" for a printer who was not given the names.
            empty: cTables.length === 0 ? 'tables' : names === 0 && !cWithheld ? 'seated' : null,
            fits: result.ok,
            suggest: result.ok ? null : result.suggest,
            tooFull: result.ok ? null : entranceChartTooBigWords(result.seated, size, result.suggest),
          }),
        },
      });
    }
    // Never a chart that loses someone: too many names for this sheet is said, not printed.
    if (!result.ok) {
      return new NextResponse(entranceChartTooBigWords(result.seated, size, result.suggest).join(' '), {
        status: 422,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }
    const bytes = await renderPrintPdf([result.doc], {}, {
      mode: 'plain',
      title: `${coupleName} — seating chart`,
      // 🙈 The file's own Subject never records a count of nobody either.
      subject: `${chartSizeSpec(size).label} · ${cWithheld ? GUEST_NAMES_NOT_GIVEN : `${result.seated} seated`}`,
    });
    /* 📤 Streamed — the same bytes, no Content-Length (`lib/stream-file.ts`). */
    return new NextResponse(bytesStream(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${printFileName(event.slug, chartFileStem(chart))}"`,
        'Cache-Control': 'no-store',
      },
    });
  }
  // Pro is an event-level fact while `orders` RLS is purchaser-scoped, so the
  // look is resolved with the admin client AFTER the member read above.
  const look = await resolveEventQrLook(createAdminClient(), eventId, event);

  const [tablesRead, assignments, guestsRead, nameGroups, viewer] = await Promise.all([
    fetchTables(supabase, eventId),
    fetchAssignments(supabase, eventId),
    fetchGuestsByEventMeasured(supabase, eventId),
    readTableNameGroups(supabase, eventId),
    fetchEventViewer(supabase, eventId, user.id),
  ]);
  // 🪑 The signs, escort and place cards print the name each table SHOWS (`tableDisplayNames`, lib/table-auto-name.ts).
  const tables = withDisplayNames(tablesRead, shownNamesFrom(nameGroups, tablesRead, assignments));
  // 🔌 A refused guest read is never a print pack of nobody (audit #14).
  if (!guestsRead.measured) return guestListUnreadResponse();
  // 🙈 A helper the host did not give the guest list: every part below prints WITHOUT names and says why
  // (`GUEST_NAMES_NOT_GIVEN`) — no "0 seated", no "— no one seated —", no place cards.
  const withheld = guestNamesWithheld(viewer);
  const guests: GuestRow[] = withheld ? [] : guestsRead.rows;
  // 🔗 A guest's code on a place card opens the event as that guest: drawn only for who may be handed the codes. Anybody
  // else gets the same cards without it, and every sheet of cards says so (`CARDS_WITHOUT_CODES`).
  const withCodes = !withheld && (viewer.isCouple || (await mayHandOutGuestCodes(eventId)));

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://setnayan-platform-web.vercel.app';
  // Nested /u/ under the cutover flag, bare root otherwise (self-noops OFF).
  const ownerSlug = await resolveEventOwnerSlug(createAdminClient(), eventId);
  const site = event.slug ? publicEventUrl(appUrl, event.slug, ownerSlug) : appUrl;

  // Group linked tables into ONE printed unit (identity + QR only — owner-locked
  // 2026-06-10): the unit prints a single sign under its shared label, carrying
  // the LEAD table's QR (first member in sort order); sibling tables emit no
  // sign of their own. Unlinked tables are single-member units. ONE grouping for
  // the pack and the entrance chart — `seatingUnits` (lib/print-entrance-chart.ts);
  // seated guests per unit by name.
  type Unit = SeatedUnit<(typeof tables)[number], (typeof guests)[number]>;
  const units = seatingUnits(tables, assignments, guests);
  const unitGuests = (u: Unit) => u.guests.map((g) => ({ name: guestPrintName(g), guestId: g.guest_id }));

  const eventWords = await eventWordsForEvent(eventId).catch(() => null);
  // The sign says the event's own word — "our wedding", "our birthday",
  // "this gathering" for a wake — never a wedding's, whatever the event is.
  // ONE line for the HTML pack AND the PDF pack (`seatingSignLine`).
  const signSub = seatingSignLine(eventWords);
  // A nameless event's pack says "Our Wedding" only on a wedding.
  const untitled = ((event as { event_type?: string | null }).event_type ?? 'wedding') === 'wedding' ? 'Our Wedding' : 'Our Event';
  const coupleNameEarly = event.monogram_text || event.display_name || untitled;
  const dateLabelEarly = (() => {
    if (!event.event_date) return null;
    const d = new Date(event.event_date as string);
    return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', timeZone: MANILA_TZ });
  })();

  // ── THE FILE (owner 2026-09-25, "PRINTS & TICKETS HOLDS EVERY PRINT": every
  // free print SAVES a file). `?format=pdf` is the same pack as a PDF — a phone
  // saves it in one tap, and the App Store app, whose web view has no print
  // dialog, can have it at all. `?format=preview` is page 1 as an SVG, the
  // thumbnail Prints & Tickets shows. The HTML below stays for the dialog.
  const format = params.get('format');
  if (format === 'pdf' || format === 'preview') {
    /* 👤 ONE GUEST'S PLACE CARD, FREE (owner 2026-10-17, "View as ▾"): `guest=<guest id>` draws that guest's card only — their
       name, their table, their own QR — on the pack's own card page. A guest who is not seated has no card: said, never a blank. */
    const oneGuest = params.get('guest');
    if (oneGuest !== null && !GUEST_ID.test(oneGuest)) return new NextResponse('Which guest?', { status: 400 });
    /* 🎟 PICKED GUESTS' PLACE CARDS (owner 2026-10-26, *"this should apply to all guest related prints"*): `guests=<id>,…` draws
       those guests' cards only (no directory, no signs) — a file of several guests, so it asks the SAME Event Pro question as
       the whole pack below. Every id must be a guest this pack seats (`seatedGuestsOf`, the one answer the Prints row lists and
       counts from): one that is not — another event's guest, an unseated guest, a removed one — refuses the whole file (403), never
       dropped and never included. Malformed / empty / oversized → 400; with `guest=` too → 400 (one file, one question). */
    const pickedParam = parsePickedGuests(params.get(PICKED_GUESTS_PARAM));
    if (!pickedParam.ok) return new NextResponse(pickedParam.why, { status: 400 });
    const picked = pickedParam.ids;
    if (picked && oneGuest !== null) return new NextResponse('Pick one guest or several — not both.', { status: 400 });
    // 🙈 A place card IS a guest's name: for a helper not given the guest list there is nothing to make — said, never
    // "that guest has no seat yet".
    if (withheld && (picked || oneGuest !== null)) return guestListNotGivenResponse();
    /* 🗂 …and the whole pack — the directory, every sign and every place card in one file — is FREE IN PLAIN (owner 5 Dec 2026,
       DECISION_LOG "EVERY PLACE CARD IN ONE FILE IS FREE IN PLAIN"; it was Event Pro from 2026-10-17, "ALL GUESTS ◆"). What a
       plan buys is the pack's look (`seatingPackTier` below), never the download. */
    if (picked && !pickGuestRows(seatedGuestsOf(units), picked).ok) return new NextResponse(PICKED_GUEST_REFUSAL, { status: 403 });
    /* A pack with more cards than one file holds: the directory and signs are its first part, then the cards, in table order. */
    const seated = seatedGuestsOf(units);
    const signsOnly = format === 'pdf' && !withheld && params.get('part') === 'signs';
    const cut = format === 'pdf' && !withheld && !picked && oneGuest === null && !signsOnly ? askedPart(seated, params, PRINT_PART_LIGHT) : null;
    if (cut?.k === 'parts') {
      const tableOf = new Map(units.flatMap((u) => u.guests.map((g) => [g.guest_id, u.label] as const)));
      const table = (g: { guest_id: string }) => tableOf.get(g.guest_id) ?? '';
      return partsResponse([
        { label: 'Table list and signs', names: null, query: 'part=signs' },
        ...printParts(seated, 'Place cards', table, PRINT_PART_LIGHT, (g) => `${table(g)} (${guestPrintName(g)})`),
      ]);
    }
    if (cut?.k === 'moved') return partMovedResponse();
    const partIds = cut?.tag ? new Set(cut.rows.map((g) => g.guest_id)) : null;
    const cardsOnly = oneGuest !== null || picked !== null || partIds !== null;
    /* 🏕 FOLD ▾ (owner 5 Dec 2026, "TABLE PRINTS STAND"): the address's own `fold=` (Studio › Prints' picture and Download carry
       the pick), else the event's remembered pick (`print_details.seating_fold`), else Flat. */
    const fold = params.get('fold') !== null ? parseSeatingFold(params.get('fold')) : (parsePrintDetails((event as { print_details?: unknown }).print_details).seatingFold ?? 'flat');
    /* 🎨 PLAIN IS FREE · THEMED IS PLUS, PRO AND ULTRA · NO SETNAYAN IS ULTRA ONLY (owner 5 Dec 2026) — `seatingPackTier`. In a
       theme the pack wears the event's own print look and picture (`loadPrintSet`, the set's ONE door). */
    const tier = await seatingPackTier(eventId, printThemeFor({ invite_theme: (event as { invite_theme?: string | null }).invite_theme ?? null }));
    const set = tier.themed ? await loadPrintSet(eventId, { mode: format === 'pdf' ? 'print' : 'screen' }) : null;
    const theme: SeatingPackTheme | null = set && set.theme !== 'house' ? { look: set.look, data: set.data, mode: format === 'pdf' ? 'print' : 'screen', foil: spotLayersFor(set.theme).foil } : null;
    const packUnits: SeatingPackUnit[] = units.map((u) => ({
      label: u.label,
      joined: u.members.length,
      qrRef: `t-${u.key}`,
      // 👑 The table's own Kind picks the style (no new switch): a VIP table, and its guests' place cards, print premium.
      premium: u.members.some(isVipTable),
      guests: u.guests
        .filter((g) => oneGuest === null || g.guest_id === oneGuest)
        .filter((g) => picked === null || picked.has(g.guest_id.toLowerCase()))
        .filter((g) => partIds === null || partIds.has(g.guest_id))
        .map((g) => ({ name: guestPrintName(g), qrRef: withCodes ? `g-${g.guest_id}` : null })),
    }));
    if (oneGuest !== null && !packUnits.some((u) => u.guests.length > 0)) {
      return new NextResponse('That guest has no seat yet — a place card prints once a guest is seated in your seat plan.', { status: 404 });
    }
    const docs = layoutSeatingPack({ coupleName: coupleNameEarly, dateLabel: dateLabelEarly, units: packUnits, signLine: signSub, namesWithheld: withheld, fold, theme, brand: tier.brand, cardsOnly, signsOnly });
    /* The theme's picture and the couple's logo, when the pack is themed — the QR codes are added below, for the file. */
    const previewImages: PrintImages = theme && set ? { still: set.images.still, mark: set.images.mark } : {};
    if (format === 'preview') {
      /* 📄 `?page=N` — the preview sheet's page N (Studio › Prints, owner 2026-10-14); its paper in `x-print-paper`. */
      const page = previewPage(params, docs.length);
      const cards = packUnits.reduce((a, u) => a + u.guests.length, 0);
      return new NextResponse(renderPrintSvg(docs[page - 1]!, previewImages), {
        status: 200,
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'private, max-age=60',
          ...printPaperHeader({ pages: docs.length, page, how: PAPER_HOW.seatingPack(docs.length, units.length, cards, fold), empty: units.length === 0 ? 'tables' : null }),
        },
      });
    }
    const images: PrintImages = { ...previewImages };
    // 🔗 The guests' codes, for the pictures alone: nothing in the file or the preview is named after one.
    const codes = withCodes ? await readGuestCodes(supabase, eventId) : null;
    // Never a card that only looks complete: codes that were not read make no file.
    if (withCodes && !(codes && packUnits.every((pu) => pu.guests.every((g) => g.qrRef && codes.has(g.qrRef.slice(2)))))) return guestListUnreadResponse();
    const png = async (text: string) => new Uint8Array(await renderStyledUrlQrPng(text, look, 600));
    if (!cardsOnly) for (const u of units) images[`t-${u.key}`] = { bytes: await png(`${site}?t=${u.lead.public_id}`), mime: 'image/png' };
    for (const pu of signsOnly ? [] : packUnits) {
      for (const g of pu.guests) if (g.qrRef && codes) images[g.qrRef] = { bytes: await png(`${site}?g=${codes.get(g.qrRef.slice(2))}`), mime: 'image/png' };
    }
    const bytes = await renderPrintPdf(docs, images, { mode: 'plain', title: `${coupleNameEarly} — seating pack`, subject: `${units.length} tables` });
    /* 📤 Streamed — the same bytes, no Content-Length (`lib/stream-file.ts`). */
    return new NextResponse(bytesStream(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${printFileName(event.slug, picked ? `place-cards-${packUnits.reduce((a, u) => a + u.guests.length, 0)}-picked` : oneGuest === null ? `seating-pack${signsOnly ? '-signs' : (cut?.k === 'rows' ? cut.tag : '')}` : `place-card-${placeCardWord(packUnits)}`)}"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  // Pre-render every QR to a data URL (server-side, no network).
  const tableQr = new Map<string, string>(
    await Promise.all(
      units.map(
        async (u) => [u.key, svgDataUrl(await renderStyledUrlQrSvg(`${site}?t=${u.lead.public_id}`, look))] as const,
      ),
    ),
  );
  const placeCards = units.flatMap((u) => unitGuests(u).map((g) => ({ ...g, tableLabel: u.label })));
  const codes = withCodes ? await readGuestCodes(supabase, eventId) : null;
  if (withCodes && !(codes && placeCards.every((g) => codes.has(g.guestId)))) return guestListUnreadResponse();
  const placeQr = new Map<string, string>(
    await Promise.all(
      (codes ? placeCards : []).map(
        async (g) => [g.guestId, svgDataUrl(await renderStyledUrlQrSvg(`${site}?g=${codes!.get(g.guestId)}`, look))] as const,
      ),
    ),
  );
  const withoutCodes = !withCodes && placeCards.length > 0;

  const coupleName = event.monogram_text || event.display_name || untitled;
  const dateStr = (() => {
    if (!event.event_date) return '';
    const d = new Date(event.event_date as string);
    return Number.isNaN(d.getTime())
      ? ''
      : d.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', timeZone: MANILA_TZ });
  })();
  const totalSeated = placeCards.length;

  const directoryRows = units
    .map((u) => {
      const names = unitGuests(u)
        .map((g) => esc(g.name))
        .join(', ');
      return `<tr><td class="dir-t">${esc(u.label)}${
        u.members.length > 1 ? ` <span class="muted">(${u.members.length} tables joined)</span>` : ''
      }</td><td class="dir-n">${withheld ? `<span class="muted">${esc(NAMES_NOT_SHOWN_CELL)}</span>` : names || '<span class="muted">— no one seated —</span>'}</td></tr>`;
    })
    .join('');

  const signs = units
    .map(
      (u) => `
      <section class="sheet sign">
        <div class="sign-inner">
          <p class="kicker">${esc(coupleName)}</p>
          <h1 class="sign-label">${esc(u.label)}</h1>
          <img class="sign-qr" src="${tableQr.get(u.key)}" alt="QR for ${esc(u.label)}" />
          <p class="sign-sub">${esc(signSub)}</p>
          <p class="sign-foot">${[withheld ? null : `${unitGuests(u).length} seated`, dateStr ? esc(dateStr) : null].filter(Boolean).join(' · ')}</p>
        </div>
      </section>`,
    )
    .join('');

  const cards = placeCards
    .map(
      (g) => `
      <div class="card">
        <div class="card-name">${esc(g.name)}</div>
        <div class="card-table">${esc(g.tableLabel)}</div>
        ${withCodes ? `<img class="card-qr" src="${placeQr.get(g.guestId)}" alt="" />` : ''}
      </div>`,
    )
    .join('');

  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Seating pack — ${esc(coupleName)}</title>
<style>
  :root { --ink:#1E2229; --cream:#FBFBFA; --gold:#C5A059; --muted:#9a958c; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #efece6; color: var(--ink); font-family: Georgia, 'Times New Roman', serif; }
  .toolbar { position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 12px; padding: 12px 18px; background: var(--cream); border-bottom: 1px solid rgba(30,34,41,.12);
    font-family: -apple-system, system-ui, sans-serif; }
  .toolbar a, .toolbar button { font: inherit; font-size: 14px; border-radius: 9px; padding: 8px 14px; cursor: pointer;
    text-decoration: none; border: 1px solid rgba(30,34,41,.18); background: var(--cream); color: var(--ink); }
  .toolbar button { background: #C97B4B; border-color: #C97B4B; color: #fff; font-weight: 600; }
  .toolbar .hint { color: var(--muted); font-size: 12px; border: 0; padding: 0; }
  .doc { max-width: 800px; margin: 0 auto; padding: 16px; }
  .sheet { background: var(--cream); margin: 16px auto; padding: 22mm 18mm; box-shadow: 0 1px 6px rgba(0,0,0,.12); }
  .cover h1 { font-size: 40px; margin: 0 0 4px; letter-spacing: .01em; }
  .cover .sub { color: var(--muted); margin: 0 0 18px; font-style: italic; }
  .cover .stat { font-family: -apple-system, system-ui, sans-serif; font-size: 13px; color: var(--ink);
    border-top: 1px solid rgba(30,34,41,.15); border-bottom: 1px solid rgba(30,34,41,.15); padding: 10px 0; margin: 0 0 18px; }
  table { width: 100%; border-collapse: collapse; }
  .dir-t { width: 34%; font-weight: 700; padding: 8px 10px 8px 0; vertical-align: top; border-bottom: 1px solid rgba(30,34,41,.08); }
  .dir-n { padding: 8px 0; vertical-align: top; border-bottom: 1px solid rgba(30,34,41,.08);
    font-family: -apple-system, system-ui, sans-serif; font-size: 13px; line-height: 1.5; }
  .muted { color: var(--muted); font-style: italic; }
  .sign { display: flex; align-items: center; justify-content: center; min-height: 60vh; text-align: center; }
  .sign-inner { display: flex; flex-direction: column; align-items: center; }
  .kicker { font-family: -apple-system, system-ui, sans-serif; letter-spacing: .35em; text-transform: uppercase;
    font-size: 11px; color: var(--gold); margin: 0 0 14px; }
  .sign-label { font-size: 68px; line-height: 1.05; margin: 0 0 22px; }
  .sign-qr { width: 280px; height: 280px; }
  .sign-sub { font-family: -apple-system, system-ui, sans-serif; font-size: 13px; color: var(--muted); margin: 12px 0 0; }
  .sign-foot { font-family: -apple-system, system-ui, sans-serif; font-size: 12px; color: var(--muted); margin: 6px 0 0; }
  .cards-title { font-family: -apple-system, system-ui, sans-serif; font-size: 12px; letter-spacing: .2em;
    text-transform: uppercase; color: var(--muted); margin: 0 0 12px; }
  .cards-note { font-family: -apple-system, system-ui, sans-serif; font-size: 12px; margin: 0 0 12px; }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .card { border: 1px dashed rgba(30,34,41,.35); border-radius: 8px; padding: 14px; display: flex; flex-direction: column;
    align-items: center; text-align: center; break-inside: avoid; }
  .card-name { font-size: 22px; margin-bottom: 2px; }
  .card-table { font-family: -apple-system, system-ui, sans-serif; font-size: 12px; color: var(--gold);
    letter-spacing: .08em; text-transform: uppercase; margin-bottom: 8px; }
  .card-qr { width: 84px; height: 84px; }
  @media print {
    html, body { background: #fff; }
    .toolbar { display: none; }
    .doc { max-width: none; padding: 0; }
    .sheet { box-shadow: none; margin: 0; padding: 0; }
    .sign { min-height: 0; page-break-after: always; height: 96vh; }
    .cards-sheet { page-break-before: always; }
    @page { size: A4; margin: 14mm; }
  }
</style>
</head><body>
  <div class="toolbar">
    <a href="/dashboard/${esc(eventId)}/seating">← Back to seating</a>
    <span class="hint">${withheld ? 'One table sign per page' : 'One table sign per page · place cards at the end'}</span>
    <a href="/dashboard/${esc(eventId)}/seating/chart">Entrance seating chart</a>
    <button type="button" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="doc">
    <section class="sheet cover">
      <h1>${esc(coupleName)}</h1>
      <p class="sub">${dateStr ? esc(dateStr) + ' · ' : ''}Seating pack</p>
      <p class="stat">${formatCount(units.length)} ${units.length === 1 ? 'table' : 'tables'} · ${
        withheld ? `<span data-names-not-given="">${esc(GUEST_NAMES_NOT_GIVEN)}</span>` : `${formatCount(totalSeated)} seated ${totalSeated === 1 ? 'guest' : 'guests'}`
      }</p>
      ${withoutCodes ? `<p class="stat" data-cards-without-codes="">${esc(CARDS_WITHOUT_CODES)}</p>` : ''}
      <table><tbody>${directoryRows || '<tr><td class="muted">No tables yet.</td></tr>'}</tbody></table>
    </section>
    ${signs}
    ${
      cards
        ? `<section class="sheet cards-sheet"><p class="cards-title">Place cards</p>${withoutCodes ? `<p class="cards-note">${esc(CARDS_WITHOUT_CODES)}</p>` : ''}<div class="cards">${cards}</div></section>`
        : ''
    }
  </div>
</body></html>`;

  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
