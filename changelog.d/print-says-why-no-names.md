## 2026-12-07 · fix(seating): a helper without the guest list gets a print pack and caterer sheet that say why they have no names

The owner asked to "double check and finish all that we need for seat plan". The audit found this one in the routes' own comments: a helper the hosts gave the seat plan but not the guest list could open the seating pack, the entrance chart and the caterer's sheet. The database hides the guest list from them, but that refusal comes back as zero rows with no error. So every file looked complete and empty: signs saying "0 seated", a directory of "— no one seated —", a chart saying "No one is seated yet", and a caterer's sheet of "0 confirmed · No attending guests yet." That reads exactly like a wedding nobody was invited to. The routes said so in a comment and left it ("Left as it is deliberately").

- **Who counts as "not given":** the routes ask the same question the Seat plan page asks before it draws: `isDelegateWithoutArea(viewer, 'guest_list')`, through the new `guestNamesWithheld` in `apps/web/lib/guest-names-not-given.ts`. The couple, a stranger, and a helper given the guest list to view or edit are never "not given". The viewer read runs in the same `Promise.all` as the other reads, so it adds no extra wait.
- **The file still prints, and says why** (`seating/print/route.ts`, `lib/print-seating-pack.ts`, `lib/print-entrance-chart.ts`):
  - The table signs and their QR codes print. The seat plan was given, so refusing would take away something the hosts granted.
  - The directory reads "2 tables · Guest names not shown — you were not given the guest list."
  - Each table's names cell reads "— names not shown —".
  - No sign prints "0 seated". It shows the date only.
  - No place cards are printed, and the footnote no longer promises them.
  - The entrance chart prints the same line in place of "No one is seated yet". The chart PDF's own Subject property (what Preview's Inspector or Acrobat's Document Properties shows) carries it too, in place of "A2 · 0 seated".
  - The HTML pack follows the same rules.
  - The layouts drop names even when they are handed some.
- **The caterer's sheet** (`seating/caterer/route.ts`):
  - The HTML, PDF and preview carry the same line where "0 confirmed" was.
  - Each section says "Not shown — you were not given the guest list." in place of "No attending guests yet", "No one seated yet" and "None recorded".
  - The preview's paper no longer claims "Nobody has said yes yet".
- **Files that are nothing but names are not made for that helper:** one guest's place card, a pick of place cards, and the caterer's spreadsheet. Each answers 403 with the same sentence (`guestListNotGivenResponse`, `lib/guest-list-unread-response.ts`), in place of "That guest has no seat yet" or a header row with no guests under it.
- **The couple's files are unchanged.**

Guard: `apps/web/app/dashboard/[eventId]/seating/a-print-says-why-it-has-no-names.test.ts` calls both routes over a stand-in database, once as a helper granted `{ seat_plan: 'view' }` only and once as the couple, and also checks the two layouts directly. Three sabotages were each seen failing it (the pack's flag forced off, the caterer reading every row, and the chart's old "0 seated" Subject).

Not done here:
- The A3 seat plan PDF (`seating/export/route.ts`, drawn by `lib/seating-pdf.ts`) has the same gap for the same helper. It was left alone because that drawing is being reworked for the venue parts (#8780).
- A helper given the guest list but not the seat plan still gets a caterer's sheet that puts everyone under "Not seated yet". The seat read is refused the same silent way. That is the sibling of this fix, but a different question.

SPEC IMPACT: None. This closes an honesty gap in existing prints. No product rule changes and no new screen.
