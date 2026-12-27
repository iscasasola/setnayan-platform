import Link from 'next/link';
import { studioHubHref } from '@/lib/studio-hub';
import {
  ArrowUpRight,
  CheckCircle2,
  CloudUpload,
  Radio,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlink2,
} from 'lucide-react';
import {
  disconnectPhotoDelivery,
  releasePhotoDelivery,
} from '../actions';
import { ReleaseProgressPoller } from './release-progress-poller';
import {
  DriveConnectCard,
  DriveReconnectBanner,
} from '@/app/_components/drive-connect-card';
import { SubmitButton } from '@/app/_components/submit-button';
import { formatCount } from '@/lib/format-number';
import { StayForm } from '@/app/_components/stay-form';

import { InfoTip } from '@/app/_components/info-tip';
// 0009 Photo Delivery panel — wired to real OAuth + release flow.
//
// Server component. Renders one of three top-level states based on
// events.photo_delivery_status:
//
//   idle (no Drive grant or post-disconnect)
//     → Connect Drive CTA + 3-step explainer
//
//   connected | releasing | uploading | paused | complete | failed
//     → ConnectedState — connected info card + Disconnect button + state-
//       specific content (release button / progress poller / success /
//       error).
//
// Replaces the 517-line mock client-state panel that shipped pre-2026-05-20.
// The OAuth lib + lib/photo-delivery-release.ts + the API routes (start,
// callback, release, disconnect, status) were already engineering-ready;
// this rewrite hooks them up. See CLAUDE.md decision log row 446 for the
// 0009 sync-mode + relationship clarifications that preceded this work.

export type PhotoDeliveryStatus =
  | 'idle'
  | 'connected'
  | 'releasing'
  | 'uploading'
  | 'paused'
  | 'complete'
  | 'failed';

type JobRollup = {
  total_files: number;
  uploaded_files: number;
  total_bytes: number;
  uploaded_bytes: number;
  /** Files no longer to be sent when their turn came. `null`: not read. A count alone: never why, never whose. */
  left_out: number | null;
};

type Props = {
  eventId: string;
  eventName: string | null;
  eventDate: string | null;
  syncMode: 'manual_release' | 'auto_sync';
  status: PhotoDeliveryStatus;
  folderName: string | null;
  folderId: string | null;
  accountEmail: string | null;
  progressPct: number;
  failedCount: number;
  completedAt: string | null;
  releaseError: string | null;
  releaseStartedFlash: boolean;
  alreadyComplete: boolean;
  disconnectedFlash: boolean;
  /** P-03 · the Disconnect write was refused (`?disconnect_error=1`): say so, never "Drive disconnected". */
  disconnectFailed?: boolean;
  job: JobRollup | null;
  // 2026-05-20 graceful-fallback: when the Google Drive OAuth env isn't
  // set (the #19g verified-app review hasn't cleared yet), the Connect
  // Drive button degrades to a "coming soon" placeholder instead of
  // letting the couple click through to a JSON error page from the
  // /api/oauth/photo-delivery/start route.
  oauthReady: boolean;
  // True when Google rejected the stored refresh_token (oauth_grants
  // .connection_health === 'needs_reauth'). Surfaces the calm reconnect banner
  // on the connected panel instead of a stale "Connected" while uploads stall.
  needsReauth: boolean;
  // The signed-in couple's email, to surface (never block) a login≠Drive
  // account mismatch on the connected panel.
  loginEmail: string | null;
  /** 🍎 The iPhone app (lib/store-shell.ts) — "Not now" goes to the galleries there, not the More menu it does not have. */
  storeShell?: boolean;
};

export function PhotoDeliveryPanel({
  eventId,
  eventName,
  eventDate,
  syncMode,
  status,
  folderName,
  folderId,
  accountEmail,
  progressPct,
  failedCount,
  completedAt,
  releaseError,
  releaseStartedFlash,
  alreadyComplete,
  disconnectedFlash,
  disconnectFailed = false,
  job,
  oauthReady,
  needsReauth,
  loginEmail,
  storeShell = false,
}: Props) {
  const folderNamePreview = buildFolderNamePreview(eventName, eventDate);
  const disconnectFailedLine = disconnectFailed ? (
    <p
      role="alert"
      className="rounded-md border border-terracotta/30 bg-terracotta/10 px-3 py-2 text-xs text-terracotta-700"
    >
      Couldn&rsquo;t disconnect your Google Drive. It may still be connected — try again.
    </p>
  ) : null;

  if (status === 'idle') {
    return (
      <>
      {disconnectFailedLine}
      <IdleState
        eventId={eventId}
        disconnectedFlash={disconnectedFlash}
        oauthReady={oauthReady}
        storeShell={storeShell}
      />
      </>
    );
  }

  return (
    <>
    {disconnectFailedLine}
    <ConnectedState
      eventId={eventId}
      syncMode={syncMode}
      status={status}
      folderName={folderName ?? folderNamePreview}
      folderId={folderId}
      accountEmail={accountEmail}
      progressPct={progressPct}
      failedCount={failedCount}
      completedAt={completedAt}
      releaseError={releaseError}
      releaseStartedFlash={releaseStartedFlash}
      alreadyComplete={alreadyComplete}
      job={job}
      needsReauth={needsReauth}
      loginEmail={loginEmail}
    />
    </>
  );
}

/** "3 sent. 1 left out." — the counts alone: never why, never whose. */
function leftOutSentence(job: JobRollup): string {
  if (job.left_out === null) return 'We couldn’t check whether any files were left out. Refresh the page to look again.';
  return `${formatCount(job.uploaded_files)} sent. ${formatCount(job.left_out)} left out.`;
}

function buildFolderNamePreview(
  eventName: string | null,
  eventDate: string | null,
): string {
  const couple = eventName?.trim();
  const date = eventDate ? eventDate.slice(0, 10) : null;
  if (couple && date) return `Setnayan · ${couple} · ${date}`;
  if (couple) return `Setnayan · ${couple}`;
  return 'Setnayan · Your wedding';
}

/* -------------------------------------------------------------------------- */
/*  Idle state — Drive not yet connected (or just disconnected)               */
/* -------------------------------------------------------------------------- */

function IdleState({
  eventId,
  disconnectedFlash,
  oauthReady,
  storeShell,
}: {
  eventId: string;
  disconnectedFlash: boolean;
  oauthReady: boolean;
  storeShell: boolean;
}) {
  return (
    <div className="space-y-6">
      {disconnectedFlash ? (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 rounded-md bg-success-100/80 px-3 py-1.5 text-xs font-medium text-success-950"
        >
          <CheckCircle2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          Drive disconnected. The files Setnayan wrote to your Drive are still yours.
        </p>
      ) : null}

      <DriveConnectCard
        connectHref={`/api/oauth/photo-delivery/start?event_id=${encodeURIComponent(eventId)}`}
        oauthReady={oauthReady}
        headline="Keep your own copy in Google Drive"
        body={
          <>
            Your photos already live here in Setnayan — nothing to set up,
            they&rsquo;re always yours to view. Connect your Google Drive and
            we&rsquo;ll <em>also</em> drop every finished photo and clip into one
            folder you own, yours to keep forever, long after the wedding.
          </>
        }
        // 🍎 In the app the More menu is not there (#6725) — "I'll download them myself"
        // lands where the photos are, the galleries.
        deferHref={storeShell ? `/dashboard/${eventId}/galleries` : studioHubHref(eventId)}
        /* ⚠ This said "Not now — keep my photos in Setnayan", which named the
           OPPOSITE of what the branch does: declining Drive is exactly the path
           where the full-resolution originals are dropped at six months. The
           word "keep" on the decline button is the whole defect. */
        deferLabel="Not now — I'll download them myself"
      />

      <ol className="grid gap-3 sm:grid-cols-3">
        {[
          {
            n: 1,
            title: 'Connect Drive',
            body: 'One-tap OAuth. Setnayan can only touch the folder it creates — nothing else in your account.',
          },
          {
            n: 2,
            title: 'Suppliers deliver',
            body: 'Each photographer, drone team, and videographer drops their finals into your folder as they finish.',
          },
          {
            n: 3,
            title: 'Own the archive',
            /* ⚠ This promised "a 5-year backup". Setnayan holds the
               full-resolution originals for SIX MONTHS from the event's first
               capture and then drops them — and the drop sweep reads
               photo_delivery_artifacts, so it covers these vendor-delivered
               albums too, not only Papic captures. The Drive folder is what
               lasts; our copy is not. */
            body: 'Photos arrive in your Drive and stay there — that folder is yours. Setnayan holds the full-resolution originals until 3 months after your event’s last day, then keeps the 720p copy in your Memories for life.',
          },
        ].map((step) => (
          <li
            key={step.n}
            className="border-t border-ink/10 space-y-1.5 py-4"
          >
            <p className="text-[12px] uppercase tracking-[0.2em] text-terracotta">
              Step {step.n}
            </p>
            <p className="text-sm font-semibold text-ink">{step.title}</p>
            <p className="text-xs text-ink/70">{step.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Connected state — Drive linked; state-specific content inside             */
/* -------------------------------------------------------------------------- */

function ConnectedState({
  eventId,
  syncMode,
  status,
  folderName,
  folderId,
  accountEmail,
  progressPct,
  failedCount,
  completedAt,
  releaseError,
  releaseStartedFlash,
  alreadyComplete,
  job,
  needsReauth,
  loginEmail,
}: {
  eventId: string;
  syncMode: 'manual_release' | 'auto_sync';
  status: Exclude<PhotoDeliveryStatus, 'idle'>;
  folderName: string;
  folderId: string | null;
  accountEmail: string | null;
  progressPct: number;
  failedCount: number;
  completedAt: string | null;
  releaseError: string | null;
  releaseStartedFlash: boolean;
  alreadyComplete: boolean;
  job: JobRollup | null;
  needsReauth: boolean;
  loginEmail: string | null;
}) {
  const accountMismatch =
    !!accountEmail && !!loginEmail && accountEmail !== loginEmail;
  const isUploading = status === 'releasing' || status === 'uploading';
  const isComplete = status === 'complete';
  const isFailed = status === 'failed';
  const isConnectedIdle = status === 'connected' || status === 'paused';

  const leftOutLine = job && job.left_out !== 0 ? <p className="text-sm" data-files-left-out="">{leftOutSentence(job)}</p> : null;

  const driveFolderUrl = folderId
    ? `https://drive.google.com/drive/folders/${folderId}`
    : null;

  return (
    <div className="space-y-5">
      {needsReauth ? (
        <DriveReconnectBanner
          reconnectHref={`/api/oauth/photo-delivery/start?event_id=${encodeURIComponent(eventId)}`}
        />
      ) : null}

      {releaseError ? (
        <p
          role="alert"
          className="rounded-md border border-terracotta/30 bg-terracotta/10 px-3 py-2 text-xs text-terracotta-700"
        >
          Could not start release: {releaseError}
        </p>
      ) : null}
      {releaseStartedFlash && !releaseError ? (
        <p
          role="status"
          className="inline-flex items-center gap-1.5 rounded-md bg-success-100/80 px-3 py-1.5 text-xs font-medium text-success-950"
        >
          <CheckCircle2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          {alreadyComplete
            ? 'Already up to date — no new photos to release.'
            : 'Release started — uploads begin in the background.'}
        </p>
      ) : null}

      <section
        aria-label="Connected Drive folder"
        className="rounded-2xl border border-success-300/60 bg-success-50/70 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 inline-flex h-9 w-9 flex-none items-center justify-center rounded-full bg-success-200/80 text-success-900">
              <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-success-950">
                Drive connected
              </p>
              <p className="text-xs text-success-900/80">
                Folder:{' '}
                <span className="font-mono text-success-950">{folderName}</span>
              </p>
              {accountEmail ? (
                <p className="text-xs text-success-900/80">
                  Account: <span className="font-mono">{accountEmail}</span>
                </p>
              ) : null}
              {accountMismatch ? (
                <p className="text-xs text-success-900/80">
                  Not your sign-in ({loginEmail}) — that&rsquo;s fine.{' '}
                  <a
                    href={`/api/oauth/photo-delivery/start?event_id=${encodeURIComponent(eventId)}&switch=1`}
                    className="font-medium underline underline-offset-2"
                  >
                    Use a different account
                  </a>
                </p>
              ) : null}
            </div>
          </div>

          <StayForm door="photoDelivery.disconnectPhotoDelivery" action={disconnectPhotoDelivery}>
            <input type="hidden" name="event_id" value={eventId} />
            <SubmitButton
              pendingLabel="Disconnecting…"
              className="inline-flex items-center gap-1.5 rounded-md border border-success-300/70 bg-cream/60 px-3 py-1.5 text-xs font-medium text-success-950 hover:bg-cream"
            >
              <Unlink2 aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
              Disconnect
            </SubmitButton>
          </StayForm>
        </div>
      </section>

      <ModeBanner syncMode={syncMode} isUploading={isUploading} />

      {isUploading ? (
        <ReleaseProgressPoller
          eventId={eventId}
          initialPct={progressPct}
          initialUploadedFiles={job?.uploaded_files ?? 0}
          initialTotalFiles={job?.total_files ?? 0}
          initialUploadedBytes={job?.uploaded_bytes ?? 0}
          initialTotalBytes={job?.total_bytes ?? 0}
        />
      ) : null}

      {isConnectedIdle && syncMode === 'manual_release' ? (
        <section className="border-t border-ink/10 space-y-3 py-5">
          <header className="space-y-1">
            <h3 className="text-base font-semibold text-ink">
              Ready when you are
            </h3>
            <InfoTip labelAs="p" label="Setnayan is holding your photos." labelClassName="text-sm text-ink/70" className="max-w-prose" align="start">
              When you&rsquo;ve finished
              reviewing, release the full archive to your Drive in one pass.
            </InfoTip>
          </header>
          <StayForm door="photoDelivery.releasePhotoDelivery" action={releasePhotoDelivery}>
            <input type="hidden" name="event_id" value={eventId} />
            <SubmitButton
              pendingLabel="Releasing…"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-mulberry px-4 py-2 text-sm font-medium text-cream transition hover:bg-mulberry-600"
            >
              <CloudUpload aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              Release to Drive
            </SubmitButton>
          </StayForm>
        </section>
      ) : null}

      {isConnectedIdle && syncMode === 'auto_sync' ? (
        <section
          aria-label="Auto-sync active"
          className="border-t border-ink/10 py-5"
        >
          <InfoTip labelAs="p" label="Photos will land in your Drive as they arrive in Setnayan." labelClassName="text-sm text-ink/70" className="max-w-prose" align="start">
            No
            release step needed. Check this page during the event to see the
            upload count tick up.
          </InfoTip>
        </section>
      ) : null}

      {isComplete ? (
        <section className="space-y-3 rounded-2xl border border-success-300/60 bg-success-50/70 p-5">
          <header className="space-y-1">
            <p className="text-[12px] uppercase tracking-[0.2em] text-success-900/70">
              Delivery complete{completedAt ? ` · ${formatCompletedAt(completedAt)}` : ''}
            </p>
            <h3 className="text-base font-semibold text-success-950">
              {job && job.left_out !== 0 ? 'Your photos are in your Drive' : 'All photos are in your Drive'}
            </h3>
            <InfoTip labelAs="p" label="files · $ delivered.` : 'Your folder is ready.'} Your Drive folder holds the originals" labelNode={<>{job && job.uploaded_files > 0 ? `${formatCount(job.uploaded_files)} file${job.uploaded_files === 1 ? '' : 's'} · ${formatBytes(job.uploaded_bytes)} delivered.` : 'Your folder is ready.'}{' '} {/* ⚠ Was "Setnayan keeps a 5-year backup" — untrue. We hold the full-resolution originals for six months. Said here because this is the screen where a couple decides they are done. ⚠ AMENDED 2026-08-07: the fix stopped one clause too early. "The copy that lasts" told them OURS does not, and ending at "6 months" omitted the half that matters — the gallery is kept for good. Now matches the step copy at line ~221 verbatim, so the two cannot drift. Nothing is ever deleted; the full-resolution original is replaced by a compressed copy. */} Your Drive folder holds the originals</>} labelClassName="text-sm text-success-900/85" align="start">
              that folder is yours.
              Setnayan holds the full-resolution originals until 3 months after
              your event&rsquo;s last day, then keeps the 720p copy in your
              Memories for life.
            </InfoTip>
            {leftOutLine}
          </header>
          <div className="flex flex-wrap gap-2">
            {driveFolderUrl ? (
              <Link
                href={driveFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md bg-success-700 px-3 py-1.5 text-xs font-medium text-cream transition hover:bg-success-800"
              >
                <ArrowUpRight aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
                Open in Drive
              </Link>
            ) : null}
            <StayForm door="photoDelivery.releasePhotoDelivery" action={releasePhotoDelivery}>
              <input type="hidden" name="event_id" value={eventId} />
              <SubmitButton
                pendingLabel="Releasing…"
                className="inline-flex items-center gap-1.5 rounded-md border border-success-300/70 bg-cream/60 px-3 py-1.5 text-xs font-medium text-success-950 hover:bg-cream"
              >
                <RefreshCw aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
                Re-deliver new photos
              </SubmitButton>
            </StayForm>
          </div>
        </section>
      ) : null}

      {isFailed ? (
        <section className="space-y-3 rounded-2xl border border-terracotta/40 bg-terracotta/5 p-5">
          <header className="space-y-1">
            <div className="flex items-center gap-2">
              <ShieldAlert
                aria-hidden
                className="h-4 w-4 text-terracotta-700"
                strokeWidth={1.75}
              />
              <h3 className="text-base font-semibold text-terracotta-700">
                Upload failed
              </h3>
            </div>
            <p className="text-sm text-ink/75">
              {failedCount > 0
                ? `${formatCount(failedCount)} file${failedCount === 1 ? '' : 's'} couldn't make it after several retries. `
                : ''}
              Setnayan still has your photos safely in R2 — retry whenever you&rsquo;re ready.
            </p>
            {leftOutLine}
          </header>
          <StayForm door="photoDelivery.releasePhotoDelivery" action={releasePhotoDelivery}>
            <input type="hidden" name="event_id" value={eventId} />
            <SubmitButton
              pendingLabel="Retrying…"
              className="inline-flex items-center gap-1.5 rounded-md bg-mulberry px-3 py-1.5 text-xs font-medium text-cream transition hover:bg-mulberry-600"
            >
              <RefreshCw aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
              Retry upload
            </SubmitButton>
          </StayForm>
        </section>
      ) : null}
    </div>
  );
}

function ModeBanner({
  syncMode,
  isUploading,
}: {
  syncMode: 'manual_release' | 'auto_sync';
  isUploading: boolean;
}) {
  if (isUploading) return null;
  if (syncMode === 'auto_sync') {
    return (
      <p
        role="status"
        className="inline-flex items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/75"
      >
        <Radio aria-hidden className="h-3.5 w-3.5 text-terracotta" strokeWidth={1.75} />
        Live sync active · photos stream to your Drive as they land in R2
      </p>
    );
  }
  return (
    <p
      role="status"
      className="inline-flex items-center gap-1.5 rounded-md bg-ink/5 px-3 py-1.5 text-xs font-medium text-ink/75"
    >
      <ShieldCheck aria-hidden className="h-3.5 w-3.5 text-terracotta" strokeWidth={1.75} />
      Review mode · release when you&rsquo;re ready (change above)
    </p>
  );
}

function formatCompletedAt(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-PH', {
      timeZone: 'Asia/Manila',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${formatCount(bytes / 1_000_000_000, 1)} GB`;
  if (bytes >= 1_000_000) return `${formatCount(Math.round(bytes / 1_000_000))} MB`;
  return `${formatCount(Math.round(bytes / 1_000))} KB`;
}
