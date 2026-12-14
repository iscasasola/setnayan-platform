/**
 * lib/free-prints.ts — THE FREE GROUP of Prints & Tickets, as one list.
 *
 * Owner 2026-09-25, verbatim (DECISION_LOG "PRINTS & TICKETS HOLDS EVERY
 * PRINT"): *"add this to eventhub maker prints. Keep the rest we have now on
 * pro. and place all other prints for free there as well. so when they get
 * pro, they can print the pro prints."* — naming *"GuestList Registry 2D
 * SeatPlan QR Codes"*; the controller added what that list missed (table signs
 * and place cards, the caterer's meal counts, the event QR).
 *
 * 🔑 LINKED, NOT REBUILT. Every entry but the registry already shipped before
 * this list existed; each points at the route that already draws it:
 *   · guest-registry → /api/hub-print/guest-registry   (new, lib/print-guest-registry.ts)
 *   · qr-codes       → /api/hub-print/qr-codes         (#5977, the Guest list's QR PDF)
 *   · seat-plan      → /dashboard/<id>/seating/export  (lib/seating-pdf.ts — ONE A3 landscape page; moodboard | blueprint)
 *   · seating-pack   → /dashboard/<id>/seating/print   (directory, table signs, place cards)
 *   · seating-chart  → /dashboard/<id>/seating/print?chart=table|az (the ENTRANCE SEATING CHART, owner 2026-10-13, #6503 —
 *                                                       its own row since 2026-10-14)
 *   · blank-seating  → /dashboard/<id>/seating/print?sheet=blank (the BLANK SEATING SHEET, owner 14 Dec 2026: the room, then a
 *                                                       numbered line for every chair — Blank lines · With names so far, A4 ·
 *                                                       Letter · Long bond; lib/print-blank-seating.ts)
 *   · caterer        → /dashboard/<id>/seating/caterer (meal counts; CSV too)
 *   · event-qr       → /api/website/qr/<slug>          (the event's own QR, PNG)
 *
 * Each entry is a real thumbnail (`preview`) and one or more files to SAVE
 * (`saves`) — never a page to open. None is Pro and none is hidden in the
 * app-store shell: they are free, so there is nothing for App Review to see.
 * `lib/free-prints.test.ts` holds both.
 *
 * ⚠ The event QR here is the GUEST-facing one (it opens the Event Hub). The
 * page at /dashboard/<id>/event-qr is a different code — the CREW pairing QR,
 * carrying the event's master token — and must never be printed for guests.
 *
 * PURE — no I/O.
 */
import { printFileName, type SeatingFold } from '@/lib/print-pieces';

export type FreePrintSave = {
  /** The button's words. */
  label: string;
  /** Same-origin GET that answers with the file (Content-Disposition: attachment). */
  href: string;
  /** `<event slug>-<print>.<ext>` — the name the saved file gets. */
  file: string;
};

export type FreePrint = {
  key: 'guest-registry' | 'qr-codes' | 'seat-plan' | 'seating-pack' | 'seating-chart' | 'blank-seating' | 'caterer' | 'event-qr';
  label: string;
  /** One line: what it is and what it is for. */
  blurb: string;
  /** A same-origin image URL — the first page, or the thing itself. */
  preview: string;
  /**
   * 📐 The paper's shape, width ÷ height — the thumbnail and the preview sheet draw the picture at true proportions
   * (Studio › Prints' previews, owner 2026-10-14). The SIZES the routes lay out: A4 portrait, A3 landscape, the chart's A2.
   */
  aspect: number;
  /** The paper, in a few words — the preview sheet's first chip ("A4", "A3 landscape"). */
  paper: string;
  /** 📄 The preview route takes `?page=N` (the reports, the pack, the QR sheet) — the sheet flips their pages. */
  pages?: true;
  saves: FreePrintSave[];
};

const A4 = 210 / 297;

/**
 * 💾 What names a preview's picture — so a changed picture is a new address
 * and the Maker's thumbnail actually refreshes. Both come from the Maker
 * (`PrintsInput`): `version` hashes what is live (`printInputsVersion`),
 * `draft` hashes the host's drafted keys a preview draws (`PRINT_DRAFTED_KEYS`
 * — the QR look among them). Only PREVIEWS carry them; a save never does, so
 * a saved file is always drawn from what is live.
 */
export type FreePrintStamps = { version?: string | null; draft?: string | null };

/**
 * 🏕 The seating pack's Fold ▾ (owner 5 Dec 2026, "TABLE PRINTS STAND"): Tent rides the pack's picture and file as `fold=tent`
 * (a new picture's address, so the thumbnail redraws); Flat — the default — adds nothing, so every shipped address is unchanged,
 * and the route reads the event's remembered pick when the address names none.
 */
export type FreePrintOptions = { seatingFold?: SeatingFold };

export function freePrints(eventId: string, slug: string | null, stamps: FreePrintStamps = {}, opts: FreePrintOptions = {}): FreePrint[] {
  const e = encodeURIComponent(eventId);
  const fold = opts.seatingFold === 'tent' ? '&fold=tent' : '';
  const v = stamps.version ? `&v=${encodeURIComponent(stamps.version)}` : '';
  const draft = stamps.draft ? `&draft=${encodeURIComponent(stamps.draft)}` : '';
  const both = [stamps.version, stamps.draft].filter(Boolean).join('.');
  const out: FreePrint[] = [
    {
      key: 'guest-registry',
      label: 'Guest list registry',
      blurb: 'The reception desk list — A to Z, party size, table, RSVP, a box to tick and a line to sign.',
      preview: `/api/hub-print/guest-registry?event=${e}&mode=screen`,
      aspect: A4,
      paper: 'A4',
      pages: true,
      saves: [{ label: 'Save PDF', href: `/api/hub-print/guest-registry?event=${e}`, file: printFileName(slug, 'guest-registry') }],
    },
    {
      key: 'qr-codes',
      label: 'Guest QR codes',
      blurb: 'Every guest’s own QR with their name, twelve to an A4 page.',
      // The thumbnail wears the drafted QR look (`draft=`); the PDF is live.
      preview: `/api/hub-print/qr-codes?event=${e}&mode=screen${v}${draft}`,
      aspect: A4,
      paper: 'A4 · 12 to a page',
      pages: true,
      saves: [{ label: 'Save PDF', href: `/api/hub-print/qr-codes?event=${e}`, file: printFileName(slug, 'qr-codes') }],
    },
    {
      key: 'seat-plan',
      label: '2D seat plan',
      blurb: 'One A3 page: your room from above — every table with its chairs, and who sits where.',
      preview: `/dashboard/${e}/seating/export?format=preview&mode=moodboard`,
      aspect: 420 / 297,
      paper: 'A3 landscape',
      saves: [
        { label: 'Save in your colours', href: `/dashboard/${e}/seating/export?mode=moodboard`, file: printFileName(slug, 'seat-plan') },
        { label: 'Save as blueprint', href: `/dashboard/${e}/seating/export?mode=blueprint`, file: printFileName(slug, 'seat-plan-blueprint') },
      ],
    },
    {
      key: 'seating-pack',
      label: 'Table signs & place cards',
      blurb: 'A table directory, one sign per table with its QR, and a place card for every seated guest.',
      preview: `/dashboard/${e}/seating/print?format=preview${fold}`,
      aspect: A4,
      paper: 'A4',
      pages: true,
      saves: [{ label: 'Save PDF', href: `/dashboard/${e}/seating/print?format=pdf${fold}`, file: printFileName(slug, 'seating-pack') }],
    },
    /* 🪧 THE ENTRANCE SEATING CHART (owner 2026-10-13, #6503) — ITS OWN ROW (owner 2026-10-14, on the previews prototype's open
       question: "the entrance seating chart is its own row"; it is a different sheet and size from the pack). The SAME route and
       files as before (`/seating/print?chart=table|az`, its default size A2; a sheet too full for it is said, never printed), named
       as the route names them. */
    {
      key: 'seating-chart',
      label: 'Entrance seating chart',
      blurb: 'One sheet for the door — every seated guest, by table or A to Z.',
      preview: `/dashboard/${e}/seating/print?chart=table&format=preview`,
      /* The chart's default sheet, A2 (`DEFAULT_ENTRANCE_CHART_SIZE`) — written here, not imported: this list rides pages that
         must not carry the chart's layout code (`free-prints.test.ts` holds the two equal). */
      aspect: 420 / 594,
      paper: 'A2',
      saves: [
        { label: 'Entrance chart · by table', href: `/dashboard/${e}/seating/print?chart=table&format=pdf`, file: printFileName(slug, 'seating-chart-by-table') },
        { label: 'Entrance chart · A to Z', href: `/dashboard/${e}/seating/print?chart=az&format=pdf`, file: printFileName(slug, 'seating-chart-a-to-z') },
      ],
    },
    /* ✍ THE BLANK SEATING SHEET (owner 14 Dec 2026, *"is there a way to print the seatplan with blanks so i can list it?"*; drawing
       build-sessions/2026-12-15-blank-seating-sheet): the room, then a box per table with a numbered line per chair. Its Names
       (Blank lines · With names so far) and Paper (A4 · Letter · Long bond) ride the address — Blank lines on A4 adds nothing. */
    {
      key: 'blank-seating',
      label: 'Blank seating sheet',
      blurb: 'Your room, then every table with a numbered line for each chair. Print it and write the names in.',
      preview: `/dashboard/${e}/seating/print?sheet=blank&format=preview`,
      aspect: A4,
      paper: 'A4',
      pages: true,
      saves: [{ label: 'Save PDF', href: `/dashboard/${e}/seating/print?sheet=blank&format=pdf`, file: printFileName(slug, 'blank-seating-sheet') }],
    },
    {
      key: 'caterer',
      label: 'Caterer meal counts',
      blurb: 'Meals per table and every dietary note, for confirmed guests.',
      preview: `/dashboard/${e}/seating/caterer?format=preview`,
      aspect: A4,
      paper: 'A4',
      pages: true,
      saves: [
        { label: 'Save PDF', href: `/dashboard/${e}/seating/caterer?format=pdf`, file: printFileName(slug, 'caterer-meal-counts') },
        { label: 'Save spreadsheet', href: `/dashboard/${e}/seating/caterer?format=csv`, file: printFileName(slug, 'caterer-meal-counts', 'csv') },
      ],
    },
  ];
  // The event QR encodes the Event Hub's address, so it needs one.
  if (slug) {
    const s = encodeURIComponent(slug);
    out.push({
      key: 'event-qr',
      label: 'Event QR',
      blurb: 'One code that opens your Event Hub — for a welcome sign, a table card or a screen.',
      // `draft=1`: the QR look the host is trying (host-only, never cached),
      // `v=` names it — the same picture as the code beside the address.
      preview: `/api/website/qr/${s}?draft=1${both ? `&v=${encodeURIComponent(both)}` : ''}`,
      aspect: 1,
      paper: 'PNG · one code',
      saves: [{ label: 'Save image', href: `/api/website/qr/${s}`, file: printFileName(slug, 'event-qr', 'png') }],
    });
  }
  return out;
}
