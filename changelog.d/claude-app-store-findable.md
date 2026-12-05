## 2026-12-05 · fix(seo): setnayan.com links its App Store listing, so Google can show the app

The iPhone and iPad app went live on the App Store on 2026-12-01 (id 6780765007), but no page on setnayan.com linked to it (live check 2026-12-05). The switch, `iosAppStoreUrl()`, was meant to turn on when `NEXT_PUBLIC_IOS_APP_STORE_URL` was set in Vercel, and it never was. Google had no link tying the store page to the site, so a search for "Setnayan" could not show the app.

- `lib/where-setnayan-runs.ts`: `IOS_APP_STORE_URL` (region-neutral `apps.apple.com/app/setnayan/id6780765007`) is now the default. The variable still overrides it with any App Store address, and `none` turns every mention off. `mobileAppAnswer(undefined)` still renders the unlisted state for the guard.
- Homepage `SoftwareApplication` JSON-LD carries `sameAs` + `installUrl` = the App Store page.
- `/download`: the title and description name the iPhone app ("Download Setnayan for iPhone, iPad, Mac or Windows"). The existing phone line now shows its "get the app for iPhone and iPad" link.
- `llms.txt` "Works on" names the App Store link. The /help mobile-app answer and the Papic join install banner light up through the same switch. The banner reads `iosAppStoreUrl()` instead of the raw variable, and it still hides inside the app.

Guard: `lib/the-app-store-listing-is-linked.test.ts`.

SPEC IMPACT: None.
