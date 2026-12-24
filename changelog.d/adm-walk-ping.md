### Fixed: a tap on a link sometimes did nothing on a fast connection

On a fast connection, tapping a link to a page with a loading screen could do nothing: the page was fetched but never shown. On a local production build "Open" on Payments to confirm failed in 5 of 6 taps; after the change, 0 of 24. The cause is one condition in the copy of React that ships inside Next, so `lib/react-keeps-a-ping.loader.cjs` corrects it in the browser build. `lib/a-tap-always-lands.test.ts` runs the shipped function both ways and goes red if a Next upgrade changes that line.

SPEC IMPACT: None. No page, wording, price or data changes.
