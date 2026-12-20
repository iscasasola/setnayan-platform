## 2026-12-20 · fix(walk): public site and admin walkthrough — Manila days, a capped Problems list, the door's words

The 20 Dec walk of the public pages, sign-up and sign-in, onboarding, admin and the front door. The live site was read only: 191 pages crawled and all 495 sitemap addresses answered 200, no broken picture, no console error, nothing wider than a 390 px phone.

- **"Today" is the Manila day.** The server's clock is UTC, which is still yesterday until 8 a.m. in Manila. Fixed where the UTC day was read:
  - the event date's earliest day on the first onboarding screen (`needs-step.tsx`, and the fallback in `generic-onboarding.tsx`): yesterday could be picked;
  - Admin › Payments "record a payment" when no date came with the form: it was dated the day before, while the form's own date row opened on the Manila day;
  - the supplier-category export: the file name's day and the PDF's date;
  - Admin › Disputes: the quarter it counts and names was cut on the UTC calendar, so for eight hours it showed the old quarter.
- **Admin › Disputes prints Manila dates.** "Acknowledged" and "delivered" dates were printed with no time zone, so anything done before 8 a.m. read as the day before.
- **Admin › Problems says when its list is full.** The read stops at its limit; a full read showed that number as the count. It now says "N+" and one line that more are open.
- **The guest door's third choice reads "Lost your QR? Sign in"** (was "Lost QR? Login"). "Sign in" is the house word and the title of the card it opens; it matches the signed-in guest's "Lost your QR? Get a new one".
- **Guard:** `app/admin/the-dec-20-walk-fixes-hold.test.ts`. The door's two existing guards and the stranger golden page carry the new words.
- No migration. No new server action. No price, fee or legal text touched.

SPEC IMPACT: Small. The guest door's third choice changes its words (DECISION_LOG 2026-11-03 "THE GUEST DOOR IS ONE BUTTON" names "Lost QR? Login"; the owner's 20 Dec "whatever your recommendations are" covers it). The corpus row should be re-typed to "Lost your QR? Sign in".
