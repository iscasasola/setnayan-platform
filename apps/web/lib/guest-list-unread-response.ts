import { NextResponse } from 'next/server';
import { GUEST_NAMES_NOT_GIVEN, SEAT_PLAN_NOT_GIVEN } from '@/lib/guest-names-not-given';
import { printPaperHeader } from '@/lib/print-paper';

/**
 * 🔌 A PRINT OR DOWNLOAD BUILT FROM A GUEST LIST WE COULD NOT READ (reads-are-honest, 2026-11-02 audit #14).
 *
 * `fetchGuestsByEvent` turns a refused read into `[]` — right for a page that must not crash, wrong for a file: the
 * caterer's sheet said "0 guests", the seat plan printed empty tables, the export was a header row. A route that
 * makes a file asks `fetchGuestsByEventMeasured` and, when it did not measure, answers THIS — a 503 that says so —
 * never a document of nobody. The same words `guests/export/route.ts` already used.
 */
export const GUEST_LIST_UNREAD_WORDS =
  "We couldn't read your guest list just now, so nothing was made. Nothing has been lost — try again in a moment.";

export function guestListUnreadResponse(): NextResponse {
  return new NextResponse(GUEST_LIST_UNREAD_WORDS, {
    status: 503,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

/**
 * 🙈 A FILE THAT IS NOTHING BUT GUEST NAMES, asked for by a helper the host did not give the guest list
 * (`guestNamesWithheld`, lib/guest-names-not-given.ts): one guest's place card, a pick of place cards, the caterer's
 * per-guest spreadsheet. There is no plan or sign to print without the names, so nothing is made — and the answer says
 * why, never "that guest has no seat yet" or a header row of nobody. A 403: the read was refused, not failed.
 * (The table signs, the directory, the entrance chart and the caterer's sheet still print — with that line on them.)
 */
export function guestListNotGivenResponse(): NextResponse {
  return new NextResponse(GUEST_NAMES_NOT_GIVEN, {
    status: 403,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

/**
 * 🪑 A FILE THAT IS NOTHING BUT THE SEAT PLAN, asked for by a helper the host did not give it (`seatPlanWithheld`): the
 * seating pack, the entrance chart, the blank seating sheet, the A3 plan. Their tables come back as zero rows, which every
 * one of them printed as "No tables yet". Nothing is made, and the answer says why. Its picture on the Prints screen is an
 * empty paper that says the same (`PAPER_EMPTY['not-given']`).
 */
export function seatPlanNotGivenResponse(preview: boolean): NextResponse {
  if (preview)
    return new NextResponse('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297"><rect width="210" height="297" fill="#fff"/></svg>', {
      status: 200,
      headers: { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store', ...printPaperHeader({ pages: 1, page: 1, empty: 'not-given' }) },
    });
  return new NextResponse(SEAT_PLAN_NOT_GIVEN, {
    status: 403,
    headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
