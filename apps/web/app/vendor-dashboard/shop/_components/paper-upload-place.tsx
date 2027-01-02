'use client';

import { InfoTip } from '@/app/_components/info-tip';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { Check, Clock, FileText, Minus, RotateCw, UserRound } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { FileUpload } from '@/app/_components/file-upload';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { useConfirm } from '@/app/_components/confirm-dialog';
import { TypedRow } from '@/app/_components/form-row';
import { useToast } from '@/app/_components/toast/toast-provider';
import { CityPin } from '@/app/open-shop/_components/city-pin';
import { VERIFY_DOCS_ANCHOR } from '../../_components/get-verified-line';
import { formatLongDate } from '@/lib/format-date';
import { formatCount } from '@/lib/format-number';
import {
  saveVerificationIdentityField,
  submitInlineForReview,
  updateDocUploadInline,
  type InlineDocsPayload,
} from '../inline-docs-actions';
import {
  paperStanding,
  renewalButtonLabel,
  renewalCountLine,
  renewalEndedOn,
  renewalReadyToSend,
  type RenewalSlotKey,
} from '@/lib/papers-renewal';
import { LAST_YEARS_PERMIT, lastYearsPermitMonth, lastYearsPermitTaken, manilaDayOf } from '@/lib/papers-due';
import { PAPER_MAX_BYTES } from '@/lib/paper-max-bytes';
import { MAX_FILES_PER_INTAKE, PAPER_PAGES_PER_DAY, WAITING_KEY, latestReportBySlot, paperState, permitOnFile, sawLine, unplacedReports, waitingPapers } from '@/lib/paper-intake-shared';
import { OWNER_ID_WORD, maskIdNumber } from '@/lib/owner-id';
import { sentBackOf, type DocUpload } from '@/lib/vendor-verification';
import type { IntakeReport, IntakeSlot } from '@/lib/paper-intake';
import type { ModelPaperRead, ReadableSlotKey } from '@/lib/verification-paper-read';
import { branchRequest } from '../../branches/actions';
import { BRANCH_PAPER_SLOTS, BRANCH_PAPER_TITLE, branchPaperFolder, mainShopTinLine } from '@/lib/vendor-branch-papers';
import { notThrough } from '@/lib/not-through';

/**
 * THE ONE UPLOAD PLACE — the supplier's half of "Getting verified: three papers,
 * one Submit" (approved design v10, Setnayan-specs `prototypes/
 * supplier_verification_docs_2026-11-14_fable.html`, §2).
 *
 * Owner rulings 2026-11-14 it draws:
 *   · "Please upload your 3 documents here." — ONE button, 1–3 files, any order;
 *     the app tells which paper each is (`lib/paper-intake.ts`).
 *   · What was read is filled in READ-ONLY. "If any of it is wrong, the fix is a
 *     clearer copy, never typing over it."
 *   · Only clean files are kept; up to three tries per paper; on the third the
 *     supplier types the details and that paper reads "A person will check this".
 *   · The permit's address becomes the pin, through the SHIPPED pin card
 *     (`CityPin`, "Is this your address?"); nothing is written until "Yes".
 *
 * ⛔ Nothing here decides anything. It shows what the server filed; the checks
 * run on the server, on sealed reads, when Submit is pressed.
 */

const SHOP_ROWS: ReadonlyArray<{ slot: ReadableSlotKey; title: string; hint: string }> = [
  { slot: 'dti_certificate', title: 'DTI or SEC registration', hint: 'Your DTI certificate or SEC registration — either one' },
  { slot: 'bir_2303', title: 'BIR 2303', hint: 'BIR Certificate of Registration, Form 2303' },
  { slot: 'mayors_permit', title: 'Business Permit', hint: 'This year’s Mayor’s / Business Permit' },
  // 🪪 Owner 2 Dec 2026: the owner's ID — only these three, no selfie. A manager may upload it.
  { slot: 'government_id', title: 'Owner’s ID', hint: 'The owner’s National ID, Driver’s License or Passport' },
];

/**
 * 🏬 A BRANCH'S OWN TWO PAPERS (owner 8 Dec 2026, Q2): its BIR 2303 and its Business Permit, in the same upload place.
 * The DTI/SEC is the main shop's — shown as shared, nothing to send (specs
 * prototypes/supplier_branch_verification_2026-11-14_fable.html §2).
 */
const BRANCH_ROWS: ReadonlyArray<{ slot: ReadableSlotKey; title: string; hint: string }> = BRANCH_PAPER_SLOTS.map((slot) => ({
  slot,
  title: BRANCH_PAPER_TITLE[slot],
  hint: slot === 'bir_2303' ? 'This branch’s own — its TIN ends in its branch code' : 'This branch’s own, from its city hall',
}));

/** The check refuses a bigger paper (`checkPaperFile`), so the picker does, in the same number, before it goes up. */
const PAPER_MAX_MB = PAPER_MAX_BYTES / (1024 * 1024);

/** What the upload place's action answers — the shop's (`updateDocUploadInline`) and a branch's (`branchRequest`) alike. */
type PlaceResult = { ok: true; reports?: IntakeReport[] } | { ok: false; error: string };
type PlaceAction = (fd: FormData) => Promise<PlaceResult>;

/** The typed form after three tries — one date for a BIR 2303, which has no end date. */
const TYPED_FIELDS: Record<ReadableSlotKey, ReadonlyArray<{ key: string; label: string }>> = {
  dti_certificate: [
    { key: 'registered_business_name', label: 'Registered name' },
    { key: 'registration_number_raw', label: 'Registration number' },
    { key: 'valid_until', label: 'Good until' },
  ],
  bir_2303: [
    { key: 'registered_business_name', label: 'Registered name' },
    { key: 'tin_number', label: 'TIN' },
    { key: 'registered_address', label: 'Registered address' },
    { key: 'date_registered', label: 'Date registered' },
  ],
  // The approved papers demo (DECISION_LOG 7e4de291): "Type what's on your permit instead" — two fields.
  mayors_permit: [
    { key: 'permit_number', label: 'Permit number' },
    { key: 'valid_until', label: 'Good until' },
  ],
  government_id: [
    { key: 'owner_name', label: 'Name on the ID' },
    { key: 'id_number', label: 'ID number' },
    { key: 'valid_until', label: 'Good until' },
  ],
};

/** --m-slate-2: 5.38:1 on white, the AA-clearing grey (the faint --m-slate-3 measures 3.67:1). */
const MUTE = 'var(--m-slate-2)';

function asSlot(v: unknown): IntakeSlot | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as IntakeSlot;
  return { ...o, attempts: typeof o.attempts === 'number' ? o.attempts : 0 };
}

function fileName(ref: string): string {
  const last = ref.split('/').pop() ?? ref;
  // Upload keys carry a uuid prefix — show the name the person chose when we can.
  return last.replace(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[-_]?/i, '') || last;
}

function addressOf(m: ModelPaperRead): string | null {
  return [m.address, m.barangay && !(m.address ?? '').toLowerCase().includes(m.barangay.toLowerCase()) ? `Brgy. ${m.barangay}` : null, m.city && !(m.address ?? '').toLowerCase().includes(m.city.toLowerCase()) ? m.city : null]
    .filter(Boolean)
    .join(', ') || null;
}

/** The read values, read-only, in the design's order. */
function readLines(slot: ReadableSlotKey, m: ModelPaperRead): Array<[string, string]> {
  // The approved papers demo (DECISION_LOG 7e4de291): DTI/SEC → Name · Number · Good until;
  // BIR 2303 → Name · TIN · Address; Business Permit → Number · Address · Good until.
  const out: Array<[string, string]> = [];
  const name = m.accountName ?? m.ownerName;
  const addr = addressOf(m);
  const until = m.expirationDate ? formatLongDate(m.expirationDate) : null;
  if (slot === 'dti_certificate') {
    if (name) out.push(['Name', name]);
    if (m.registrationNumber) out.push(['Number', m.registrationNumber]);
    if (until) out.push(['Good until', until]);
  } else if (slot === 'bir_2303') {
    if (name) out.push(['Name', name]);
    if (m.registrationNumber) out.push(['TIN', m.registrationNumber]);
    if (addr) out.push(['Address', addr]);
  } else if (slot === 'government_id') {
    // 🪪 The ID's number is shown with all but its last four hidden — even to its own owner, on a shared screen.
    if (m.ownerName) out.push(['Name', m.ownerName]);
    if (m.idType === 'philsys' || m.idType === 'drivers_license' || m.idType === 'passport') out.push(['ID', OWNER_ID_WORD[m.idType]]);
    const masked = maskIdNumber(m.idNumber);
    if (masked) out.push(['Number', masked]);
    if (until) out.push(['Good until', until]);
  } else {
    if (m.registrationNumber) out.push(['Number', m.registrationNumber]);
    if (addr) out.push(['Address', addr]);
    if (until) out.push(['Good until', until]);
  }
  return out;
}

/** What a report line adds under the file name. */
function reportTail(r: IntakeReport): string {
  switch (r.outcome) {
    case 'unreadable':
    case 'file_refused':
      return 'not kept';
    case 'tries_used_kept':
      return 'try 3 · kept';
    case 'read_ok':
      return 'read';
    default:
      return 'Not counted as a try.';
  }
}

export function PaperUploadPlace({
  payload,
  vendorProfileId,
  isVerified,
  onSaved,
  branch,
}: {
  payload: InlineDocsPayload;
  vendorProfileId: string;
  /** From the page's one authoritative read, threaded down — never a probe here. */
  isVerified: boolean;
  onSaved: () => void;
  /**
   * 🏬 The same place, for ONE branch's own papers (owner 8 Dec 2026): its two slots, its own folder, and the branch
   * request action. `payload.identityValues.registered_address` carries the branch's confirmed address, so the pin
   * card closes once the permit's address is the branch's.
   */
  branch?: { branchId: string };
}) {
  const toast = useToast();
  const ROWS = branch ? BRANCH_ROWS : SHOP_ROWS;
  const act: PlaceAction = (fd) => {
    if (!branch) return updateDocUploadInline(null, fd);
    fd.set('branch_id', branch.branchId);
    return branchRequest(null, fd);
  };
  const locked = !payload.editable;
  const today = manilaDayOf(new Date())!;
  const [pending, start] = useTransition();
  const [checking, setChecking] = useState(0);
  const [reports, setReports] = useState<IntakeReport[]>([]);
  const [pickerKey, setPickerKey] = useState(0);

  const slots = useMemo(
    () => Object.fromEntries(ROWS.map((r) => [r.slot, asSlot(payload.docMap[r.slot])])) as Record<ReadableSlotKey, IntakeSlot | null>,
    [payload.docMap, ROWS],
  );
  // 🧾 ONE PAPER, ONE STATE (W1-B12): each row, its reason and the "N of 3" are ONE derivation (`paperState`) of the
  // stored slot plus the last upload's word on THAT paper — the list below draws only the files that named no paper.
  const lastSaid = latestReportBySlot(reports);
  const states = Object.fromEntries(
    ROWS.map((r) => [
      r.slot,
      paperState(payload.docMap[r.slot], lastSaid[r.slot] ?? null, {
        reading: pending && checking > 0,
        sent: locked,
        sentBackReason: sentBackOf(payload.docMap[r.slot] as DocUpload)?.reason ?? null,
      }),
    ]),
  ) as Record<ReadableSlotKey, ReturnType<typeof paperState>>;
  // 📥 Kept while the reader was away: listed on its own below, never as a refused file.
  const waiting = locked ? [] : waitingPapers(payload.docMap[WAITING_KEY]);
  const unplaced = unplacedReports(reports).filter((r) => !r.waiting);
  const inCount = ROWS.filter((r) => states[r.slot].isIn).length;
  // 🔁 A RENEWAL (approved design "Papers renewal", §3): last year's papers that are still good were kept in the
  // draft (`seedRenewalDraft`) — their rows say "Still good", the one that ran out says "Ended …", and the button
  // asks for that paper only. The supplier can still drop all three.
  const renewing = ROWS.some((r) => {
    const raw = payload.docMap[r.slot] as { renewal?: unknown } | undefined;
    return Boolean(raw && typeof raw === 'object' && raw.renewal);
  });
  // 🪪 The owner's ID is not part of a renewal's "still good / ended" story — it is simply asked for when absent.
  const standings = ROWS.map((r) => (r.slot === 'government_id' ? null : paperStanding(r.slot, payload.docMap[r.slot], renewing)));
  const endedSlots = ROWS.filter((_, i) => standings[i]?.kind === 'ended').map((r) => r.slot as RenewalSlotKey);
  const renewLabel = renewing ? renewalButtonLabel(endedSlots) : null;
  // One tap: once every paper of the renewal is in and read clean, the page presses the SAME Submit itself, so clean
  // papers go to Setnayan with that upload (§6). Only after an upload made here — never on a page load.
  const uploadedHere = useRef(false);
  const [sending, startSend] = useTransition();
  /** Why the papers didn't go by themselves: it stays, and Submit below sends them. */
  const [notGone, setNotGone] = useState<string | null>(null);
  const ready = renewing && payload.editable && payload.status === 'draft' && renewalReadyToSend(ROWS.map((r) => payload.docMap[r.slot]));
  useEffect(() => {
    if (!ready || !uploadedHere.current) return;
    uploadedHere.current = false;
    startSend(async () => {
      const res = await submitInlineForReview(null, new FormData()).catch(notThrough);
      setNotGone(res.ok ? null : res.error);
      onSaved();
    });
  }, [ready, onSaved]);
  // 🛡 THE PAPER THAT HOLDS THEM BACK (owner 2026-10-29, v13 note 4 — carried over from the retired pairs): an
  // unverified shop's FIRST missing paper is marked, and [Get verified] (`#docs`) brings it into view.
  const firstMissing = isVerified || locked ? null : (ROWS.find((r) => !slots[r.slot]?.r2_key)?.slot ?? null);
  const firstMissingRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (!firstMissing) return;
    const bring = () => {
      if (window.location.hash !== `#${VERIFY_DOCS_ANCHOR}`) return;
      window.setTimeout(() => firstMissingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 350);
    };
    bring();
    window.addEventListener('hashchange', bring);
    return () => window.removeEventListener('hashchange', bring);
  }, [firstMissing]);
  const permit = slots.mayors_permit;
  const proposal = permit?.pin_proposal ?? null;
  const pinConfirmed =
    Boolean(proposal) && (payload.identityValues.registered_address ?? '').trim() === (permit?.evidence?.model?.address ?? proposal?.address ?? '').trim();

  const save = (refs: string[], turnedBack: string[]) => {
    if (refs.length === 0) return;
    setNotSent([]);
    setNotGone(null);
    setChecking(refs.length);
    start(async () => {
      const fd = new FormData();
      fd.set('intent', 'intake');
      fd.set('r2_refs', JSON.stringify(refs));
      const res = await act(fd).catch(notThrough);
      setChecking(0);
      setPickerKey((k) => k + 1);
      setNotSent(turnedBack);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setReports(res.reports ?? []);
      uploadedHere.current = true;
      onSaved();
    });
  };

  /** 📥 "Read again": the server reads the files it kept. Its answer is told only when they are still not read. */
  const readAgain = () => {
    setChecking(Math.min(waiting.length, MAX_FILES_PER_INTAKE));
    start(async () => {
      const fd = new FormData();
      fd.set('intent', 'intake');
      fd.set('waiting', '1');
      const res = await act(fd).catch(notThrough);
      setChecking(0);
      if (!res.ok) {
        toast.error(res.error);
        onSaved(); // another phone may be reading them: what is on screen is read again
        return;
      }
      const said = res.reports ?? [];
      setReports(said);
      const still = said.find((r) => r.waiting);
      if (still) toast.error(still.message);
      uploadedHere.current = true;
      onSaved();
    });
  };

  /** 📥 "It's my Business Permit": a waiting file goes under that paper unread, for a person to check. */
  const sendUnread = (ref: string, slot: ReadableSlotKey) => {
    start(async () => {
      const fd = new FormData();
      fd.set('intent', 'intake');
      fd.set('waiting_ref', ref);
      fd.set('slot_key', slot);
      const res = await act(fd).catch(notThrough);
      if (!res.ok) toast.error(res.error);
      else setReports((rs) => rs.filter((r) => r.r2Key !== ref));
      onSaved(); // what is on screen is read again either way: another phone may have answered first
    });
  };

  // 📎 FOUR PICKED AT ONCE ARE SENT ONCE. The picker names each file as it lands; checking on the first one drew the
  // picker again while the others were still on their way, and they were lost (shop walk, 25 Dec 2026). So the landed
  // files wait here until nothing is on its way.
  const [landed, setLanded] = useState<string[]>([]);
  const [arriving, setArriving] = useState(false);
  // …and the ones that did NOT go up (too big, the wrong kind, a lost connection) are still named once the good ones are
  // in: the picker, and its own words, are drawn again then.
  const refused = useRef<string[]>([]);
  const [notSent, setNotSent] = useState<string[]>([]);
  useEffect(() => {
    if (arriving || landed.length === 0) return;
    setLanded([]);
    save(landed, refused.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `save` is this render's; the landed files are the news
  }, [arriving, landed]);

  // 🗑 TAKE A FILED PAPER BACK (owner 2 Dec 2026: "if they submitted a different document, how can they delete the
  // uploaded file?"). Only while the papers are the supplier's own draft — never once sent (`locked`). It asks first:
  // the file is deleted for good, and that paper starts over at try 1.
  const { confirm, dialog } = useConfirm();
  const [removing, startRemove] = useTransition();
  const removePaper = async (slot: ReadableSlotKey, title: string, close: () => void) => {
    const yes = await confirm({
      title: `Remove your ${title}?`,
      body: 'The file is deleted for good. Upload the right paper again whenever you are ready.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!yes) {
      close();
      return;
    }
    startRemove(async () => {
      const fd = new FormData();
      fd.set('intent', 'remove_paper');
      fd.set('slot_key', slot);
      const res = await act(fd).catch(notThrough);
      close();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setReports((rs) => rs.filter((r) => r.slot !== slot));
      toast.success(`${title} removed.`);
      onSaved();
    });
  };

  const removeWaiting = async (ref: string, close: () => void) => {
    const yes = await confirm({
      title: 'Remove this file?',
      body: 'It’s deleted for good. You can upload it again any time.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!yes) {
      close();
      return;
    }
    startRemove(async () => {
      const fd = new FormData();
      fd.set('intent', 'remove_paper');
      fd.set('waiting_ref', ref);
      const res = await act(fd).catch(notThrough);
      close();
      if (!res.ok) toast.error(res.error);
      else setReports((rs) => rs.filter((r) => r.r2Key !== ref));
      onSaved();
    });
  };

  return (
    <div className="space-y-4">
      {dialog}
      {/* A renewal asks only for the paper its row names; "your 4 documents" would ask for all of them. */}
      {locked || renewing ? null : (
        <p className="text-base font-semibold" style={{ color: 'var(--m-ink)' }}>
          {branch ? 'Please upload this branch’s documents here.' : 'Please upload your 4 documents here.'}
        </p>
      )}

      {locked ? null : (
        <div className="space-y-1.5">
          <FileUpload
            key={pickerKey}
            bucket="vendor-verification"
            pathPrefix={branch ? branchPaperFolder(vendorProfileId, branch.branchId) : `vendors/${vendorProfileId}/verification/papers`}
            name="r2_refs"
            multiple
            maxFiles={MAX_FILES_PER_INTAKE}
            limitMessage="Pick up to four files at a time."
            unsavedHint={null}
            currentValue={[]}
            maxSizeMB={PAPER_MAX_MB}
            acceptedTypes={['image/png', 'image/jpeg', 'application/pdf']}
            variant="wide"
            label={renewLabel ?? (branch ? 'Upload documents' : 'Upload your papers')}
            help={
              renewLabel
                ? `The other papers are still good. PDF / JPG / PNG up to ${formatCount(PAPER_MAX_MB)} MB each.`
                : branch
                  ? `Pick 1 or both at once — any order. PDF / JPG / PNG up to ${formatCount(PAPER_MAX_MB)} MB each.`
                  : `You can pick all four photos at once. A clear phone photo is fine. PDF / JPG / PNG up to ${formatCount(PAPER_MAX_MB)} MB each. We read up to ${PAPER_PAGES_PER_DAY} pages a day.`
            }
            disabled={pending || sending}
            onBusy={setArriving}
            onRefused={(says) => {
              refused.current = says;
              setNotSent([]);
            }}
            onChange={(val) => setLanded(Array.isArray(val) ? val : val ? [val] : [])}
          />
          {notSent.length > 0 ? (
            <ul className="space-y-1 text-sn-md text-danger-700" role="alert" data-papers-not-sent="">
              {notSent.map((says, i) => (
                <li key={`${i}-${says}`}>{says}</li>
              ))}
            </ul>
          ) : null}
          {sending ? (
            <p className="inline-flex items-center gap-1.5 text-sm" role="status" style={{ color: 'var(--m-ink)' }}>
              Checking your papers…
            </p>
          ) : null}
          {notGone && !sending ? (
            <p className="text-sn-md text-danger-700" role="alert" data-papers-not-gone="">
              {notGone} Your papers are saved here. Press Submit for review below to send them.
            </p>
          ) : null}
          {pending && checking > 0 ? (
            <p className="inline-flex items-center gap-1.5 text-sm" role="status" style={{ color: 'var(--m-ink)' }}>
              Checking {checking} {checking === 1 ? 'paper' : 'papers'}…
              <span className="text-xs" style={{ color: MUTE }}>
                {renewing ? 'A few seconds. Your file is already saved.' : 'Each one ticks as soon as we know what it is.'}
              </span>
            </p>
          ) : null}
        </div>
      )}

      {waiting.length > 0 ? (
        <div className="space-y-2 rounded-lg px-3 py-3" style={{ background: 'var(--m-orange-4)', color: 'var(--m-ink)' }} data-papers-waiting="">
          <p className="text-sn-md font-semibold" role="status">
            {waiting.length === 1 ? 'One file is kept, not read yet' : `${formatCount(waiting.length)} files are kept, not read yet`}
          </p>
          <p className="text-sn-sm">We couldn&rsquo;t read papers just now. Nothing to upload again: press Read again in a few minutes.</p>
          {branch ? (
            <div className="text-sn-sm">
              This branch&rsquo;s papers are sent once we can read them. Slide a file left to remove it. <InfoTip label="" ariaLabel="Why this branch waits">We take a branch&rsquo;s address from its permit.</InfoTip>
            </div>
          ) : (
            <div className="text-sn-sm">
              Or tell us which paper each file is, and a person checks it. Slide a file left to remove it. <InfoTip label="" ariaLabel="What gets sent">Only papers in your list below are sent.</InfoTip>
            </div>
          )}
          <ul>
            {waiting.map((w) => (
              <li key={w.r2_key}>
                <SwipeToDelete
                  label={`Remove ${fileName(w.r2_key)}`}
                  word="Remove"
                  busy={removing || pending}
                  radiusClass=""
                  surfaceClass="bg-[color:var(--m-orange-4)]"
                  onDelete={(close) => void removeWaiting(w.r2_key, close)}
                >
                  <span className="flex min-h-11 items-center">
                    <span className="min-w-0 truncate text-sn-sm">{fileName(w.r2_key)}</span>
                  </span>
                </SwipeToDelete>
                {branch ? null : <span className="flex flex-wrap gap-2 pb-2" role="group" aria-label={`Which paper is ${fileName(w.r2_key)}?`} data-paper-which="">
                  {ROWS.filter((r) => !states[r.slot].isIn).map((r) => (
                    <ActionButton key={r.slot} tone="neutral" icon={FileText} label={r.title} name={`${fileName(w.r2_key)} is my ${r.title}`} disabled={pending || removing} onClick={() => sendUnread(w.r2_key, r.slot)} />
                  ))}
                </span>}
              </li>
            ))}
          </ul>
          <ActionButton tone="brand" main icon={RotateCw} label="Read again" disabled={pending || removing} onClick={readAgain} />
        </div>
      ) : null}

      {unplaced.length > 0 ? (
        <ul className="space-y-1.5" aria-live="polite" data-paper-unplaced="">
          {unplaced.map((r, i) => (
            <li
              key={`${r.r2Key}-${r.page ?? 'x'}-${i}`}
              className="rounded-lg px-3 py-2 text-xs"
              style={{
                background: r.outcome === 'read_ok' || r.outcome === 'replaced' ? 'var(--m-paper-2)' : 'var(--m-orange-4)',
                color: 'var(--m-ink)',
              }}
            >
              <span className="font-medium">{r.message}</span>
              {sawLine(r.saw) ? (
                <span className="block" data-paper-saw="">
                  {sawLine(r.saw)}
                </span>
              ) : null}
              <span className="block" style={{ color: MUTE }}>
                {fileName(r.r2Key)}
                {r.page !== null ? ` · page ${r.page + 1}` : ''} · {reportTail(r)} · not filed under any paper
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {ROWS.some((r) => states[r.slot].kind === 'refused') ? (
        <details className="text-xs" style={{ color: MUTE }}>
          <summary className="flex min-h-[44px] cursor-pointer items-center">What doesn’t count as a try?</summary>
          {/* The approved demo's list — the code's own list is NOT_A_TRY (lib/paper-intake.ts). */}
          <ul className="list-disc space-y-0.5 pl-5">
            <li>A photo of the wrong paper</li>
            <li>A paper from a different shop name</li>
            <li>A permit that has already expired</li>
            <li>Your internet dropping mid-upload</li>
            <li>A file too big to send</li>
            <li>Our checker being busy</li>
          </ul>
        </details>
      ) : null}

      <div className="flex items-baseline justify-between">
        <h4 className="text-sm font-semibold" style={{ color: 'var(--m-ink)' }}>
          {branch ? 'This branch’s papers' : 'Your four documents'}
        </h4>
        <span className="text-xs tabular-nums" style={{ color: MUTE }} data-renewal-count={renewing ? '' : undefined}>
          {/* A branch counts the main shop's DTI/SEC as in: it is shared, nothing to send (drawing §2, "N of 3"). */}
          {renewing
            ? renewalCountLine(standings)
            : branch
              ? `${formatCount(inCount + 1)} of ${formatCount(ROWS.length + 1)}`
              : `${formatCount(inCount)} of ${formatCount(ROWS.length)}`}
        </span>
      </div>

      <ol className="divide-y" style={{ borderColor: 'var(--m-line)' }}>
        {branch ? (
          <li className="bg-[color:var(--m-paper)] p-3" style={{ borderColor: 'var(--m-line)' }} data-paper-shared="">
            <div className="flex min-h-[44px] items-start gap-3">
              <StatusIcon kind="ok" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold" style={{ color: 'var(--m-ink)' }}>
                  DTI or SEC
                </span>
                <span className="block text-xs" style={{ color: MUTE }}>
                  Shared with the main shop · nothing to send
                </span>
              </span>
            </div>
          </li>
        ) : null}
        {ROWS.map((row, rowIndex) => {
          const s = slots[row.slot];
          const standing = standings[rowIndex];
          const model = s?.evidence?.model ?? null;
          const st = states[row.slot];
          // The approved demo's words (Recognised · Reading… · Not clear enough — not kept · A person will check this ·
          // Waiting for a photo), each from the ONE state of this paper.
          let status: { icon: 'ok' | 'wait' | 'person' | 'none'; text: string } = {
            icon: st.kind === 'in' ? 'ok' : st.kind === 'person' ? 'person' : st.kind === 'waiting' ? 'none' : 'wait',
            text: st.text,
          };
          // 🔁 A RENEWAL row speaks the renewal's words over the ONE state: a kept/read paper says "Still good …", the one
          // that ran out says "Ended …" until a new copy is being read ("Checking…") or has been tried.
          if (standing && standing.kind !== 'ended' && st.kind === 'in') status = { icon: 'ok', text: standing.line };
          else if (standing?.kind === 'ended' && st.kind === 'reading') status = { icon: 'wait', text: 'Checking…' };
          else if (standing?.kind === 'ended' && st.kind === 'waiting') status = { icon: 'wait', text: standing.line };
          // 🗑 A filed paper can be taken back while the papers are still the supplier's draft (owner 2 Dec 2026).
          // A renewal not started yet has no draft to take a paper out of: what it keeps is the approved record.
          const removable = !locked && st.isIn && Boolean(s?.r2_key) && (Boolean(branch) || payload.applicationId !== null);
          // 🔎 What the reader thought this copy was, when it was refused (owner 2 Dec 2026).
          const saw = st.kind === 'refused' ? sawLine(lastSaid[row.slot]?.saw) : null;
          const mainTin = branch && row.slot === 'bir_2303' && st.kind === 'in' ? mainShopTinLine(payload.docMap, 'shop') : null;
          // 🗓 Last year's permit, taken in January: the shop reads when the new one is due. Asked before one is sent, too.
          const filedPermit = row.slot === 'mayors_permit' && st.isIn ? permitOnFile(s) : null;
          // A renewal that asks for the one after it (sent back or not) isn't answered by last year's.
          const asksForNew = renewalEndedOn(payload.docMap[row.slot]) !== null;
          const lastYears =
            filedPermit && lastYearsPermitTaken(filedPermit.endsOn, { sentOn: filedPermit.sentOn ?? today, today })
              ? branch
                ? LAST_YEARS_PERMIT.until
                : LAST_YEARS_PERMIT.shop
              : row.slot === 'mayors_permit' && !st.isIn && !standing && !asksForNew && !locked && lastYearsPermitMonth(today)
                ? LAST_YEARS_PERMIT.until
                : null;
          const tip =
            st.kind === 'refused' && lastSaid[row.slot]?.outcome === 'unreadable'
              ? st.attempts === 1
                ? 'Lay the paper flat, in good light, all four corners in.'
                : st.attempts === 2
                  ? 'A scan or the PDF from your email works best.'
                  : null
              : null;

          const body = (
            <div className="bg-[color:var(--m-paper)] p-3">
              {row.slot === firstMissing ? (
                <p className="mb-1.5 text-xs font-medium" style={{ color: 'var(--m-orange-deep)' }}>
                  Start here
                </p>
              ) : null}
              {/* 📨 The send-back's reason, on the NAMED paper only (owner 2026-11-14, "Only the named one" — #7627), is now
                  this paper's own state line (`paperState` → "Needs a new copy · …"): one line, never a second one beside it. */}
              <div className="flex min-h-[44px] items-start gap-3">
                <StatusIcon kind={status.icon} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold" style={{ color: 'var(--m-ink)' }}>
                    {row.title}
                  </span>
                  <span
                    className={`block text-xs${sentBackOf(payload.docMap[row.slot] as DocUpload) && !st.isIn ? ' font-medium text-danger-700' : ''}`}
                    style={sentBackOf(payload.docMap[row.slot] as DocUpload) && !st.isIn ? undefined : { color: status.icon === 'ok' ? 'var(--m-sage-deep)' : MUTE }}
                    data-paper-state={st.kind}
                    // audit #7898: a sent-back paper's "Needs a new copy · {reason}" is announced, as it was before.
                    role={sentBackOf(payload.docMap[row.slot] as DocUpload) && !st.isIn ? 'alert' : undefined}
                  >
                    {status.text}
                  </span>
                  {st.note ? (
                    <span className="block text-xs" style={{ color: MUTE }} data-paper-note="">
                      {st.note}
                    </span>
                  ) : null}
                  {saw ? (
                    <span className="block text-xs" style={{ color: MUTE }} data-paper-saw="">
                      {saw}
                    </span>
                  ) : null}
                  {tip ? (
                    <span className="block text-xs" style={{ color: MUTE }}>
                      {tip}
                    </span>
                  ) : null}
                  {status.icon === 'none' ? (
                    <span className="block text-xs" style={{ color: MUTE }}>
                      {row.hint}
                    </span>
                  ) : null}
                  {lastYears ? (
                    <span className="block text-sn-sm" style={{ color: 'var(--m-ink)' }} data-last-years-permit="">
                      {lastYears}
                    </span>
                  ) : null}
                </span>
              </div>

              {st.kind === 'in' && model && !standing ? (
                <div className="mt-2 space-y-1 pl-9">
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                    {readLines(row.slot, model).map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt style={{ color: MUTE }}>{k}</dt>
                        <dd className="break-words" style={{ color: 'var(--m-ink)' }}>
                          {v}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {mainTin ? (
                    <p className="text-sn-sm" style={{ color: 'var(--m-ink)' }} data-branch-tin="">
                      {mainTin}
                    </p>
                  ) : null}
                  {!removable ? null : (
                    <p className="text-xs" style={{ color: MUTE }}>
                      Something wrong? Upload a clearer copy, or slide this paper left to remove it.
                    </p>
                  )}
                </div>
              ) : null}

              {st.kind === 'person' && s?.r2_key && s.manual ? (
                <TypedForm slot={row.slot} typed={s.typed ?? null} locked={locked} fileRef={s.r2_key} onSaved={onSaved} act={act} />
              ) : null}
              {st.kind === 'person' && removable ? (
                <p className="mt-1 pl-9 text-xs" style={{ color: MUTE }}>
                  Wrong paper? Slide it left to remove it.
                </p>
              ) : null}
            </div>
          );

          return (
            <li
              key={row.slot}
              ref={row.slot === firstMissing ? firstMissingRef : undefined}
              data-first-missing={row.slot === firstMissing ? '' : undefined}
              data-paper-removable={removable ? '' : undefined}
              className={row.slot === firstMissing ? 'relative z-10 scroll-mt-24 ring-2 ring-[color:var(--m-orange)]' : undefined}
              style={{ borderColor: 'var(--m-line)' }}
            >
              {removable ? (
                <SwipeToDelete
                  label={`Remove your ${row.title}`}
                  word="Remove"
                  busy={removing}
                  radiusClass=""
                  surfaceClass="bg-[color:var(--m-paper)]"
                  onDelete={(close) => void removePaper(row.slot, row.title, close)}
                >
                  {body}
                </SwipeToDelete>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ol>

      {proposal && !pinConfirmed && !locked ? (
        <PermitPin
          address={permit?.evidence?.model?.address ?? proposal.address}
          city={proposal.city ?? permit?.evidence?.model?.city ?? ''}
          onSaved={onSaved}
          branch={Boolean(branch)}
          act={act}
        />
      ) : null}

      <p className="text-xs" style={{ color: MUTE }}>
        Kept private — only Setnayan sees your papers.
      </p>
    </div>
  );
}

function StatusIcon({ kind }: { kind: 'ok' | 'wait' | 'person' | 'none' }) {
  const style =
    kind === 'ok'
      ? { background: 'var(--m-paper-2)', color: 'var(--m-sage-deep)' }
      : kind === 'wait'
        ? { background: 'var(--m-orange-4)', color: 'var(--m-orange-deep)' }
        : kind === 'person'
          ? { background: 'var(--m-line-soft)', color: 'var(--m-slate)' }
          : { background: 'var(--m-line-soft)', color: MUTE };
  const Icon = kind === 'ok' ? Check : kind === 'wait' ? Clock : kind === 'person' ? UserRound : Minus;
  return (
    <span aria-hidden className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full" style={style}>
      <Icon className="h-3.5 w-3.5" strokeWidth={2.5} />
    </span>
  );
}

/** After the third unclear try: type what the paper says; a person compares it by hand. */
function TypedForm({
  slot,
  typed,
  locked,
  fileRef,
  onSaved,
  act,
}: {
  slot: ReadableSlotKey;
  typed: Record<string, string> | null;
  locked: boolean;
  fileRef: string;
  onSaved: () => void;
  act: PlaceAction;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [values, setValues] = useState<Record<string, string>>(typed ?? {});
  const saved = typed && Object.keys(typed).length > 0;

  return (
    <div className="mt-2 space-y-2 pl-9">
      <p className="text-xs" style={{ color: MUTE }}>
        {fileName(fileRef)} · try 3 · kept
      </p>
      <p className="text-xs" style={{ color: 'var(--m-ink)' }}>
        {/* W1-B35: the state line above already says it is kept for a person — no second or third sentence here. */}
        <strong className="block">{slot === 'mayors_permit' ? 'Type what’s on your permit (optional)' : 'Type what’s on this paper (optional)'}</strong>
      </p>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const fd = new FormData();
            fd.set('intent', 'typed');
            fd.set('slot_key', slot);
            fd.set('typed_json', JSON.stringify(values));
            const res = await act(fd).catch(notThrough);
            if (res.ok) {
              // W1-B35/B36: nothing is SENT here — it goes with the papers when the supplier sends them.
              toast.success('Saved — it goes with your papers when you send them.');
              onSaved();
            } else {
              toast.error(res.error);
            }
          });
        }}
      >
        {TYPED_FIELDS[slot].map((f) =>
          locked ? (
            <p key={f.key} className="text-xs" style={{ color: 'var(--m-ink)' }}>
              <span style={{ color: MUTE }}>{f.label}</span> {values[f.key] ?? '—'}
            </p>
          ) : (
            <TypedRow
              key={f.key}
              name={f.label}
              value={values[f.key] ?? ''}
              boxed
              onKeep={(t) => setValues((v) => ({ ...v, [f.key]: t }))}
            />
          ),
        )}
        {slot === 'bir_2303' ? (
          <p className="text-xs" style={{ color: MUTE }}>
            A BIR 2303 has no end date, so there is one date here.
          </p>
        ) : null}
        {locked ? null : (
          <button type="submit" className="button-primary h-11 px-4 text-sm" disabled={pending}>
            {pending ? 'Sending…' : saved ? 'Send again' : 'Send for checking'}
          </button>
        )}
      </form>
    </div>
  );
}

/**
 * The permit locates the shop — the SHIPPED pin card ("Is this your address?"),
 * opened at the address read from the permit. "Yes, that's right" is the only
 * thing that writes the pin; the address saved is the permit's own words.
 */
function PermitPin({
  address,
  city,
  onSaved,
  branch,
  act,
}: {
  address: string;
  city: string;
  onSaved: () => void;
  /** A branch's permit sets the BRANCH's place (`branchRequest` · confirm_pin), never the shop's. */
  branch: boolean;
  act: PlaceAction;
}) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [confirmedCity, setConfirmedCity] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // One tap confirms (design v10 §2): "Yes, that's right" in the pin card saves the place.
  useEffect(() => {
    if (confirmedCity) formRef.current?.requestSubmit();
  }, [confirmedCity]);
  return (
    <form
      ref={formRef}
      className="space-y-2 pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        // Enter in the address box is not a "Yes" — only the pin card's answer saves.
        if (!confirmedCity) return;
        const fd = new FormData(e.currentTarget);
        fd.set('intent', branch ? 'confirm_pin' : 'confirm_permit_pin');
        start(async () => {
          const res = branch ? await act(fd).catch(notThrough) : await saveVerificationIdentityField(null, fd).catch(notThrough);
          if (res.ok) {
            toast.success(branch ? 'This branch’s place is set from its permit.' : 'Your place is set from your permit.');
            onSaved();
          } else {
            toast.error(res.error);
          }
        });
      }}
    >
      <p className="text-sm font-semibold" style={{ color: 'var(--m-ink)' }}>
        Is this your address?
      </p>
      <p className="text-xs" style={{ color: MUTE }}>
        {branch ? 'Read from this branch’s Business Permit.' : 'Read from your Business Permit. Clients see this pin on your shop.'}
      </p>
      <CityPin defaultAddress={address} defaultCity={city} onConfirmedChange={setConfirmedCity} />
      <p className="text-xs" style={{ color: MUTE }}>
        {pending ? 'Saving your place…' : 'Not quite? Drag the pin.'}
      </p>
    </form>
  );
}
