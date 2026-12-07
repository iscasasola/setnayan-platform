## 2026-12-07 · feat(growth): the first-run step record — which screen a new host reached

5 of 8 new accounts in the week to 7 Dec left on their first visit, and nothing said where. A new account now leaves one first-party row per first-run step it reaches (`first_run_steps`, migration 20271380719864): signed up · You card seen / Done / Later · Terms sheet seen / accepted · type picker seen · type picked · each setup screen (`<type>.<screen>`) · event created · Event Home seen · each host tour step, done or skipped · first Love Story saved. The steps are named once in `lib/first-run-steps.ts`; the migration's CHECK is held equal to that list by a test.

First reach wins (a repeat is a no-op). Only an account's first 30 days write. No SDK, no cookie, no third party: the screens send a fire-and-forget beacon after they draw (`/api/first-run/step`, the shape of `/api/hub/seen`, once per device per step), and server code that already knows a step happened writes it after the response. Nothing a person sees waits on it or can fail because of it.

RLS on at CREATE: an account inserts and reads only its own rows (never another's, never an update or delete); admins read all. The person's data export carries them; erasure covers them. Admin: the account card's lifecycle area gains "Reached: <last step> · <date>", and Insights › Funnels gains "First run (new hosts)", a count per step for the host accounts that signed up in the picked range. A failed read says "Couldn't read", never 0.

SPEC IMPACT: None — implements DECISION_LOG 2026-12-07 "A GUIDED FIRST LOGIN", Q3 (step recording ships first). Changes nothing a host sees.
