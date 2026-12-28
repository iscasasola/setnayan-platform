import { bytesStream } from '@/lib/stream-file';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { resolveEventQrLook } from '@/lib/qr-look.server';
import { guestListUnreadResponse, seatPlanNotGivenResponse } from '@/lib/guest-list-unread-response';
import { guestNamesWithheld, seatPlanWithheld } from '@/lib/guest-names-not-given';
import { fetchEventViewer } from '@/lib/event-viewer.server';
import { fetchGuestsByEventMeasured, guestPrintName } from '@/lib/guests';
import { fetchAssignments, fetchBooths, fetchFloorPlan, fetchSigns, fetchTables } from '@/lib/seating';
import { withDisplayNames } from '@/lib/table-auto-name';
import { readTableNameGroups, shownNamesFrom } from '@/lib/table-auto-name.server';
import { resolveRoleSetForEvent } from '@/lib/event-type-profile';
import { resolveEventOwnerSlug } from '@/lib/public-event-url';
import { sanitizeRolePalette } from '@/lib/mood-board';
import {
  buildSeatingPdf,
  type SeatingPdfGuest,
  type SeatingPdfMode,
} from '@/lib/seating-pdf';
import { seatPlanPreviewSvg } from '@/lib/seat-plan-preview-svg';
import { printFileName } from '@/lib/print-pieces';
import { PAPER_HOW, printPaperHeader } from '@/lib/print-paper';

export const dynamic = 'force-dynamic';
/* ⏱ 300 s, the shipped big-file route's ceiling (`/api/guest/pass-card/all`): a print file is drawn whole, then streamed
   (`lib/stream-file.ts`) — a buffered body over 4.5 MB is refused by Vercel (live fault 2026-10-17). */
export const maxDuration = 300;

export async function GET(
  req: Request,
  ctx: { params: Promise<{ eventId: string }> },
) {
  const { eventId } = await ctx.params;
  const mode: SeatingPdfMode =
    new URL(req.url).searchParams.get('mode') === 'blueprint' ? 'blueprint' : 'moodboard';

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new NextResponse('Unauthorized', { status: 401 });
  }

  // All reads go through the couple's RLS — a non-member gets empty/null.
  const { data: event } = await supabase
    .from('events')
    .select(
      'display_name, slug, event_date, event_date_precision, monogram_text, monogram_color, monogram_style, monogram_font_key, monogram_frame_key, monogram_custom_svg, monogram_uploaded_svg, role_palette, style_preferences, logo_wanted',
    )
    .eq('event_id', eventId)
    .maybeSingle();
  if (!event) {
    return new NextResponse('Event not found', { status: 404 });
  }

  // 🪑 A helper the host did not give the seat plan is told that, never handed an empty room.
  const viewer = await fetchEventViewer(supabase, eventId, user.id);
  if (seatPlanWithheld(viewer)) return seatPlanNotGivenResponse(new URL(req.url).searchParams.get('format') === 'preview');

  // 🪑 The A3 seat plan (owner 2026-10-01): the SAME layout as the 2D and 3D
  // plan — every placed element (booths and signs included), every table with
  // its chairs, who sits where, and who still needs a seat.
  const [tablesRead, assignments, nameGroups, guestsRead, floorPlan, booths, signs, roleSet] = await Promise.all([
    fetchTables(supabase, eventId),
    fetchAssignments(supabase, eventId),
    readTableNameGroups(supabase, eventId),
    fetchGuestsByEventMeasured(supabase, eventId),
    fetchFloorPlan(supabase, eventId),
    fetchBooths(supabase, eventId, { brandedReader: createAdminClient() }),
    fetchSigns(supabase, eventId),
    resolveRoleSetForEvent(eventId),
  ]);
  // 🪑 Each table under the name it SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts).
  const tables = withDisplayNames(tablesRead, shownNamesFrom(nameGroups, tablesRead, assignments));
  // 🔌 A refused guest read is never a seat plan of empty tables (audit #14).
  if (!guestsRead.measured) return guestListUnreadResponse();
  // 🙈 A helper the hosts gave the seat plan but not the guest list (`guestNamesWithheld`, the Seat plan page's own
  // question): their guest read is refused as ZERO ROWS, so the sheet printed every chair "open", "0 seated" and an
  // empty legend — a wedding nobody was seated at. The room and the tables still print; no name does, and the sheet
  // says why (`namesWithheld`, lib/seating-pdf.ts).
  const withheld = guestNamesWithheld(viewer);
  const guests = withheld ? [] : guestsRead.rows;

  const pdfGuests: SeatingPdfGuest[] = guests.map((g) => ({
    guest_id: g.guest_id,
    // 🖨 The full name, the nickname beside it — never cut on the plan (owner 2026-10-29).
    name: guestPrintName(g),
    role: g.role,
    rsvp_status: g.rsvp_status,
  }));

  // Mood-board palette → flat list of hex colours. Redirected 2026-09-02 from
  // the never-populated event_moodboard_saves.palette_snapshot (its only
  // writer, moodboard-chapters.tsx, was dead code with zero real callers — so
  // this PDF's "moodboard" mode silently rendered an empty palette for every
  // real couple) to events.role_palette, the live source every other
  // mood-board surface (palette-section, the 3D Plan, the vendor mood-board
  // view) already reads. Flattens every role's colors into one deduped list —
  // this export has no per-role layout, so it only needs "the couple's colors".
  const palette = sanitizeRolePalette(event.role_palette ?? {});
  const flatHexPalette = Array.from(
    new Set([
      ...Object.entries(palette)
        .filter(([key]) => key !== 'room_dressing' && key !== 'custom_roles')
        .flatMap(([, colors]) => (Array.isArray(colors) ? (colors as string[]) : [])),
      // Couple-authored custom roles (e.g. "Ring bearer's dog") contribute
      // their colors too — this export has no per-role layout, so any saved
      // color belongs in the flat list.
      ...(palette.custom_roles ?? []).flatMap((r) => r.colors),
    ]),
  );

  // `?format=preview` — the plan as a small SVG, the thumbnail Prints & Tickets
  // shows (owner 2026-09-25, "PRINTS & TICKETS HOLDS EVERY PRINT": every free
  // print shows a real preview). Same tables, same fit, same shapes as the PDF.
  if (new URL(req.url).searchParams.get('format') === 'preview') {
    // 🙈 Not given the guest list: the thumbnail is the file it previews — every chair empty, no count of who sits.
    const seated = new Map<string, number>();
    if (!withheld) for (const a of assignments) seated.set(a.table_id, (seated.get(a.table_id) ?? 0) + 1);
    return new NextResponse(seatPlanPreviewSvg({ tables, floorPlan, seatedByTable: seated, mode, palette: flatHexPalette }), {
      status: 200,
      headers: {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'private, max-age=60',
        /* 📄 One A3 page; how many tables and seats it shows (Studio › Prints' preview, owner 2026-10-14). */
        ...printPaperHeader({ pages: 1, page: 1, how: PAPER_HOW.seatPlan(tables.length, withheld ? null : assignments.length), empty: tables.length === 0 ? 'tables' : null }),
      },
    });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://setnayan-platform-web.vercel.app';
  // Nested /u/ under the cutover flag, bare root otherwise (self-noops OFF).
  const ownerSlug = await resolveEventOwnerSlug(createAdminClient(), eventId);

  // Setnayan mark for the header (optional — skip silently if unreachable).
  let logoPng: Uint8Array | null = null;
  try {
    const res = await fetch(`${appUrl}/brand/setnayan-mark-512.png`, { cache: 'force-cache' });
    if (res.ok) logoPng = new Uint8Array(await res.arrayBuffer());
  } catch {
    logoPng = null;
  }

  const pdf = await buildSeatingPdf({
    mode,
    appUrl,
    ownerSlug,
    event,
    tables,
    assignments,
    guests: pdfGuests,
    floorPlan,
    booths,
    signs,
    coupleRoles: roleSet.coupleRoles,
    palette: flatHexPalette,
    logoPng,
    namesWithheld: withheld,
    // The Event Hub code in the event's look (lib/qr-look.ts), like every print.
    qrLook: await resolveEventQrLook(createAdminClient(), eventId, event),
  });

  // `<event slug>-seat-plan.pdf` (owner's naming rule — event first, then the
  // print; the per-guest QR is `eventname-guestname.jpg`).
  /* 📤 Streamed — the same bytes, no Content-Length (`lib/stream-file.ts`). */
  return new NextResponse(bytesStream(new Uint8Array(pdf)), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${printFileName(event.slug, mode === 'blueprint' ? 'seat-plan-blueprint' : 'seat-plan')}"`,
      'Cache-Control': 'no-store',
    },
  });
}
