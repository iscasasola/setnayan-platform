## 2026-12-05 · feat(ads): Meta learns which of our ads bring sign-ups, from our server only

Our Meta ads were aimed at clicks and bought clicks, with no new accounts or shops (Ads Manager, 5 Dec). Meta can only aim at people who sign up if it is told when one does. This adds that signal without breaking the 22 Oct ruling (essential cookies only, no banner, no analytics script).

- **One sender, `lib/meta-conversions.server.ts`**, posts one Conversions API note to dataset `META_DATASET_ID` after the response (`after()`). It never throws, never blocks and never changes the page. It stays off until both `META_DATASET_ID` and `META_CONVERSIONS_TOKEN` are set in Vercel. `META_TEST_EVENT_CODE` (optional) sends the notes to Events Manager › Test events.
- **Three moments only**, at seven doors:
  - account made → `CompleteRegistration` (email signup ×2, OAuth callback);
  - event started → `Lead` (`commit-event`, wedding onboarding, create event ×2, what's next);
  - shop opened → `SubmitApplication` (open shop, new shop only).
- **Only a Meta-ad arrival.** The existing first-touch cookie `sn_first_touch` must carry an `fbclid` or a Meta `utm_source`. Organic visitors are never mentioned to Meta.
- **Only the web.** Never from the phone or desktop app (Apple's tracking rule).
- **Hashed.** The note carries the email and the user id as SHA-256, the IP and the browser string. The event id is hashed too. No guest, name, phone, event detail or page view is sent.
- **No browser code.** No Meta pixel script, no `fbq`, no Meta cookie.
- **Guards:**
  - `essential-cookies-only.test.ts` (3a–3c): no browser pixel, one sender, exactly the seven doors and three moments;
  - `meta-conversions.test.ts`: the gates, the payload and the hashing;
  - `legal-retention-promises-have-a-mechanism.test.ts`: a row for "kept 7 days" pointing at `FIRST_TOUCH_MAX_AGE_SECONDS`.
- **Legal pages say it plainly:**
  - `/privacy` has a new section "Our ads on Facebook and Instagram" and Meta in the subprocessors;
  - `/cookies` now lists `sn_first_touch` (it was missing since 30 Nov) and a section on which of our ads brought you.

SPEC IMPACT: Narrows the 22 Oct 2026 "essential cookies only" ruling. Server-side Conversions API for three sign-up moments is now allowed; the browser stays free of any ad script or cookie. DECISION_LOG row "Meta learns which ads bring sign-ups — server-side only" (2026-12-05).
