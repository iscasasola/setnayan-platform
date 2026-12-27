import type { Metadata, Viewport } from 'next';
// ⚠ LOCAL, NOT `next/font/google` — the build used to fetch every one of these
// from fonts.gstatic.com and DIED when that fetch failed (twice on
// 2026-08-13, on unrelated PRs, each time looking like a failure of the
// change under test). Same faces, same weights, same latin subset — the
// files now live in ./_fonts and are refreshed by
// `node scripts/fetch-brand-fonts.mjs`, which is the ONLY thing that should
// ever talk to Google about fonts again.
import localFont from 'next/font/local';
// Every OTHER face we ship, as a Maker font choice — none preloaded (see the file).
import { HUB_CHOICE_FACES_CLASS } from './_fonts/choice-faces';
import Script from 'next/script';
import './globals.css';
/* 📌 The app-wide pin motion + the open fold's slim head + a top row folded on scroll (owner 2026-10-29) — global, so the
   components that write the attributes stay free of style imports (their unit tests load them under plain Node). */
import './_components/pinned-row/pin-glide.css';
import './_components/pinned-row/pin-fold.css';
import './_components/collapsing-top/collapsing-top.css';
import './_components/fold.css';
import './_components/panels/panel-body.css';
import './service-icons.css';
import './signature-moments.css';
import './_components/chat-tools.css';
import { ClientTypeDetector } from './_components/client-type-detector';
import { StoreShellLinkGuard } from './_components/store-shell-link-guard';
import { NativeBridge } from './_components/native-bridge';
import { NativePushRouter } from './_components/native-push-router';
import { NfcTestSwitch } from './_components/use-nfc-enabled';
import { StaleTabNotice } from './_components/stale-tab-notice';
import { FaceIdOfferGate } from './_components/face-id-offer-gate';
import { DemoModeBanner } from './_components/demo-mode-banner';
import { OfflineDaemonMount } from './_components/offline-daemon-mount';
import { NavProgress } from './_components/nav-progress';
import { PhotoArrives } from './_components/photo-arrives';
import { NavSlideController } from './_components/nav/nav-slide-controller';
import { PressCutsThroughSlides } from './_components/press-cuts-through-slides';
import { AppInitSplash } from './_components/app-init-splash';
import { SdFace } from '@/components/sd-loader/sd-face';
import { LOADER_STEPS } from '@/components/sd-loader/loader-steps';
import { SiteChrome } from './_components/marketing/site-chrome';
import { pickNavSlots, SITE_NAV_SLOT_PREFIX } from '@/lib/nav-slot-pick';
import { SiteFooterChrome } from './_components/marketing/site-footer-chrome';
import { getNavSlotMap } from '@/lib/nav-registry';
import { ZoomGuard } from './_components/zoom-guard';
import { PressFeel } from './_components/press-feel';
import { ServiceIconPlay } from './_components/service-icon-play';
import { RevealDetailsOnOpen } from './_components/reveal-on-open';
import { Providers } from './providers';
import { themeBootstrapScript } from './_components/theme-bootstrap-script';
import { THEME_COLOR } from '@/lib/appearance';
import { rememberEveryLoadScript } from '@/lib/loaded-code';
import { stylesheetRecoveryScript } from '@/lib/stylesheet-recovery';
import { storeShellMarkScript } from '@/lib/store-shell';
import { appTextSizeScript } from '@/lib/app-text-size';
import {
  DEFAULT_APPLE_TOUCH,
  DEFAULT_ICON_SVG_192,
  DEFAULT_ICON_SVG_512,
  getBrandSettings,
  resolveBrandMarkUrl,
  withBrandVersion,
} from '@/lib/brand-settings';
import { getLoaderSettings } from '@/lib/loader-settings';
import { getAppColours } from '@/lib/app-colours.server';
import { appColoursToCss } from '@/lib/app-colours';
import { scheduleBookingFeeMintingStamp } from '@/lib/booking-fee-minting-stamp.server';
import { orgSameAs } from '@/lib/seo/org-same-as';
import { envFlagEnabled } from '@/lib/env-flag';
import { siteOrigin } from '@/lib/site-origin';
import { jsonLdText } from '@/lib/json-ld';

/**
 * App cold-start ("initialization") splash gate — owner 2026-06-07.
 * Runs synchronously before first paint. Sets `data-sn-boot` on <html> on the
 * FIRST app-route (or native shell) load of a session, which globals.css uses
 * to show the animated brand splash (#sn-init-splash). Marketing/legal/public
 * pages are intentionally excluded (keeps SSR content + Lighthouse/LCP intact);
 * the native Capacitor shell always boots through it. Once per session via
 * sessionStorage so in-app navigation never re-splashes. AppInitSplash (client)
 * fades it after hydration; a CSS failsafe (~4s) guarantees it never sticks.
 */
const bootSplashScript = `(function(){try{
  var p=location.pathname;
  var isApp=/^\\/(dashboard|vendor-dashboard|admin)(\\/|$)/.test(p);
  var c=window.Capacitor;
  var isNative=!!(c&&c.isNativePlatform&&c.isNativePlatform());
  if(!(isApp||isNative))return;
  if(sessionStorage.getItem('sn_booted'))return;
  sessionStorage.setItem('sn_booted','1');
  document.documentElement.setAttribute('data-sn-boot','1');
}catch(e){}})();`;

// Brand typography — iteration 0015 § Brand. Self-hosted from ./_fonts via
// next/font/local (was next/font/google, which fetched at build time)
// so the fonts ship in the same render lifecycle as the page (no FOUT, no
// extra DNS roundtrip to fonts.gstatic.com on cold cache). The CSS variables
// are wired into `tailwind.config.ts` so `font-display` / `font-sans` /
// `font-mono` Tailwind utilities resolve to the right family at build time.
//
//   - Cormorant Garamond → display (h1/h2 hero + section titles). Editorial
//     serif with the elegant wedding-invitation register the spec calls for.
//   - Manrope            → body sans (paragraphs, buttons, nav, form fields).
//     Modern geometric humanist; reads well on small screens (PH is 80%+
//     mobile per DataReportal Digital 2024 Philippines).
//   - DM Mono            → accent mono (eyebrows, label chips, /sɛt na jan/).
//     Brand mono distinct from the dev-tools SF Mono fallback.
//
// `display: 'swap'` means the system fallback paints immediately while the
// webfont streams, so LCP measurements stay anchored to first paint instead
// of font load.
//
// 📱 ONLY THREE FACES HERE ARE PRELOADED (2026-09-27): Hanken
// Grotesk (every UI word, on every page), Fraunces (the couple's names and date
// on a guest page, themed or not) and Cormorant Garamond (the House theme's
// headings, monogram and Save-the-Date). A preload is a download in EVERY
// page's <head> whether or not a letter is set in it; every other face
// downloads only on a page that sets text in it. Measured on a phone profile, see
// `lib/fonts-preload-only-the-first-paint.test.ts`. The weight subsets are minimal — only the weights we actually
// reference — so payload stays under ~80KB total for all three families.
const cormorant = localFont({
  src: [
    { path: './_fonts/cormorant-garamond/cormorant-garamond-400.woff2', weight: '400', style: 'normal' },
    { path: './_fonts/cormorant-garamond/cormorant-garamond-500.woff2', weight: '500', style: 'normal' },
    { path: './_fonts/cormorant-garamond/cormorant-garamond-600.woff2', weight: '600', style: 'normal' },
    { path: './_fonts/cormorant-garamond/cormorant-garamond-700.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  // ⚡ PRELOADED — measured first-paint face; the reason is in the allowlist of
  // lib/fonts-preload-only-the-first-paint.test.ts.
  preload: true,
  variable: '--font-editorial-display',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Times New Roman',
});

// Pahina display face (guest-site design 2026-07-25 §3) — loaded under its OWN
// variable so this PR is inert; the .sn-editorial restyle PRs consume it.
// Wave-A PR-5 CHECKED THIS AND CORMORANT STAYS — it has real consumers, so do
// not "clean it up" on a future bundle pass without redoing the check:
//   · `.sn-editorial` (globals.css) maps --font-display → --font-editorial-display,
//     so every font-display / font-serif in the guest tree still resolves here.
//     Only the Pahina-specific `font-pahina` classes use Fraunces.
//   · app/global-error.tsx names 'Cormorant Garamond' directly.
// Retiring it means first repointing --font-editorial-display at Fraunces, which
// restyles the whole guest tree — a visual change, not a bundle cleanup.
const fraunces = localFont({
  src: [
    { path: './_fonts/fraunces/fraunces-300-italic.woff2', weight: '300', style: 'italic' },
    { path: './_fonts/fraunces/fraunces-400-italic.woff2', weight: '400', style: 'italic' },
    { path: './_fonts/fraunces/fraunces-500-italic.woff2', weight: '500', style: 'italic' },
    { path: './_fonts/fraunces/fraunces-600-italic.woff2', weight: '600', style: 'italic' },
    { path: './_fonts/fraunces/fraunces-300.woff2', weight: '300', style: 'normal' },
    { path: './_fonts/fraunces/fraunces-400.woff2', weight: '400', style: 'normal' },
    { path: './_fonts/fraunces/fraunces-500.woff2', weight: '500', style: 'normal' },
    { path: './_fonts/fraunces/fraunces-600.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  // ⚡ PRELOADED — measured first-paint face; the reason is in the allowlist of
  // lib/fonts-preload-only-the-first-paint.test.ts.
  preload: true,
  variable: '--font-pahina-display',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Times New Roman',
});

const manrope = localFont({
  src: [
    { path: './_fonts/manrope/manrope-400.woff2', weight: '400', style: 'normal' },
    { path: './_fonts/manrope/manrope-500.woff2', weight: '500', style: 'normal' },
    { path: './_fonts/manrope/manrope-600.woff2', weight: '600', style: 'normal' },
    { path: './_fonts/manrope/manrope-700.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  variable: '--font-editorial-sans',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Arial',
});

const dmMono = localFont({
  src: [
    { path: './_fonts/dm-mono/dm-mono-400.woff2', weight: '400', style: 'normal' },
    { path: './_fonts/dm-mono/dm-mono-500.woff2', weight: '500', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  variable: '--font-editorial-mono',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Arial',
});

// Atelier + macOS glass typography — owner-locked 2026-07-12 (design
// finalization; supersedes the 2026-06-10 Source Sans dashboard lock and the
// 0015 Cormorant/Manrope chrome roles). Hanken Grotesk is THE UI family for
// all chrome (marketing site + couple/vendor/admin dashboards); Space Mono
// carries data/prices/dates. The swap cascades through globals.css variable
// aliases (--font-app / --font-*-marketing / .app-surface remaps) so the
// shipped components don't churn. Cormorant/Manrope/DM Mono above stay LOADED
// but are now guest-content faces only: the /[slug] invitation surfaces are
// owner-excluded from the reskin and keep inheriting the root vars.
const hanken = localFont({
  src: [
    { path: './_fonts/hanken-grotesk/hanken-grotesk-400.woff2', weight: '400', style: 'normal' },
    { path: './_fonts/hanken-grotesk/hanken-grotesk-500.woff2', weight: '500', style: 'normal' },
    { path: './_fonts/hanken-grotesk/hanken-grotesk-600.woff2', weight: '600', style: 'normal' },
    { path: './_fonts/hanken-grotesk/hanken-grotesk-700.woff2', weight: '700', style: 'normal' },
    { path: './_fonts/hanken-grotesk/hanken-grotesk-800.woff2', weight: '800', style: 'normal' },
  ],
  display: 'swap',
  // ⚡ PRELOADED — measured first-paint face; the reason is in the allowlist of
  // lib/fonts-preload-only-the-first-paint.test.ts.
  preload: true,
  variable: '--font-hanken',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Arial',
});

const spaceMono = localFont({
  src: [
    { path: './_fonts/space-mono/space-mono-400.woff2', weight: '400', style: 'normal' },
    { path: './_fonts/space-mono/space-mono-700.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  variable: '--font-space-mono',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Arial',
});

// Monogram display faces — the couple's onboarding monogram renders in its
// EXACT chosen face in the dashboard chrome (event switcher + profile avatar),
// matching the onboarding medallion. Owner-locked 2026-06-03 ("yes exact font").
// preload: false on all seven monogram/script faces below — each is set only
// where a couple CHOSE it (their monogram, the Maker's font list), yet
// next/font was emitting a preload for each into EVERY page's <head>.
// `preload:false` keeps them fully functional (downloaded the moment some text
// is set in them; display:swap covers the swap). (Perf sweep 2026-07-02,
// findings #5/#11/#12/#14.)
//
// 🪤 THIS PARAGRAPH SAID `preload: false` FOR TWO MONTHS WHILE THE CODE DID NOT.
// The setting was dropped when these moved from next/font/google to local files
// (3b1fade66) and the comment survived it — every guest page then preloaded all
// seven. `lib/fonts-preload-only-the-first-paint.test.ts` now reads the CODE:
// every face here and in every other `localFont` file must say `preload: false`
// unless it is on that test's allowlist of measured first-paint faces.
const cinzel = localFont({
  src: [
    { path: './_fonts/cinzel/cinzel-400.woff2', weight: '400', style: 'normal' },
    { path: './_fonts/cinzel/cinzel-600.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  variable: '--font-cinzel',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Times New Roman',
});

const playfairDisplay = localFont({
  src: [
    { path: './_fonts/playfair-display/playfair-display-400-italic.woff2', weight: '400', style: 'italic' },
    { path: './_fonts/playfair-display/playfair-display-600-italic.woff2', weight: '600', style: 'italic' },
    { path: './_fonts/playfair-display/playfair-display-400.woff2', weight: '400', style: 'normal' },
    { path: './_fonts/playfair-display/playfair-display-600.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  variable: '--font-playfair',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Times New Roman',
});

const greatVibes = localFont({
  src: [
    { path: './_fonts/great-vibes/great-vibes-400.woff2', weight: '400', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  variable: '--font-script',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Times New Roman',
});

// Monogram typeface expansion — owner picks 2026-06-11 (font specimen session):
// Libre Caslon Display · Tangerine · Luxurious Script · Vidaloka join the four
// faces above in the Monogram Maker's typeface picker. Weight-minimal: the
// monogram renders a 1–5 character mark, nothing else uses these families.
const libreCaslon = localFont({
  src: [
    { path: './_fonts/libre-caslon-display/libre-caslon-display-400.woff2', weight: '400', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  variable: '--font-libre-caslon',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Times New Roman',
});

const tangerine = localFont({
  src: [
    { path: './_fonts/tangerine/tangerine-400.woff2', weight: '400', style: 'normal' },
    { path: './_fonts/tangerine/tangerine-700.woff2', weight: '700', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  variable: '--font-tangerine',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Times New Roman',
});

const luxuriousScript = localFont({
  src: [
    { path: './_fonts/luxurious-script/luxurious-script-400.woff2', weight: '400', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  variable: '--font-luxurious',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Times New Roman',
});

const vidaloka = localFont({
  src: [
    { path: './_fonts/vidaloka/vidaloka-400.woff2', weight: '400', style: 'normal' },
  ],
  display: 'swap',
  preload: false,
  variable: '--font-vidaloka',
  // Metric-matched fallback while the face loads. next/font/google
  // derived this per family; with local files it must be stated.
  adjustFontFallback: 'Times New Roman',
});

// (RETIRED 2026-07-12 · Atelier finalization) The v2.1 marketing quartet —
// Saira Condensed / Geist / Instrument Serif / JetBrains Mono — is no longer
// loaded. Their CSS variables (--font-condensed / --font-sans-marketing /
// --font-serif-marketing / --font-mono-marketing) are still consumed by a
// handful of shipped chrome files, so globals.css now aliases those vars to
// Hanken Grotesk / Space Mono. Removing four families also drops their font
// preloads from the first-paint path site-wide.

// 🔑 THE SITE'S DEFAULT TITLE + DESCRIPTION (2026-09-30). The owner picked
// "Plan, share and relive every celebration" as the line under every branded
// email (`EMAIL_TAGLINE` in lib/email-template.ts, PR #6199) and changed it to
// "…every event" on 2026-10-22 (the house word; DECISION_LOG "TAGLINE SAYS
// EVENT"). The site's default title now
// says the same thing instead of "Filipino wedding planning + verified
// suppliers" — which sold one event type as the whole product. One constant,
// used by `title.default`, `openGraph` and `twitter`, so the three cannot drift.
// ⚠ Pages with their own title (the homepage's HOME_TITLE) are unaffected.
// 🏷 2026-11-20 — BOTH ARE BRAND LINES NOW (owner, "Yes, brand lines"; specs
// SETNAYAN_FOR_SEARCH_AND_AI_2026-11-20.md §12): the title says "celebration" (allowed by
// NAME in lib/the-app-says-event-in-plain-words.test.ts) and the description is the
// ruled line (it once carried a commission line; the owner retired every one on 6 Dec 2026 —
// never put one back). Both are pinned exactly by
// lib/public-copy-is-not-wedding-only.test.ts.
const SITE_TITLE = 'Setnayan · The home of every Filipino celebration';
const SITE_DESCRIPTION =
  "Plan any event free. Every guest gets a QR pass, guests' phones capture the day, and every photo is kept for life.";

// Static metadata baseline. `icons` is intentionally NOT here — it's resolved
// per-request in generateMetadata() below so the admin-controlled brand icon
// (owner 2026-06-10) can override the defaults. Everything else is constant.
const baseMetadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: {
    default: SITE_TITLE,
    template: '%s · Setnayan',
  },
  description: SITE_DESCRIPTION,
  applicationName: 'Setnayan',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    title: 'Setnayan',
    statusBarStyle: 'default',
  },
  // OpenGraph + Twitter Card metadata — SEO/GEO Bucket 2 (CLAUDE.md 2026-05-29
  // SEO/GEO Sprint row). Every social share of a Setnayan URL renders this
  // 1200×630 brand card; AI answer engines (ChatGPT, Perplexity, Claude, Gemini)
  // ingest the same surface for grounded site descriptions. The 2026-05-28 13th
  // row GEO sprint shipped the homepage Organization JSON-LD in PR #570 — this
  // edit fixes the layout-level og:image (was /icon-512.svg 512×512 SVG · now
  // /brand/og-card-2026-11.png 1200×630 brand card) and the twitter:card type
  // (was 'summary' · now 'summary_large_image' which is the correct value for
  // the 1.91:1 OG ratio · 'summary' renders as a tiny 144×144 thumbnail).
  openGraph: {
    type: 'website',
    siteName: 'Setnayan',
    locale: 'en_PH',
    url: 'https://www.setnayan.com',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: '/brand/og-card-2026-11.png',
        width: 1200,
        height: 630,
        // ⚠ The alt describes the PIXELS: card B of the owner's 2026-11-15
        // link share card (gold mark, SETNAYAN, the page-title line). Redraw
        // the card → rewrite this line, or the alt lies about the image.
        alt: 'Setnayan · Plan any event free. Every photo in one album.',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/brand/og-card-2026-11.png'],
  },
  // Robots-meta default to index,follow (we're shipping public marketing).
  // The auth-gated dashboard routes opt out of this default at their own layer.
  // Pre-launch (until 2026-12-01 public launch), this still applies — the pilot
  // 2026-06-01 cohort is link-shared not indexed-discoverable so SEO is harmless.
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  // Search-engine ownership via meta tag (owner action: paste the tokens into
  // the Vercel env vars, no redeploy-of-code needed). Google Search Console →
  // NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION; Bing Webmaster → NEXT_PUBLIC_BING_
  // SITE_VERIFICATION. When unset, Next emits nothing (no empty meta tag), so
  // this is inert until the owner supplies the strings. Unblocks GSC (Google
  // AI Overviews source) + Bing (Copilot source) property verification.
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
    other: process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { 'msvalidate.01': process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION }
      : {},
  },
};

/**
 * Per-request metadata — spreads the static baseline and resolves the icon
 * links from the admin-controlled brand icon (owner 2026-06-10), falling back
 * to the built-in gold defaults when none is set.
 *
 *   - icon: a `<link rel="icon" href="/favicon.ico?v=N">` (the dynamic route
 *     serves the admin .ico or the gold default — fixes the orange Safari tab)
 *     plus the SVG favicon (admin SVG when uploaded, else the gold glyph).
 *   - apple: the opaque apple-touch tile (admin or gold default).
 *
 * The `?v=<brand_icon_version>` cache-buster forces browsers to re-fetch past
 * their sticky favicon caches whenever the admin changes the icon. The read is
 * cached (lib/brand-settings) so marketing pages stay static-capable.
 */
export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBrandSettings();
  const v = brand.version;

  const svgIcon = brand.svgUrl
    ? [{ url: withBrandVersion(brand.svgUrl, v), type: 'image/svg+xml' }]
    : [
        {
          url: withBrandVersion(DEFAULT_ICON_SVG_192, v),
          type: 'image/svg+xml',
          sizes: '192x192',
        },
        {
          url: withBrandVersion(DEFAULT_ICON_SVG_512, v),
          type: 'image/svg+xml',
          sizes: '512x512',
        },
      ];

  // iOS home-screen icon = the filled tile (iOS composites transparency onto
  // black, so apple-touch must be opaque). Admin derives a 180×180 tile; the
  // built-in default is the 512 gold tile.
  const apple = brand.appleTouchUrl
    ? [{ url: withBrandVersion(brand.appleTouchUrl, v), sizes: '180x180' }]
    : [{ url: withBrandVersion(DEFAULT_APPLE_TOUCH, v), sizes: '512x512' }];

  return {
    ...baseMetadata,
    icons: {
      // Browser-tab favicon — the dynamic /favicon.ico route serves the .ico.
      // `sizes: 'any'` flags the multi-size container so SVG-capable browsers
      // still prefer the crisp SVG entry that follows.
      icon: [{ url: withBrandVersion('/favicon.ico', v), sizes: 'any' }, ...svgIcon],
      apple,
    },
  };
}

// Organization JSON-LD for the global brand entity — read by Google Knowledge
// Graph + AI answer engines for entity grounding. The homepage Organization
// node in page.tsx (PR #570 2026-05-28 13th row) is richer (includes
// SoftwareApplication + Offers); this layout-level block ensures EVERY
// public page emits the basic Organization entity so brand-name queries
// like "Setnayan" surface a Knowledge Panel as the platform matures.
//
// sameAs[] carries the Facebook Page (owner-confirmed live 2026-07-10). A
// LinkedIn Company Page does not exist yet — append its URL below when created.
const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': 'https://www.setnayan.com/#organization',
  name: 'Setnayan',
  alternateName: ["Set na 'yan.", 'SET-na-yan'],
  url: 'https://www.setnayan.com',
  logo: {
    '@type': 'ImageObject',
    url: 'https://www.setnayan.com/icon-512.svg',
    width: 512,
    height: 512,
  },
  image: 'https://www.setnayan.com/brand/og-card-2026-11.png',
  // 🔑 WIDENED 2026-09-26 to the homepage's wording (app/page.tsx HOME_DESCRIPTION
  // + softwareAppJsonLd). This said "the Philippines-first WEDDING platform …
  // built to grow into a life-events collection" while every event type in
  // `event_type_vocab` was already live — so the Organization node and the
  // SoftwareApplication node on the same homepage described two different
  // companies. ⚠ No event-type COUNT and "event", not "celebration" (a wake is a
  // live type) — the same two rules page.tsx records.
  // 📄 REWRITTEN 2026-11-20 from the one source (specs SETNAYAN_FOR_SEARCH_AND_AI_2026-11-20.md
  // §1 + §2, owner: "Yes, send it"): the meaning is "let's get that set", never the
  // retired "that's all set"; the retired Logo & QR part is gone. 🏷 It is a BRAND LINE
  // and says "celebration" (owner 20 Nov, "Yes, brand lines") — allowed by NAME
  // (`organizationJsonLd.description`) in lib/the-app-says-event-in-plain-words.test.ts.
  description:
    "Setnayan (SET-na-yan, from Tagalog \"I-set na 'yan\": \"let's get that set\") is the home of every Filipino celebration: where you plan it, where your guests live it, and where you keep it for life. Plan it: a host plans any event free, with no guest limit: guest list, replies, seat plan in 2D and 3D, budget in pesos, schedule, mood board, and verified Filipino suppliers booked in writing. Live it: every guest opens their own page from a link or QR, with no app and no account; on the day their phones become the camera crew (Papic), the door scans their pass, and relatives abroad watch on the same page (Live Watch). Keep it: every photo lands in one album that finds the people in it, the page becomes the story of the day, and each family's events stay together on one Memories page, year after year. For weddings, debuts, christenings, birthdays, graduations, anniversaries, reunions, corporate events, wakes and more, across the Philippines.",
  foundingDate: '2026',
  knowsLanguage: ['en', 'tl', 'ceb'],
  areaServed: {
    '@type': 'Country',
    name: 'Philippines',
  },
  // City only, never a street (owner 2026-12-05, "City only" → "Quezon City"): tells Google where Setnayan is
  // based without publishing a street address. areaServed stays the whole Philippines.
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Quezon City',
    addressRegion: 'Metro Manila',
    addressCountry: 'PH',
  },
  contactPoint: [
    {
      '@type': 'ContactPoint',
      contactType: 'data protection officer',
      email: 'dpo@setnayan.com',
      areaServed: 'PH',
      availableLanguage: ['en', 'tl'],
    },
    {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      url: 'https://www.setnayan.com/help',
      areaServed: 'PH',
      availableLanguage: ['en', 'tl'],
    },
  ],
  // sameAs[] — verified brand profiles that ground the Setnayan entity in the
  // knowledge graph (Google/Bing + AI answer engines cross-reference these).
  // The list moved to lib/seo/org-same-as.ts so the SEO audit reads THE SAME
  // source it ships from: it used to check an env var nothing consumed, and so
  // reported "empty — create FB Page" every day while the Page was already live
  // and already emitted right here. Append new profiles in that module.
  sameAs: orgSameAs(),
};

// Set when the app was light-locked, 2026-06-04 (owner: "just always keep it light theme"); dark has since come to the
// `DARK_READY` screens (lib/appearance.ts), but the URL bar still has this one
// theme-color matching the light app surface — Warm Alabaster #FBFBFA
// (== `--m-paper` / `bg-cream`, and now == the PWA manifest) so iOS Safari +
// Android Chrome tint the URL bar to the page with no seam. No
// `prefers-color-scheme: dark` variant, so a device in OS dark mode no longer
// gets a dark chrome that mismatches the light page.
// PWA-1 (2026-06-21): was #FFFFFF (pure white) while the manifest was #FAF7F2
// and the painted surface is #FBFBFA — three near-whites reconciled to one.
// Native-app feel (owner directive 2026-06-15: "disable zoom on the whole app
// except the seat-plan touch/drag area") is implemented WITHOUT touching this
// meta. `maximumScale: 1` / `userScalable: false` here would fail the
// Lighthouse `meta-viewport` accessibility audit (weight 10 → every page drops
// below the CI ≥0.9 gate — the exact red check on PR #1472), and iOS ignores
// it for the deliberate pinch anyway. Instead:
//   - Android/Chromium pinch  → `touch-action: pan-x pan-y` on html (globals.css)
//   - iOS pinch               → <ZoomGuard/> prevents WebKit gesturestart
//   - iOS input focus-zoom    → 16px input floor (globals.css, !important)
// The seat-plan editor runs its own pinch and cancels WebKit's too (lib/plan-pinch.ts);
// only a guest's crowded table map lets iOS's pinch through via [data-allow-zoom]; the printed plan zooms itself.
// ⚠ Trades away WCAG 1.4.4 browser pinch-zoom by owner decision; OS-level zoom
// (iOS/Android Accessibility → Zoom) remains as the user fallback.
export const viewport: Viewport = {
  // The LIGHT browser-bar colour, unchanged. In Dark the <head> theme script swaps the tag's
  // content for the dark page (`THEME_COLOR.dark`) and restores this value on the way back — a
  // static `viewport` cannot follow a choice made in the app, and a `media` pair would follow the
  // PHONE, which the owner ruled out (2026-10-13, call 1).
  themeColor: THEME_COLOR.light,
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

function getOrigin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 💸 The booking-fee minting stamp: once per instance, AFTER this response is sent — never at
  // server start, never on anybody's wait (lib/booking-fee-minting-stamp.ts, stability sweep 2).
  scheduleBookingFeeMintingStamp();

  // Preconnect to backend origins the marketing + dashboard surfaces will
  // hit within the first second — saves the cold DNS+TCP+TLS roundtrip on
  // the first auth check and first signed-URL fetch.
  const supabaseOrigin = getOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const r2Origin = getOrigin(process.env.R2_PUBLIC_URL);

  // Two independent cached reads that gate EVERY page's render — resolve them
  // concurrently so a cold cache / post-revalidate request doesn't pay two
  // serial Singapore round-trips in the global layout. (Perf sweep 2026-07-02,
  // findings #15/#30.)
  //   • brand mark for the in-app <Logo>/<LogoMark> (owner 2026-06-10; deduped
  //     with generateMetadata's call, null → built-in gold default).
  //   • nav/icon/menu-registry slot map for the public marketing nav (label-only;
  //     SiteChrome overlays public.site-nav.* labels; fails open to code defaults).
  //   • loader settings (owner 2026-07-05; one look since 2026-12-08 — cover strength + word speed,
  //     threaded to every <SDLoader> via LoaderConfigProvider; DEFAULT on any DB error).
  //   • the app's colours by job (Admin › Colours, owner 2026-11-12) — remembered under the platform-settings tag,
  //     DEFAULT (today's colours) on any refusal. '' when nothing is saved → no <style> at all.
  const [brandSettings, navSlots, loaderConfig, appColours] = await Promise.all([
    getBrandSettings(),
    getNavSlotMap(),
    getLoaderSettings(),
    getAppColours(),
  ]);
  const appColoursCss = appColoursToCss(appColours);
  const brandMarkUrl = resolveBrandMarkUrl(brandSettings);

  return (
    <html
      lang="en-PH"
      // The <head> theme script may add `.dark` before React hydrates (Appearance = Dark on a
      // ready screen) — an attribute React did not render, on purpose.
      suppressHydrationWarning
      style={{ '--sd-veil': `${loaderConfig.veilOpacity}%` } as React.CSSProperties}
      className={`${cormorant.variable} ${fraunces.variable} ${manrope.variable} ${dmMono.variable} ${hanken.variable} ${spaceMono.variable} ${cinzel.variable} ${playfairDisplay.variable} ${greatVibes.variable} ${libreCaslon.variable} ${tangerine.variable} ${luxuriousScript.variable} ${vidaloka.variable} ${HUB_CHOICE_FACES_CLASS}`}
    >
      <head>
        {/* First of all: the browser remembers every file this page loads (lib/loaded-code.ts — what a saved page holds). */}
        <script dangerouslySetInnerHTML={{ __html: rememberEveryLoadScript }} />
        {/*
          FOUC-safe theme bootstrap — Appearance = Light · Dark (2026-10-13).
          Runs synchronously before first paint: `.dark` only for a signed-in
          person who chose it, on an app screen on the ready-list (`DARK_READY`, the
          areas swept so far; any other screen paints light); otherwise it strips any stale `.dark`.
          See _components/theme-bootstrap-script.ts and lib/appearance.ts.
        */}
        <script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} />
        {/*
          A page whose own stylesheet failed to load reloads ONCE instead of
          sitting there as raw HTML (owner saw it on /vendor-dashboard,
          2026-09-18). See lib/stylesheet-recovery.ts.
        */}
        <script dangerouslySetInnerHTML={{ __html: stylesheetRecoveryScript }} />
        {/*
          App cold-start splash gate — sets data-sn-boot before first paint on
          the first app-route / native-shell load of a session. See
          bootSplashScript above + #sn-init-splash in globals.css.
        */}
        <script dangerouslySetInnerHTML={{ __html: bootSplashScript }} />
        {/*
          Store-shell mark — sets data-store-shell on <html> before first paint
          inside the App Store / Play Store shell ONLY (never the desktop .dmg),
          so globals.css can hide every [data-coming-soon] there. See
          `storeShellMarkScript` in lib/store-shell.ts.
        */}
        <script dangerouslySetInnerHTML={{ __html: storeShellMarkScript }} />
        {/*
          iPhone text size (Dynamic Type) — in the App Store shell only, right
          after the mark above that it reads: scales the app's text to the
          person's Settings size before the first paint. See
          `appTextSizeScript` in lib/app-text-size.ts (owner ruling 2026-10-20).
        */}
        <script dangerouslySetInnerHTML={{ __html: appTextSizeScript }} />
        {/*
          Organization JSON-LD — Google Knowledge Graph + AI answer engine
          entity grounding. Renders on every public page. Page-specific JSON-LD
          (SoftwareApplication on homepage, LocalBusiness on /v/[slug], etc.)
          composes on top of this baseline entity via @id reference
          https://www.setnayan.com/#organization. See metadata block above.
        */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdText(organizationJsonLd) }}
        />
        {supabaseOrigin ? (
          <>
            <link rel="preconnect" href={supabaseOrigin} crossOrigin="anonymous" />
            <link rel="dns-prefetch" href={supabaseOrigin} />
          </>
        ) : null}
        {r2Origin ? (
          <>
            <link rel="preconnect" href={r2Origin} crossOrigin="anonymous" />
            <link rel="dns-prefetch" href={r2Origin} />
          </>
        ) : null}
        {/*
          🎨 THE APP'S COLOURS BY JOB — Admin › Colours (owner 2026-11-12). Only when a saved set differs from the code
          defaults; nothing at all otherwise. `html:not(.dark)` out-ranks the stylesheet's `:root` whatever the order
          of the two in <head>, leaves dark mode untouched, and the guest Event Hub (`.sn-editorial`) is handed back
          today's values inside the same tag. Built from parsed hexes only (`appColoursToCss`), never raw input.
        */}
        {appColoursCss ? <style id="sn-app-colours" dangerouslySetInnerHTML={{ __html: appColoursCss }} /> : null}
      </head>
      <body className="min-h-dvh bg-page font-sans text-ink antialiased">
        {/*
          App cold-start ("initialization") splash — THE loading screen (owner 2026-12-08, DECISION_LOG "LOADER NEW
          LOOK"), shown only when the head gate set data-sn-boot (first app-route / native-shell load of a session).
          Server-rendered STATIC HTML so it paints in the first frame (and in the native WebView's first paint), before
          any script: the mark draws in, the name, the tagline, the hairline bar creeping, and the one true line it
          knows ("Opening Setnayan", LOADER_STEPS.appStart). It renders the SAME face as <SDLoader> (`SdFace`), so the
          two cannot drift. AppInitSplash, once the app is ready, fills the bar, says "Ready" and cross-fades it out;
          `pointer-events: none` + the CSS failsafe mean it can never trap the app. Hidden (display:none) on every
          other surface — zero marketing impact.
        */}
        <div id="sn-init-splash" aria-hidden="true">
          <div className="sd-loader">
            <SdFace markId="sd-mark-splash" word={LOADER_STEPS.appStart[0]} />
          </div>
        </div>
        <AppInitSplash />
        {/* Native-app zoom suppression (pinch-zoom off app-wide; a guest's
            crowded table map opts back in via [data-allow-zoom]). See _components/zoom-guard.tsx. */}
        <ZoomGuard />
        {/* ONE press feel for every control the app owns (owner 2026-10-08) — one delegated listener; the guest's
            Event Hub (`.sn-editorial`) is left alone. See _components/press-feel.tsx. */}
        <PressFeel />
        <ServiceIconPlay />
        {/* 🔭 A <details> a user opens glides its summary to the pin line when it runs past the bottom (owner
            2026-11-04, app-wide) — one capture listener. See _components/reveal-on-open.ts. */}
        <RevealDetailsOnOpen />
        {/* Global top loading bar — the future-proof catch-all that shows a
            loading indicator on EVERY route navigation (incl. routes without
            their own loading.tsx, and any added later). Pure client → no
            static-generation impact. See _components/nav-progress.tsx. */}
        <NavProgress />
        {/* Photo arrives (motion standard 18 Nov 2026) — one capture listener; a photo carrying `PHOTO_ARRIVES`
            fades and settles in as it lands. Never hides a photo. See lib/photo-arrives.ts. */}
        <PhotoArrives />
        {/* Mobile bottom-nav carousel page-slide (NAV · 2026-06-21). Global
            client interceptor; drives a directional View Transition on top-level
            tab taps. No-op on desktop / reduced-motion / unsupported browsers,
            and never touches the locked BottomNav. See nav-slide-controller.tsx. */}
        <NavSlideController />
        {/* 👆 A press while any page slide runs ends the slide and reaches the button under it (owner 9 Dec 2026: "it is
            on the second click before I see them respond"). See lib/press-cuts-through-a-slide.ts. */}
        <PressCutsThroughSlides />
        {/*
          DemoModeBanner is admin-only and now a CLIENT component: it reads a
          non-httpOnly presence-hint cookie and, only when present, fetches the
          authoritative /api/demo-mode/status (which does the httpOnly-cookie +
          admin check server-side). This keeps cookies() OUT of the root layout's
          SSR path so the marketing pages can be edge-cached/ISR'd. Normal
          visitors make no request and see nothing. (Perf sweep 2026-07-02.)
        */}
        <DemoModeBanner />
        {/* 🔑 A TAB OLDER THAN THE SITE SHOULD SAY SO — at the very TOP (a live notice, one notice system 2026-11-14). We deploy every 15–25
            minutes and a page left open can break in a way that throws NOTHING
            — no exception, so no error boundary and no stale-bundle reload,
            just a blank screen that reads as an outage (it did, to the owner,
            on 2026-09-20). Mounted at the ROOT so it covers a couple's
            dashboard, a supplier's workspace AND a guest on an invitation; it
            renders null unless two different real build versions are known.
            See lib/build-version.ts. */}
        <StaleTabNotice />
        {/* SiteChrome = the ONE persistent marketing top nav, mounted once
            here so it survives page navigations (the body swaps, the nav
            stays). It self-gates to public marketing routes and renders null
            everywhere else (dashboards/admin/auth own their chrome). Sits
            inside <Providers> so it shares the same theme/brand context the
            per-page navs had. Owner 2026-06-15 "one top nav for the whole
            website". */}
        <Providers brandMarkUrl={brandMarkUrl} loaderConfig={loaderConfig}>
          {/* 🚨 THE IN-PLACE SIGN-IN IS DELIBERATELY *NOT* MOUNTED HERE.
              A provider lived at this spot for one revision and cost 0.6 KB
              gzipped in the SHARED client chunk — which `main` already fills
              to 199.8 KB of its locked 200 KB ceiling — because everything the
              root layout's client tree touches lands there, on every page, for
              every visitor including the ones who never sign in.
              Each surface now opens the panel itself via `useSignInPanel()`
              and pays for it in its own route chunk; the marketing nav reuses
              the lazily-loaded HomeOverlays chunk it already had. See
              `_components/auth/sign-in-here.tsx`. */}
          {/* ⚡ Only the `public.site-nav.*` labels it reads — the whole registry map was ~31 KB of every page's
              HTML (lib/nav-slot-pick.ts). */}
          <SiteChrome navSlots={pickNavSlots(navSlots, { prefixes: [SITE_NAV_SLOT_PREFIX] })} />
          {children}
          {/* SiteFooterChrome = the ONE persistent reskin footer, mounted
              AFTER {children} so it sits at the end of every marketing page in
              normal flow, gated by the same route predicate as SiteChrome.
              Because it survives navigations it also powers the pinned-footer
              interaction: a footer link keeps the footer riding along as a
              bottom sheet until a top-nav press slides it away (owner
              2026-07-03). */}
          <SiteFooterChrome />
          {/* 🫆 "Sign in faster next time with Face ID?" once, right after a sign-in (owner, 13 Dec 2026). A cookie
              check here; the sheet is its own chunk, fetched only then (lib/auth/face-id-offer.ts). Inside
              <Providers> for the toast. */}
          <FaceIdOfferGate />
        </Providers>
        <ClientTypeDetector />
        {/* App Store / Play Store shell only: hides links to web-only routes (lib/store-shell.ts). */}
        <StoreShellLinkGuard />
        <NativeBridge />
        {/* 📱 iPhone app only: a tapped notification opens its screen; an allowed phone keeps its APNs token fresh. */}
        <NativePushRouter />
        {/* Remembers a phone's own `?nfc-test=1` NFC opt-in from any page. */}
        <NfcTestSwitch />
        {/* 🍪 NO COOKIE BANNER (owner 2026-10-22). Setnayan sets essential cookies
            only — sign-in, security, a guest's pass, the person's own Appearance
            choice — so there is nothing optional to ask about. The guard is
            app/_components/essential-cookies-only.test.ts. */}
        {/*
          V2 Cutover Phase G — offline daemon mount (IndexedDB + SW for
          7 media services). Default OFF for pilot per CLAUDE.md
          2026-05-28 third row so the 5-20 family cohort doesn't get
          surprised by a second SW or Background Sync permission prompt.
          Flip NEXT_PUBLIC_OFFLINE_DAEMON_ENABLED='true' in env to enable.
        */}
        {envFlagEnabled(process.env.NEXT_PUBLIC_OFFLINE_DAEMON_ENABLED) ? (
          <OfflineDaemonMount />
        ) : null}
        {/*
          Registers public/sw.js. An afterInteractive script runs AFTER
          hydration, which is often after `load` has already fired — and a
          `load` listener added then never runs. Measured on prod 2026-10-02
          (headless Chromium): /login and / added the listener at
          readyState=complete and never registered the worker; /pricing, whose
          load came later, did. So register now when the page has already
          loaded, else on load. (DECISION_LOG 2026-10-02 "…AND STAYS ON THE
          PHONE": the code can only stay on the phone if the worker exists.)
        */}
        <Script id="sw-register" strategy="afterInteractive">
          {`if ('serviceWorker' in navigator) {
              var registerSw = function() {
                navigator.serviceWorker.register('/sw.js').catch(function() {});
              };
              if (document.readyState === 'complete') registerSw();
              else window.addEventListener('load', registerSw);
            }`}
        </Script>
      </body>
    </html>
  );
}
