'use client';

/**
 * 📐 READ A FLOOR PLAN — the sheet (owner 5 Dec 2026, "Approve as drawn"; drawing specs
 * `prototypes/venue_blueprint_upload_2026-12-05/index.html` screens 2a · 2b · 2c, then the review; DECISION_LOG
 * 2026-12-05 "VENUES READ A FLOOR PLAN INTO SPACES").
 *
 *   · Choose a file · Take a photo (PDF, JPG, PNG or a photo of the printed plan). DXF / DWG are refused with "Save it as
 *     a PDF from your CAD program, then upload that." (owner's answer 1), before anything is uploaded.
 *   · UPLOAD FIRST, READ SECOND: the file is saved, private, in the shop's `supplier-files/<shop>/floor-plans/` (answer
 *     5) through the shipped `/api/upload` (tenancy, storage meter), then `op: 'readPlan'` reads it. A failed read costs
 *     only the read: Try again re-reads the saved file.
 *   · Reading draws a skeleton of what the review draws (a plan, then hall rows): never a spinner.
 *   · Every failure is honest and always offers "Add halls by hand" (the shipped New hall sheet).
 *   · The review (`PlanReview`) and the save (`op: 'addFromPlan'`, all or nothing) follow; nothing is saved before.
 *
 * One read per upload, plus "Read it again". No daily cap in V1 (owner, 5 Dec: "Yes, no limit").
 */
import { useId, useMemo, useRef, useState, useTransition } from 'react';
import { Camera, FileUp, RotateCw, X } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import { Sk } from '@/components/skeletons';
import { ShopNotice, ShopPill } from '../../_components/kit';
import { PAPER_MAX_BYTES } from '@/lib/paper-max-bytes';
import { PLAN_WORDS, floorPlanFolder, needsOneLength, outcomeWords, reviewLine, toPlanSave, type FloorPlanRead, type PlanReadOutcome } from '@/lib/floor-plan-read';
import { namesForRun, type Space } from '@/lib/spaces';
import type { SpacesRead } from '@/lib/spaces.server';
import { spacesWrite } from '../actions';
import { PlanHead, PlanReview } from './plan-review';
import styles from './read-plan.module.css';

export type Step =
  | { at: 'pick' }
  | { at: 'reading'; fileName: string }
  | { at: 'failed'; outcome: Exclude<PlanReadOutcome, { status: 'read' }> | { status: 'upload'; words: string }; ref: string | null }
  | {
      at: 'review';
      read: FloorPlanRead;
      ref: string;
      fileName: string;
      /** The read came in with no size: "One length you know" is asked (drawing 4a). Set on arrival, kept. */
      asked?: boolean;
      /** The one length the venue gave, once applied (drawing 4b). */
      workedFrom?: number | null;
    };

const ACCEPT = 'application/pdf,image/jpeg,image/png,image/heic,image/heif';
const READABLE = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/heic', 'image/heif']);

/** What the sheet tells Spaces once the halls are in: the fresh read, the halls made, and the joined groups (by id). */
export type PlanAdded = {
  read: SpacesRead;
  made: Array<{ id: string; name: string }>;
  joined: string[][];
  /** The review as it was saved: Undo opens it again (drawing screen 5a's toast → 3a). */
  review: { read: FloorPlanRead; ref: string; fileName: string };
};

export function ReadPlanSheet({
  open,
  onClose,
  shopId,
  date,
  spaces,
  proOpen,
  planPrice,
  onByHand,
  onAdded,
  startAt = null,
}: {
  open: boolean;
  onClose: () => void;
  shopId: string;
  /** The day the Spaces tiles follow — the save hands back the read for it. */
  date: string;
  spaces: readonly Space[];
  proOpen: boolean;
  planPrice: string | null;
  /** "Add halls by hand": the shipped New hall sheet. */
  onByHand: () => void;
  onAdded: (a: PlanAdded) => void;
  /** Where the sheet opens: Undo from the "N halls added" toast opens the review again where it was (the dev lab
   *  opens each drawing screen the same way). Default: the pick step. */
  startAt?: Step | null;
}) {
  const headingId = useId();
  const [step, setStep] = useState<Step>(() => arrive(startAt ?? { at: 'pick' }));
  const [refusal, setRefusal] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  // "Stop reading" lets go of a read in flight: its answer, when it comes, is dropped.
  const ticket = useRef(0);

  const existing = useMemo(() => spaces.map((s) => s.name), [spaces]);
  const onCount = step.at === 'review' ? step.read.halls.filter((h) => h.add).length : 0;
  const given = useMemo(() => {
    if (proOpen || onCount === 0) return [];
    const r = namesForRun('hall', existing, onCount, { naming: 'generic' });
    return r.ok ? r.names : [];
  }, [proOpen, onCount, existing]);

  const readSaved = (ref: string, fileName: string) => {
    const mine = ++ticket.current;
    setStep({ at: 'reading', fileName });
    start(async () => {
      const r = await spacesWrite({ op: 'readPlan', ref }, date).catch(() => null);
      if (mine !== ticket.current) return;
      if (!r || !r.ok || !r.plan) {
        setStep({ at: 'failed', outcome: { status: 'failed', fileName }, ref });
        return;
      }
      const plan = r.plan;
      if (plan.status === 'read') setStep(arrive({ at: 'review', read: plan.read, ref, fileName: plan.fileName }));
      else setStep({ at: 'failed', outcome: plan, ref: plan.status === 'refused' ? null : ref });
    });
  };

  const onPicked = (list: FileList | null) => {
    const file = list?.[0];
    if (fileInput.current) fileInput.current.value = '';
    if (cameraInput.current) cameraInput.current.value = '';
    if (!file) return;
    setRefusal(null);
    // Refused before anything is uploaded (the server checks the BYTES again: this only spares a wasted upload).
    if (/\.(dxf|dwg)$/i.test(file.name)) return setStep({ at: 'failed', outcome: { status: 'refused', reason: 'cad' }, ref: null });
    if (file.size > PAPER_MAX_BYTES) return setStep({ at: 'failed', outcome: { status: 'refused', reason: 'too_big' }, ref: null });
    const type = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : '');
    if (!READABLE.has(type)) return setStep({ at: 'failed', outcome: { status: 'refused', reason: 'not_plan' }, ref: null });
    const mine = ++ticket.current;
    setStep({ at: 'reading', fileName: file.name });
    start(async () => {
      const pre = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ bucket: 'thread-files', pathPrefix: floorPlanFolder(shopId), filename: file.name, contentType: type, sizeBytes: file.size }),
      })
        .then((r) => r.json() as Promise<{ uploadUrl?: string; r2Ref?: string; error?: string }>)
        .catch(() => ({ error: 'We couldn’t reach Setnayan.' }) as { uploadUrl?: string; r2Ref?: string; error?: string });
      if (mine !== ticket.current) return;
      if (!pre.uploadUrl || !pre.r2Ref) {
        setStep({ at: 'failed', outcome: { status: 'upload', words: pre.error ?? `${file.name} could not be uploaded.` }, ref: null });
        return;
      }
      const put = await fetch(pre.uploadUrl, { method: 'PUT', headers: { 'content-type': type }, body: file }).catch(() => null);
      if (mine !== ticket.current) return;
      if (!put || !put.ok) {
        setStep({ at: 'failed', outcome: { status: 'upload', words: `${file.name} did not finish uploading. Please try again.` }, ref: null });
        return;
      }
      readSaved(pre.r2Ref, file.name);
    });
  };

  const add = () => {
    if (step.at !== 'review') return;
    const save = toPlanSave(step.read);
    setRefusal(null);
    start(async () => {
      const r = await spacesWrite({ op: 'addFromPlan', input: save }, date).catch(() => null);
      if (!r) return setRefusal('We couldn’t reach Setnayan. Nothing was added. Try again.');
      if (!r.ok) return setRefusal(r.error);
      const made = r.made ?? [];
      onAdded({
        read: r.read,
        made,
        joined: save.joined.map((g) => g.map((k) => made[k]?.id ?? '').filter(Boolean)).filter((g) => g.length > 1),
        review: { read: step.read, ref: step.ref, fileName: step.fileName },
      });
    });
  };

  const byHand = () => {
    ticket.current++;
    onByHand();
  };

  const stop = () => {
    ticket.current++;
    setStep({ at: 'pick' });
  };
  // The drawing's head on every step: ‹ · the step's title over its line. ‹ goes one step back (from the first, it closes).
  const title = step.at === 'review' ? PLAN_WORDS.reviewTitle : step.at === 'reading' ? PLAN_WORDS.reading : PLAN_WORDS.sheetTitle;
  const line =
    step.at === 'review'
      ? reviewLine(step.fileName, step.asked ?? false, step.workedFrom ?? null)
      : step.at === 'pick'
        ? PLAN_WORDS.sheetLine
        : step.at === 'reading'
          ? `${step.fileName} · saved`
          : failedFile(step);
  const head = <PlanHead id={headingId} title={title} line={line} onBack={step.at === 'pick' ? onClose : stop} backLabel={step.at === 'pick' ? 'Close' : 'Back'} />;

  return (
    <Sheet open={open} onClose={onClose} labelledById={headingId} rise page full head={head}>
      <div className="px-5 pb-6 pt-4" data-read-plan={step.at}>
        {step.at === 'review' ? (
          <PlanReview
            read={step.read}
            setRead={(read) => setStep({ ...step, read })}
            askedLength={step.asked ?? false}
            workedFrom={step.workedFrom ?? null}
            onWorkedFrom={(workedFrom) => setStep((s) => (s.at === 'review' ? { ...s, workedFrom } : s))}
            proOpen={proOpen}
            givenNames={given}
            planPrice={planPrice}
            pending={pending}
            refusal={refusal}
            onAdd={add}
            onReadAgain={() => readSaved(step.ref, step.fileName)}
          />
        ) : null}
        {step.at === 'pick' ? <PlanPickStep onFile={() => fileInput.current?.click()} onCamera={() => cameraInput.current?.click()} onByHand={byHand} /> : null}
        {step.at === 'reading' ? <PlanReadingStep onStop={stop} /> : null}
        {step.at === 'failed' ? (
          <PlanFailedStep
            step={step}
            onTryAgain={() => (step.ref ? readSaved(step.ref, failedFile(step).replace(/ · saved$/, '')) : setStep({ at: 'pick' }))}
            onByHand={byHand}
          />
        ) : null}
        <input ref={fileInput} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onPicked(e.currentTarget.files)} data-read-plan-file="" />
        <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onPicked(e.currentTarget.files)} data-read-plan-camera="" />
      </div>
    </Sheet>
  );
}

/** A review arrives knowing whether it must ask for one length (drawing 4a); that stays for the review's life. */
function arrive(step: Step): Step {
  return step.at === 'review' && step.asked === undefined ? { ...step, asked: needsOneLength(step.read) } : step;
}

function failedFile(step: Extract<Step, { at: 'failed' }>): string {
  const o = step.outcome;
  return 'fileName' in o && step.ref ? `${o.fileName} · saved` : PLAN_WORDS.sheetLine;
}

/** Screen 2a: the drop, the CAD line, best results, the file stays private. */
export function PlanPickStep({ onFile, onCamera, onByHand }: { onFile: () => void; onCamera: () => void; onByHand: () => void }) {
  const rows: Array<[string, string, 'ink' | 'success']> = [
    [PLAN_WORDS.cadTitle, PLAN_WORDS.cadLine, 'ink'],
    [PLAN_WORDS.bestTitle, PLAN_WORDS.bestLine, 'ink'],
    [PLAN_WORDS.fileTitle, PLAN_WORDS.fileLine, 'success'],
  ];
  return (
    <div className="mt-3" data-read-plan-pick="">
      <div className={styles.drop}>
        <b className="block text-sn-lg text-ink">{PLAN_WORDS.dropTitle}</b>
        <span className="mt-0.5 block text-sn-md text-ink/70">{PLAN_WORDS.dropLine}</span>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <ActionButton tone="brand" main icon={FileUp} label="Choose a file" className="!h-11 w-full" onClick={onFile} data-read-plan-choose="" />
          <ActionButton tone="neutral" icon={Camera} label="Take a photo" className="!h-11 w-full" onClick={onCamera} data-read-plan-photo="" />
        </div>
      </div>
      {rows.map(([title, line, tone], k) => (
        <div key={title} className="flex min-h-14 items-center gap-3 border-t border-ink/10 py-1.5">
          <span className="min-w-0 flex-1">
            <span className="block text-sn-lg font-medium text-ink">{title}</span>
            <span className="block text-sn-md text-ink/70">{line}</span>
          </span>
          {k === 0 ? <ShopPill tone={tone}>PDF</ShopPill> : k === 2 ? <ShopPill tone={tone}>Private</ShopPill> : null}
        </div>
      ))}
      <button type="button" className="sn-press mt-3 flex min-h-11 w-full items-center justify-center text-sn-base font-semibold text-sn-accent" onClick={onByHand} data-read-plan-by-hand="">
        {PLAN_WORDS.byHandInstead}
      </button>
    </div>
  );
}

/** Screen 2b: the skeleton draws only what the review draws — a plan, then hall rows. Never a spinner. */
export function PlanReadingStep({ onStop }: { onStop: () => void }) {
  return (
    <div className="mt-3" data-read-plan-skeleton="" aria-busy="true">
      <Sk className="mb-3 h-48 w-full" />
      {[60, 55, 50].map((w) => (
        <div key={w} className="flex min-h-14 items-center gap-3 border-t border-ink/10 py-2">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Sk className="h-3.5" style={{ width: `${w}%` }} />
            <Sk className="h-3" style={{ width: `${w - 15}%` }} />
          </div>
          <Sk className="h-7 w-12 rounded-full" />
        </div>
      ))}
      <ActionButton tone="neutral" icon={X} label={PLAN_WORDS.stop} className="!h-11 mt-4 w-full" onClick={onStop} data-read-plan-stop="" />
    </div>
  );
}

/** Screen 2c: honest — the reason, the file's state, Try again, and always "Add halls by hand". */
export function PlanFailedStep({ step, onTryAgain, onByHand }: { step: Extract<Step, { at: 'failed' }>; onTryAgain: () => void; onByHand: () => void }) {
  const o = step.outcome;
  const words = o.status === 'upload' ? o.words : outcomeWords(o);
  const saved = o.status === 'failed' || o.status === 'empty';
  const again = o.status === 'failed' ? PLAN_WORDS.tryAgain : o.status === 'upload' ? PLAN_WORDS.tryAgain : PLAN_WORDS.tryAnother;
  return (
    <div className="mt-3" data-read-plan-failed={o.status === 'refused' ? o.reason : o.status}>
      <ShopNotice tone={o.status === 'empty' ? 'warn' : 'danger'} role="alert">
        <b className="block">{words}</b>
        {saved ? PLAN_WORDS.failedLine : 'Nothing was added.'}
      </ShopNotice>
      <div className="mt-4 flex flex-col gap-2">
        <ActionButton tone="brand" main icon={RotateCw} label={again} className="!h-11 w-full" onClick={onTryAgain} data-read-plan-try-again="" />
        <button type="button" className="sn-press flex min-h-11 w-full items-center justify-center text-sn-base font-semibold text-sn-accent" onClick={onByHand} data-read-plan-by-hand="">
          {PLAN_WORDS.byHand}
        </button>
      </div>
    </div>
  );
}
