'use client';

/**
 * 📮 THE SOCIAL QUEUE, ONE POST AT A TIME (owner 29 Nov 2026: "fix this page to have a better way to view and manage
 * the upcoming posts" → "maybe see them 1 post at a time? status? or find the best simplest way" → on the prototype
 * `social-queue-proto` Option A: "OK, build it").
 *
 *   • ONE TOP LINE — the Autopublish switch (saves on tap; turning it ON asks first), "First in line", and four count
 *     chips (queued · held by Facebook · failed · no photo yet) that filter what ‹ › steps through;
 *   • ONE POST IS THE PAGE — ‹ › step through the queue; the post's actions sit above a Facebook-style preview
 *     (caption with See more, swipeable photos with "3/10");
 *   • A "Next 3 weeks" GRID (days × slots) is only for jumping to a post.
 *
 * The actions are the shipped ones (their confirm texts and flash messages unchanged). NEW: "Move…" (to a free slot,
 * or swap with another post — postSocialPostNow op=move|swap) and "Add photo" (updateSocialPostBody op=photo, the
 * file going straight to R2 through /api/upload). What is allowed is lib/social/queue-view.ts + the governor.
 */
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { ConfirmForm } from '@/app/_components/confirm-form';
import { SubmitButton } from '@/app/_components/submit-button';
import { Sheet } from '@/app/_components/sheet';
import {
  postSocialPostNow,
  pullSocialPost,
  retrySocialPost,
  updatePublishSettings,
  updateSocialPostBody,
} from '@/app/admin/social-queue/actions';
import {
  FILTER_LABEL,
  QUEUE_FILTERS,
  dayLabel,
  filterCounts,
  firstInLine,
  freeSlotsFor,
  gridWeeks,
  hasNoPhoto,
  hourLabel,
  openingPost,
  phHour,
  stepFrom,
  steppingOrder,
  swapCandidatesFor,
  whenLabel,
  type QueueFilter,
  type QueuePost,
} from '@/lib/social/queue-view';

export type PublishSwitches = { autopublish: boolean; facebook: boolean; instagram: boolean; tiktok: boolean };

type Props = {
  posts: QueuePost[];
  /** null = the settings row could not be read: the switch is withheld (a save would write defaults over it). */
  settings: PublishSwitches | null;
  /** The channels a Post now hits (enabled AND configured), named on its button. */
  channels: string[];
  /** Today, in Manila (YYYY-MM-DD) — the grid's first day. */
  startDay: string;
  nowIso: string;
  /** The post to open on (`?at=` after a save). */
  openOn: string | null;
  /** The queue read failed: say so, never an empty queue. */
  loadFailed: boolean;
  pullWindowHours: number;
  gateDays: number;
};

const btn = 'inline-flex min-h-11 items-center justify-center rounded-md px-4 text-sm font-semibold transition-transform active:scale-[0.97]';
const quiet = `${btn} bg-ink/[0.06] text-ink hover:bg-ink/10`;
const stop = `${btn} border border-danger-600/30 text-danger-700 hover:bg-danger-50`;

export function SocialQueueOnePost(props: Props) {
  const { posts, settings, channels, startDay, nowIso, openOn, loadFailed } = props;
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const [filter, setFilter] = useState<QueueFilter | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(() => openingPost(posts, openOn)?.post_id ?? null);
  const [sheet, setSheet] = useState<'move' | 'edit' | null>(null);
  const viewerRef = useRef<HTMLElement>(null);

  const order = useMemo(() => steppingOrder(posts, filter), [posts, filter]);
  const current = order.find((p) => p.post_id === currentId) ?? openingPost(posts, null, filter);
  const index = current ? order.findIndex((p) => p.post_id === current.post_id) : -1;
  const counts = useMemo(() => filterCounts(posts), [posts]);
  const next = useMemo(() => firstInLine(posts), [posts]);

  function go(id: string, scroll = false) {
    setCurrentId(id);
    if (scroll && typeof window !== 'undefined' && window.innerWidth < 1280) {
      viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  function step(d: -1 | 1) {
    if (!current) return;
    const n = stepFrom(posts, current.post_id, d, filter);
    if (n) go(n.post_id);
  }
  // ← → step through the posts (not while typing, not with a sheet open).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheet || /INPUT|TEXTAREA|SELECT/.test((document.activeElement?.tagName ?? '').toUpperCase())) return;
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function pickFilter(f: QueueFilter) {
    const nextFilter = filter === f || counts[f] === 0 ? null : f;
    setFilter(nextFilter);
    const first = openingPost(posts, null, nextFilter);
    if (nextFilter && first) setCurrentId(first.post_id);
  }

  return (
    <div className="select-none">
      {/* ── The one top line ── */}
      <section
        aria-label="Autopilot"
        className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border border-ink/10 bg-white px-4 py-3 xl:flex-nowrap"
      >
        {settings ? (
          <AutopublishSwitch settings={settings} />
        ) : (
          <p role="alert" className="text-sm text-danger-700">
            Couldn&apos;t read the publish settings — refresh to try again.
          </p>
        )}
        <div className="min-w-0 flex-[1_1_220px] text-sm text-ink/80">
          {next ? (
            <>
              {settings?.autopublish ? 'Next out: ' : 'Nothing goes out while this is off. First in line: '}
              <button
                type="button"
                onClick={() => go(next.post_id, true)}
                className="min-h-11 text-left font-semibold text-link underline underline-offset-4"
              >
                {whenLabel(next.scheduled_for)}
              </button>
            </>
          ) : loadFailed ? null : (
            'Nothing queued.'
          )}
        </div>
        <div className="-mx-4 flex flex-[1_1_100%] gap-2 overflow-x-auto px-4 [scrollbar-width:none] min-w-0 xl:mx-0 xl:flex-[0_1_auto] xl:flex-wrap xl:justify-end xl:overflow-visible xl:px-0">
          {QUEUE_FILTERS.map((f) => {
            const n = counts[f];
            const on = filter === f;
            const tone = on
              ? 'bg-ink text-white'
              : f === 'failed' && n
                ? 'bg-danger-50 text-danger-700'
                : f === 'nophoto' && n
                  ? 'bg-warn-50 text-warn-800'
                  : 'bg-ink/[0.06] text-ink';
            const dot = on ? 'bg-white' : f === 'held' ? 'bg-link' : f === 'failed' ? 'bg-danger-600' : f === 'nophoto' ? 'bg-warn-600' : 'bg-ink/50';
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                onClick={() => pickFilter(f)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-transform active:scale-[0.97] ${tone}`}
              >
                <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
                <span className="tabular-nums">{loadFailed ? '—' : n}</span> {FILTER_LABEL[f]}
              </button>
            );
          })}
        </div>
      </section>

      {loadFailed ? (
        <p role="alert" className="rounded-card bg-[var(--sn-warning-soft)] p-6 text-center text-sm text-ink">
          Couldn&rsquo;t load this — refresh to try again.
        </p>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,500px)_max-content] xl:items-start">
          <section ref={viewerRef} aria-live="polite" className="scroll-mt-4">
            {current ? (
              <Viewer
                key={current.post_id}
                post={current}
                index={index}
                total={order.length}
                filter={filter}
                autopublish={settings?.autopublish ?? false}
                channels={channels}
                now={now}
                onStep={step}
                onMove={() => setSheet('move')}
                onEdit={() => setSheet('edit')}
                pullWindowHours={props.pullWindowHours}
                gateDays={props.gateDays}
              />
            ) : (
              <p className="py-6 text-sm text-ink/70">Nothing queued.</p>
            )}
          </section>
          <aside className="min-w-0 xl:sticky xl:top-4 xl:max-w-full xl:overflow-x-auto">
            <h2 className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">Next 3 weeks</h2>
            <JumpGrid posts={posts} startDay={startDay} now={now} currentId={current?.post_id ?? null} filter={filter} onGo={(id) => go(id, true)} />
          </aside>
        </div>
      )}

      {current && sheet === 'move' ? <MoveSheet post={current} posts={posts} now={now} onClose={() => setSheet(null)} /> : null}
      {current && sheet === 'edit' ? <EditSheet post={current} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

// ── The Autopublish switch ──────────────────────────────────────────────────

/** Saves on tap. Turning it ON asks first (Facebook takes the coming week onto its schedule). */
function AutopublishSwitch({ settings }: { settings: PublishSwitches }) {
  const on = settings.autopublish;
  const fields = (
    <>
      {!on ? <input type="hidden" name="autopublish_enabled" value="on" /> : null}
      {settings.facebook ? <input type="hidden" name="facebook_enabled" value="on" /> : null}
      {settings.instagram ? <input type="hidden" name="instagram_enabled" value="on" /> : null}
      {settings.tiktok ? <input type="hidden" name="tiktok_enabled" value="on" /> : null}
      <SwitchButton on={on} />
    </>
  );
  if (on) return <form action={updatePublishSettings}>{fields}</form>;
  return (
    <ConfirmForm
      action={updatePublishSettings}
      title="Turn Autopublish on?"
      confirmLabel="Turn on"
      destructive={false}
      message="Facebook takes the coming week of posts onto its schedule and posts each one at its slot."
    >
      {fields}
    </ConfirmForm>
  );
}

function SwitchButton({ on }: { on: boolean }) {
  const { pending } = useFormStatus();
  return (
    <span className="inline-flex flex-col">
      <button
        type="submit"
        role="switch"
        aria-checked={on}
        disabled={pending}
        className="inline-flex min-h-11 items-center gap-3 font-semibold text-ink"
      >
        <span
          aria-hidden
          className={`relative h-7 w-[46px] shrink-0 rounded-full transition-colors ${on ? 'bg-terracotta' : 'bg-ink/20'} ${pending ? 'opacity-60' : ''}`}
        >
          <span
            className={`absolute left-[3px] top-[3px] h-[22px] w-[22px] rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[18px]' : ''}`}
          />
        </span>
        Autopublish {on ? 'ON' : 'OFF'}
      </button>
      {pending ? (
        <span role="status" className="text-xs text-ink/70">
          {on ? 'Saving — taking the posts back from Facebook…' : 'Saving…'}
        </span>
      ) : null}
    </span>
  );
}

// ── The one post ────────────────────────────────────────────────────────────

function Viewer({
  post,
  index,
  total,
  filter,
  autopublish,
  channels,
  now,
  onStep,
  onMove,
  onEdit,
  pullWindowHours,
  gateDays,
}: {
  post: QueuePost;
  index: number;
  total: number;
  filter: QueueFilter | null;
  autopublish: boolean;
  channels: string[];
  now: Date;
  onStep: (d: -1 | 1) => void;
  onMove: () => void;
  onEdit: () => void;
  pullWindowHours: number;
  gateDays: number;
}) {
  const hour = post.scheduled_for ? hourLabel(phHour(post.scheduled_for)) : '';
  const gateFuture = post.publish_after ? new Date(post.publish_after).getTime() > now.getTime() : false;
  const pill =
    post.status === 'failed'
      ? { cls: 'bg-danger-50 text-danger-700', label: 'Failed', plain: `Did not post · ${whenLabel(post.scheduled_for)}` }
      : post.status === 'scheduled_on_fb'
        ? {
            cls: 'bg-link/10 text-link',
            label: 'Held by Facebook',
            plain: autopublish ? `Facebook posts it at ${hour}` : 'Autopublish is off, and Facebook still holds it',
          }
        : post.status === 'publishing'
          ? { cls: 'bg-ink/[0.07] text-ink', label: 'Publishing', plain: post.cutOff ? 'The hand-off to Facebook was cut off' : 'Going out now' }
          : {
              cls: 'bg-ink/[0.07] text-ink',
              label: 'Queued',
              plain: !post.scheduled_for ? 'Waits for a slot' : autopublish ? `Goes to Facebook for ${hour}` : 'Waits for Autopublish',
            };

  return (
    <div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Previous post" disabled={index <= 0} onClick={() => onStep(-1)} className={stepBtn}>
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="text-lg font-bold tracking-tight text-ink">{whenLabel(post.scheduled_for)}</p>
          <p className="text-xs tabular-nums text-ink/70">
            {index + 1} of {total}
            {filter ? ` · ${FILTER_LABEL[filter]}` : ''}
          </p>
        </div>
        <button type="button" aria-label="Next post" disabled={index >= total - 1} onClick={() => onStep(1)} className={stepBtn}>
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Pill cls={pill.cls}>{pill.label}</Pill>
        {hasNoPhoto(post) ? <Pill cls="bg-warn-50 text-warn-800">No photo yet</Pill> : null}
        <span className="text-[13px] text-ink/70">{pill.plain}</span>
      </div>
      {post.status === 'failed' ? (
        <p className="mt-2 rounded-md bg-danger-50 px-3 py-2 text-xs text-danger-700 [overflow-wrap:anywhere]">
          <span className="font-medium">Dispatch error:</span> {post.error || 'No error detail recorded.'}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <Actions post={post} channels={channels} gateFuture={gateFuture} onMove={onMove} onEdit={onEdit} pullWindowHours={pullWindowHours} gateDays={gateDays} />
      </div>

      <p className="mt-4 flex flex-wrap items-baseline gap-2 text-[13px] text-ink/70">
        <b className="font-semibold text-ink">{post.title || firstLine(post.body) || 'Untitled post'}</b>
        <span>· {post.source}</span>
      </p>
      <FacebookPreview post={post} />
    </div>
  );
}

const stepBtn =
  'grid h-11 w-11 shrink-0 place-items-center rounded-full border border-ink/10 bg-white transition-transform active:scale-[0.94] disabled:opacity-35';

function Pill({ cls, children }: { cls: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${cls}`}>
      <span className="h-[7px] w-[7px] rounded-full bg-current" aria-hidden />
      {children}
    </span>
  );
}

function Actions({
  post,
  channels,
  gateFuture,
  onMove,
  onEdit,
  pullWindowHours,
  gateDays,
}: {
  post: QueuePost;
  channels: string[];
  gateFuture: boolean;
  onMove: () => void;
  onEdit: () => void;
  pullWindowHours: number;
  gateDays: number;
}) {
  const id = <input type="hidden" name="post_id" value={post.post_id} />;
  if (post.status === 'failed') {
    return (
      <>
        <form action={retrySocialPost} className="flex flex-[1_1_auto]">
          {id}
          <SubmitButton pendingLabel="Retrying…" className={`${btn} button-primary w-full`}>
            Retry
          </SubmitButton>
        </form>
        <ConfirmForm action={pullSocialPost} title="Stop this post?" confirmLabel="Pull" message="This failed post won't be retried or recomposed. You can't undo a pull.">
          {id}
          <SubmitButton pendingLabel="Pulling…" className={stop}>
            Pull
          </SubmitButton>
        </ConfirmForm>
      </>
    );
  }
  if (post.status === 'publishing') {
    if (!post.cutOff) return <p className="animate-pulse text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">publishing…</p>;
    return (
      <ConfirmForm action={pullSocialPost} title="Stop this post?" confirmLabel="Pull" message="This post won't be published and the sweep won't recompose it. You can't undo a pull.">
        {id}
        <SubmitButton pendingLabel="Pulling…" className={stop}>
          Pull
        </SubmitButton>
      </ConfirmForm>
    );
  }
  const held = post.status === 'scheduled_on_fb';
  return (
    <>
      {/* Post-now skips the hold window but NEVER the content gate — a couple's event-date + 7d is not overridable. */}
      {!held && !gateFuture ? (
        <ConfirmForm
          action={postSocialPostNow}
          title="Publish this post now?"
          confirmLabel="Post now"
          destructive={false}
          className="flex flex-[1_1_auto]"
          message={
            <span>
              Posts immediately to <span className="font-medium">{channels.length ? channels.join(' + ') : 'no active channels'}</span> and clears
              the {pullWindowHours}-hour pull window. The content gate (event date + {gateDays} days) still applies.
              <span className="mt-2 block rounded border border-ink/10 bg-ink/[0.03] px-2 py-1 text-ink/70">
                “{firstLine(post.body) || post.title || 'Untitled post'}”
              </span>
            </span>
          }
        >
          {id}
          <SubmitButton pendingLabel="Posting…" className={`${btn} button-primary w-full`}>
            {channels.length ? `Post now → ${channels.join(' + ')}` : 'Post now'}
          </SubmitButton>
        </ConfirmForm>
      ) : null}
      <button type="button" onClick={onEdit} className={`${quiet} ${held ? 'flex-[1_1_auto]' : ''}`}>
        Edit copy…
      </button>
      {post.slot !== 'holiday' ? (
        <button type="button" onClick={onMove} className={quiet}>
          Move…
        </button>
      ) : null}
      <ConfirmForm
        action={pullSocialPost}
        title={held ? 'Remove this post from Facebook?' : 'Stop this post?'}
        confirmLabel={held ? 'Remove' : 'Pull'}
        message={
          held
            ? "Remove deletes it on Facebook's schedule. You can't undo a pull."
            : "This post won't be published and the sweep won't recompose it. You can't undo a pull."
        }
      >
        {id}
        <SubmitButton pendingLabel={held ? 'Removing…' : 'Pulling…'} className={stop}>
          {held ? 'Remove from Facebook' : 'Pull'}
        </SubmitButton>
      </ConfirmForm>
    </>
  );
}

// ── The Facebook-style preview ──────────────────────────────────────────────

function FacebookPreview({ post }: { post: QueuePost }) {
  const [open, setOpen] = useState(false);
  const long = post.body.length > 320 && !open;
  return (
    <article className="mt-2 overflow-hidden rounded-md border border-ink/10 bg-white">
      <header className="flex items-center gap-2 px-3 pb-2 pt-3">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-lg font-bold text-white">
          S
        </span>
        <span>
          <span className="block text-[15px] font-bold leading-tight text-ink">Setnayan</span>
          <span className="block text-xs text-ink/70">
            {post.scheduled_for ? `${dayLabel(phDay(post.scheduled_for))} at ${hourLabel(phHour(post.scheduled_for))}` : 'No slot yet'} · Public
          </span>
        </span>
      </header>
      <p className={`whitespace-pre-wrap px-3 text-[15px] leading-snug text-ink [overflow-wrap:anywhere] ${long ? 'line-clamp-5' : 'pb-3'}`}>
        {post.body}
      </p>
      {long ? (
        <button type="button" onClick={() => setOpen(true)} className="min-h-11 px-3 text-sm font-semibold text-ink/70">
          See more
        </button>
      ) : null}
      {post.media.length ? (
        <PhotoReel urls={post.media} />
      ) : hasNoPhoto(post) ? (
        <AddPhoto post={post} />
      ) : null}
      <div className="flex border-t border-ink/10 text-[13px] font-semibold text-ink/60" aria-hidden>
        <span className="flex-1 py-3 text-center">Like</span>
        <span className="flex-1 py-3 text-center">Comment</span>
        <span className="flex-1 py-3 text-center">Share</span>
      </div>
    </article>
  );
}

const phDay = (iso: string) => new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString().slice(0, 10);

/** Swipeable photos — plain CSS scroll-snap, "1/10" in the corner, ‹ › on a pointer screen. */
function PhotoReel({ urls }: { urls: string[] }) {
  const reel = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const n = urls.length;
  const onScroll = () => {
    const el = reel.current;
    if (el && el.clientWidth) setAt(Math.round(el.scrollLeft / el.clientWidth));
  };
  const by = (d: number) => reel.current?.scrollBy({ left: d * (reel.current?.clientWidth ?? 0), behavior: 'smooth' });
  return (
    <div>
      <div className="relative bg-ink/[0.04]">
        <div ref={reel} onScroll={onScroll} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
          {urls.map((u, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${u}-${i}`}
              src={u}
              alt={`Photo ${i + 1} of ${n}`}
              loading={i ? 'lazy' : undefined}
              draggable={false}
              className="aspect-square w-full flex-[0_0_100%] snap-center object-contain"
            />
          ))}
        </div>
        {n > 1 ? (
          <>
            <span className="absolute right-2 top-2 rounded-full bg-ink/70 px-2.5 py-0.5 text-xs font-bold tabular-nums text-white">
              {at + 1}/{n}
            </span>
            {at > 0 ? (
              <button type="button" aria-label="Previous photo" onClick={() => by(-1)} className={`${arrow} left-2`}>
                <ChevronLeft className="h-5 w-5" aria-hidden />
              </button>
            ) : null}
            {at < n - 1 ? (
              <button type="button" aria-label="Next photo" onClick={() => by(1)} className={`${arrow} right-2`}>
                <ChevronRight className="h-5 w-5" aria-hidden />
              </button>
            ) : null}
          </>
        ) : null}
      </div>
      {n > 1 ? (
        <div className="flex justify-center gap-[5px] py-2" aria-hidden>
          {urls.map((u, i) => (
            <i key={`${u}-dot-${i}`} className={`h-1.5 w-1.5 rounded-full ${i === at ? 'bg-link' : 'bg-ink/20'}`} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

const arrow = 'absolute top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow';

// ── Add photo (NEW) ─────────────────────────────────────────────────────────

const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

/**
 * The file goes straight to R2 through the shared presign route (`/api/upload`, media bucket, the admin-only
 * `social-posts/<post_id>/` folder), then `updateSocialPostBody` (op=photo) stores it on the post.
 */
function AddPhoto({ post }: { post: QueuePost }) {
  const input = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [key, setKey] = useState('');
  const [phase, setPhase] = useState<'idle' | 'uploading' | 'saving'>('idle');
  const [error, setError] = useState('');

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    setError('');
    const { compressImageForWeb } = await import('@/lib/image-compress');
    const file = await compressImageForWeb(picked);
    const ext = PHOTO_TYPES[file.type];
    if (!ext) {
      setError('Facebook takes JPG, PNG, GIF or WebP photos.');
      return;
    }
    try {
      setPhase('uploading');
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bucket: 'media', pathPrefix: `social-posts/${post.post_id}`, filename: `photo.${ext}`, contentType: file.type, sizeBytes: file.size }),
      });
      const j = (await res.json().catch(() => ({}))) as { uploadUrl?: string; r2Key?: string; error?: string };
      if (!res.ok || !j.uploadUrl || !j.r2Key) throw new Error(j.error || `Upload failed (${res.status})`);
      const put = await fetch(j.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
      if (!put.ok) throw new Error(`Storage refused the photo (${put.status})`);
      setKey(j.r2Key);
      setPhase('saving');
      queueMicrotask(() => form.current?.requestSubmit());
    } catch (err) {
      setPhase('idle');
      setError(err instanceof Error ? err.message : 'The photo did not upload.');
    }
  }

  const busy = phase !== 'idle';
  return (
    <div className="mx-3 mb-3 rounded-md border-[1.5px] border-dashed border-warn-600/45 bg-warn-50 p-3 text-warn-800">
      <div className="flex items-center justify-between gap-3 font-semibold">
        <span>No photo yet</span>
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className={`${quiet} disabled:opacity-60`}>
          {busy ? (phase === 'uploading' ? 'Uploading…' : 'Saving…') : 'Add photo'}
        </button>
      </div>
      {busy ? (
        <p role="status" className="mt-1 text-xs">
          {phase === 'uploading' ? 'Uploading the photo…' : 'Putting the photo on the post…'}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-1 text-xs text-danger-700">
          {error}
        </p>
      ) : null}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={onPick} className="sr-only" tabIndex={-1} aria-hidden />
      <form ref={form} action={updateSocialPostBody} className="hidden">
        <input type="hidden" name="post_id" value={post.post_id} />
        <input type="hidden" name="op" value="photo" />
        <input type="hidden" name="media_key" value={key} />
      </form>
    </div>
  );
}

// ── The 3-week grid (jump only) ─────────────────────────────────────────────

function JumpGrid({
  posts,
  startDay,
  now,
  currentId,
  filter,
  onGo,
}: {
  posts: QueuePost[];
  startDay: string;
  now: Date;
  currentId: string | null;
  filter: QueueFilter | null;
  onGo: (id: string) => void;
}) {
  const weeks = useMemo(() => gridWeeks(posts, startDay, now), [posts, startDay, now]);
  const failed = posts.filter((p) => p.status === 'failed');
  const dim = (p: QueuePost) => filter !== null && !steppingOrder([p], filter).length;
  return (
    <div>
      {failed.map((p) => (
        <button
          key={p.post_id}
          type="button"
          onClick={() => onGo(p.post_id)}
          className={`mb-3 flex w-full items-center gap-3 rounded-md bg-danger-50 px-3 py-2 text-left font-semibold text-danger-700 ${currentId === p.post_id ? 'ring-2 ring-danger-600' : ''}`}
        >
          <Pill cls="bg-danger-100 text-danger-700">Failed</Pill>
          <span className="min-w-0">
            {whenLabel(p.scheduled_for)}
            <small className="block truncate font-medium text-ink/80">{p.title || firstLine(p.body)}</small>
          </span>
        </button>
      ))}
      {weeks.map((w) => (
        <div key={w.days[0]} className="mb-4 grid grid-cols-[repeat(7,minmax(0,1fr))] gap-1 xl:grid-cols-[64px_repeat(7,48px)] xl:items-center">
          <span className="hidden xl:block" />
          {w.days.map((d) => {
            const x = new Date(`${d}T00:00:00Z`);
            return (
              <span key={d} className="text-center text-[11px] text-ink/70">
                {dayLabel(d).slice(0, 3)}
                <b className={`block text-[13px] font-semibold tabular-nums ${d === startDay ? 'text-terracotta' : 'text-ink'}`}>{x.getUTCDate()}</b>
              </span>
            );
          })}
          {w.rows.map((r) => (
            <GridRowCells key={r.hour} hour={r.hour} cells={r.cells} currentId={currentId} dim={dim} onGo={onGo} />
          ))}
        </div>
      ))}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink/70">
        <span className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3 rounded-[3px] border-[1.5px] border-dashed border-ink/20" />
          Free slot
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3 rounded-[3px] border-[1.5px] border-dashed border-warn-600/50 bg-warn-50" />
          No photo yet
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3 rounded-full bg-link" />
          Held by Facebook
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i className="h-3 w-3 rounded-full bg-success-600" />
          Published
        </span>
      </div>
    </div>
  );
}

function GridRowCells({
  hour,
  cells,
  currentId,
  dim,
  onGo,
}: {
  hour: number;
  cells: Array<{ day: string; post: QueuePost | null; free: boolean }>;
  currentId: string | null;
  dim: (p: QueuePost) => boolean;
  onGo: (id: string) => void;
}) {
  return (
    <>
      <span className="col-span-7 mt-1.5 text-[11px] font-semibold text-ink/70 xl:col-span-1 xl:mt-0">{hourLabel(hour)}</span>
      {cells.map((c) => {
        const p = c.post;
        if (!p) {
          return c.free ? (
            <span key={c.day} title={`${dayLabel(c.day)} · ${hourLabel(hour)} · free`} className="aspect-square min-h-11 rounded-md border-[1.5px] border-dashed border-ink/20" />
          ) : (
            <span key={c.day} />
          );
        }
        const label = `${whenLabel(p.scheduled_for)} · ${p.title || firstLine(p.body)}`;
        const dot = p.status === 'scheduled_on_fb' ? 'bg-link' : p.status === 'published' ? 'bg-success-600' : null;
        const ring = currentId === p.post_id ? 'ring-2 ring-terracotta ring-offset-2' : '';
        const faded = dim(p) || p.status === 'published' ? 'opacity-25' : '';
        const tap = p.status === 'published' ? undefined : () => onGo(p.post_id);
        return (
          <button
            key={c.day}
            type="button"
            onClick={tap}
            disabled={!tap}
            aria-label={hasNoPhoto(p) ? `${label} · no photo yet` : label}
            title={label}
            className={`relative aspect-square min-h-11 w-full rounded-md transition-transform active:scale-95 ${ring} ${faded} ${
              p.media.length ? 'overflow-hidden bg-ink/[0.06]' : hasNoPhoto(p) ? 'grid place-items-center border-[1.5px] border-dashed border-warn-600/50 bg-warn-50 text-warn-800' : 'bg-ink/[0.06]'
            }`}
          >
            {p.media.length ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.media[0]} alt="" loading="lazy" draggable={false} className="h-full w-full rounded-md object-cover" />
            ) : hasNoPhoto(p) ? (
              <ImageOff className="h-[18px] w-[18px]" aria-hidden />
            ) : null}
            {p.media.length > 1 ? (
              <span className="absolute right-0.5 top-0.5 rounded-[4px] bg-ink/70 px-1 text-[10px] font-bold leading-[15px] tabular-nums text-white">{p.media.length}</span>
            ) : null}
            {dot ? <i className={`absolute bottom-[3px] left-[3px] h-2.5 w-2.5 rounded-full border-2 border-white ${dot}`} /> : null}
          </button>
        );
      })}
    </>
  );
}

// ── Move… (NEW) ─────────────────────────────────────────────────────────────

function MoveSheet({ post, posts, now, onClose }: { post: QueuePost; posts: QueuePost[]; now: Date; onClose: () => void }) {
  const free = useMemo(() => freeSlotsFor(posts, post, now), [posts, post, now]);
  const swaps = useMemo(() => swapCandidatesFor(posts, post, now), [posts, post, now]);
  const held = post.status === 'scheduled_on_fb';
  return (
    <Sheet open onClose={onClose} labelledById="move-post-title" title="Move this post">
      <div className="flex flex-col gap-1 p-4">
        <h2 id="move-post-title" className="sr-only">
          Move this post
        </h2>
        <p className="mb-2 text-sm text-ink/80">
          {whenLabel(post.scheduled_for)} · {post.title || firstLine(post.body)}
        </p>
        {held ? <p className="mb-2 text-xs text-ink/70">Facebook gives it back first; it goes over again at its new time.</p> : null}
        <p className="mt-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">To a free slot</p>
        {free.length === 0 ? <p className="py-2 text-sm text-ink/70">No free slot in the next 60 days.</p> : null}
        {free.map((at) => (
          <form key={at.toISOString()} action={postSocialPostNow}>
            <input type="hidden" name="post_id" value={post.post_id} />
            <input type="hidden" name="op" value="move" />
            <input type="hidden" name="to" value={at.toISOString()} />
            <SubmitButton pendingLabel="Moving…" className={opt}>
              <span aria-hidden className="h-9 w-9 shrink-0 rounded-[4px] border-[1.5px] border-dashed border-ink/20" />
              <b className="font-semibold">{whenLabel(at.toISOString())}</b>
            </SubmitButton>
          </form>
        ))}
        <p className="mt-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">Swap with</p>
        {swaps.length === 0 ? <p className="py-2 text-sm text-ink/70">No later post can trade with this one.</p> : null}
        {swaps.map((q) => (
          <form key={q.post_id} action={postSocialPostNow}>
            <input type="hidden" name="post_id" value={post.post_id} />
            <input type="hidden" name="op" value="swap" />
            <input type="hidden" name="with" value={q.post_id} />
            <SubmitButton pendingLabel="Swapping…" className={opt}>
              <span className="h-9 w-9 shrink-0 overflow-hidden rounded-[4px] bg-ink/[0.06]">
                {q.media[0] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={q.media[0]} alt="" className="h-full w-full object-cover" />
                ) : null}
              </span>
              <span className="min-w-0 text-left">
                <b className="block font-semibold">{whenLabel(q.scheduled_for)}</b>
                <small className="block truncate text-ink/70">{q.title || firstLine(q.body)}</small>
              </span>
            </SubmitButton>
          </form>
        ))}
      </div>
    </Sheet>
  );
}

const opt = 'flex min-h-[52px] w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-ink hover:bg-ink/5';

// ── Edit copy… ──────────────────────────────────────────────────────────────

function EditSheet({ post, onClose }: { post: QueuePost; onClose: () => void }) {
  return (
    <Sheet open onClose={onClose} labelledById="edit-post-title" title="Edit copy">
      <form action={updateSocialPostBody} className="flex flex-col gap-1 p-4">
        <h2 id="edit-post-title" className="sr-only">
          Edit copy
        </h2>
        <input type="hidden" name="post_id" value={post.post_id} />
        <label htmlFor="edit-title" className="mt-1 text-xs font-semibold text-ink/70">
          Internal title
        </label>
        <input id="edit-title" name="title" type="text" defaultValue={post.title} className="input-field w-full select-text text-[15px]" />
        <label htmlFor="edit-body" className="mt-3 text-xs font-semibold text-ink/70">
          Post
        </label>
        <textarea
          id="edit-body"
          name="body"
          required
          rows={10}
          defaultValue={post.body}
          className="block min-h-[220px] w-full select-text rounded-md border border-ink/20 bg-white px-3 py-2 text-[15px] leading-snug text-ink"
        />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={quiet}>
            Cancel
          </button>
          <SubmitButton pendingLabel="Saving…" className={`${btn} button-primary`}>
            Save copy
          </SubmitButton>
        </div>
      </form>
    </Sheet>
  );
}

function firstLine(body: string): string {
  return body.split('\n').find((l) => l.trim().length > 0)?.trim() ?? '';
}
