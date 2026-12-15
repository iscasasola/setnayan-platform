'use client';

import { useState, useTransition } from 'react';
import {
  Radio,
  Server,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Square,
} from 'lucide-react';
import { CopyButton } from '@/app/_components/copy-button';
import { EncoderKeyPanel } from '@/app/_components/encoder-key-panel';
import { ProgressRing } from '@/app/_components/progress-ring';
import { forgetStreamKey } from '@/lib/desktop-stream-key';
import { goLivePanood, endPanoodBroadcast } from './actions';
import { useSaveLoader } from '@/components/sd-loader';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { END_BROADCAST_CONFIRM, GO_LIVE_CONFIRM } from '@/lib/live-studio-go-live-confirm';
import { formatCount } from '@/lib/format-number';

import { InfoTip } from '@/app/_components/info-tip';
/**
 * Live Studio Phase 1 — one-tap "Go live" + the OBS connection card.
 *
 * Client island over the server actions in ./actions.ts. When YouTube is
 * connected AND the event owns Live Studio, the couple presses ONE button and
 * Setnayan auto-creates the YouTube broadcast + RTMP stream on their own
 * channel, then hands them the OBS server URL + stream key here. They stream
 * INTO that broadcast from OBS (or the YouTube app) — Setnayan never sends
 * video bytes. Honest copy throughout: this creates the broadcast on THEIR
 * channel; the watch link goes live on the event page automatically.
 *
 * The stream key is a SECRET, server-rendered only when the host views this
 * page (the table is service-role-only). It stays masked until the couple
 * reveals it, with a copy button so a typo can't break their encoder setup.
 */

type ActiveBroadcast = {
  broadcastId: string;
  ingestionUrl: string;
  status: string;
  watchUrl: string | null;
} | null;

export function GoLiveCard({
  eventId,
  oauthReady,
  connected,
  ownsPanood,
  ownsHostedChannel,
  active,
  streamKey,
}: {
  eventId: string;
  oauthReady: boolean;
  connected: boolean;
  ownsPanood: boolean;
  // S8: does this event own the hosted-channel add-on? Decides which of the
  // three EncoderKeyPanel branches renders once we're inside the desktop
  // shell — see that component's docblock. Irrelevant in a plain browser.
  ownsHostedChannel: boolean;
  active: ActiveBroadcast;
  // Server-resolved secret — only present when there's an active broadcast and
  // the host is viewing the page. Never reaches a non-host (table is service-
  // role-only + this card is rendered inside the host-gated page). Read ONLY
  // by EncoderKeyPanel's browser path — see its docblock.
  streamKey: string | null;
}) {
  const [error, setError] = useState<string | null>(null);
  // A SUCCESS that is not the whole story. Today: cameras the pool channel could
  // not carry, which used to be counted and silently discarded — the operator
  // turned up on the day and simply never appeared. Kept separate from `error`
  // because the broadcast DID go out; this is not a failure to retry.
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const save = useSaveLoader();
  const { confirm, dialog } = useConfirm();

  // Broadcast-readiness donut ("Energy, not skin" reskin 2026-07-09). A dense,
  // legible read of the go-live status this card ALREADY derives from its
  // props — the three prerequisites (owns Live Studio · YouTube app review cleared ·
  // channel connected), or a full "Live" ring once a broadcast is active. No
  // new data: pure re-expression of state already in scope. Presentation only.
  const prerequisites = [ownsPanood, oauthReady, connected];
  const readyCount = prerequisites.filter(Boolean).length;
  const isLive = Boolean(active);
  const readinessPct = isLive
    ? 100
    : Math.round((readyCount / prerequisites.length) * 100);
  const readinessCaption = isLive
    ? 'On air'
    : readyCount === prerequisites.length
      ? 'Ready'
      : `${formatCount(readyCount)} of ${formatCount(prerequisites.length)} set`;

  // Owner 2026-11-05 (item 11): ask once before going on air — see lib/live-studio-go-live-confirm.ts.
  async function handleGoLive() {
    if (!(await confirm(GO_LIVE_CONFIRM))) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`) (`save.run` rethrows after hiding its loader).
      const result = await save
        .run(() => goLivePanood(eventId), {
          steps: ['Going live'],
          hint: 'Please wait',
        })
        .catch(() => ({ error: 'We couldn’t confirm you are on air. Check the status here before pressing again.' }));
      if ('error' in result) setError(result.error);
      else setNotice(result.notice ?? null);
      // On success the action revalidates the path → the page re-renders with
      // the active broadcast + OBS card. No client navigation needed.
    });
  }

  async function handleEnd() {
    // ⏹ Ending asks once (owner question 41, END_BROADCAST_CONFIRM).
    if (!(await confirm(END_BROADCAST_CONFIRM))) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`) (`save.run` rethrows after hiding its loader).
      const result = await save
        .run(() => endPanoodBroadcast(eventId), {
          steps: ['Ending the broadcast'],
          hint: 'Please wait',
        })
        .catch(() => ({ error: 'We couldn’t confirm the broadcast ended. Check the status here before pressing again.' }));
      if ('error' in result) setError(result.error);
      else setNotice(result.notice ?? null);
      // S8 Part C: forget whatever key Rust is holding for this broadcast —
      // a no-op outside the desktop shell. Stands in for S5's real
      // `encoder_stop` (not landed on this branch) calling this same command;
      // see stream_key.rs's docblock.
      void forgetStreamKey();
    });
  }

  return (
    <section
      aria-labelledby="go-live-heading"
      className="border-t border-ink/10 space-y-4 py-5 sm:p-6"
    >
      {dialog}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[12px] uppercase tracking-[0.2em] text-ink/70">
            Step 1b · go live in one tap
          </p>
          <h2
            id="go-live-heading"
            className="m-serif flex items-center gap-2 text-2xl tracking-tight text-ink"
          >
            <Radio aria-hidden className="h-5 w-5 text-terracotta" strokeWidth={1.75} />
            {active ? 'Your broadcast is ready' : 'Go live'}
          </h2>
          <InfoTip labelAs="p" label="One tap creates the live broadcast on your YouTube channel and puts the watch player on your event page." labelNode={<>One tap creates the live broadcast on <em>your</em> YouTube channel and puts the watch player on your event page.</>} labelClassName="text-sm text-ink/70" className="max-w-prose" align="start">
            You then stream into it from
            OBS on a laptop (server + key below) or straight from the YouTube app —
            Setnayan never touches your video, it just sets everything up for you.
          </InfoTip>
        </div>

        {/* Readiness donut — wine ring, dense status read of the props above. */}
        <div className="flex shrink-0 flex-col items-center gap-1">
          <ProgressRing pct={readinessPct} size={72} stroke={7}>
            {isLive ? (
              <span className="flex flex-col items-center gap-0.5 leading-none">
                <span
                  aria-hidden
                  className="h-1.5 w-1.5 rounded-full bg-mulberry"
                />
                <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-mulberry">
                  Live
                </span>
              </span>
            ) : (
              <span className="text-sm font-semibold text-ink">
                {readinessPct}%
              </span>
            )}
          </ProgressRing>
          <span className="text-[12px] uppercase tracking-[0.15em] text-ink/70">
            {readinessCaption}
          </span>
        </div>
      </div>

      {error ? (
        <p
          role="alert"
          className="inline-flex items-start gap-2 rounded-xl border border-danger-300/70 bg-danger-50 px-4 py-3 text-sm text-danger-900"
        >
          <AlertCircle aria-hidden className="mt-0.5 h-4 w-4" strokeWidth={1.75} />
          <span>{error}</span>
        </p>
      ) : null}

      {/* Cameras the channel could not carry. role="status" (not "alert") — the
          broadcast is live; this is a thing to fix, not a thing that failed. */}
      {notice ? (
        <p
          role="status"
          className="inline-flex items-start gap-2 rounded-xl border border-[color:var(--sn-warning)]/40 bg-[var(--sn-warning-soft)] px-4 py-3 text-sm text-[color:var(--sn-warning-deep)]"
        >
          <AlertCircle aria-hidden className="mt-0.5 h-4 w-4" strokeWidth={1.75} />
          <span>{notice}</span>
        </p>
      ) : null}

      {!active ? (
        <GoLivePrompt
          oauthReady={oauthReady}
          connected={connected}
          ownsPanood={ownsPanood}
          pending={pending}
          onGoLive={handleGoLive}
        />
      ) : (
        <ObsConnectionCard
          eventId={eventId}
          active={active}
          streamKey={streamKey}
          ownsHostedChannel={ownsHostedChannel}
          pending={pending}
          onEnd={handleEnd}
        />
      )}
    </section>
  );
}

function GoLivePrompt({
  oauthReady,
  connected,
  ownsPanood,
  pending,
  onGoLive,
}: {
  oauthReady: boolean;
  connected: boolean;
  ownsPanood: boolean;
  pending: boolean;
  onGoLive: () => void;
}) {
  // Honest gating: the button only lights up when everything's in place. Each
  // missing prerequisite gets a plain-English reason rather than a dead button.
  if (!ownsPanood) {
    return (
      <p className="rounded-xl border border-dashed border-ink/15 bg-cream/60 px-4 py-3 text-sm text-ink/70">
        Buy Live Watch for this event to unlock one-tap go-live.
      </p>
    );
  }
  if (!oauthReady) {
    return (
      <InfoTip labelAs="p" label="One-tap go-live turns on once Setnayan&rsquo;s YouTube app review clears with Google (1&ndash;4 weeks)." labelClassName="rounded-xl border border-dashed border-ink/15 bg-cream/60 px-4 py-3 text-sm text-ink/70" align="start">
        Until then you can still go live manually
        from the YouTube app and paste the link below.
      </InfoTip>
    );
  }
  if (!connected) {
    return (
      <p className="rounded-xl border border-dashed border-ink/15 bg-cream/60 px-4 py-3 text-sm text-ink/70">
        Connect your YouTube channel in step 1 first, then come back here to go
        live in one tap.
      </p>
    );
  }
  return (
    <div className="border-t border-ink/10 space-y-2 py-5">
      <button
        type="button"
        onClick={onGoLive}
        disabled={pending}
        className="ab ab-brand ab-main disabled:cursor-not-allowed"
      >
        <Radio aria-hidden className="h-4 w-4" strokeWidth={1.75} />
        {pending ? 'Creating your broadcast…' : 'Go live'}
      </button>
      <InfoTip labelAs="p" label="Creates the broadcast on your channel (unlisted, ads off) and shows your OBS connection details here." labelClassName="text-xs text-ink/70" align="start">
        Takes a few seconds.
      </InfoTip>
    </div>
  );
}

function ObsConnectionCard({
  eventId,
  active,
  streamKey,
  ownsHostedChannel,
  pending,
  onEnd,
}: {
  eventId: string;
  active: NonNullable<ActiveBroadcast>;
  streamKey: string | null;
  ownsHostedChannel: boolean;
  pending: boolean;
  onEnd: () => void;
}) {
  return (
    <div className="space-y-4 rounded-xl border border-success-200/80 bg-success-50/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
          <CheckCircle2 aria-hidden className="h-4 w-4 text-success-600" strokeWidth={2} />
          Broadcast created on your channel
        </p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-100 px-3 py-1 text-[12px] uppercase tracking-[0.15em] text-success-900">
          {active.status}
        </span>
      </div>

      <InfoTip labelAs="p" label="Point OBS (or any RTMP encoder) at the server + stream key below, press &ldquo;Start Streaming&rdquo; there, and your broadcast goes live on your event page automatically." labelClassName="text-xs text-ink/70" className="max-w-prose" align="start">
        Prefer your phone? Open the YouTube app and go
        live to the same broadcast — no copy-paste needed.
      </InfoTip>

      {/* ⭐ THE COUPLE'S OWN COPY. YouTube auto-archives every broadcast and the
          recordings card resolves a permanent watch link to it — but a watch link is
          not a file, and on a SETNAYAN-supplied channel the couple is not the channel
          owner, so YouTube Studio will not hand them one (lib/live-studio-recordings.ts
          says so in its own docblock; spec § 4k is the open question). OBS writes a
          full-quality local file from the encoder that is ALREADY RUNNING, for free.
          That makes this sentence the difference between a couple who ends the day
          holding their wedding and one who does not — so it is stated HERE, where the
          encoder is set up, not only in help text read afterwards. */}
      <InfoTip labelAs="p" label="Press &ldquo;Start Recording&rdquo; too. OBS saves a full-quality copy to your own computer while it streams" labelNode={<><strong className="font-semibold text-ink/85">Press &ldquo;Start Recording&rdquo; too.</strong>{' '} OBS saves a full-quality copy to your own computer while it streams</>} labelClassName="rounded-lg border border-terracotta/25 bg-terracotta/5 p-3 text-xs text-ink/75" className="max-w-prose" align="start">
        one extra click,
        right next to Start Streaming. You keep that file even if the broadcast drops, and if
        Setnayan supplied the channel it is the only copy you can download.
      </InfoTip>

      {/* RTMP server URL */}
      <div className="border-t border-ink/10 py-3">
        <p className="flex items-center gap-1.5 text-[12px] uppercase tracking-[0.18em] text-ink/70">
          <Server aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          RTMP server (OBS &rarr; Stream &rarr; Server)
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <code className="break-all font-mono text-sm text-ink/85">
            {active.ingestionUrl}
          </code>
          <CopyButton value={active.ingestionUrl} label="Copy" copiedLabel="Copied" />
        </div>
      </div>

      {/* Stream key — S8: three renderings (browser reveal/copy · desktop
          own-channel paste · desktop hosted-channel connect), chosen by
          EncoderKeyPanel itself from window.__TAURI__ + ownsHostedChannel.
          See that component's docblock. */}
      <EncoderKeyPanel
        eventId={eventId}
        streamKey={streamKey}
        ownsHostedChannel={ownsHostedChannel}
      />

      {/* Watch URL */}
      {active.watchUrl ? (
        <div className="border-t border-ink/10 py-3">
          <p className="text-[12px] uppercase tracking-[0.18em] text-ink/70">
            Watch URL (live on your event page)
          </p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <a
              href={active.watchUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 break-all font-mono text-sm text-terracotta hover:underline"
            >
              <ExternalLink aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
              {active.watchUrl}
            </a>
            <CopyButton value={active.watchUrl} label="Copy" copiedLabel="Copied" />
          </div>
        </div>
      ) : null}

      {/* End broadcast */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <p className="text-xs text-ink/70">
          Done streaming? Ending here closes the broadcast on YouTube and removes
          the player from your event page.
        </p>
        <button
          type="button"
          onClick={onEnd}
          disabled={pending}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-burgundy/20 bg-burgundy px-4 py-1.5 text-sm font-semibold text-cream transition-colors hover:bg-burgundy/90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Square aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
          {pending ? 'Ending…' : 'End broadcast'}
        </button>
      </div>
    </div>
  );
}
