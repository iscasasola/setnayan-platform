/**
 * WHERE SETNAYAN RUNS — the one answer to "Does Setnayan have a mobile app?".
 *
 * ── THE DEFECT THIS CURES (sweep 2026-10-19, row A3) ────────────────────────
 * /help, /about and /llms.txt each typed their own answer, and two of them told
 * an App Store reviewer — reading the FAQ INSIDE the iPhone app — that the app
 * did not exist: "Native iOS and Android shells via Expo are on the V1.5
 * roadmap" (help), "Native apps are in preparation ahead of the December 2026
 * launch" (llms). Neither was true: the shell is Capacitor, not Expo, and it is
 * built. Three copies of one fact had drifted three ways, so the fact now lives
 * here and every surface interpolates it.
 *
 * ── WHAT IS MEASURED TRUE, AND HOW TO RE-MEASURE IT ─────────────────────────
 *   · Phone browser + home screen: `app/manifest.json` has
 *     `"display": "standalone"` (curl https://www.setnayan.com/manifest.json).
 *   · Desktop app for Mac and Windows: /download serves both builds from R2
 *     (`resolveDesktopRelease()` in lib/desktop-release-server.ts; open
 *     https://www.setnayan.com/download — it says "not available" when it is not).
 *   · iPhone app: LISTED on the App Store since 2026-12-01 (`IOS_APP_STORE_URL`
 *     below; open it — it is a 200). Every surface that names it reads
 *     `iosAppStoreUrl()`, the Papic install banner included.
 *   · Android: NO. `build-android.yml` is manual-only and nothing is on Google
 *     Play. ⛔ Do not add an Android-app sentence until a Play listing exists —
 *     and then gate it the same way, on `NEXT_PUBLIC_ANDROID_PLAY_STORE_URL`.
 *
 * Pure: no React, no server-only, so help.ts (client-imported via props),
 * llms-txt.ts and the guard all read the same string.
 */

/**
 * The iPhone app's App Store page — LISTED since 2026-12-01 (App Store id 6780765007, iPhone + iPad).
 * Region-neutral on purpose: Apple sends each visitor to their own storefront (/ph/ at home, /us/ for family abroad).
 *
 * 🔎 WHY THIS IS A DEFAULT IN CODE NOW (live check 2026-12-05). The switch below was meant to turn on "on approval
 * day" by setting `NEXT_PUBLIC_IOS_APP_STORE_URL` in Vercel. The app went live and the variable was never set, so for
 * four days no page on setnayan.com linked to the App Store — not /download, not the homepage's structured data — and
 * Google had no way to tie the app to the site. A launch step that lives only in someone's memory did not happen.
 */
export const IOS_APP_STORE_URL = 'https://apps.apple.com/app/setnayan/id6780765007';

/**
 * The App Store link for the iPhone app, or `undefined` while it is not listed. The variable still wins when it holds
 * an App Store address; `NEXT_PUBLIC_IOS_APP_STORE_URL=none` turns every App Store mention off (if the listing is ever
 * pulled) without a code change.
 */
export function iosAppStoreUrl(): string | undefined {
  const raw = process.env.NEXT_PUBLIC_IOS_APP_STORE_URL?.trim();
  if (raw === 'none') return undefined;
  return raw && /^https:\/\/apps\.apple\.com\//.test(raw) ? raw : IOS_APP_STORE_URL;
}

/**
 * The answer, in the help corpus's voice. `storeUrl` is a parameter so the
 * guard can render both states; callers pass nothing and get the live one.
 */
export function mobileAppAnswer(...given: [storeUrl?: string | undefined]): string {
  // An explicit `undefined` means "unlisted" (the guard renders both states), so this reads how many arguments came,
  // not a default parameter — a default would turn that explicit undefined back into the live listing.
  const storeUrl = given.length > 0 ? given[0] : iosAppStoreUrl();
  // The link goes LAST, with nothing after it: /help/[slug] turns every
  // `https?://\S+` into a link, so a full stop after the URL would join it.
  if (!storeUrl) {
    return 'Setnayan works on your phone. Open setnayan.com in Safari on iPhone or Chrome on Android and add it to your home screen — it then opens full screen, like an app, with nothing to download. On a computer, there is a desktop app for Mac and Windows at setnayan.com/download.';
  }
  // 🍎 THE APP STORE LEADS (2026-12-08). Google's AI Overview read this answer's first sentence ("works on your
  // phone… nothing to download") and told searchers Setnayan was NOT on the App Store, a week after it was. A
  // summariser keeps the first sentence, so the first sentence is the store; the browser line is for other phones.
  return (
    'The Setnayan app is on the App Store for iPhone and iPad. On a computer, there is a desktop app for Mac and Windows at setnayan.com/download. On Android or any other phone, open setnayan.com in your browser and add it to your home screen — it then opens full screen, like an app. Get it on the App Store: ' +
    storeUrl
  );
}

/**
 * THE APP AS ONE STRUCTURED-DATA NODE — who it is, where it runs, where to install it. The homepage spreads it into
 * its full SoftwareApplication (description, featureList…) and /download emits it on its own; both carry the same
 * `@id`, so search engines read one app, not two. `sameAs` + `installUrl` tie the App Store page to the site and drop
 * out with the listing (`iosAppStoreUrl()` undefined).
 */
export function setnayanAppJsonLd(siteUrl: string) {
  const store = iosAppStoreUrl();
  // The node's `url` names the app's home for search engines; it is not a link a person follows. Built once here and
  // passed by name, so the root map (lib/ugat/scan-screens.ts reads a literal under `url:` as a door) does not count
  // this shared helper as a new way into `/` from every page that imports it. The homepage's own node said the same.
  const home = siteUrl + '/';
  return {
    '@type': 'SoftwareApplication',
    '@id': `${home}#software`,
    url: home,
    name: 'Setnayan',
    applicationCategory: 'LifestyleApplication',
    operatingSystem: 'Web, iOS, Android, macOS, Windows',
    ...(store ? { sameAs: [store], installUrl: store } : {}),
  };
}

/**
 * 🍎 THE SAME QUESTION, ASKED INSIDE THE APP (Apple check 2026-10-19, row #14 —
 * guideline 2.3.10). `mobileAppAnswer()` tells a web reader about Chrome on
 * Android, the home-screen install and the Mac/Windows downloads; read inside
 * the iOS app, that names another mobile platform and promotes other apps to
 * someone who has already installed this one. In the app the only true and
 * useful answer is that they are using it, and that it is the same account.
 * Names no platform at all, so it stays true on iPad and on a future Android
 * build of the same shell. Read through `helpBodyFor` (lib/help.ts).
 */
export function mobileAppAnswerInApp(): string {
  return 'Yes — you are using it. Everything you plan here is saved to your Setnayan account, so it is the same wherever you sign in.';
}
