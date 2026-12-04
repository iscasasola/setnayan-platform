## 2026-12-01 · feat(today): the event's Today is the to-do list only — name strip, one number line, the list

The approved simpler event dashboard (owner, *"Approve it"*, 1 Dec 2026 — drawing
`prototypes/event_dashboard_simpler_2026-12-01/` T1–T4; DECISION_LOG "OWNER — SIMPLER EVENT DASHBOARD
DRAWING APPROVED; 14 RULINGS RETIRED BY NAME", the seven answers in "OWNER — THE SIMPLER EVENT DASHBOARD:
ALL 7 RECOMMENDATIONS ACCEPTED"). The Today builder's part of the batch.

- **The mast:** the event card is the name strip (eyebrow · names · ⚙) and ONE number line —
  `N days · N coming · ₱N to pay` — each a door (Date Finder · Guests, coming · Budget), each read from the
  reader Home already ran (`eventTodayNumbers`: the countdown, `rosterStats().yes`, the resolved money) and
  counted through `Count`. A failed read says "Couldn't read guests / the budget", never 0 or ₱0; a number
  the viewer may not see is absent. The big countdown, "N things need you" and the Now strip are gone.
- **The list:** the shipped one list, with nothing held out for a strip (`NOTHING_HELD`) — the old Now item
  is its first row. New rows carry what the board said: "Send N invites", "Give N suppliers a time",
  "N clashes need you", "Seat N guests without a table" (last 30 days). On the event day: "Go live" and
  "Open the video booth" (from the same service entries Hub › Tools draws).
- **Done rows** stay greyed and struck at the end until midnight (`lib/event-today-done.server.ts`: read
  off `event_checklist_items.completed_at`, `event_preparation_items.completed_at`,
  `event_vendor_payments.created_at` — no new table, no amount). "You're done for today" once every row is
  done and every read answered.
- **The board leaves Today:** Guests · Budget · Schedule · Suppliers · Event Hub, Who's here, Prints, Your
  services, Event services and the Memories line are no longer drawn on Today. Their files are NOT deleted
  (`YourServices` stays exported; the Hub builder mounts the services, Prints and Event services in Hub ›
  Tools). The event day leads with the same mast and list; its Your services block left with them.
- **One column** at every width (the system's reading column).
- **Today's tab icon** is the checklist glyph (`ListChecks`) in the bar and the rail.
- 🔒 New guard `lib/today-is-the-to-do-list.test.ts` (sabotage seen red ×4). Re-aimed, never deleted:
  `home-one-widget-per-page`, `the-home-leads-with-one-next`, `home-upper-opens-lower-grows`,
  `the-today-wears-the-website-look`, and the Home guards that held the board's parts (they now draw the
  parts where they are mounted — the harness's `drawBoard`).

SPEC IMPACT: None — builds the approved drawing and the 1 Dec rulings already in the corpus; no new ruling.
