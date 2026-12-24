### Fixed: admin dates are Manila days, and "past SLA" now says "overdue"

A dozen admin pages printed a stored moment as its UTC day, so anything before 8 in the morning in Manila showed the day before: account deletions, receipts, payments and supplier refunds, blacklists and free grants, plan changes, the social queue and act-of-God cases. They now show "Dec 24, 2026" on Manila's calendar, and the expense desk's "today" is Manila's. Work and the morning summary say "overdue" instead of "past SLA", payouts count "1 payout / 2 payouts", and the prices line no longer mentions old addresses. New guard: `app/admin/an-admin-date-is-a-manila-day.test.ts`.

SPEC IMPACT: None. Dates and wording only.
