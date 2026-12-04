## 2026-12-01 · feat(clients): supplier five tabs C: Clients is one list by date, unread first

Owner, 1 Dec 2026 (five-tab supplier dashboard; drawing `prototypes/supplier_five_tabs_2026-12-01` clients-* shots; brief
`SUPPLIER_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` §4.2 and §11). Repositioning only: no new tables, no migrations.

- **The face is one list by date**: This week · <Month> · … · Earlier · No date yet, soonest first. Each row shows the date,
  the name, event · service and one status word (Asked · Booked · To collect · Overdue · Done). The status money comes
  from Money's own badges (`moneyPicture` / `moneyBadge`). The month, the week strip, the segment picker and the count
  tiles leave the face.
- **Unread first**: one "Unread" group on top, newest message first, with the dot and a one-line preview. A client drops
  back to its date once read; there is no group when nothing is unread. The reader `readClientsUnread` /
  `clientsUnreadOf` uses the nav badge's rule (`count_unread_message_threads`). `clientsUnreadCount` is the group's row
  count, for the tab's number.
- **The month is one tap away**: a calendar button in the thumb row opens the shipped `CustomersCalendar` in a Sheet
  titled "The month". It shows dots, blocked days, the day bar and the Accept-bookings switch. "Show clients from <date>"
  writes `?from=`. Show and sort's "See the month" opens the same sheet.
- **Show and sort**:
  - Show: All · Asked · Booked · Done · To collect · Overdue · Unread · Archived (was the other-chats fold) · Notes kept
    (was the kept-notes fold) · Coordinating (was Today's "Events you run") · Schedules.
  - A From date row uses the one date sheet.
  - See the month.
  - Group by defaults to Date; Sort defaults to Soonest first.
- **Clients ⚙** keeps Money · Chat forms (the shipped maker, `shop?maker=forms`) · Phone calendar (.ics). Getting paid,
  Booked QRs and the dates-folds QR leave it.
- **Old addresses keep landing**: `?seg=dates`, `?cal=month`, `?tab=calendar` and `?open=availability` open the month on
  arrival. `?seg=dates&day=` keeps its day view. `?seg=money`, `#payday`, `/bookings` and `/earnings` land on Money.
  `/calendar/[date]` lands on the day, and `/clients` lands on the face.
- **Guards**:
  - New: `customers/clients-opens-on-unread.test.ts` and `customers/the-month-is-one-tap-away.test.ts`.
  - Flipped to the new face, with coverage kept: `booked-this-month-is-one-number`, `clients-is-one-screen`,
    `customers-are-events`, `people-is-rows`, `the-clients-list-is-v113`, `the-customers-counts-filter-in-place`,
    `the-roster-opens-on-who-is-waiting`, `the-roster-pages` (the roster maps its rows through one `rowView`).

SPEC IMPACT: None. The owner's 1 Dec approval and the brief are already in the corpus (bd61aa71).
