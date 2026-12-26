'use client';

/**
 * Upload → preview → Add. The file is read and matched on the SERVER (the
 * action); this component only holds the two forms and draws the preview it
 * returns, so no parser ships to the phone.
 *
 * 🔒 One person per row: the preview lists every row of the file exactly once,
 * and a row the server could not place safely is shown under "need a look"
 * with its reason — never folded into someone else.
 *
 * 🪑 The Table column (owner 14 Dec 2026, "they can setup the tables there as well"): the seat changes are their OWN
 * section ("Seat at Table 19" · "Move from Table 3 to Table 19" · "Take off their seat …"), and a seat change that
 * cannot be made is listed for its row and left as it is. An unread seat plan is said — never drawn as "no changes".
 */
import { useActionState, useEffect, useRef, useState, type RefObject } from 'react';
import { useFormStatus } from 'react-dom';
import type { GuestImportSeats, GuestImportState } from './actions';
import { InfoTip } from '@/app/_components/info-tip';
import { isNextControlFlow, keepWhatWasTyped } from '@/lib/safe-form';
import { thrownWords } from '@/lib/thrown-words';

type Action = (prev: GuestImportState, formData: FormData) => Promise<GuestImportState>;

const IDLE: GuestImportState = { stage: 'idle' };

function Submit({ label, pending }: { label: string; pending: string }) {
  const { pending: busy } = useFormStatus();
  return (
    <button type="submit" className="button-primary" disabled={busy} aria-disabled={busy}>
      {busy ? pending : label}
    </button>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function GuestImportForm({ action }: { action: Action }) {
  /* 📵 A post that never answered used to throw the screen away: the chosen file gone, the page back at its top, no
     word of it (couple walk, 24 Dec 2026). Now the step stands as it was, the file still chosen, and says so. */
  const upload = useRef<HTMLFormElement>(null);
  const [unsent, setUnsent] = useState<string | null>(null);
  /* The guest list opened as far down as the long preview was, with "Imported 2 guests" above the screen (walk, 24 Dec
     2026). Leaving because it was saved starts the list at its top. */
  const saved = useRef(false);
  useEffect(
    () => () => {
      if (saved.current) window.scrollTo({ top: 0 });
    },
    [],
  );
  const [state, run] = useActionState(async (prev: GuestImportState, formData: FormData) => {
    setUnsent(null);
    try {
      return await action(prev, formData);
    } catch (e) {
      if (isNextControlFlow(e)) {
        saved.current = true;
        throw e;
      }
      keepWhatWasTyped(upload.current);
      setUnsent(thrownWords(e, 'That didn’t go through. Please try again.'));
      return prev;
    }
  }, IDLE);
  if (state.stage === 'preview') return <GuestImportPreview state={state} run={run} unsent={unsent} />;
  return <GuestImportUpload state={state} run={run} unsent={unsent} form={upload} />;
}

type Preview = Extract<GuestImportState, { stage: 'preview' }>;

/** The preview between the two clicks — drawn by the form, and by `/dev/guests-lab?part=import-preview`. */
export function GuestImportPreview({ state, run, unsent = null }: { state: Preview; run: (formData: FormData) => void; unsent?: string | null }) {
  const { counts, rows } = state;
  const found = counts.new + counts.changed + counts.same;
  const ready = counts.new + counts.changed;
  const headline = [
    counts.new ? `${counts.new} new` : null,
    counts.changed ? `${counts.changed} changed` : null,
    counts.same ? `${counts.same} already on your list` : null,
  ].filter(Boolean);
  const look = rows.filter((r) => r.status === 'look');
  const rest = rows.filter((r) => r.status !== 'look');
  const seats = state.seats;
  const seatChanges = seats.stage === 'ready' && !seats.wait ? seats.changes.length : 0;
  const seatLines = new Set(seats.stage === 'ready' ? seats.changes.map((c) => c.line) : []);
  const addLabel = [
    counts.new ? plural(counts.new, 'new guest', 'new guests') : null,
    counts.changed ? `${counts.changed} changed` : null,
    seatChanges ? plural(seatChanges, 'seat change', 'seat changes') : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <section className="space-y-4" aria-live="polite">
      <div>
        <h2 className="text-base font-semibold text-ink">
          We found {plural(found + counts.look, 'guest', 'guests')}
          {counts.look ? ` · ${counts.look} need${counts.look === 1 ? 's' : ''} a look` : ''}
        </h2>
        {headline.length ? <p className="mt-1 text-sm text-ink/70">{headline.join(' · ')}</p> : null}
        <p className="mt-1 text-xs text-ink/50">{state.fileName}</p>
      </div>

      {look.length ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-terracotta-700">Need a look — not added</h3>
          <ul className="divide-y divide-terracotta/20">
            {look.map((r) => (
              <li key={r.line} className="py-2 text-sm">
                <span className="font-medium text-ink">Row {r.line} · {r.name}</span>
                <span className="block text-ink/70">{r.reason}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-ink/55">Fix these in your file and upload it again — the rest won&rsquo;t be added twice.</p>
        </div>
      ) : null}

      {rest.length ? (
        <ul className="divide-y divide-ink/10">
          {rest.map((r) => (
            <li key={r.line} className="flex items-baseline justify-between gap-3 py-2 text-sm">
              <span className="min-w-0 truncate text-ink">{r.name}</span>
              <span className="shrink-0 text-xs text-ink/55">
                {r.status === 'new'
                  ? 'New'
                  : r.status === 'changed'
                    ? `Update: ${(r.changes ?? []).join(', ')}`
                    : seatLines.has(r.line)
                      ? 'Table only — see Seats'
                      : 'No change'}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <SeatSection seats={seats} othersSave={ready > 0} />

      {unsent ? (
        // An answer can be lost after the save landed: the server matches the list again, so a second press is safe.
        <p role="alert" className="text-sn-base text-terracotta-700">
          {unsent} Nobody is added twice.
        </p>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row">
        {ready || seatChanges ? (
          <form action={run}>
            <input type="hidden" name="mode" value="add" />
            <input type="hidden" name="csv" value={state.csv} />
            <Submit
              label={counts.changed || seatChanges ? `Save ${addLabel}` : `Add ${plural(counts.new, 'guest', 'guests')}`}
              pending="Saving…"
            />
          </form>
        ) : null}
        <form action={run}>
          <input type="hidden" name="mode" value="reset" />
          <button type="submit" className="button-secondary">Choose another file</button>
        </form>
      </div>
    </section>
  );
}

function GuestImportUpload({ state, run, unsent, form }: { state: GuestImportState; run: (formData: FormData) => void; unsent: string | null; form: RefObject<HTMLFormElement | null> }) {
  return (
    <form ref={form} action={run} className="space-y-3">
      <h2 className="text-base font-semibold text-ink">3 · Upload it again</h2>
      <div className="text-sm text-ink/70">
        <InfoTip label="Upload the Excel file, or a CSV." labelAs="span" labelClassName="text-ink/70" align="start">
          Upload the Excel file (.xlsx) as you saved it — we read its Guests sheet. Numbers: File › Export To › Excel ·
          Google Sheets: File › Download › Microsoft Excel. A CSV works too. We update
          the people already on your list, add the new ones, and move the seats you changed. RSVP stays as your guests
          answered. You see it all before anything is saved.
        </InfoTip>
      </div>
      {state.stage === 'error' ? (
        <p role="alert" className="rounded-md border border-terracotta/30 bg-terracotta/10 px-3 py-2 text-sm text-terracotta-700">
          {state.message}
        </p>
      ) : null}
      <input type="hidden" name="mode" value="preview" />
      <input
        type="file"
        name="file"
        accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        required
        className="block w-full text-sm text-ink file:mr-3 file:rounded-md file:border-0 file:bg-ink/10 file:px-3 file:py-2 file:text-sm file:font-medium"
      />
      <Submit label="Check the file" pending="Reading…" />
      {unsent ? (
        <p role="alert" className="text-sn-base text-terracotta-700">
          {unsent}
        </p>
      ) : null}
    </form>
  );
}

/**
 * 🪑 The seat part of the preview, on its own: what changes, what is left as it is (and why), or why seats wait.
 * Drawn by the preview above and by `/dev/guests-lab?part=import-seats`.
 */
export function SeatSection({ seats, othersSave = false }: { seats: GuestImportSeats; othersSave?: boolean }) {
  if (seats.stage === 'none') return null;
  if (seats.stage === 'unread') {
    return (
      <div className="space-y-1" data-import-seats="unread">
        <h3 className="text-sn-base font-semibold text-ink">Seats</h3>
        <p role="status" className="text-sn-base text-ink/70">
          We couldn&rsquo;t read your seat plan — the Table column wasn&rsquo;t checked, and no seat will change.
        </p>
      </div>
    );
  }
  if (seats.stage === 'blank') {
    return (
      <div className="space-y-1" data-import-seats="blank">
        <h3 className="text-sn-base font-semibold text-ink">Seats</h3>
        <p role="status" className="text-sn-base text-ink/70">
          Every Table cell in this file is empty, so no seat was changed.
        </p>
        <p className="text-sn-base text-ink/70">
          To take someone off their seat, clear only their cell, or use the seat plan.
        </p>
        {othersSave ? <p className="text-sn-base text-ink/70">The other changes in this file still save.</p> : null}
      </div>
    );
  }
  const { changes, problems, wait } = seats;
  if (changes.length === 0 && problems.length === 0) return null;
  return (
    <div className="space-y-2" data-import-seats="ready">
      <h3 className="text-sn-base font-semibold text-ink">
        Seats{changes.length ? ` · ${plural(changes.length, 'change', 'changes')}` : ''}
      </h3>
      {wait ? (
        <p role="status" className="text-sn-base text-terracotta-700">
          {wait}
        </p>
      ) : null}
      {changes.length ? (
        <ul className={`divide-y divide-ink/10${wait ? ' opacity-60' : ''}`}>
          {changes.map((c) => (
            <li key={`seat-${c.line}`} className="py-2 text-sn-base">
              <span className="block truncate text-ink">{c.name}</span>
              <span className="block text-sn-sm text-ink/60">{c.words}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {problems.length ? (
        <div className="space-y-1">
          <h4 className="text-sn-md font-semibold text-terracotta-700">Seats left as they are</h4>
          <ul className="divide-y divide-terracotta/20">
            {problems.map((p) => (
              <li key={`seat-look-${p.line}`} className="py-2 text-sn-base">
                <span className="font-medium text-ink">
                  Row {p.line} · {p.name}
                </span>
                <span className="block text-ink/70">{p.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/**
 * 📥 THE IMPORT DOOR BEFORE DECEMBER 19 — the owner-shaped message in place of the upload (DECISION_LOG 2026-11-02
 * "GUEST IMPORT OPENS DECEMBER 19"). The page draws it when `guestImportGate` refuses; `/dev/guests-lab?part=import`
 * draws the same one.
 */
export function GuestImportWaits({ message }: { message: string }) {
  return (
    <p role="status" data-guest-import-opens="" className="text-[15px] leading-relaxed text-ink/80">
      {message}
    </p>
  );
}
