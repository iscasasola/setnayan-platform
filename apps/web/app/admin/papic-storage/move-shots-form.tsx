'use client';

import { useRef, useState, useTransition, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, ArrowRightLeft, Check, Eye } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { Sk } from '@/components/skeletons';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { SWITCH_TRACK } from '@/app/_components/switch-track';
import { TypedRow } from '@/app/_components/form-row';
import { formatCount } from '@/lib/format-number';
import { moveShots, type MovePreviewView } from './move-shots-actions';
import type { MoveRun } from '@/lib/papic-move-guest-captures.server';

/**
 * 🚚 Move a seat's Papic shots to the event they were taken for (owner 2026-12-03). Two presses, in order:
 *   · "Check what moves" — the database's own dry run: the two seats by name and event, and every count. Writes nothing.
 *   · "Move them" — only after a check, through the house confirm box. Copies every file first, proves each copy, moves
 *     the rows in one step, then removes the old files. A refusal changes nothing and says why.
 * Changing a field throws the check away, so the press always moves what was just shown.
 *
 * 📐 THE FORM, REDRAWN (owner 5 Dec 2026, drawing "Papic move shots form"): one card, three steps — which seats · why ·
 * what moves. Each seat ID is checked as you type (the server's own test, `SEAT_ID`), so a half paste is caught at the
 * field, not after a press (the logged fault: "Check what moves" pressed empty). ONE main button at a time: "Check
 * what moves" (awake once both IDs and a 10-character reason are in), then, after a passing check, "Move them" with
 * the check as a quiet "Check again". A field changed after a check keeps the old result greyed under a plain line
 * and takes "Move them" away. Every state reads differently: checking · refused · changed · moving · move refused ·
 * moved. The server action and the confirm box are EXACTLY as they were — a layout change only.
 * 🔒 app/admin/papic-storage/the-move-form-keeps-every-control.test.ts
 */

/** The server's own seat-ID test (`move-shots-actions.ts` `UUID`): a whole guest ID, nothing else. */
export const SEAT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The reason's floor — the words "min. 10 characters" the form has always said. */
export const REASON_MIN = 10;
const BAD_ID = 'Paste the whole seat ID (guest ID) as it appears in the guest list.';

export function MoveShotsForm() {
  const form = useRef<HTMLFormElement>(null);
  const [preview, setPreview] = useState<MovePreviewView | null>(null);
  const [run, setRun] = useState<MoveRun | null>(null);
  const [stale, setStale] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'check' | 'move' | null>(null);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [reason, setReason] = useState('');
  const [other, setOther] = useState(false);
  const [isPending, startTransition] = useTransition();
  const { confirm, dialog } = useConfirm();

  const fields = () => new FormData(form.current ?? undefined);
  // A field changed: the check no longer describes the form. The old result stays, greyed, and "Move them" leaves.
  const reset = () => {
    if (preview?.ok) setStale(true);
    else setPreview(null);
    setRun(null);
  };

  const fromOk = SEAT_ID.test(fromId.trim());
  const toOk = SEAT_ID.test(toId.trim());
  const reasonLen = reason.trim().length;
  const ready = fromOk && toOk && reasonLen >= REASON_MIN;
  const working = isPending && busy !== null;

  function check() {
    if (!ready) return;
    setRun(null);
    setBusy('check');
    startTransition(async () => {
      setPreview((await moveShots(fields(), 'check')) as MovePreviewView);
      setStale(false);
      setOpen(false);
      setBusy(null);
    });
  }

  async function move() {
    if (!preview?.ok) return;
    const s = preview.summary;
    const ok = await confirm({
      title: `Move ${formatCount(s.shots)} shot${s.shots === 1 ? '' : 's'} to ${preview.to.event}?`,
      body: `From ${preview.from.seat} at ${preview.from.event} to ${preview.to.seat} at ${preview.to.event}. Every file is copied and checked first; the old files are removed only after the move succeeds. Tags from the old event are removed and can be redone. This is logged with your reason.`,
      confirmLabel: 'Move them',
    });
    if (!ok) return;
    setBusy('move');
    startTransition(async () => {
      const r = (await moveShots(fields(), 'move')) as MoveRun;
      setRun(r);
      // A refusal moved nothing: the next press is a fresh check, never the same "Move them" again.
      setPreview(null);
      setBusy(null);
    });
  }

  function again() {
    form.current?.reset();
    setFromId('');
    setToId('');
    setReason('');
    setOther(false);
    setPreview(null);
    setRun(null);
    setStale(false);
    setOpen(false);
  }

  const s = preview?.ok ? preview.summary : null;
  const passed = !!s && !stale;
  // Phone: after a passing check, steps 1–2 fold to one line with "Change". A computer keeps them open beside it.
  const folded = passed && !open;

  return (
    <form
      ref={form}
      data-move-shots=""
      onChange={reset}
      onSubmit={(e) => e.preventDefault()}
      className="sn-frame grid gap-sn-4 p-sn-4 lg:grid-cols-2 lg:gap-sn-5"
    >
      {dialog}
      <div className="flex min-w-0 flex-col gap-sn-4">
        <p className="text-sn-md text-ink/70">
          Shots filed to the wrong event move here. Nothing moves until you check and confirm.
        </p>

        {folded ? (
          <div className="flex items-center gap-sn-2 lg:hidden" data-move-shots-folded="">
            <StepHead n={1} done label="Which seats" />
            <span aria-hidden className="text-ink/40">·</span>
            <StepHead n={2} done label="Why" />
            <button
              type="button"
              className="ml-auto inline-flex min-h-11 items-center text-sn-base font-semibold text-ink underline underline-offset-4 disabled:opacity-50"
              disabled={working}
              onClick={() => setOpen(true)}
            >
              Change
            </button>
          </div>
        ) : null}

        <div className={`flex-col gap-sn-3 ${folded ? 'hidden lg:flex' : 'flex'}`} data-move-shots-step="seats">
          <StepHead n={1} done={fromOk && toOk} label="Which seats" />
          <SeatField
            label="Seat the shots are on"
            name="from_guest_id"
            hint="Guest ID of the seat at the WRONG event"
            value={fromId}
            ok={fromOk}
            onValue={setFromId}
          />
          <SeatField
            label="Seat to move them to"
            name="to_guest_id"
            hint="Guest ID of the same person’s seat at the RIGHT event"
            value={toId}
            ok={toOk}
            onValue={setToId}
          />
        </div>

        <div className={`flex-col gap-sn-3 ${folded ? 'hidden lg:flex' : 'flex'}`} data-move-shots-step="why">
          <StepHead n={2} done={reasonLen >= REASON_MIN} label="Why" />
          <TypedRow
            boxed
            name="Why (logged)"
            fieldName="reason"
            value={reason}
            empty="Why these shots move"
            placeholder="Why these shots move"
            onType={setReason}
            onKeep={setReason}
            attrs={{ 'data-move-shots-field': 'reason' }}
            below={
              <p className="-mt-1 pb-1 font-mono text-sn-xs tabular-nums text-ink/55" data-move-shots-count="">
                {formatCount(reasonLen)} / {formatCount(REASON_MIN)} min.
              </p>
            }
          />
          <label className="flex min-h-[52px] cursor-pointer items-center gap-sn-3">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sn-base font-medium text-ink">A different person</span>
              <span className="text-sn-sm text-ink/55">Only if the two seats are not linked to the same account</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              name="allow_other_person"
              aria-label="A different person"
              className="peer sr-only"
              checked={other}
              onChange={(e) => setOther(e.target.checked)}
            />
            <span aria-hidden className={SWITCH_TRACK} />
          </label>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-sn-3" data-move-shots-step="what">
        <StepHead n={3} done={!!run?.ok} label="What moves" />

        {!preview && !run && busy !== 'check' ? (
          <p className="text-sn-md text-ink/70">
            Check first. It names both seats and events and counts everything that moves. It writes nothing.
          </p>
        ) : null}

        {preview && !preview.ok ? (
          <StateCard tone="warn" title="Couldn’t check" data="data-move-shots-refused">
            {preview.error}
          </StateCard>
        ) : null}
        {run && !run.ok ? (
          <StateCard tone="warn" title="Nothing was moved" data="data-move-shots-move-refused">
            {run.error}
          </StateCard>
        ) : null}
        {stale && s && busy !== 'check' ? (
          <StateCard tone="plain" title="You changed a field" data="data-move-shots-stale">
            Check again to see what moves now.
          </StateCard>
        ) : null}

        {busy === 'check' && working && (!s || stale) ? <PreviewGhost /> : null}
        {preview?.ok && s && !(busy === 'check' && working && stale) ? (
          <div
            data-move-shots-preview=""
            role="status"
            className={`flex flex-col gap-sn-3 border-t border-[var(--m-line)] pt-sn-4 transition-opacity ${
              stale || busy === 'move' ? 'opacity-45' : ''
            }`}
          >
            <p className="text-sn-3xl font-bold tracking-tight text-ink">
              {formatCount(s.shots)} shot{s.shots === 1 ? '' : 's'}{' '}
              <span className="text-sn-md font-medium text-ink/55">· {formatCount(s.credits)} credits</span>
            </p>
            <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-sn-2">
              <Seat side="From" seat={preview.from.seat} event={preview.from.event} />
              <ArrowRight aria-label="to" className="h-4 w-4 self-center text-ink/45" strokeWidth={1.75} />
              <Seat side="To" seat={preview.to.seat} event={preview.to.event} />
            </div>
            {!s.sameperson ? (
              <p className="flex items-start gap-sn-2 rounded-md bg-danger-50 px-sn-3 py-sn-2 text-sn-md font-semibold text-danger-700" data-move-shots-other="">
                <AlertTriangle aria-hidden className="mt-px h-4 w-4 shrink-0" strokeWidth={2} />
                These two seats are not held by the same account.
              </p>
            ) : null}
            <Group title="Moves with them">
              <Line label="Files copied, then the old ones removed" n={s.keys.length} />
              <Line label="Their own Photo Notes" n={s.kwentoMoved} />
              <Line label="Live-wall tiles" n={s.wallMoved} />
            </Group>
            <Group title="Removed, they belong to the old event">
              <Line label="Tags" n={s.tagsDropped} />
              <Line label="Other guests’ Photo Notes" n={s.kwentoDropped} />
              <Line label="Chapter links" n={s.chapterLinksDropped} />
              <Line label="Challenge completions" n={s.challengeCompletionsDropped} />
              <Line label="Story items" n={s.storyItemsDropped} />
            </Group>
            <Group title="Photo credits">
              <Line label={`${preview.from.event} gets back`} n={s.oldPotGivenBack} />
              {/* The move never charges the new event — the words this form has always said ("is not charged"). */}
              <Line label={`${preview.to.event} is charged`} n={0} />
            </Group>
          </div>
        ) : null}

        {run?.ok ? (
          <StateCard tone="ok" title={`Moved ${formatCount(run.summary.shots)} shot${run.summary.shots === 1 ? '' : 's'} · ${formatCount(run.copied)} files copied.`} data="data-move-shots-done">
            {run.alreadyMissing > 0 ? <p>{formatCount(run.alreadyMissing)} were already gone from storage and were re-pointed.</p> : null}
            {run.oldLeftBehind > 0 ? <p>{formatCount(run.oldLeftBehind)} old files would not delete (stray copies, nothing lost).</p> : null}
          </StateCard>
        ) : null}

        {run?.ok ? (
          <button type="button" className={QUIET_LINK} onClick={again} data-move-shots-another="">
            Move another seat
          </button>
        ) : passed ? (
          <>
            <ActionButton
              tone="brand"
              main
              icon={ArrowRightLeft}
              label="Move them"
              busy={busy === 'move' && working ? 'Moving… copying and checking every file' : null}
              onClick={move}
              className="w-full"
              data-move-shots-press=""
            />
            <button type="button" className={`${QUIET_LINK} self-center`} disabled={working} onClick={check}>
              Check again
            </button>
          </>
        ) : (
          <>
            <ActionButton
              tone="brand"
              main
              icon={Eye}
              label="Check what moves"
              waiting={!ready}
              busy={busy === 'check' && working ? 'Checking…' : null}
              onClick={check}
              className="w-full"
              data-move-shots-check=""
            />
            {!ready ? <p className="text-center text-sn-sm text-ink/55">Fill both seat IDs and a reason to check</p> : null}
          </>
        )}
      </div>
    </form>
  );
}

const QUIET_LINK =
  'inline-flex min-h-11 items-center text-sn-base font-semibold text-ink underline underline-offset-4 disabled:opacity-50';

function StepHead({ n, done, label }: { n: number; done: boolean; label: string }) {
  return (
    <span className="flex items-center gap-sn-2 text-sn-sm font-bold uppercase tracking-[0.1em] text-ink/55">
      <span
        aria-hidden
        className={`inline-flex h-[22px] w-[22px] items-center justify-center rounded-full text-sn-sm tracking-normal ${
          done ? 'bg-success-700 text-page' : 'bg-ink/10 text-ink'
        }`}
      >
        {done ? <Check className="h-3 w-3" strokeWidth={3} /> : n}
      </span>
      {label}
      {done ? <span className="sr-only">(done)</span> : null}
    </span>
  );
}

function SeatField({
  label,
  name,
  hint,
  value,
  ok,
  onValue,
}: {
  label: string;
  name: string;
  hint: string;
  value: string;
  ok: boolean;
  onValue: (v: string) => void;
}) {
  // Checked AS TYPED (`onType`), so a half paste is said at the field before any press. The house boxed field posts it.
  const bad = value.trim() !== '' && !ok;
  return (
    <TypedRow
      boxed
      name={label}
      fieldName={name}
      value={value}
      empty="Paste the guest ID"
      placeholder="Paste the guest ID"
      autoComplete="off"
      autoCapitalize="off"
      onType={onValue}
      onKeep={onValue}
      attrs={{ 'data-move-shots-field': name }}
      below={
        <p
          className={`-mt-1 flex items-center gap-sn-1 pb-1 text-sn-sm ${bad ? 'font-semibold text-[color:var(--sn-warning-deep)]' : 'text-ink/55'}`}
          role={bad ? 'alert' : undefined}
          data-move-shots-id={ok ? 'ok' : bad ? 'bad' : 'empty'}
        >
          {ok ? <Check aria-hidden className="h-3.5 w-3.5 shrink-0 text-success-700" strokeWidth={2.5} /> : null}
          {bad ? <AlertTriangle aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2} /> : null}
          {bad ? BAD_ID : hint}
        </p>
      }
    />
  );
}

function Seat({ side, seat, event }: { side: string; seat: string; event: string }) {
  return (
    <span className="flex min-w-0 flex-col gap-0.5 rounded-md bg-ink/5 p-sn-3">
      <span className="text-sn-sm text-ink/55">{side}</span>
      <b className="truncate text-sn-base text-ink">{seat}</b>
      <span className="truncate text-sn-sm text-ink/55">{event}</span>
    </span>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-sn-1 border-t border-ink/10 pt-sn-3">
      <h4 className="text-sn-xs font-bold uppercase tracking-[0.1em] text-ink/55">{title}</h4>
      {children}
    </div>
  );
}

function Line({ label, n }: { label: string; n: number }) {
  return (
    <p className="flex justify-between gap-sn-3 text-sn-md text-ink/70">
      <span className="min-w-0">{label}</span>
      <b className="font-semibold tabular-nums text-ink">{formatCount(n)}</b>
    </p>
  );
}

/** Checking: the labels are known at once, only the numbers wait (Ghost; the `.skeleton` waits 150 ms before showing). */
function PreviewGhost() {
  return (
    <div data-move-shots-checking="" aria-busy="true" className="flex flex-col gap-sn-3 border-t border-[var(--m-line)] pt-sn-4">
      <div className="flex items-center gap-sn-2 text-sn-3xl font-bold text-ink">
        <Sk className="h-5 w-10 rounded" /> shots
      </div>
      <Group title="Moves with them">
        {['Files copied, then the old ones removed', 'Their own Photo Notes', 'Live-wall tiles'].map((l) => (
          <div key={l} className="flex items-center justify-between gap-sn-3 text-sn-md text-ink/70">
            {l}
            <Sk className="h-3 w-6 rounded" />
          </div>
        ))}
      </Group>
    </div>
  );
}

function StateCard({
  tone,
  title,
  data,
  children,
}: {
  tone: 'warn' | 'ok' | 'plain';
  title: string;
  data: string;
  children?: ReactNode;
}) {
  const box =
    tone === 'warn'
      ? 'bg-[var(--sn-warning-soft)]'
      : tone === 'ok'
        ? 'bg-[var(--sn-success-soft)]'
        : 'bg-[var(--m-paper-2)]';
  const ink = tone === 'warn' ? 'text-[color:var(--sn-warning-deep)]' : tone === 'ok' ? 'text-[color:var(--sn-success-deep)]' : 'text-ink';
  return (
    <div className={`flex flex-col gap-sn-2 rounded-lg p-sn-4 ${box}`} role={tone === 'warn' ? 'alert' : 'status'} {...{ [data]: '' }}>
      <p className={`flex items-start gap-sn-2 text-sn-base font-semibold ${ink}`}>
        {tone === 'warn' ? <AlertTriangle aria-hidden className="mt-px h-4 w-4 shrink-0" strokeWidth={2} /> : null}
        {tone === 'ok' ? <Check aria-hidden className="mt-px h-4 w-4 shrink-0" strokeWidth={2} /> : null}
        {title}
      </p>
      {children ? <div className="space-y-1 text-sn-md text-ink/70">{children}</div> : null}
    </div>
  );
}
