import Link from 'next/link';
import { iosAppStoreUrl } from '@/lib/where-setnayan-runs';
import { ArrowRight, Camera, CircleAlert } from 'lucide-react';
import { createAdminClient } from '@/lib/supabase/admin';
import { DoorShell } from '@/app/_components/door/door-shell';
import { actionButtonClass } from '@/components/action-button-class';
import { AppInstallBanner } from './_components/app-install-banner';
import { JoinForwarder } from './_components/join-forwarder';

// Papic · HYBRID join (public) — `/papic/join/[token]`.
//
// One entry link for every Papic camera QR, designed to do the right thing on
// every device:
//
//   • NATIVE APP INSTALLED — the OS intercepts this URL as a Universal Link
//     (iOS) / App Link (Android) BEFORE the page loads, scoped to /papic/* in
//     apps/web/public/.well-known/{apple-app-site-association,assetlinks.json},
//     and opens the Setnayan app straight onto the capture surface. This page
//     only needs to be a valid, reachable target at that path — which it is.
//
//   • EVERYWHERE ELSE (mobile browser, desktop, PWA) — the page resolves which
//     KIND of token this is and forwards into the EXISTING web capture flow. We
//     do NOT duplicate any camera UI here:
//       – a crew SEAT token  → /papic/claim/[token]  (login-free seat claim)
//       – a guest PERSONAL QR → /papic/me/[token]    (Limited roll camera)
//     A ?kind=seat|guest hint skips the irrelevant lookup; absent, we infer it.
//
// The forward is a thin interstitial (not a hard server redirect) so the
// page-local smart install banner can paint, and so the page stays a valid
// Link target. A no-JS <meta refresh> + a visible "Continue" link make the
// camera reachable even with JavaScript disabled.
//
// PUBLIC, token-gated. We resolve the token kind on the admin client (an
// anonymous visitor can't read paparazzi_seats / guests under RLS) but NEVER
// return any row data — only a verdict on where to forward. A bad/reissued
// token lands on a friendly dead-end, never an error or a leak.

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Join the photo crew · Papic',
  description: 'Open your Papic camera and start shooting.',
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ kind?: string }>;
};

type Kind = 'seat' | 'guest';

/**
 * Resolve which existing web flow this token belongs to — without leaking any
 * row data. Tries the hinted kind first (a tiny latency win on a printed QR),
 * then falls back to probing the other table. Both reads are single indexed
 * lookups on the admin client. Returns null when the token resolves to neither
 * (reissued / deleted / never valid) so the page can show a clean dead-end.
 */
async function resolveKind(token: string, hint?: Kind): Promise<Kind | 'unreadable' | null> {
  const admin = createAdminClient();
  // 🔌 A4-71: each check answers yes / no / couldn't-read. A failed read is never folded into "no" — a link we
  // could not check is told so ("your link is fine"), not sent to whoever shared it for a new one.
  type Answer = boolean | 'unreadable';

  const isSeat = async (): Promise<Answer> => {
    try {
      const { data, error } = await admin
        .from('paparazzi_seats')
        .select('seat_id')
        .eq('claim_qr_token', token)
        .maybeSingle();
      if (error) return 'unreadable';
      return Boolean(data);
    } catch {
      return 'unreadable';
    }
  };

  const isGuest = async (): Promise<Answer> => {
    try {
      const { data, error } = await admin
        .from('guests')
        .select('guest_id')
        .eq('qr_token', token)
        .is('deleted_at', null)
        .maybeSingle();
      if (error) return 'unreadable';
      return Boolean(data);
    } catch {
      return 'unreadable';
    }
  };

  // Honor the hint first; if it doesn't resolve, fall through to the other kind
  // (a hint is an optimization, never a hard assertion).
  const order: Kind[] = hint === 'guest' ? ['guest', 'seat'] : ['seat', 'guest'];
  let unreadable = false;
  for (const kind of order) {
    const answer = kind === 'seat' ? await isSeat() : await isGuest();
    if (answer === true) return kind;
    if (answer === 'unreadable') unreadable = true;
  }
  return unreadable ? 'unreadable' : null;
}

export default async function PapicJoinPage({ params, searchParams }: Props) {
  const { token } = await params;
  const { kind: kindParam } = await searchParams;
  const cleanToken = token?.trim();
  const hint: Kind | undefined =
    kindParam === 'seat' ? 'seat' : kindParam === 'guest' ? 'guest' : undefined;

  const kind = cleanToken ? await resolveKind(cleanToken, hint) : null;

  // 🔌 A4-71: we could not check — the link is probably fine; one tap tries again.
  if (cleanToken && kind === 'unreadable') {
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <CircleAlert aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Papic
          </>
        }
        title="We couldn’t check your link just now."
        sub="Your link is probably fine. Give it a moment and try again."
      >
        <Link className={actionButtonClass('brand', { main: true, extra: '!h-11' })} href={`/papic/join/${encodeURIComponent(cleanToken)}`}>
          Try again
        </Link>
      </DoorShell>
    );
  }

  // Neither a live seat nor a live guest QR → friendly dead-end (never leak why).
  if (!cleanToken || !kind) {
    return (
      <DoorShell
        tone="dead_end"
        eyebrow={
          <>
            <CircleAlert aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Papic
          </>
        }
        title="This link isn't active."
        /* "the couple" is wrong on 15 of the 16 event types, and this branch
           has LESS event context than any other — it fires precisely when the
           token resolved to nothing, so there is no event to derive a noun
           from. "whoever sent it" is both type-neutral and the only thing we
           actually know here. */
        sub="This Papic link doesn't open a camera right now. Ask whoever sent it to re-share your link and try again."
      >
      </DoorShell>
    );
  }

  // Forward target — the EXISTING web flow for this token kind.
  const target =
    kind === 'seat'
      ? `/papic/claim/${encodeURIComponent(cleanToken)}`
      : `/papic/me/${encodeURIComponent(cleanToken)}`;

  // Store links are env-gated: empty until the owner publishes + enrolls (App
  // Store / Play). The banner degrades gracefully to an "available soon" line.
  const iosUrl = iosAppStoreUrl();
  const androidUrl = process.env.NEXT_PUBLIC_ANDROID_PLAY_STORE_URL || undefined;

  return (
    <DoorShell
      eyebrow={
        <>
          <Camera aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          Papic
        </>
      }
      title="Opening your camera…"
      sub="One tap turns your phone into a candid camera for the day. Every shot lands straight in the host's Memories — no app to install."
    >
      {/* No-JS fallback: a scanner with JS disabled still reaches the camera. */}
      <noscript>
        <meta httpEquiv="refresh" content={`0;url=${target}`} />
      </noscript>

      <AppInstallBanner iosUrl={iosUrl} androidUrl={androidUrl} />

      <Link href={target} className="button-primary w-full gap-2">
        Continue
        <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={2} />
      </Link>

      {/* Auto-forward once the banner has had a beat to paint. */}
      <JoinForwarder href={target} />
    </DoorShell>
  );
}
