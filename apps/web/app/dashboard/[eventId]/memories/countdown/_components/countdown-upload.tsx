'use client';

/**
 * ⏳ ADD PHOTOS FOR THE COUNTDOWN VIDEO — they cost Papic credits and land in the event's Papic library (owner, 8 Dec
 * 2026: *"so these are 60 photos. which will be like 60 credits"* → asked "1 credit or 3": *"1 credit"*).
 *
 * 🔑 NOT A NEW CAPTURE PATH. It is Memories' Add photos (`add-to-library.tsx`) with one word more: the presign goes
 * through the SAME `/api/upload` seat route with `papicFor: 'countdown'` (the route checks Event Ultra and the open
 * countdown, then puts the file in the seat's `countdown/` folder), and the record through the SAME `recordSeatCapture`
 * — one atomic `papic_record_seat_capture` that spends the credit and writes the photo row together, or neither. The
 * price is `PAPIC_COUNTDOWN_PHOTO_COST`, asked through `papicCaptureCost(…, 'countdown')`; nothing here types it.
 *
 *   · the spend is said BEFORE anything is sent ("Adding 12 photos uses 12 of your 940 Papic credits"), with one press
 *     to go on; short → nothing is sent, with the shipped Get more credits door;
 *   · a balance that could not be read says so — never 0, never free; the server still decides each photo;
 *   · each photo is shrunk on the device to about 1600 px first, its date taken read from the original;
 *   · photos already on Setnayan (the Hub, the Story gallery, the Papic library) are never uploaded again — they cost
 *     nothing; removing a photo from the countdown refunds nothing and leaves it in the library.
 *
 * 🧬 EVERY PICK IS CHECKED FIRST, in the browser, before anything is said about credits (lib/countdown-video-dupes.ts,
 * thresholds measured): the same photo already in the 60 → "Already added — photo 12", not added; already in the
 * library → "You already have this one", used for free unless the couple picks "Upload anyway (1 credit)"; a
 * look-alike → "Looks like photo 12", Keep both (the default) or Remove — never removed for them. A photo that could
 * not be checked is uploaded like any new one: a failed check never blocks a photo and never calls it a duplicate.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { PillSelector } from '@/app/_components/pill-selector';
import { Check, ImagePlus, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { UploadRing } from '@/app/_components/upload-ring';
import { recordSeatCapture } from '@/app/papic/actions';
import { startAddingPhotos } from '@/app/dashboard/[eventId]/studio/papic/actions';
import { EXHAUSTED, readable, whyNot } from '@/app/dashboard/[eventId]/studio/papic/_components/add-to-library';
import { compressImageForWeb } from '@/lib/image-compress';
import { readTakenAt } from '@/lib/papic-phone-uploads-browser';
import { countNoun, formatCount } from '@/lib/format-number';
import { COUNTDOWN_PHOTOS_ASKED } from '@/lib/countdown-video';
import { countdownCreditsLine, countdownPhotoCost, countdownSpend } from '@/lib/countdown-video-credits';
import {
  dupeLine,
  judgePicks,
  type CountdownLibraryPhoto,
  type CountdownLibraryRead,
  type DupePrint,
  type DupeVerdict,
} from '@/lib/countdown-video-dupes';

/** The shared sender's clocks, as Add photos uses them. */
const UPLOAD_STALL_MS = 45_000;
const UPLOAD_RESPONSE_MS = 300_000;
const RECORD_STALL_MS = 60_000;
const MAX_PHOTO_MB = 25;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];
/** The countdown paints at most 1600 px a side; nothing larger is sent. */
const MAX_EDGE = 1600;

export type CountdownAdded = { ref: string; takenAt: string | null; localUrl: string };

type Refused = { name: string; why: string };

/** What the couple does with one checked pick: upload it (a credit), use the library's copy (free), or leave it out. */
type Choice = 'upload' | 'use' | 'skip';
type Pick = { file: File; preview: string; print: DupePrint | null; verdict: DupeVerdict; choice: Choice; library: CountdownLibraryPhoto | null };

/** How many photos are printed at once while checking. */
const CHECK_AT_ONCE = 4;

/** Run `fn` over `items`, `n` at a time; a throw is that item's null. */
async function eachAtMost<T, R>(items: readonly T[], n: number, fn: (t: T) => Promise<R | null>): Promise<(R | null)[]> {
  const out: (R | null)[] = new Array(items.length).fill(null);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!).catch(() => null);
      }
    }),
  );
  return out;
}

const firstChoice = (v: DupeVerdict): Choice =>
  v.kind === 'in-list' || v.kind === 'picked-twice' ? 'skip' : v.kind === 'library' ? 'use' : 'upload';

export function CountdownUpload({
  eventId,
  token: tokenAtOpen,
  pot: potAtOpen,
  buy,
  storeShell,
  room,
  list,
  library,
  disabled,
  onAdded,
}: {
  eventId: string;
  /** This host's camera token, or null — the first press claims it (`startAddingPhotos`). */
  token: string | null;
  /** Credits this camera can still spend, or null when it could not be read. */
  pot: number | null;
  /** The shipped Get more credits door (Apple's sheet in the app, Event services on the web), or null. */
  buy: ReactNode;
  /** In the store app build: the library is "your photo library", never named (`the-app-names-no-paid-service.test.ts`). */
  storeShell: boolean;
  /** How many more photos fit in the countdown. */
  room: number;
  /** The countdown's photos in order, each with the URL it is drawn from (null = could not be signed). */
  list: { ref: string; url: string | null }[];
  /** The event's Papic library photos a pick is checked against; `ok: false` = it could not be read. */
  library: CountdownLibraryRead;
  disabled?: boolean;
  /** One photo is in the library and recorded: add it to the countdown. */
  onAdded: (p: CountdownAdded) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef<string | null>(tokenAtOpen);
  const [pot, setPot] = useState<number | null>(potAtOpen);
  useEffect(() => setPot(potAtOpen), [potAtOpen]);
  const [pending, setPending] = useState<Pick[] | null>(null);
  const [checking, setChecking] = useState(false);
  /** Prints of photos already on Setnayan, by ref — each is printed once per visit. */
  const prints = useRef(new Map<string, DupePrint | null>());
  const [run, setRun] = useState<{ at: number; total: number; pct: number } | null>(null);
  const [refused, setRefused] = useState<Refused[]>([]);
  const [said, setSaid] = useState<string | null>(null);
  const [ranDry, setRanDry] = useState(false);

  const reset = () => {
    setPending((cur) => {
      cur?.forEach((p) => URL.revokeObjectURL(p.preview));
      return null;
    });
    setRefused([]);
    setSaid(null);
    setRanDry(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  /** Prints of known photos, from the cache or freshly (a photo that cannot be printed is never matched). */
  const known = async (items: { ref: string; url: string | null }[]) => {
    const { printOfUrl } = await import('@/lib/photo-phash-browser');
    const todo = items.filter((k) => k.url && !prints.current.has(k.ref));
    const got = await eachAtMost(todo, CHECK_AT_ONCE, (k) => printOfUrl(k.url!));
    todo.forEach((k, i) => prints.current.set(k.ref, got[i] ?? null));
    return items.map((k) => ({ ref: k.ref, print: prints.current.get(k.ref) ?? null }));
  };

  /** 1 · read the pick, CHECK it against what the couple already has, then SAY the spend — nothing is sent yet. */
  const onPick = async (fileList: FileList | null) => {
    // Copy first: the FileList is live, and the reset below empties it.
    const picked = fileList ? Array.from(fileList) : [];
    reset();
    if (picked.length === 0) return;
    const ok: File[] = [];
    const no: Refused[] = [];
    for (const f of picked) {
      if (!ACCEPTED.includes(f.type)) no.push({ name: f.name, why: 'Only JPEG, PNG or WebP photos.' });
      else if (f.size > MAX_PHOTO_MB * 1024 * 1024) no.push({ name: f.name, why: `Too large — photos can be up to ${formatCount(MAX_PHOTO_MB)} MB.` });
      else ok.push(f);
    }
    setRefused(no);
    if (ok.length > room) {
      setSaid(`That's more than ${formatCount(COUNTDOWN_PHOTOS_ASKED)}. Remove a photo to add another.`);
      return;
    }
    if (ok.length === 0) return;
    setChecking(true);
    let verdicts: DupeVerdict[] = ok.map(() => ({ kind: 'new' }));
    let picksPrinted: (DupePrint | null)[] = ok.map(() => null);
    try {
      const { printOfFile } = await import('@/lib/photo-phash-browser');
      const [mine, inList, inLibrary] = await Promise.all([
        eachAtMost(ok, CHECK_AT_ONCE, (f) => printOfFile(f)),
        known(list),
        known(library.photos.map((p) => ({ ref: p.ref, url: p.thumbUrl }))),
      ]);
      picksPrinted = mine;
      verdicts = judgePicks(mine, inList, inLibrary);
    } catch {
      /* the check failed — every pick goes up as new: a failed check never blocks a photo or calls it a copy */
    }
    setChecking(false);
    const byRef = new Map(library.photos.map((p) => [p.ref, p]));
    setPending(
      ok.map((file, i) => {
        const verdict = verdicts[i]!;
        return {
          file,
          preview: URL.createObjectURL(file),
          print: picksPrinted[i] ?? null,
          verdict,
          choice: firstChoice(verdict),
          library: verdict.kind === 'library' ? (byRef.get(verdict.ref) ?? null) : null,
        };
      }),
    );
  };

  const choose = (i: number, choice: Choice) =>
    setPending((cur) => (cur ? cur.map((p, j) => (j === i ? { ...p, choice } : p)) : cur));

  /** Sign + PUT one photo through the shared sender, as a countdown upload. */
  const send = useCallback(async (file: File, onProgress: (pct: number) => void) => {
    const { sendToStorage } = await import('@/lib/upload-send');
    const ext = file.type.includes('png') ? 'png' : file.type.includes('webp') ? 'webp' : 'jpg';
    // A neutral name: the picked file's own name never reaches the object key.
    const named = new File([file], `countdown-${Date.now()}.${ext}`, { type: file.type });
    const out = await sendToStorage(
      { file: named, contentType: named.type, papicSeatToken: tokenRef.current ?? '', papicAdded: true, papicFor: 'countdown' },
      { stallMs: UPLOAD_STALL_MS, responseMs: UPLOAD_RESPONSE_MS, onProgress },
    ).done;
    return out.ok ? ({ ok: true, ref: out.r2Ref } as const) : ({ ok: false, why: whyNot(out), code: out.code ?? null } as const);
  }, []);

  /** Record through the one atomic spend-and-row path, with a clock. */
  const record = useCallback(async (ref: string, takenMs: number | undefined) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stalled = new Promise<{ ok: false; error: string }>((resolve) => {
      timer = setTimeout(() => resolve({ ok: false, error: 'record_stalled' }), RECORD_STALL_MS);
    });
    try {
      return await Promise.race([
        recordSeatCapture(tokenRef.current ?? '', ref, 'photo', undefined, undefined, undefined, takenMs, undefined, true),
        stalled,
      ]);
    } catch {
      return { ok: false as const, error: 'record_failed' };
    } finally {
      clearTimeout(timer);
    }
  }, []);

  /** 2 · the couple said yes: claim the camera if needed, then one photo at a time. */
  const go = async () => {
    if (!pending) return;
    const uploads = pending.filter((p) => p.choice === 'upload');
    const uses = pending.filter((p) => p.choice === 'use' && p.library);
    if (!countdownSpend(uploads.length, pot).ok) return;
    setPending(null);
    pending.forEach((p) => URL.revokeObjectURL(p.preview));
    // A photo the couple already has: the library's own copy joins the countdown — no upload, no credit.
    for (const p of uses) {
      const taken = await readTakenAt(p.file).catch(() => null);
      onAdded({
        ref: p.library!.ref,
        takenAt: taken ? new Date(taken.atMs).toISOString() : p.library!.takenAt,
        localUrl: p.library!.url,
      });
    }
    const files = uploads.map((p) => p.file);
    const printOf = new Map(uploads.map((p) => [p.file, p.print]));
    if (files.length === 0) {
      setSaid(`${countNoun(uses.length, 'photo', 'photos')} you already had ${uses.length === 1 ? 'was' : 'were'} added to your countdown, free.`);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (!tokenRef.current) {
      let claim: Awaited<ReturnType<typeof startAddingPhotos>>;
      try {
        claim = await startAddingPhotos(eventId);
      } catch {
        claim = { ok: false, code: 'claim_failed', words: 'Adding photos didn’t start — nothing was uploaded. Try again in a moment.' };
      }
      if (!claim.ok) {
        setSaid(claim.words);
        return;
      }
      tokenRef.current = claim.token;
    }
    const no: Refused[] = [];
    let added = 0;
    for (let i = 0; i < files.length; i++) {
      const raw = files[i]!;
      setRun({ at: i + 1, total: files.length, pct: Math.round((i / files.length) * 100) });
      const progress = (p: number) => setRun({ at: i + 1, total: files.length, pct: Math.round(((i + p / 100) / files.length) * 100) });
      const taken = await readTakenAt(raw).catch(() => null);
      const small = await compressImageForWeb(raw, { maxEdge: MAX_EDGE }).catch(() => raw);
      const sent = await send(small, progress);
      if (!sent.ok) {
        no.push({ name: raw.name, why: sent.why });
        if (sent.code && EXHAUSTED.has(sent.code)) {
          setRanDry(true);
          break;
        }
        continue;
      }
      const res = await record(sent.ref, taken?.atMs);
      if (!res.ok) {
        no.push({ name: raw.name, why: readable(res.error) });
        if (EXHAUSTED.has(res.error)) {
          setRanDry(true);
          break;
        }
        continue;
      }
      added += 1;
      prints.current.set(sent.ref, printOf.get(raw) ?? null);
      setPot((p) => (typeof p === 'number' ? Math.max(0, p - countdownPhotoCost()) : p));
      onAdded({ ref: sent.ref, takenAt: taken ? new Date(taken.atMs).toISOString() : null, localUrl: URL.createObjectURL(raw) });
    }
    setRun(null);
    setRefused((prev) => [...prev, ...no]);
    const free = uses.length > 0 ? ` ${countNoun(uses.length, 'photo', 'photos')} you already had ${uses.length === 1 ? 'was' : 'were'} added for free.` : '';
    if (added > 0) setSaid(`${countNoun(added, 'photo', 'photos')} added to your countdown and ${storeShell ? 'your photo library' : 'your Papic library'}.${free}`);
    else if (free) setSaid(free.trim());
    if (inputRef.current) inputRef.current.value = '';
  };

  const busy = run !== null || checking;

  return (
    <div className="flex flex-col gap-2" data-countdown-upload="">
      {run ? (
        <div className="flex items-center gap-3" data-countdown-upload-progress={run.at}>
          <UploadRing pct={run.pct} showPct label={`Adding photo ${formatCount(run.at)} of ${formatCount(run.total)}`} />
          <p role="status" aria-live="polite" className="text-sn-md text-ink">
            Adding photo {formatCount(run.at)} of {formatCount(run.total)}…
          </p>
        </div>
      ) : checking ? (
        <p role="status" aria-live="polite" className="text-sn-md text-ink" data-countdown-checking="">
          Checking for photos you already have…
        </p>
      ) : pending ? (
        <Review
          picks={pending}
          pot={pot}
          libraryRead={library.ok}
          storeShell={storeShell}
          buy={buy}
          onChoose={choose}
          onGo={() => void go()}
          onCancel={reset}
        />
      ) : (
        <div className="flex flex-col gap-1">
          <div>
            <ActionButton
              tone="neutral"
              icon={ImagePlus}
              label="Add photos"
              disabled={disabled || busy}
              onClick={() => inputRef.current?.click()}
              data-countdown-add=""
            />
          </div>
          <p className="text-sn-sm text-ink/60" data-countdown-credits={pot === null ? 'unread' : pot}>
            {countdownCreditsLine(pot)} Pick many at once. {formatCount(room)} more fit.
          </p>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        disabled={disabled || busy}
        onChange={(e) => void onPick(e.target.files)}
      />
      {said ? (
        <p role="status" className="text-sn-md text-ink" data-countdown-upload-said="">
          {said}
        </p>
      ) : null}
      {ranDry ? <div data-countdown-upload-ran-dry="">{buy ?? <p className="text-sn-sm text-ink/70">Get more credits from your event’s Home.</p>}</div> : null}
      {refused.length > 0 ? (
        <ul className="flex flex-col gap-1" data-countdown-upload-refused={refused.length}>
          {refused.map((r, i) => (
            <li key={`${r.name}-${i}`} className="text-sn-sm text-ink/70">
              <span className="text-ink">{r.name}</span> · {r.why}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const LIBRARY_CHOICES = (cost: number) =>
  [
    { key: 'use' as const, label: 'Use it (free)' },
    { key: 'upload' as const, label: `Upload anyway (${countNoun(cost, 'credit', 'credits')})` },
  ] as const;
const LOOKALIKE_CHOICES = [
  { key: 'upload' as const, label: 'Keep both' },
  { key: 'skip' as const, label: 'Remove' },
] as const;

/**
 * The checked pick: each photo the couple already has (or one like it) on its own row with what becomes of it, then
 * the spend for the ones that will be uploaded — the credit figure only ever from `countdownSpend` / `countdownPhotoCost`.
 */
function Review({
  picks,
  pot,
  libraryRead,
  storeShell,
  buy,
  onChoose,
  onGo,
  onCancel,
}: {
  picks: Pick[];
  pot: number | null;
  libraryRead: boolean;
  storeShell: boolean;
  buy: ReactNode;
  onChoose: (i: number, c: Choice) => void;
  onGo: () => void;
  onCancel: () => void;
}) {
  const uploads = picks.filter((p) => p.choice === 'upload').length;
  const uses = picks.filter((p) => p.choice === 'use').length;
  const adding = uploads + uses;
  const spend = countdownSpend(uploads, pot);
  const free = `${countNoun(uses, 'photo', 'photos')} you already have ${uses === 1 ? 'is' : 'are'} free.`;
  const line =
    uploads > 0 ? (uses > 0 ? `${spend.line} ${free}` : spend.line) : uses > 0 ? `${countNoun(uses, 'photo', 'photos')} you already have — free.` : 'Nothing new to add.';
  const cost = countdownPhotoCost();
  const flagged = picks.map((p, i) => ({ p, i })).filter(({ p }) => dupeLine(p.verdict) !== null);

  return (
    <div role={spend.ok ? undefined : 'alert'} className="sn-frame flex flex-col gap-3 p-4" data-countdown-spend={spend.ok ? spend.cost : 'short'}>
      {flagged.length > 0 ? (
        <ul className="flex flex-col gap-3" data-countdown-review={flagged.length}>
          {flagged.map(({ p, i }) => (
            <li key={`${p.file.name}-${i}`} className="flex flex-col gap-2" data-countdown-pick={p.verdict.kind}>
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.preview} alt="" className="h-11 w-11 shrink-0 rounded-md object-cover" />
                <div className="min-w-0">
                  <p className="text-sn-md text-ink" data-countdown-pick-line="">
                    {dupeLine(p.verdict)}
                  </p>
                  <p className="truncate text-sn-sm text-ink/60">{p.file.name}</p>
                </div>
              </div>
              {p.verdict.kind === 'library' ? (
                <PillSelector
                  label={`What to do with ${p.file.name}`}
                  grow={false}
                  value={p.choice === 'upload' ? 'upload' : 'use'}
                  options={LIBRARY_CHOICES(cost)}
                  onPick={(k) => onChoose(i, k)}
                  data="countdown-library-choice"
                />
              ) : p.verdict.kind === 'lookalike' || p.verdict.kind === 'lookalike-picked' ? (
                <PillSelector
                  label={`What to do with ${p.file.name}`}
                  grow={false}
                  value={p.choice === 'skip' ? 'skip' : 'upload'}
                  options={LOOKALIKE_CHOICES}
                  onPick={(k) => onChoose(i, k)}
                  data="countdown-lookalike-choice"
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {!libraryRead ? (
        <p className="text-sn-sm text-ink/70" data-countdown-library-unread="">
          We couldn’t check {storeShell ? 'your photo library' : 'your Papic library'} just now, so a photo already there would be
          uploaded again.
        </p>
      ) : null}
      <p className="text-sn-md text-ink" data-countdown-spend-line="">
        {line}
      </p>
      {spend.ok ? (
        <div className="flex flex-wrap gap-2">
          {adding > 0 ? (
            <ActionButton
              tone="brand"
              icon={Check}
              label={`Add ${adding === 1 ? '1 photo' : `${formatCount(adding)} photos`}`}
              onClick={onGo}
              data-countdown-spend-go=""
            />
          ) : null}
          <ActionButton tone="neutral" quiet icon={X} label={adding > 0 ? 'Cancel' : 'Done'} onClick={onCancel} />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {buy ?? <p className="text-sn-sm text-ink/70">Get more credits from your event’s Home.</p>}
          <p className="text-sn-sm text-ink/60">Photos already on Setnayan are still free to use.</p>
          <div>
            <ActionButton tone="neutral" quiet icon={X} label="Cancel" onClick={onCancel} />
          </div>
        </div>
      )}
    </div>
  );
}
