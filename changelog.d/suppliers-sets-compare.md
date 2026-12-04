## 2026-12-03 · feat(suppliers): Sets and Compare — the Build tab leaves, the card knows your list, Lock asks "Book both?"

PR 2 of 3 for the approved drawing `prototypes/suppliers_simplest_2026-12-02/` (owner "Approve it", DECISION_LOG 2026-12-03). Stacked on Find + My list.

- **Sets ▾ (S11) and Compare sets (S12).** The saved builds (`budget_builds`) stay and are called Sets. A sheet lists them with "N of N categories · total", and two sets compare side by side. Choosing a set changes nothing else: it books nothing and asks nothing.
- **The set strip's total.** Each row counts its quote, or else its "from" price marked as an estimate. The strip sets this against the event budget (`events_host.estimated_budget_centavos`). A failed budget read says "budget: Couldn’t read", and no prices at all says "No prices yet", never ₱0.
- **Compare in a category (S8).** Suppliers in one category sit side by side. Each one's button follows its state: Ask for a quote · Open chat · See the quote.
- **The card in your list (S6).** A shop's service card, opened from your event, carries a box: the state line, "Compare with N others in <category>", "★ Put in my set" and "Take off my list". Its main button follows the state: Add to list → Ask for a quote → Open chat → See the quote in chat → Pay the reservation fee → Open chat. Once a supplier is booked, the compare, star and take-off lines leave.
- **"Book both?" (S10).** Pressing Lock in chat asks first, but only when that category already holds a booking ("Photo & Video already has a booking · Alon Films is booked for Jun 12"). Not now changes nothing.
- **Retired:** the Build tab. Find | My list are the only two views.
- **The Maker's first load stays under its ceiling.** Deleting the Build tab regrouped 53 nav icons into the event layout's chunks (+1.0 KB gz, nothing new shipped). Two pieces left the first load instead: the day poster's full-quality clock (`lib/day-poster-full-quality.ts`), which had pulled the photo-retention modules in through `lib/day-poster.ts`, and the Apply sheet (`apply-pro-sheet-lazy.tsx`, warmed by `MAKER_TOOLS` so the press never waits). Measured locally: 509.1 → 505.8 KB against 508.5 KB. The three unused "Your team" leaves in `team-controls.tsx` are gone.
- Labs: `/dev/book-both-lab`, `/dev/shop-preview-lab?view=card&list=…`, and the suppliers lab with `&compare=fail`.

SPEC IMPACT: None. This builds the approved drawing and the 2026-12-03 ruling as drawn.
