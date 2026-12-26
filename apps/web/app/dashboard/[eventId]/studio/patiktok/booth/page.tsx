import { redirectUnlessEventKeepsRetired } from '@/lib/retired-products.server';
import { getCurrentUser } from '@/lib/auth';
import { eventEntitlementClient, viewerHostsThisEvent } from '@/lib/event-entitlement-client.server';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Film,
  Sparkles,
  TriangleAlert,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { readGuestCodes } from '@/lib/guest-codes.server';
import { fetchGuestsByEvent, guestDisplayName } from '@/lib/guests';
import type { BoothGuest, BoothTable } from '../_components/tag-sheet';
import {
  PATIKTOK_VIDEO_SOFT_CAP,
  type PatiktokTemplate,
} from '@/lib/patiktok';
import {
  patiktokBoothCookieName,
  patiktokBoothLegacyCookieName,
  resolveBoothTemplates,
} from '@/lib/patiktok-booth-templates';
import { SubmitButton } from '@/app/_components/submit-button';
import { savePatiktokBoothTemplates } from '../actions';
import { BoothCapture } from '../_components/booth-capture';
import { resolveFaceTagging } from '@/lib/face-tagging-gate';
import { formatCalendarDate } from '@/lib/events';
import { PageMasthead } from '@/app/_components/page-masthead';
import { guestPhotoDisplayUrls } from '@/lib/uploads';
import { formatCount } from '@/lib/format-number';
import { StayForm } from '@/app/_components/stay-form';

import { InfoTip } from '@/app/_components/info-tip';
import { shownTableRows } from '@/lib/table-auto-name.server';
// Iteration 0017 Phase 4 — Patiktok Operator Dashboard.
//
// The booth-side surface a coordinator / operator uses at the venue. Spec
// source: 0017_patiktok.md § "Booth operator flow (at the venue)" + § "Sound
// selection — couple curates 2 templates".
//
// Phase 4 ships the dashboard SHELL — primary + backup template picker, live
// submission counter, 40-cap soft-warning, and the "Start Recording" button.
// The 40-cap is pure UX guidance under the single-SKU model (un-retire
// 2026-07-01): unlimited recordings are included, there is no per-overage
// charge. The actual camera capture flow (getUserMedia + MediaRecorder +
// face-lock + 3-sec auto-trim + retake) is Phase 4.1.
//
// Access: today this is gated to the couple via the existing dashboard layout
// (event membership check). A future "Printable booth QR" feature will mint
// a short-lived booth session token so any phone scanning the QR can access
// the dashboard without a Setnayan account — see TODO(0017-phase4.2).

export const metadata = { title: 'Patiktok Booth' };

type Props = {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{
    primary?: string;
    backup?: string;
    saved?: string;
  }>;
};

export default async function PatiktokBoothDashboard({
  params,
  searchParams,
}: Props) {
  const { eventId } = await params;
  const { primary, backup, saved } = await searchParams;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  // 🚪 A non-host gets the layout's own answer, never a crash (`viewerHostsThisEvent`, lib/event-entitlement-client.server.ts).
  if (!(await viewerHostsThisEvent(eventId))) notFound();
  // 🪦 RETIRED (owner 2026-11-20) — an event that does not already have it goes to its dashboard.
  await redirectUnlessEventKeepsRetired(eventId, 'PATIKTOK_COMPILER');

  const { data: event, error: eventError } = await supabase
    .from('events')
    .select('display_name, event_date, papic_face_mode, event_type')
    .eq('event_id', eventId)
    .maybeSingle();
  if (eventError) {
    logQueryError(
      'PatiktokBoothPage.event',
      eventError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  // Face-tag mode gate (One-Pool spec §3.4). Fail-closed to mode_b; forced to
  // mode_b for christening/debut. Gates the booth pre-fill embedder below.
  // The EFFECTIVE mode (lib/face-tagging-gate.ts): automatic when the event's
  // Papic is active (owner 2026-09-30), the couple's "off" still wins — this
  // page used to ask only what the admin set, and ignored the couple.
  const faceMode = (await resolveFaceTagging(await eventEntitlementClient(eventId), eventId)).mode;

  // Count today's submissions for soft-cap check. The spec's soft cap is
  // per-booth per-day; here we use "submissions enqueued in the last 24 h"
  // as the proxy until the real booth-session tracking lands.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  // ⚠ THIS COUNT IS A CAP, AND A REFUSED COUNT LIFTED IT. Supabase RESOLVES
  // ⚠ with { error } rather than throwing, so a refusal arrived as
  // ⚠ `count: null`, `?? 0` read as "nothing rendered today", and the daily
  // ⚠ soft cap could never fire. A cap that fails open is not a cap.
  const { count: submissionsCount, error: submissionsCountError } = await supabase
    .from('patiktok_render_jobs')
    .select('job_id', { count: 'exact', head: true })
    .eq('event_id', eventId)
    .gte('enqueued_at', since);
  if (submissionsCountError) {
    logQueryError(
      'PatiktokBoothPage.submissionsToday',
      submissionsCountError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  const submissionsMeasured = !submissionsCountError && submissionsCount !== null;
  // 🔴 A REFUSED COUNT IS NOT A QUIET BOOTH. Unread, there is no figure, no "N left" and no cap — the strip says it
  // could not count (`CapacityStrip`'s `measured`), never "0 / 40 · 40 left before soft cap".
  const submissions = submissionsMeasured ? submissionsCount : null;
  const remaining = submissions === null ? null : Math.max(0, PATIKTOK_VIDEO_SOFT_CAP - submissions);
  const overCap = submissions !== null && submissions >= PATIKTOK_VIDEO_SOFT_CAP;

  // Guest + table lists power the booth tag sheet (pick-from-list / scan place
  // card / scan table QR). Resolved server-side, client-side matched by token.
  // 🔗 A place card is matched by its code, which only somebody who may work a desk is handed (as at check-in).
  const [guestRows, codes] = await Promise.all([
    fetchGuestsByEvent(supabase, eventId),
    limitedHelperRefusal(eventId, 'guest_list').then((no) => (no ? null : readGuestCodes(supabase, eventId))),
  ]);
  // ⚠ RESOLVE THE REF — see the note in the check-in desk. A raw `r2://` in an
  // <img src> is a broken-image glyph, and this sheet is used at the booth, on a
  // phone, by somebody trying to identify a guest by their face.
  const photoDisplayUrls = await guestPhotoDisplayUrls(guestRows, eventId);
  const guests: BoothGuest[] = guestRows.map((g) => ({
    guestId: g.guest_id,
    name: guestDisplayName(g),
    qrToken: codes?.get(g.guest_id) ?? null,
    photoUrl: g.photo_url ? photoDisplayUrls[g.photo_url] ?? null : null,
  }));
  const [{ data: tableRows, error: tableRowsError }, shownNames] = await Promise.all([
    supabase
      .from('event_tables')
      .select('table_id, public_id, table_label, qr_token')
      .eq('event_id', eventId)
      .order('sort_order', { ascending: true }),
    // 🪑 The name each table SHOWS (the ONE reader, `tableDisplayNames` — lib/table-auto-name.ts).
    shownTableRows(supabase, eventId),
  ]);
  if (shownNames.error) logQueryError('PatiktokBoothPage.shownNames', shownNames.error, { event_id: eventId }, 'graceful_degrade');
  const shownById = new Map((shownNames.data ?? []).map((r) => [r.table_id, r.table_label]));
  if (tableRowsError) {
    logQueryError(
      'PatiktokBoothPage.tables',
      tableRowsError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  const tables: BoothTable[] = (tableRows ?? []).map((t) => ({
    tableId: t.table_id as string,
    label: shownById.get(t.table_id as string) ?? (t.table_label as string),
    publicId: t.public_id as string,
    qrToken: t.qr_token as string,
  }));

  // Does this event have consented face enrollments (Papic on)? Gates the
  // booth's one-shot face pre-fill so we never load the face model for an
  // event that has nothing to match against.
  // ⚖ Fails closed on purpose: no face model is loaded when we cannot tell
  // ⚖ whether anybody consented to being matched. Logged so the pre-fill going
  // ⚖ quiet leaves a trace instead of looking like "nobody consented".
  const { count: faceEnrollCount, error: faceEnrollCountError } = await supabase
    .from('guest_face_enrollments')
    .select('guest_id', { count: 'exact', head: true })
    .eq('event_id', eventId)
    .is('revoked_at', null)
    .not('face_vector', 'is', null);
  if (faceEnrollCountError) {
    logQueryError(
      'PatiktokBoothPage.faceEnrollments',
      faceEnrollCountError,
      { event_id: eventId },
      'graceful_degrade',
    );
  }
  const faceEnabled = !faceEnrollCountError && (faceEnrollCount ?? 0) > 0;

  // The SAVED pick (audit 2026-09-29: it never saved). An explicit
  // ?primary=&backup= still wins for older links; otherwise the pick this device
  // saved via savePatiktokBoothTemplates; otherwise the catalogue's first two.
  const jar = await cookies();
  const { primary: primaryTemplate, backup: backupTemplate } = resolveBoothTemplates({
    primaryParam: primary,
    backupParam: backup,
    saved: jar.get(patiktokBoothCookieName(eventId))?.value ?? jar.get(patiktokBoothLegacyCookieName(eventId))?.value ?? null,
  });

  return (
    <section className="space-y-6">
      <Link
        href={`/dashboard/${eventId}/studio/patiktok`}
        className="inline-flex items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        Back to Patiktok Memories
      </Link>

      <PageMasthead
        titleNode={
          <>
            {event?.display_name ?? 'Your event'}
            {event?.event_date ? (
              <span>
                · {formatCalendarDate(event.event_date, { dateStyle: 'long' })}
              </span>
            ) : null}
          </>
        }
      />

      {saved ? (
        <p
          role="status"
          className="inline-flex items-center gap-2 rounded-2xl bg-success-50 px-4 py-3 text-sm text-success-900"
        >
          <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          Saved — {primaryTemplate.name} is your primary, {backupTemplate.name} your backup.
        </p>
      ) : null}

      <CapacityStrip
        measured={submissionsMeasured}
        submissions={submissions}
        remaining={remaining}
        overCap={overCap}
      />

      <TemplatesGrid
        eventId={eventId}
        primary={primaryTemplate}
        backup={backupTemplate}
      />

      <RecordCTA
        eventId={eventId}
        primaryTemplate={primaryTemplate}
        guests={guests}
        tables={tables}
        faceEnabled={faceEnabled}
        faceMode={faceMode}
      />

      <OperatorTips />
    </section>
  );
}

function CapacityStrip({
  measured,
  submissions,
  remaining,
  overCap,
}: {
  /** Did the last-24-h count answer? `false` → the strip says it could not count: no figure, no "N left", no pill. */
  measured: boolean;
  submissions: number | null;
  remaining: number | null;
  overCap: boolean;
}) {
  const counted = measured && submissions !== null && remaining !== null;
  return (
    <section
      className={`space-y-3 p-5 ${
        counted && overCap
          ? 'rounded-2xl border border-warn-300/70 bg-warn-50/80'
          : 'sn-tile'
      }`}
      data-booth-capacity={counted ? 'counted' : 'unread'}
    >
      {counted ? (
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="sn-eye">
              Day&rsquo;s capture count (last 24 h)
            </p>
            <p className="mt-1 inline-flex items-baseline gap-2">
              <span className="text-3xl font-semibold tracking-tight">
                {formatCount(submissions)}
              </span>
              <span className="text-[13px] tabular-nums text-ink/70">
                / {formatCount(PATIKTOK_VIDEO_SOFT_CAP)}
              </span>
            </p>
          </div>
          <span
            className={
              overCap
                ? 'inline-flex items-center gap-1.5 rounded-full bg-warn-200/60 px-2.5 py-1 text-[12px] font-medium text-warn-900'
                : 'inline-flex items-center gap-1.5 rounded-full bg-success-100 px-2.5 py-1 text-[12px] font-medium text-success-900'
            }
          >
            {overCap ? (
              <TriangleAlert aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            ) : (
              <CheckCircle2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            )}
            {overCap ? 'Past the soft cap' : `${formatCount(remaining)} left before soft cap`}
          </span>
        </div>
      ) : (
        <div>
          <p className="sn-eye">
            Day&rsquo;s capture count (last 24 h)
          </p>
          <p className="mt-1 text-sm text-ink/70" role="status">
            Couldn&rsquo;t read today&rsquo;s count. Refresh to try again.
          </p>
        </div>
      )}

      <InfoTip labelAs="p" label="The -video soft cap is calibrated to ~20% participation across 200 guests" labelNode={<>The {PATIKTOK_VIDEO_SOFT_CAP}-video soft cap is calibrated to ~20% participation across 200 guests</>} labelClassName="text-[12px] text-ink/70" align="start">
        it&rsquo;s pacing guidance, not a hard
        stop. Keep recording past it whenever the crowd&rsquo;s energy is high;
        there&rsquo;s no extra charge.
      </InfoTip>
    </section>
  );
}

function TemplatesGrid({
  eventId,
  primary,
  backup,
}: {
  eventId: string;
  primary: PatiktokTemplate;
  backup: PatiktokTemplate;
}) {
  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <TemplateSlot
        eventId={eventId}
        template={primary}
        role="primary"
        otherSlug={backup.slug}
      />
      <TemplateSlot
        eventId={eventId}
        template={backup}
        role="backup"
        otherSlug={primary.slug}
      />
      <StayForm door="patiktok.savePatiktokBoothTemplates" action={savePatiktokBoothTemplates} className="sm:col-span-2">
        {/* The swap SAVES — it used to be a link that changed the URL only. */}
        <input type="hidden" name="event_id" value={eventId} />
        <input type="hidden" name="primary" value={backup.slug} />
        <input type="hidden" name="backup" value={primary.slug} />
        <SubmitButton
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/10 hover:text-ink disabled:opacity-70"
          pendingLabel="Saving…"
        >
          ↔ Swap primary and backup
        </SubmitButton>
      </StayForm>
    </section>
  );
}

function TemplateSlot({
  eventId,
  template,
  role,
  otherSlug,
}: {
  eventId: string;
  template: PatiktokTemplate;
  role: 'primary' | 'backup';
  otherSlug: string;
}) {
  const browseHref = `/dashboard/${eventId}/studio/patiktok?role=${role}&other=${otherSlug}`;
  return (
    <article
      className={`flex flex-col gap-2 p-4 ${
        role === 'primary'
          ? 'rounded-2xl border border-terracotta/40 bg-terracotta/5'
          : 'sn-tile'
      }`}
    >
      <header className="flex items-baseline justify-between gap-2">
        <p className="sn-eye">
          {role === 'primary' ? 'Primary template' : 'Backup template'}
        </p>
        <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[12px] uppercase tracking-[0.15em] text-ink/70">
          {template.defaultDurationSec}s
        </span>
      </header>
      <h2 className="text-lg font-semibold tracking-tight">{template.name}</h2>
      <p className="text-xs text-ink/70">{template.bestFor}</p>
      <p className="text-xs text-ink/70">{template.vibe}</p>
      <Link
        href={browseHref}
        className="mt-auto inline-flex items-center justify-center gap-1.5 rounded-md border border-ink/15 bg-cream px-3 py-1.5 text-xs font-medium text-ink/70 hover:border-terracotta/40 hover:text-terracotta-700-700"
      >
        Change {role === 'primary' ? 'primary' : 'backup'}
      </Link>
    </article>
  );
}

function RecordCTA({
  eventId,
  primaryTemplate,
  guests,
  tables,
  faceEnabled,
  faceMode,
}: {
  eventId: string;
  primaryTemplate: PatiktokTemplate;
  guests: BoothGuest[];
  tables: BoothTable[];
  faceEnabled: boolean;
  faceMode: import('@/lib/papic-face-mode').PapicFaceMode;
}) {
  return (
    <div className="space-y-3">
      <BoothCapture
        eventId={eventId}
        template={{
          slug: primaryTemplate.slug,
          name: primaryTemplate.name,
          defaultDurationSec: primaryTemplate.defaultDurationSec,
        }}
        guests={guests}
        tables={tables}
        faceEnabled={faceEnabled}
        faceMode={faceMode}
      />
      <Link
        href={`/dashboard/${eventId}/studio/patiktok/${primaryTemplate.slug}`}
        className="inline-flex items-center justify-center gap-2 rounded-md border border-ink/15 bg-cream px-4 py-2.5 text-sm font-medium text-ink/70 hover:border-terracotta/40 hover:text-terracotta-700-700"
      >
        <Film className="h-4 w-4" strokeWidth={1.75} />
        Preview template + queue render
      </Link>
      {/* TODO(0017-phase5.2) — external display dual-view: Presentation API +
          split / PIP layouts for HDMI / AirPlay / Chromecast.
          ⚠ This was RENDERED TO THE COUPLE as on-screen text, literally including
          the word TODO and the phase code. A paying Patiktok owner is redirected
          straight onto this page, so they read an engineering note on a paid
          product on the day of their party. The repo's own copy rule — stated in
          two files — is: no "TODO", no "skeleton", no "placeholder" text
          user-visible. A note about unbuilt work belongs in a comment. */}
    </div>
  );
}

function OperatorTips() {
  return (
    <section className="space-y-3 rounded-2xl border border-warn-200/60 bg-warn-50/60 p-4">
      <p className="inline-flex items-center gap-1.5 text-sm font-medium text-warn-900">
        <Sparkles className="h-4 w-4" strokeWidth={1.75} />
        Operator tips
      </p>
      <ul className="ml-4 list-disc space-y-1 text-sm text-warn-900/85">
        <li>
          Run the booth from a phone signed in to this event — if it runs out
          of battery, sign in on another phone and open this page again.
        </li>
        <li>
          Two templates max — keep the primary on top, backup ready to swap
          if a song&rsquo;s not landing.
        </li>
        <li>
          The 40-cap is calibrated to ~20% participation across 200 guests —
          pacing guidance only. Big-energy events routinely break it; keep
          recording, there&rsquo;s no hard stop and no overage charge.
        </li>
      </ul>
      {/* TODO(0017-phase4.2) — printable booth QR: mint a per-booth session token
          and email a print-ready PDF. Same as above: this rendered to the couple
          as visible text including the phase code. */}
    </section>
  );
}
