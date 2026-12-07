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
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ImagePlus, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { UploadRing } from '@/app/_components/upload-ring';
import { recordSeatCapture } from '@/app/papic/actions';
import { startAddingPhotos } from '@/app/dashboard/[eventId]/studio/papic/actions';
import { EXHAUSTED, readable, whyNot } from '@/app/dashboard/[eventId]/studio/papic/_components/add-to-library';
import { compressImageForWeb } from '@/lib/image-compress';
import { readTakenAt } from '@/lib/papic-phone-uploads-browser';
import { formatCount } from '@/lib/format-number';
import { COUNTDOWN_PHOTOS_ASKED } from '@/lib/countdown-video';
import { countdownCreditsLine, countdownPhotoCost, countdownSpend, type CountdownSpend } from '@/lib/countdown-video-credits';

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

export function CountdownUpload({
  eventId,
  token: tokenAtOpen,
  pot: potAtOpen,
  buy,
  room,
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
  /** How many more photos fit in the countdown. */
  room: number;
  disabled?: boolean;
  /** One photo is in the library and recorded: add it to the countdown. */
  onAdded: (p: CountdownAdded) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef<string | null>(tokenAtOpen);
  const [pot, setPot] = useState<number | null>(potAtOpen);
  useEffect(() => setPot(potAtOpen), [potAtOpen]);
  const [pending, setPending] = useState<{ files: File[]; spend: CountdownSpend } | null>(null);
  const [run, setRun] = useState<{ at: number; total: number; pct: number } | null>(null);
  const [refused, setRefused] = useState<Refused[]>([]);
  const [said, setSaid] = useState<string | null>(null);
  const [ranDry, setRanDry] = useState(false);

  const reset = () => {
    setPending(null);
    setRefused([]);
    setSaid(null);
    setRanDry(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  /** 1 · read the pick, then SAY the spend — nothing is sent yet. */
  const onPick = (list: FileList | null) => {
    // Copy first: the FileList is live, and the reset below empties it.
    const picked = list ? Array.from(list) : [];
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
    setPending({ files: ok, spend: countdownSpend(ok.length, pot) });
  };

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
    if (!pending || !pending.spend.ok) return;
    const files = pending.files;
    setPending(null);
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
      setPot((p) => (typeof p === 'number' ? Math.max(0, p - countdownPhotoCost()) : p));
      onAdded({ ref: sent.ref, takenAt: taken ? new Date(taken.atMs).toISOString() : null, localUrl: URL.createObjectURL(raw) });
    }
    setRun(null);
    setRefused((prev) => [...prev, ...no]);
    if (added > 0) setSaid(added === 1 ? '1 photo added to your countdown and your Papic library.' : `${formatCount(added)} photos added to your countdown and your Papic library.`);
    if (inputRef.current) inputRef.current.value = '';
  };

  const busy = run !== null;

  return (
    <div className="flex flex-col gap-2" data-countdown-upload="">
      {run ? (
        <div className="flex items-center gap-3" data-countdown-upload-progress={run.at}>
          <UploadRing pct={run.pct} showPct label={`Adding photo ${run.at} of ${run.total}`} />
          <p role="status" aria-live="polite" className="text-sn-md text-ink">
            Adding photo {formatCount(run.at)} of {formatCount(run.total)}…
          </p>
        </div>
      ) : pending ? (
        <div
          role={pending.spend.ok ? undefined : 'alert'}
          className="sn-frame flex flex-col gap-3 p-4"
          data-countdown-spend={pending.spend.ok ? pending.spend.cost : 'short'}
        >
          <p className="text-sn-md text-ink">{pending.spend.line}</p>
          {pending.spend.ok ? (
            <div className="flex flex-wrap gap-2">
              <ActionButton
                tone="brand"
                icon={Check}
                label={`Add ${pending.files.length === 1 ? '1 photo' : `${formatCount(pending.files.length)} photos`}`}
                onClick={() => void go()}
                data-countdown-spend-go=""
              />
              <ActionButton tone="neutral" quiet icon={X} label="Cancel" onClick={reset} />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {buy ?? <p className="text-sn-sm text-ink/70">Get more credits from your event’s Home.</p>}
              <p className="text-sn-sm text-ink/60">Photos already on Setnayan are still free to use.</p>
              <div>
                <ActionButton tone="neutral" quiet icon={X} label="Cancel" onClick={reset} />
              </div>
            </div>
          )}
        </div>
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
        onChange={(e) => onPick(e.target.files)}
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
