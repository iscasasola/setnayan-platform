import Link from 'next/link';
import { AppWindow, Globe, ShieldCheck, Zap } from 'lucide-react';
import { resolveDesktopRelease } from '@/lib/desktop-release-server';
import { DESKTOP_ENCODER_READINESS_NOTICE } from '@/lib/live-studio-readiness';
import { getNavSlotMap } from '@/lib/nav-registry';
import {
  RevealGroup,
  LineRevealH1,
  AppWindowHero,
  MagneticDownloadButton,
  PlatformCompatBanner,
} from '@/app/download/_download-motion';
import { formatCount } from '@/lib/format-number';
import { formatLongDate } from '@/lib/format-date';
import { BRAND_OG_IMAGES } from '@/lib/brand-og';
import { iosAppStoreUrl, setnayanAppJsonLd } from '@/lib/where-setnayan-runs';
import { siteOrigin } from '@/lib/site-origin';
import { jsonLdText } from '@/lib/json-ld';

// GEO Phase G5 (2026-05-28) — canonical URL + openGraph block added.
// SEO/GEO Bucket 8 (CLAUDE.md 2026-05-29 SEO/GEO Sprint row) — 1hr Vercel
// edge cache so static marketing routes serve Google's crawl rate-limit
// budget without origin pressure. Each page rebuilds at most once per hour.
// S10: also bounds how stale the R2-resolved release can be — a fresh release
// shows up within this window, never instantly and never never.
// 2026-11-12 — moved into app/(shell)/ (owner: "these are on old shells");
// the shell layout sets force-dynamic for the group, so no ISR directive here.

// 🍎 The page people reach by searching "Setnayan app download" names the iPhone app once it is listed
// (iosAppStoreUrl() — live since 2026-12-01); without it the title only ever spoke to a computer.
const HAS_IPHONE_APP = Boolean(iosAppStoreUrl());
const DOWNLOAD_TITLE = HAS_IPHONE_APP ? 'Download Setnayan for iPhone, iPad, Mac or Windows' : 'Download Setnayan for Mac or Windows';
const APP_JSON_LD = { '@context': 'https://schema.org', ...setnayanAppJsonLd(siteOrigin()) };

export const metadata = {
  title: DOWNLOAD_TITLE,
  description: HAS_IPHONE_APP
    ? 'Get the Setnayan app for iPhone and iPad on the App Store, or the desktop app for Mac or Windows that streams your event with Live Watch. Planning also works in your browser.'
    : 'The Setnayan desktop app for Mac or Windows streams your event with Live Watch. Planning needs no install — it works in your browser.',
  alternates: { canonical: '/download' },
  openGraph: {
    images: BRAND_OG_IMAGES,
    title: DOWNLOAD_TITLE,
    description: HAS_IPHONE_APP
      ? 'The Setnayan app for iPhone and iPad, and the desktop app that streams your event with Live Watch.'
      : 'The Setnayan desktop app streams your event with Live Watch. Planning needs no install.',
    url: '/download',
  },
};

function formatMb(bytes: number) {
  return `${formatCount(bytes / 1024 / 1024, 1)} MB`;
}

export default async function DownloadPage() {
  // S10: resolves from the setnayan-media R2 bucket (see lib/desktop-release.ts)
  // instead of a hardcoded object pointing at one committed .dmg. `release` is
  // `null` when R2 can't be reached or hasn't published yet — rendered as an
  // honest "not available right now" state below, never a link that 404s.
  const release = await resolveDesktopRelease();
  const mac = release?.mac.aarch64 ?? null;
  const windows = release?.windows ?? null;
  const macSizeLabel = mac ? formatMb(mac.sizeBytes) : null;
  const winSizeLabel = windows ? formatMb(windows.sizeBytes) : null;

  // Nav/icon/menu-registry overlay for the "Download for Mac" CTA label
  // (public.download.mac-api) — applied to the CTA + the step-1 instruction.
  // Label-only + fails open: this is a server component, so it can't call the
  // client-only navIconComponent — the icons stay hardcoded in code; only the
  // button text is admin-renamable from /admin/menus. href + size suffix stay in
  // code too. The page renders per request inside the shared shell (force-dynamic
  // on app/(shell)/layout.tsx), so an admin label edit shows on the next request
  // once the registry data cache busts via NAV_REGISTRY_TAG.
  const navSlots = await getNavSlotMap();
  const macDownloadLabel = navSlots['public.download.mac-api']?.label ?? 'Download for Mac';
  const winDownloadLabel = 'Download for Windows';
  // The iPhone app is named only while it is listed — the same switch every
  // other surface reads (lib/where-setnayan-runs.ts).
  const iosUrl = iosAppStoreUrl();

  return (
    <main className="min-h-dvh overflow-x-clip bg-page text-ink">
      {/* 🍎 The same app node the homepage emits (one `@id`, one helper): the page people reach by searching
          "Setnayan app download" tells search engines where the app is installed. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(APP_JSON_LD) }} />

      {/* ───────────────────────── Hero ─────────────────────────
          Airy two-column editorial split. Copy leads with a hairline eyebrow + a
          serif line-reveal headline; the floating macOS app window (the page's
          ONE motion moment) opens on the right and the Setnayan dock icon
          launch-bounces — the product story made literal. */}
      <section>
        <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1fr,1fr] lg:gap-16 lg:px-8 lg:py-28">
          <RevealGroup className="space-y-7">
            <LineRevealH1 className="text-balance text-5xl font-semibold leading-[1.02] tracking-[-0.02em] text-ink sm:text-6xl">
              Setnayan, on your Mac.
            </LineRevealH1>

            <p data-reveal-item className="max-w-md text-lg leading-relaxed text-ink/65">
              The desktop app is for streaming your event with Live Watch. Planning
              needs no install — your guest list, invitations and seating work in
              your browser.
            </p>

            {/* READINESS GATE — rendered verbatim, above both download buttons
                (S10 guard test asserts the exact string). Not a claim about the
                app in general: the OS floor for Setnayan's own future in-app
                encoder specifically. See DESKTOP_ENCODER_READINESS_NOTICE's
                docblock in lib/live-studio-readiness.ts for why this is a
                separate fact from "you need OBS today". The OBS link itself
                lives in PlatformCompatBanner just below, next to the
                best-effort per-visitor nudge, rather than mid-sentence here. */}
            <p data-reveal-item className="max-w-md text-xs leading-relaxed text-ink/50">
              {DESKTOP_ENCODER_READINESS_NOTICE}
            </p>

            <PlatformCompatBanner />

            {mac ? (
              <div data-reveal-item className="flex flex-wrap items-center gap-x-4 gap-y-3 pt-1">
                <MagneticDownloadButton href="/api/download/mac" label={macDownloadLabel} sizeLabel={macSizeLabel!} />
                {windows ? (
                  <MagneticDownloadButton
                    href="/api/download/windows"
                    label={winDownloadLabel}
                    sizeLabel={winSizeLabel!}
                    variant="secondary"
                  />
                ) : null}
                {/* 📲 The app opens this page since the owner's 2026-11-02 ruling ("let everything go live"); a line
                    pointing out of the iPhone app to the web is hidden there before first paint (`data-web-only`,
                    held by lib/the-app-never-steers-to-the-web.test.ts). The web and the desktop app keep it. */}
                <Link
                  href="https://setnayan.com"
                  data-web-only=""
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-ink/70 underline-offset-4 transition-colors hover:text-ink hover:underline"
                >
                  <Globe aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                  Use it on the web instead
                </Link>
              </div>
            ) : (
              // Honest degraded state — never a link that 404s. See
              // lib/desktop-release.ts: resolveDesktopRelease() returns null when
              // R2 hasn't published a release yet or can't be reached.
              <div data-reveal-item className="max-w-md rounded-xl bg-ink/[0.03] px-4 py-3 text-sm text-ink/65">
                The desktop download isn&rsquo;t available right now. Try again shortly
                {/* Hidden in the iPhone app (`data-web-only`) — the same rule as the link above. */}
                <span data-web-only="">
                  , or{' '}
                  <Link href="https://setnayan.com" className="text-terracotta underline-offset-4 hover:underline">
                    use Setnayan on the web
                  </Link>{' '}
                  in the meantime
                </span>
                .
              </div>
            )}

            {mac ? (
              <div data-reveal-item className="space-y-1.5 pt-1">
                {/* 🗣 WORDED FOR A VISITOR (sweep B4, 2026-10-19). This line read "V0.0.1 · 2.7 MB · APPLE SILICON ·
                    RELEASED 2026-09-14 · WINDOWS BUILD 2.9 MB" — a build number that reads as a beta, an ISO date, and
                    sizes the buttons above already carry. What a couple needs is which Mac and how fresh. */}
                <p data-download-facts="" className="text-xs text-ink/50">
                  For Apple-silicon Macs{windows ? ' and Windows 10/11' : ''} · released {formatLongDate(release!.publishedAt)}
                </p>
                {mac.notarized ? (
                  <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">
                    <ShieldCheck aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Signed &amp; notarized by Apple
                  </p>
                ) : (
                  // Truthful, not alarming: an ad-hoc-signed build opens fine on
                  // first launch with one extra click (see "First launch" below),
                  // it is simply not Apple-notarized YET (S11).
                  <p className="text-xs text-ink/50">
                    Not yet notarized by Apple, so macOS asks once the first time you open it — see &ldquo;First
                    launch&rdquo; below.
                  </p>
                )}
                {windows && !windows.signed ? (
                  <p className="text-xs text-ink/50">
                    On Windows, SmartScreen asks once the first time you run it — see &ldquo;First launch&rdquo; below.
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* 📱 ON A PHONE (2026-10-25). This page only ever spoke to a
                computer, so a phone visitor tapping Download learned nothing
                they could use. 🍎 Since the App Store listing (2026-12-01) the
                store LEADS (2026-12-08: Google's AI Overview quoted the browser
                line and said there was no iPhone app); the browser line is for
                every other phone. Unlisted, it is the browser line alone. */}
            <p data-reveal-item data-download-phone="" className="max-w-md text-sm leading-relaxed text-ink/60">
              {iosUrl ? (
                <>
                  <a href={iosUrl} className="text-terracotta underline-offset-4 hover:underline">
                    Get the app for iPhone and iPad
                  </a>{' '}
                  on the App Store. On another phone or tablet, open setnayan.com in your browser and add it to your
                  home screen.
                </>
              ) : (
                <>On a phone or tablet? Open setnayan.com in your browser and add it to your home screen.</>
              )}
            </p>
          </RevealGroup>

          <AppWindowHero />
        </div>
      </section>

      {/* ───────────────────── Why open it on your Mac ─────────────────────
          The substance the page was missing — three quiet value columns, gold
          icon + one confident line each. Hairline-topped, no boxes. */}
      <section className="border-t border-ink/8">
        <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-6 sm:py-24 lg:px-8">
          <div className="mb-14 max-w-xl space-y-3">
            <h2 className="text-3xl font-semibold tracking-[-0.01em] sm:text-4xl">
              The same Setnayan, closer to hand.
            </h2>
          </div>

          <RevealGroup stagger={0.09}>
            <div className="grid gap-12 sm:grid-cols-3 sm:gap-10">
              <Value
                icon={<AppWindow aria-hidden className="h-5 w-5" strokeWidth={1.5} />}
                title="Its own window & Dock icon"
                body="Lives in your Dock like any real Mac app. ⌘-Tab straight to it — no hunting through browser tabs."
              />
              <Value
                icon={<Zap aria-hidden className="h-5 w-5" strokeWidth={1.5} />}
                title="Opens straight to your plan"
                body="No landing page, no sign-in wall every time. Launch it and you're already inside your events."
              />
              {/*
                🔴 THIS CARD CLAIMED NOTARIZATION UNCONDITIONALLY — CTRL-B3
                build 8, fixed 2026-09-22. The hero above it is correctly
                branched on `mac.signed` and says "Not yet notarized by Apple"
                when it is not — and then this card, outside both branches, told
                the same visitor the build was "notarized by Apple". One page,
                two answers, the wrong one louder.

                🔑 GATED ON THE SAME FACT THE HERO READS, not on a second one.
                A copy of the condition is a second place for the page to
                disagree with itself; `mac?.signed` is the single fact.
              */}
              <Value
                icon={<ShieldCheck aria-hidden className="h-5 w-5" strokeWidth={1.5} />}
                title="Signed, and remembers you"
                body={
                  mac?.notarized
                    ? 'Signed with an Apple Developer ID and notarized by Apple. Sign in once — it remembers you after that.'
                    : 'Signed, and it remembers you after the first sign-in. This build is not Apple-notarized yet, so macOS asks once on first launch — see “First launch” below.'
                }
              />
            </div>
          </RevealGroup>
        </div>
      </section>

      {/* ─────────────────────── Install steps ───────────────────────
          Borderless editorial grid: oversized champagne numerals, hairline top
          rule per column, no boxes. Reads as one calm row. */}
      <section className="border-t border-ink/8">
        <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-6 sm:py-24 lg:px-8">
          <div className="mb-14 max-w-xl space-y-3">
            <h2 className="text-3xl font-semibold tracking-[-0.01em] sm:text-4xl">
              Four steps, done.
            </h2>
          </div>

          <RevealGroup stagger={0.07}>
            <ol className="grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
              <Step
                n="01"
                title="Download"
                body={
                  <>
                    Click <span className="text-ink">{macDownloadLabel}</span>. It
                    lands in your Downloads folder.
                  </>
                }
              />
              <Step
                n="02"
                title="Open the .dmg"
                body="Double-click the file. A window opens with the Setnayan icon and an Applications shortcut."
              />
              <Step
                n="03"
                title="Drag to Applications"
                body="Drop the Setnayan icon onto the Applications shortcut. That installs it."
              />
              <Step
                n="04"
                title="Open it"
                body="Eject the disk, open Applications, and launch Setnayan. Sign in once — it remembers you next time."
              />
            </ol>
          </RevealGroup>
        </div>
      </section>

      {/* ─────────────────────── Good to know ───────────────────────
          Two quiet columns separated by a hairline. No amber alert card —
          the note carries its own weight in type. */}
      <section className="border-t border-ink/8">
        <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-6 sm:py-24 lg:px-8">
          <RevealGroup stagger={0.1}>
            <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
              <Note data-reveal-item label="First launch">
                {/*
                  🔴 GATED ON `notarized`, NOT `signed` (register DSK-6, fixed
                  2026-09-22). Gatekeeper's behaviour is decided by
                  NOTARIZATION, not by a signature — `spctl` reports both facts
                  separately, and against the live build it said
                  `origin=Developer ID Application` (signed) AND
                  `source=Unnotarized Developer ID` (not notarized) in the same
                  breath.

                  These are the instructions a couple actually follows. Branched
                  on `signed`, this told them to "just double-click" a build
                  macOS refuses to open, and the paragraph below it explained the
                  reason as "because Setnayan is notarized by Apple" — which was
                  not true of the file the button hands them.
                */}
                <h3 className="text-xl font-semibold tracking-[-0.01em] text-ink">
                  {mac?.notarized ? 'Just double-click to open.' : 'One extra click, first time only.'}
                </h3>
                {mac?.notarized ? (
                  <>
                    <p className="mt-3 text-ink/65">
                      Because Setnayan is notarized by Apple, it opens like any trusted
                      Mac app — no right-click, no Gatekeeper workarounds.
                    </p>
                    <p className="mt-3 text-ink/65">
                      The first time, macOS may ask once to confirm you downloaded it
                      from the internet — click <span className="text-ink/80">Open</span>.
                      That&rsquo;s it.
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-ink/65">
                    This build isn&rsquo;t Apple-notarized yet, so macOS will warn once on first
                    open. Right-click the app in Applications and choose{' '}
                    <span className="text-ink/80">Open</span>, then confirm — after that it
                    opens normally.
                  </p>
                )}
                {windows && !windows.signed ? (
                  <p className="mt-3 text-ink/65">
                    On Windows, SmartScreen will warn too (the build isn&rsquo;t
                    code-signed yet) — click{' '}
                    <span className="text-ink/80">More info</span>, then{' '}
                    <span className="text-ink/80">Run anyway</span>.
                  </p>
                ) : null}
              </Note>

              {/* Live Watch only (owner, 24 Nov: "Copy fix NOW"): this download is the Live Watch encoder for streamers,
                  so these requirements are for streaming, not for everyone who plans on setnayan.com. Words only. */}
              <Note data-reveal-item label="For Live Watch only">
                <h3 className="text-xl font-semibold tracking-[-0.01em] text-ink">
                  Live Watch system requirements.
                </h3>
                <p className="mt-2 text-sm text-ink/65">
                  Only for streaming with Live Watch. Planning needs no install.
                </p>
                <ul className="mt-4 divide-y divide-ink/8">
                  <Req>Apple-silicon Mac (M1 or newer) on macOS 14 or later, with the Safari 26 update</Req>
                  {windows ? <Req>Or Windows 10/11 with hardware video encoding</Req> : null}
                  <Req>An internet connection — it opens your account in a native window</Req>
                </ul>
                <p className="mt-4 text-sm text-ink/55">
                  On an Intel Mac, or an older macOS? Use{' '}
                  <a
                    href="https://obsproject.com/"
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-terracotta underline-offset-4 hover:underline"
                  >
                    OBS
                  </a>{' '}
                  or{' '}
                  <Link
                    href="https://setnayan.com"
                    className="text-terracotta underline-offset-4 hover:underline"
                  >
                    setnayan.com
                  </Link>{' '}
                  instead — same experience, no install.
                </p>
              </Note>
            </div>
          </RevealGroup>
        </div>
      </section>

    </main>
  );
}

function Value({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
}) {
  return (
    <div data-reveal-item className="border-t border-ink/12 pt-6">
      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-terracotta/10 text-terracotta-700">
        {icon}
      </span>
      <h3 className="mt-5 text-lg font-semibold tracking-[-0.01em] text-ink">{title}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-ink/60">{body}</p>
    </div>
  );
}

function Step({
  n,
  title,
  body,
}: {
  n: string;
  title: string;
  body: React.ReactNode;
}) {
  return (
    <li data-reveal-item className="border-t border-ink/12 pt-5">
      <span className="block tabular-nums text-3xl font-semibold leading-none tracking-tight text-terracotta/35">
        {n}
      </span>
      <h3 className="mt-4 text-base font-semibold tracking-[-0.01em] text-ink">
        {title}
      </h3>
      <p className="mt-1.5 text-sm leading-relaxed text-ink/60">{body}</p>
    </li>
  );
}

function Note({
  label,
  children,
  ...rest
}: {
  label: string;
  children: React.ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest}>
      <p className="mb-4 text-xs font-bold uppercase tracking-[0.1em] text-[color:var(--m-slate-2)]">
        {label}
      </p>
      {children}
    </div>
  );
}

function Req({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-baseline gap-3 py-3 text-ink/70">
      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-terracotta" aria-hidden />
      <span>{children}</span>
    </li>
  );
}

