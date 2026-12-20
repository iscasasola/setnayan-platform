import { MANILA_TZ } from '@/lib/manila-clock';
import { bytesStream } from '@/lib/stream-file';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { guestListNotGivenResponse, guestListUnreadResponse } from '@/lib/guest-list-unread-response';
import { GUEST_NAMES_NOT_GIVEN, NOT_GIVEN_HERE, SEAT_PLAN_NOT_GIVEN, SEATS_NOT_GIVEN_HERE, guestNamesWithheld, seatPlanWithheld } from '@/lib/guest-names-not-given';
import { fetchEventViewer } from '@/lib/event-viewer.server';
import { fetchGuestsByEventMeasured, guestDisplayName, MEAL_LABELS, type GuestRow, type MealPreference } from '@/lib/guests';
import { fetchAssignments, fetchTables } from '@/lib/seating';
import { withDisplayNames } from '@/lib/table-auto-name';
import { readTableNameGroups, shownNamesFrom } from '@/lib/table-auto-name.server';
import { layoutReport, printFileName } from '@/lib/print-report';
import { renderPrintPdf } from '@/lib/print-render-pdf';
import { renderPrintSvg } from '@/lib/print-render-svg';
import { formatCount } from '@/lib/format-number';
import { PAPER_HOW, previewPage, printPaperHeader } from '@/lib/print-paper';

export const dynamic = 'force-dynamic';
/* ⏱ 300 s, the shipped big-file route's ceiling (`/api/guest/pass-card/all`): a print file is drawn whole, then streamed
   (`lib/stream-file.ts`) — a buffered body over 4.5 MB is refused by Vercel (live fault 2026-10-17). */
export const maxDuration = 300;

// ---------------------------------------------------------------------------
// Caterer meal-count report — the handover artifact for the caterer:
//   • overall counts per meal choice (attending guests only)
//   • per-table breakdown (linked tables grouped as one unit)
//   • every dietary restriction, called out by name + table
// Printable HTML by default ("Print → Save as PDF", same pattern as the
// seating print pack); `?format=csv` downloads the raw per-guest rows for
// caterers who want a spreadsheet (name · table · meal · dietary).
// ---------------------------------------------------------------------------

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );
const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export async function GET(req: Request, ctx: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await ctx.params;
  const wantCsv = new URL(req.url).searchParams.get('format') === 'csv';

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
  // question, lib/guest-names-not-given.ts): a helper holding the seat plan
  // alone gets the sheet with one line saying why it is empty — never
  // "0 confirmed · No attending guests yet". The spreadsheet is nothing but
  // guest rows, so for them it is not made, and its answer says why.
  const { data: event } = await supabase
    .from('events')
    .select('display_name, event_date, slug')
    .eq('event_id', eventId)
    .maybeSingle();
  if (!event) return new NextResponse('Event not found', { status: 404 });

  const [tablesRead, assignmentsRead, guestsRead, nameGroups, viewer] = await Promise.all([
    fetchTables(supabase, eventId),
    fetchAssignments(supabase, eventId),
    fetchGuestsByEventMeasured(supabase, eventId),
    readTableNameGroups(supabase, eventId),
    fetchEventViewer(supabase, eventId, user.id),
  ]);
  // 🔌 A refused guest read is never a caterer's sheet of 0 guests (audit #14).
  if (!guestsRead.measured) return guestListUnreadResponse();
  // 🙈 A helper the host did not give the guest list: no guest is counted or named, and every part of the sheet says why.
  const withheld = guestNamesWithheld(viewer);
  const guests: GuestRow[] = withheld ? [] : guestsRead.rows;
  // 🪑 A helper given the guest list but not the seat plan: their table and seat reads are refused as zero rows, which
  // put every guest under "Not seated yet". No table is read off what is left, and the sheet says why instead.
  const seatsWithheld = seatPlanWithheld(viewer);
  const assignments = seatsWithheld ? [] : assignmentsRead;
  const tablesSeen = seatsWithheld ? [] : tablesRead;
  // 🪑 Each table under the name it SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts).
  const tables = withDisplayNames(tablesSeen, shownNamesFrom(nameGroups, tablesSeen, assignments));

  // The caterer counts ATTENDING guests only; unseated attendees still eat, so
  // they land in an explicit "Not seated yet" bucket rather than vanishing.
  const attending = guests.filter((g) => g.rsvp_status === 'attending');
  // Tentative = pending/maybe replies. The couple now seats them too (held
  // seats), so the caterer sees a confirmed-vs-tentative headcount; meal counts
  // below stay on CONFIRMED guests only (what they actually cook for).
  const tentativeCount = guests.filter(
    (g) => g.rsvp_status === 'pending' || g.rsvp_status === 'maybe',
  ).length;
  const tableOfGuest = new Map(assignments.map((a) => [a.guest_id, a.table_id]));

  // Linked tables report as ONE unit (same grouping as the print pack).
  const unitKeyOfTable = new Map(tables.map((t) => [t.table_id, t.link_group_id ?? t.table_id]));
  const unitLabelByKey = new Map<string, string>();
  for (const t of tables) {
    const key = t.link_group_id ?? t.table_id;
    if (!unitLabelByKey.has(key)) unitLabelByKey.set(key, t.link_group_label ?? t.table_label);
  }

  const UNSEATED = '__unseated__';
  const unitOf = (guestId: string) => {
    const tid = tableOfGuest.get(guestId);
    return tid ? unitKeyOfTable.get(tid) ?? UNSEATED : UNSEATED;
  };
  const labelOfUnit = (key: string) => (key === UNSEATED ? (seatsWithheld ? SEATS_NOT_GIVEN_HERE : 'Not seated yet') : unitLabelByKey.get(key) ?? 'Table');
  /** "Per table" with nothing in it: why. */
  const noTablesWords = withheld ? NOT_GIVEN_HERE : seatsWithheld ? SEATS_NOT_GIVEN_HERE : 'No one seated yet.';

  const mealOf = (m: string | null): string => MEAL_LABELS[(m ?? 'no_preference') as MealPreference] ?? 'No preference';

  // CSV: one row per attending guest.
  if (wantCsv) {
    // 🙈 One row per guest is all this file is: without the guest list there is nothing to make — said, never a header of nobody.
    if (withheld) return guestListNotGivenResponse();
    const header = 'Guest,Table,Meal,Dietary restrictions';
    const rows = attending
      .map((g) =>
        [
          csvCell(guestDisplayName(g)),
          csvCell(labelOfUnit(unitOf(g.guest_id))),
          csvCell(mealOf(g.meal_preference)),
          csvCell(g.dietary_restrictions ?? ''),
        ].join(','),
      )
      .join('\n');
    const safeName = (event.display_name || 'Wedding').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');
    return new NextResponse(`${header}\n${rows}\n`, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="Caterer-Meal-Counts-${safeName}.csv"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  // ── THE FILE (owner 2026-09-25, "PRINTS & TICKETS HOLDS EVERY PRINT": every
  // free print SAVES a file). `?format=pdf` is this same report as an A4 PDF —
  // the App Store app's web view has no print dialog, so the HTML's "Save as
  // PDF" button is nothing there. `?format=preview` is page 1 as an SVG, the
  // thumbnail Prints & Tickets shows. Same numbers, same rules: CONFIRMED
  // guests only, linked tables as one unit, unseated attendees in their own row.
  const format = new URL(req.url).searchParams.get('format');
  if (format === 'pdf' || format === 'preview') {
    const countMeals = (list: typeof attending) => {
      const m = new Map<string, number>();
      for (const g of list) m.set(mealOf(g.meal_preference), (m.get(mealOf(g.meal_preference)) ?? 0) + 1);
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const unitKeysPdf = [...new Set([...tables.map((t) => t.link_group_id ?? t.table_id), UNSEATED])];
    const dateLabel = (() => {
      if (!event.event_date) return null;
      const d = new Date(event.event_date as string);
      return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', timeZone: MANILA_TZ });
    })();
    const docs = layoutReport({
      piece: 'caterer-report',
      title: 'Caterer meal counts',
      subtitle: [event.display_name || 'Wedding', dateLabel].filter(Boolean).join(' · '),
      summary: withheld
        ? GUEST_NAMES_NOT_GIVEN
        : `${formatCount(attending.length)} confirmed${tentativeCount > 0 ? ` · ${formatCount(tentativeCount)} tentative (pending replies)` : ''} · meal counts are confirmed guests only${seatsWithheld ? ` · ${SEAT_PLAN_NOT_GIVEN}` : ''}`,
      sections: [
        {
          heading: 'Totals',
          columns: [
            { label: 'Meal', width: 0.75 },
            { label: 'Count', width: 0.25, align: 'right' },
          ],
          rows: countMeals(attending).map(([meal, n]) => ({ cells: [meal, String(n)] })),
          empty: withheld ? NOT_GIVEN_HERE : 'No attending guests yet.',
        },
        {
          heading: 'Per table',
          columns: [
            { label: 'Table', width: 0.26 },
            { label: 'Guests', width: 0.12, align: 'center' },
            { label: 'Meals', width: 0.62, wrap: true },
          ],
          rows: seatsWithheld
            ? []
            : unitKeysPdf
                .map((key) => ({ key, members: attending.filter((g) => unitOf(g.guest_id) === key) }))
                .filter((u) => u.members.length > 0)
                .map((u) => ({
                  cells: [labelOfUnit(u.key), String(u.members.length), countMeals(u.members).map(([meal, n]) => `${n}× ${meal}`).join(' · ')],
                })),
          empty: noTablesWords,
        },
        // 🪑 Without the seat plan the list has no Table column — never a column of "Not seated yet".
        seatsWithheld
          ? {
              heading: 'All dietary restrictions',
              columns: [
                { label: 'Guest', width: 0.4 },
                { label: 'Restriction', width: 0.6, wrap: true },
              ],
              rows: attending.filter((g) => g.dietary_restrictions).map((g) => ({ cells: [guestDisplayName(g), g.dietary_restrictions!] })),
              empty: withheld ? NOT_GIVEN_HERE : 'None recorded.',
            }
          : {
              heading: 'All dietary restrictions',
              columns: [
                { label: 'Guest', width: 0.32 },
                { label: 'Table', width: 0.2 },
                { label: 'Restriction', width: 0.48, wrap: true },
              ],
              rows: attending
                .filter((g) => g.dietary_restrictions)
                .map((g) => ({ cells: [guestDisplayName(g), labelOfUnit(unitOf(g.guest_id)), g.dietary_restrictions!] })),
              empty: withheld ? NOT_GIVEN_HERE : 'None recorded.',
            },
      ],
    });
    if (format === 'preview') {
      /* 📄 `?page=N` — the preview sheet's page N (Studio › Prints, owner 2026-10-14); its paper in `x-print-paper`. */
      const page = previewPage(new URL(req.url).searchParams, docs.length);
      return new NextResponse(renderPrintSvg(docs[page - 1]!, {}), {
        status: 200,
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Cache-Control': 'private, max-age=60',
          // 🙈 "Nobody has said yes yet" is not known to a printer who was not given the guest list.
          ...printPaperHeader({ pages: docs.length, page, how: PAPER_HOW.caterer(attending.length, docs.length), empty: attending.length === 0 && !withheld ? 'yes' : null }),
        },
      });
    }
    const bytes = await renderPrintPdf(docs, {}, { mode: 'plain', title: `${event.display_name || 'Wedding'} — caterer meal counts` });
    /* 📤 Streamed — the same bytes, no Content-Length (`lib/stream-file.ts`). */
    return new NextResponse(bytesStream(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${printFileName(event.slug, 'caterer-meal-counts')}"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  // Overall totals per meal.
  const totals = new Map<string, number>();
  for (const g of attending) totals.set(mealOf(g.meal_preference), (totals.get(mealOf(g.meal_preference)) ?? 0) + 1);
  const totalRows = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([meal, n]) => `<tr><td class="meal">${esc(meal)}</td><td class="count">${n}</td></tr>`)
    .join('');

  // Per-unit breakdown: meal counts + dietary notes per table.
  const unitKeys = [...new Set([...tables.map((t) => t.link_group_id ?? t.table_id), UNSEATED])];
  const unitSections = (seatsWithheld ? [] : unitKeys)
    .map((key) => {
      const members = attending.filter((g) => unitOf(g.guest_id) === key);
      if (members.length === 0) return '';
      const counts = new Map<string, number>();
      for (const g of members) counts.set(mealOf(g.meal_preference), (counts.get(mealOf(g.meal_preference)) ?? 0) + 1);
      const mealsLine = [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([meal, n]) => `${n}× ${esc(meal)}`)
        .join(' · ');
      const diets = members
        .filter((g) => g.dietary_restrictions)
        .map((g) => `<li><strong>${esc(guestDisplayName(g))}</strong> — ${esc(g.dietary_restrictions!)}</li>`)
        .join('');
      return `<section class="unit">
        <h3>${esc(labelOfUnit(key))} <span class="muted">· ${members.length} ${members.length === 1 ? 'guest' : 'guests'}</span></h3>
        <p class="meals">${mealsLine}</p>
        ${diets ? `<ul class="diets">${diets}</ul>` : ''}
      </section>`;
    })
    .join('');

  // All dietary restrictions in one caterer-facing list.
  const allDiets = attending
    .filter((g) => g.dietary_restrictions)
    .map(
      (g) =>
        `<li><strong>${esc(guestDisplayName(g))}</strong>${seatsWithheld ? '' : ` (${esc(labelOfUnit(unitOf(g.guest_id)))})`} — ${esc(
          g.dietary_restrictions!,
        )}</li>`,
    )
    .join('');

  const dateStr = (() => {
    if (!event.event_date) return '';
    const d = new Date(event.event_date as string);
    return Number.isNaN(d.getTime())
      ? ''
      : d.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', timeZone: MANILA_TZ });
  })();

  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Caterer meal counts — ${esc(event.display_name || 'Wedding')}</title>
<style>
  :root { --ink:#1E2229; --cream:#FBFBFA; --gold:#C5A059; --muted:#9a958c; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: #efece6; color: var(--ink); font-family: -apple-system, system-ui, sans-serif; }
  .toolbar { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; justify-content: space-between;
    gap: 12px; padding: 12px 18px; background: var(--cream); border-bottom: 1px solid rgba(30,34,41,.12); }
  .toolbar a, .toolbar button { font: inherit; font-size: 14px; border-radius: 9px; padding: 8px 14px; cursor: pointer;
    text-decoration: none; border: 1px solid rgba(30,34,41,.18); background: var(--cream); color: var(--ink); }
  .toolbar button { background: #C97B4B; border-color: #C97B4B; color: #fff; font-weight: 600; }
  .doc { max-width: 800px; margin: 0 auto; padding: 16px; }
  .sheet { background: var(--cream); margin: 16px auto; padding: 18mm 16mm; box-shadow: 0 1px 6px rgba(0,0,0,.12); }
  h1 { font-family: Georgia, serif; font-size: 30px; margin: 0 0 2px; }
  .sub { color: var(--muted); margin: 0 0 16px; }
  h2 { font-size: 13px; letter-spacing: .2em; text-transform: uppercase; color: var(--gold); margin: 22px 0 8px; }
  table { border-collapse: collapse; min-width: 50%; }
  .meal { padding: 6px 24px 6px 0; border-bottom: 1px solid rgba(30,34,41,.08); }
  .count { padding: 6px 0; border-bottom: 1px solid rgba(30,34,41,.08); font-weight: 700; text-align: right; }
  .unit { padding: 10px 0; border-bottom: 1px solid rgba(30,34,41,.08); }
  .unit h3 { font-size: 15px; margin: 0 0 2px; }
  .muted { color: var(--muted); font-weight: 400; font-size: 12px; }
  .meals { margin: 0; font-size: 13px; }
  .diets { margin: 6px 0 0; padding-left: 18px; font-size: 12.5px; color: #854f0b; }
  ul.all { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.6; }
  @media print { html, body { background:#fff; } .toolbar { display:none; } .doc { max-width:none; padding:0; }
    .sheet { box-shadow:none; margin:0; padding:0; } @page { size: A4; margin: 14mm; } }
</style>
</head><body>
  <div class="toolbar">
    <a href="/dashboard/${esc(eventId)}/seating">← Back to seating</a>
    <span style="color:var(--muted);font-size:12px;">Meal counts = confirmed guests${tentativeCount > 0 ? ` · ${formatCount(tentativeCount)} tentative (pending replies)` : ''} · linked tables count as one</span>
    <span>
      ${withheld ? '' : `<a href="/dashboard/${esc(eventId)}/seating/caterer?format=csv">Download CSV</a>`}
      <button type="button" onclick="window.print()">Print / Save as PDF</button>
    </span>
  </div>
  <div class="doc"><section class="sheet">
    <h1>Caterer meal counts</h1>
    <p class="sub">${esc(event.display_name || 'Wedding')}${dateStr ? ` · ${esc(dateStr)}` : ''} · ${
      withheld ? `<span data-names-not-given="">${esc(GUEST_NAMES_NOT_GIVEN)}</span>` : `${formatCount(attending.length)} confirmed${tentativeCount > 0 ? ` · ${formatCount(tentativeCount)} tentative` : ''}`
    }${seatsWithheld && !withheld ? ` · <span data-seat-plan-not-given="">${esc(SEAT_PLAN_NOT_GIVEN)}</span>` : ''}</p>
    <h2>Totals</h2>
    <table><tbody>${totalRows || `<tr><td class="meal">${withheld ? esc(NOT_GIVEN_HERE) : 'No attending guests yet.'}</td></tr>`}</tbody></table>
    <h2>Per table</h2>
    ${unitSections || `<p class="muted">${esc(noTablesWords)}</p>`}
    <h2>All dietary restrictions</h2>
    ${allDiets ? `<ul class="all">${allDiets}</ul>` : `<p class="muted">${withheld ? esc(NOT_GIVEN_HERE) : 'None recorded.'}</p>`}
  </section></div>
</body></html>`;

  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
