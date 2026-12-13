## 2026-12-08 · fix(seo): every public "is there a Setnayan app?" answer leads with the App Store

Google's AI Overview told searchers Setnayan "is not currently available on the Apple App Store", a week after the iPhone and iPad app went live (1 Dec). Our own answers led with "works on your phone… add it to your home screen… nothing to download" and named the App Store last, and a summariser keeps the first sentence. Copy and structured data only; no new page.

- **`mobileAppAnswer()`** (`lib/where-setnayan-runs.ts`): while the App Store link exists, the first sentence is "The Setnayan app is on the App Store for iPhone and iPad." Then the Mac and Windows desktop app, then Android or any other phone through the browser home screen. The link stays last for /help's auto-linking. With no store link, the wording is unchanged. The in-app answer (`mobileAppAnswerInApp`, Apple 2.3.10) is untouched.
- **/download phone line** (`data-download-phone`): it leads with the link "Get the app for iPhone and iPad" on the App Store, then the browser line for other phones.
- **llms.txt "Works on"** now prints `mobileAppAnswer()`. It was a second hand-typed copy in the old order.
- **"What is Setnayan?"** (`lib/seo/ai-answers.ts`) ended "with no app to install". While the app is listed it now ends "and the Setnayan app is on the App Store for iPhone and iPad."
- **JSON-LD:** the homepage's app identity (`@id #software`, name, OS, `sameAs` and `installUrl` to the App Store) moved into one helper, `setnayanAppJsonLd()`. The homepage spreads it; /download now emits the same node.
- **Guards:** `public-help-says-what-is-true` pins the first sentence and the order; `the-app-store-listing-is-linked` holds the shared node on both pages, the phone line's order, llms.txt reading the one answer, and the "What is" ending. Sabotages seen red: the old order in `mobileAppAnswer` (2 red) and the browser line ahead of the link on /download (1 red).
- Papic's "no app to install" lines are about guests joining a camera and stay.

SPEC IMPACT: None. Copy order and structured data for a fact already true (App Store listing, 1 Dec 2026).
