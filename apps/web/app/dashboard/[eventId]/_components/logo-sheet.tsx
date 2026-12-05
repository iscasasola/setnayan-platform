'use client';

/**
 * 📤 "YOUR LOGO" — the couple's logo, downloaded or sent to their suppliers (owner 3 Dec 2026, approved drawing
 * `logo_dashboard_2026-12-03_fable.html` v2: "have the logo easily accessible in the dashboard not inside event hub").
 *
 * Opened from the Today cover band's logo tile and from Event Details › Logo / monogram (`LogoDoor`). It reads
 * everything it draws when it opens (`logoShare(eventId, { kind: 'read' })`), so the page under it pays nothing.
 *
 *   · The logo is the one guests see (`heroMarkSvg` on the live row) — never the Maker's unapplied draft; a waiting
 *     draft is said in one line.
 *   · Download is drawn here, on the phone, from that one mark (`lib/logo-files.ts`, the print set's flattener): SVG,
 *     or a 3000 px PNG clear or on white, in the logo's own colours, the event colour, black or white.
 *   · Send posts the logo into each picked supplier chat through the shipped chat send (`lib/logo-share.server.ts`).
 *     Every supplier the couple chats with for this event is listed; booked ones are ticked first. (Owner's open
 *     choice, drawn default — "booked only" would be one filter in `readChats`.)
 *   · Suppliers the couple added by hand have no Setnayan chat: Share… hands the file to the phone's own share sheet.
 *     (Owner's open choice, drawn default ON.)
 *   · ⬆ UPLOAD YOUR OWN (owner 3 Dec 2026, drawing `logo_upload_door_2026-12-03`, DECISION_LOG "UPLOAD YOUR OWN DOOR IN
 *     THE LOGO SHEET"): beside Change your logo, and under Make your logo when there is none, a second quiet door to the
 *     SAME Logo editor with `add=image` — it lands on Add a layer with Image marked (`maker-logo.tsx`). No new storage:
 *     the editor traces the picture into a layer and the shipped Apply publishes it.
 */

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { Check, PenLine, Send, Share, Store, Upload } from 'lucide-react';
import { saveFileToDevice } from '@/lib/save-to-device';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import { ChosenRow, FormRows, TypedRow } from '@/app/_components/form-row';
import { Sk } from '@/components/skeletons';
import { useToast } from '@/app/_components/toast/toast-provider';
import { bespokeSvgToDataUri } from '@/lib/bespoke-monogram-shared';
import { formatCount } from '@/lib/format-number';
import { detailsItemHref } from '@/lib/maker-details-items';
import {
  LOGO_PRINT_PX,
  logoFileBackground,
  logoFileInkHex,
  logoFileInkOffered,
  logoFileMark,
  logoFileName,
  logoFileSvg,
  logoUploadHref,
  type LogoFileInk,
  type LogoFileKind,
} from '@/lib/logo-files';
import type { LogoSendResult, LogoSheet, LogoSheetRead } from '@/lib/logo-share-types';
import { logoShare } from '../_actions/logo-share';

const KIND_LABEL: Record<LogoFileKind, string> = {
  png: `PNG · print size (${LOGO_PRINT_PX} px)`,
  'png-white': 'PNG · on white',
  svg: 'SVG (for printers)',
};
const INK_LABEL: Record<LogoFileInk, string> = {
  own: "Logo's own colours",
  event: 'Event colour',
  black: 'Black',
  white: 'White',
};
const WHITE_ON_WHITE = 'A white logo cannot be seen on white. Pick another colour or file.';
const CHECKER =
  'conic-gradient(var(--color-wash) 25%, var(--color-paper) 0 50%, var(--color-wash) 0 75%, var(--color-paper) 0) 0 0 / 16px 16px';

type RowState = { kind: 'sending' } | { kind: 'sent' } | { kind: 'failed'; reason: string };

/**
 * 🧪 The sheet's read, handed in by a dev lab (`/dev/home-lab?logo=…`) so the sheet can be drawn with no database. Nothing in
 * the app provides it, so production always asks the one action (`the-logo-is-on-the-dashboard.test.ts`).
 */
const LabLogoSheetRead = createContext<LogoSheetRead | null>(null);
export function LabLogoSheetReadProvider({ read, children }: { read: LogoSheetRead; children: ReactNode }) {
  return <LabLogoSheetRead.Provider value={read}>{children}</LabLogoSheetRead.Provider>;
}

/** The file's text and name for one pick — null when the mark cannot be a still file. */
function buildFile(sheet: LogoSheet, kind: LogoFileKind, ink: LogoFileInk): { svg: string; name: string } | null {
  const flat = logoFileMark(sheet.mark);
  if (!flat) return null;
  const svg = logoFileSvg(flat, {
    ink: logoFileInkHex(ink, sheet.eventColour),
    fallbackInk: sheet.fallbackInk,
    background: logoFileBackground(kind),
  });
  return { svg, name: logoFileName(sheet.slug, kind, ink) };
}

/** SVG text → a PNG blob at print size, drawn by the browser. */
async function svgToPng(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = LOGO_PRINT_PX;
    canvas.height = LOGO_PRINT_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.drawImage(img, 0, 0, LOGO_PRINT_PX, LOGO_PRINT_PX);
    return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('no png'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function fileFor(sheet: LogoSheet, kind: LogoFileKind, ink: LogoFileInk): Promise<File | null> {
  const built = buildFile(sheet, kind, ink);
  if (!built) return null;
  const blob = kind === 'svg' ? new Blob([built.svg], { type: 'image/svg+xml' }) : await svgToPng(built.svg);
  return new File([blob], built.name, { type: blob.type });
}

function Swatch({ colour }: { colour: string }) {
  return <span aria-hidden className="inline-block h-4 w-4 shrink-0 rounded-full border border-ink/40" style={{ backgroundColor: colour }} />;
}

function Avatar({ initials }: { initials: string }) {
  return (
    <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--m-r-sm)] bg-terracotta/10 text-sn-11 font-semibold text-terracotta-700">
      {initials}
    </span>
  );
}

export function LogoSheet({
  eventId,
  open,
  onClose,
  makerHref,
}: {
  eventId: string;
  open: boolean;
  onClose: () => void;
  /** Where Make / Change your logo go — the Maker's Logo editor by default; null = this viewer has no Maker, so neither shows. */
  makerHref?: string | null;
}) {
  const maker = makerHref === undefined ? detailsItemHref(eventId, 'logo') : makerHref;
  const upload = maker ? logoUploadHref(maker) : null;
  const labRead = useContext(LabLogoSheetRead);
  const titleId = useId();
  const toast = useToast();
  const [read, setRead] = useState<LogoSheetRead | null>(null);
  const [kind, setKind] = useState<LogoFileKind>('png');
  const [ink, setInk] = useState<LogoFileInk>('own');
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [note, setNote] = useState('');
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    setRead(null);
    (labRead ? Promise.resolve(labRead) : logoShare(eventId, { kind: 'read' }))
      .then((r) => {
        const sheet = r as LogoSheetRead;
        setRead(sheet);
        if (sheet.status === 'ok' && sheet.chats.status === 'ok') {
          setPicked(new Set(sheet.chats.rows.filter((c) => c.booked).map((c) => c.threadId)));
        }
      })
      .catch(() => setRead({ status: 'unreadable' }));
  }, [eventId, labRead]);

  useEffect(() => {
    if (open) {
      setRows({});
      setNote('');
      load();
    }
  }, [open, load]);

  const sheet = read?.status === 'ok' ? read : null;
  // "Logo's own colours" shows the colour the logo is actually drawn in — its first coloured part, else the ink it falls back to.
  const ownInk = useMemo(() => {
    const flat = sheet?.mark ? logoFileMark(sheet.mark) : null;
    return flat?.parts.find((p) => p.fill)?.fill ?? sheet?.fallbackInk ?? '';
  }, [sheet]);
  const fileName = useMemo(() => (sheet ? logoFileName(sheet.slug, kind, ink) : null), [sheet, kind, ink]);
  const whiteOnWhite = kind === 'png-white' && ink === 'white';
  const previewInk = sheet ? logoFileInkHex(ink, sheet.eventColour) : null;
  const previewSrc = useMemo(() => {
    if (!sheet?.mark) return null;
    const built = previewInk ? buildFile(sheet, 'svg', ink) : null;
    return bespokeSvgToDataUri(built ? built.svg : sheet.mark);
  }, [sheet, ink, previewInk]);

  async function download() {
    if (!sheet || saving || whiteOnWhite) return;
    setSaving(true);
    try {
      const file = await fileFor(sheet, kind, ink);
      if (!file) throw new Error('not fileable');
      const saved = await saveFileToDevice(file);
      if (saved === 'failed') throw new Error('save failed');
      if (saved === 'expired') toast.info('Tap Download once more to save it.');
      else if (saved !== 'dismissed') toast.success(`Saved ${file.name}`);
    } catch {
      toast.error('Your logo could not be made into a file just now. Try again.');
    } finally {
      setSaving(false);
    }
  }

  async function shareOut() {
    if (!sheet) return;
    try {
      const file = await fileFor(sheet, 'png', 'own');
      if (!file) throw new Error('not fileable');
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: sheet.names ?? undefined });
      } else {
        const saved = await saveFileToDevice(file);
        if (saved === 'failed') throw new Error('save failed');
        if (saved === 'downloaded') toast.info(`Saved ${file.name} — send it from your phone or computer.`);
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      toast.error('Your logo could not be shared just now. Try again.');
    }
  }

  async function send(threadIds: string[]) {
    if (sending || threadIds.length === 0) return;
    setSending(true);
    setRows((r) => ({ ...r, ...Object.fromEntries(threadIds.map((t) => [t, { kind: 'sending' } as RowState])) }));
    try {
      const res = (await logoShare(eventId, { kind: 'send', threadIds, note })) as LogoSendResult;
      if (res.status !== 'ok') {
        const reason = res.status === 'no_logo' ? 'There is no logo to send yet.' : res.message;
        setRows((r) => ({ ...r, ...Object.fromEntries(threadIds.map((t) => [t, { kind: 'failed', reason } as RowState])) }));
        toast.error(reason);
        return;
      }
      setRows((r) => ({
        ...r,
        ...Object.fromEntries(res.results.map((x) => [x.threadId, x.ok ? ({ kind: 'sent' } as RowState) : ({ kind: 'failed', reason: x.reason } as RowState)])),
      }));
      const ok = res.results.filter((x) => x.ok).length;
      const bad = res.results.length - ok;
      if (bad === 0) toast.success(`Sent in ${formatCount(ok)} ${ok === 1 ? 'chat' : 'chats'}`);
      else toast.error(`Sent in ${formatCount(ok)} ${ok === 1 ? 'chat' : 'chats'}. ${formatCount(bad)} not sent.`);
    } catch {
      const reason = 'The connection dropped, so nothing reached their chat.';
      setRows((r) => ({ ...r, ...Object.fromEntries(threadIds.map((t) => [t, { kind: 'failed', reason } as RowState])) }));
      toast.error(reason);
    } finally {
      setSending(false);
    }
  }

  const chats = sheet?.chats.status === 'ok' ? sheet.chats.rows : [];
  const failedIds = Object.entries(rows).filter(([, s]) => s.kind === 'failed').map(([t]) => t);
  const failedLine = failedIds
    .map((t) => {
      const c = chats.find((x) => x.threadId === t);
      const s = rows[t];
      return `Not sent to ${c?.name ?? 'a supplier'}. ${s?.kind === 'failed' ? s.reason : ''}`;
    })
    .join(' ');
  const pickedOpen = [...picked].filter((t) => rows[t]?.kind !== 'sent');
  const anySent = Object.values(rows).some((s) => s.kind === 'sent');
  const allDone = anySent && failedIds.length === 0 && pickedOpen.length === 0;

  return (
    <Sheet open={open} onClose={onClose} labelledById={titleId} title="Your logo">
      <div className="flex flex-col px-4 pb-6" data-logo-sheet="">
        {read === null ? (
          <div className="flex items-center gap-3" aria-busy="true">
            <Sk className="h-24 w-24 rounded-[var(--m-r-sm)]" />
            <div className="flex flex-1 flex-col gap-2">
              <Sk className="h-4 w-40" />
              <Sk className="h-3 w-24" />
            </div>
          </div>
        ) : read.status === 'unreadable' ? (
          <div className="flex flex-col items-start gap-2" role="alert">
            <p className="text-sn-15 font-semibold text-ink">Couldn&rsquo;t read your logo</p>
            <p className="text-sn-13 text-ink/70">Nothing was changed. Try again in a moment.</p>
            <ActionButton tone="neutral" icon={Check} label="Try again" onClick={load} />
          </div>
        ) : !read.mark || !read.fileable ? (
          <div className="flex flex-col items-start gap-2" data-logo-sheet-empty="">
            <p className="text-sn-15 font-semibold text-ink">{read.mark ? 'This logo cannot be made into a file' : 'No logo yet'}</p>
            <p className="text-sn-13 text-ink/70">
              {read.mark
                ? 'It uses a part a file cannot draw. Change it in the Maker and Apply it, then download it here.'
                : 'Your guests see no logo yet. Make one in the Maker, or upload the one your designer made. Apply it, then you can download it and send it to your suppliers.'}
            </p>
            {maker && upload && !read.mark ? (
              <div className="mt-1 grid w-full gap-2" data-logo-doors="none">
                <ActionButton tone="brand" main icon={PenLine} label="Make your logo" href={maker} className="w-full" />
                <ActionButton tone="neutral" icon={Upload} label="Upload your own" href={upload} className="w-full" />
              </div>
            ) : maker ? (
              <ActionButton tone="brand" main icon={PenLine} label="Make your logo" href={maker} />
            ) : null}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <div
                className="flex h-24 w-24 shrink-0 overflow-hidden rounded-[var(--m-r-sm)] border border-ink/10"
                style={{ background: kind === 'png-white' ? 'var(--color-paper)' : ink === 'white' ? 'var(--color-ink)' : CHECKER }}
              >
                {previewSrc ? <img src={previewSrc} alt="" className="h-full w-full object-contain" /> : null}
              </div>
              <div className="min-w-0 flex-1">
                {read.names ? <p className="truncate text-sn-15 font-semibold text-ink">{read.names}</p> : null}
                {read.dateLabel ? <p className="text-sn-12 text-ink/60">{read.dateLabel}</p> : null}
                <p className="text-sn-12 text-ink/60">The logo your guests see</p>
              </div>
            </div>
            {maker && upload ? (
              <div className="mt-3 grid grid-cols-2 gap-2" data-logo-doors="logo">
                <ActionButton tone="neutral" icon={PenLine} label="Change your logo" href={maker} className="w-full" />
                <ActionButton tone="neutral" icon={Upload} label="Upload your own" href={upload} className="w-full" />
              </div>
            ) : null}
            {read.draftDiffers ? (
              <p className="mt-3 text-sn-13 text-ink/70" data-logo-draft-line="">
                Your unapplied changes are not in these files. Apply them to share the new logo.
              </p>
            ) : null}

            <h2 className="mb-2 mt-6 text-sn-13 font-semibold text-ink">Download</h2>
            <FormRows data="logo-download">
              <ChosenRow
                name="File"
                value={kind}
                options={(Object.keys(KIND_LABEL) as LogoFileKind[]).map((k) => ({ key: k, label: KIND_LABEL[k] }))}
                onPick={(k) => setKind(k as LogoFileKind)}
              />
              <ChosenRow
                name="Colour"
                value={ink}
                options={(Object.keys(INK_LABEL) as LogoFileInk[])
                  .filter((k) => logoFileInkOffered(k, read.eventColour))
                  .map((k) => ({
                    key: k,
                    label: INK_LABEL[k],
                    icon: <Swatch colour={logoFileInkHex(k, read.eventColour) ?? ownInk} />,
                  }))}
                onPick={(k) => setInk(k as LogoFileInk)}
              />
            </FormRows>
            {whiteOnWhite ? (
              <p role="status" className="mt-2 text-sn-13 text-danger">
                {WHITE_ON_WHITE}
              </p>
            ) : null}
            <div className="mt-2 flex items-center gap-3">
              <span className="min-w-0 flex-1 break-all text-sn-12 text-ink/60">{fileName}</span>
              <ActionButton
                tone="neutral"
                icon={Share}
                label="Download"
                onClick={download}
                waiting={whiteOnWhite}
                busy={saving ? 'Making the file…' : false}
              />
            </div>

            <h2 className="mb-2 mt-6 text-sn-13 font-semibold text-ink">Send to suppliers</h2>
            {read.chats.status === 'unreadable' ? (
              <div className="flex flex-col items-start gap-2" role="alert">
                <p className="text-sn-13 text-ink/70">Couldn&rsquo;t read your supplier chats. Nothing was sent.</p>
                <ActionButton tone="neutral" icon={Check} label="Try again" onClick={load} />
              </div>
            ) : chats.length === 0 ? (
              <div className="flex flex-col items-start gap-1" data-logo-send-empty="">
                <p className="text-sn-15 font-semibold text-ink">No supplier chats yet</p>
                <p className="text-sn-13 text-ink/70">Message a supplier from Suppliers. Once they accept, you can send your logo here.</p>
                <ActionButton tone="neutral" icon={Store} label="Open Suppliers" href={`/dashboard/${eventId}/vendors`} className="mt-1" />
              </div>
            ) : (
              <>
                <p className="mb-2 text-sn-13 text-ink/70">Posts your logo into each chat. They get a notice.</p>
                <ul className="sn-frame overflow-hidden" data-logo-send-list="">
                  {chats.map((c) => {
                    const st = rows[c.threadId];
                    const on = picked.has(c.threadId);
                    return (
                      <li key={c.threadId} className="border-t border-ink/10 first:border-t-0">
                        <label className="flex min-h-14 cursor-pointer items-center gap-2.5 px-3 py-2">
                          <Avatar initials={c.initials} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sn-15 font-semibold text-ink">{c.name}</span>
                            <span className="mt-0.5 flex items-center gap-2 text-sn-12 text-ink/60">
                              {c.category ? <span className="truncate">{c.category}</span> : null}
                              {c.booked ? (
                                <span className="inline-flex shrink-0 items-center gap-1 rounded-[var(--m-r-xs)] bg-success-700/10 px-1.5 text-sn-11 font-semibold text-success-700">
                                  <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />
                                  Booked
                                </span>
                              ) : null}
                            </span>
                          </span>
                          {st?.kind === 'sending' ? (
                            <span className="shrink-0 text-sn-13 text-ink/60">Sending…</span>
                          ) : st?.kind === 'sent' ? (
                            <span className="inline-flex shrink-0 items-center gap-1 text-sn-13 font-semibold text-success-700">
                              <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2.5} />
                              Sent
                            </span>
                          ) : st?.kind === 'failed' ? (
                            <span className="shrink-0 text-sn-13 font-semibold text-danger">Not sent</span>
                          ) : null}
                          {st?.kind === 'sending' || st?.kind === 'sent' ? null : (
                            <input
                              type="checkbox"
                              className="h-6 w-6 shrink-0 accent-terracotta"
                              checked={on}
                              disabled={sending}
                              aria-label={`Send to ${c.name}`}
                              onChange={() =>
                                setPicked((p) => {
                                  const n = new Set(p);
                                  if (n.has(c.threadId)) n.delete(c.threadId);
                                  else n.add(c.threadId);
                                  return n;
                                })
                              }
                            />
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
                {failedIds.length > 0 ? (
                  <p role="alert" className="mt-2 text-sn-13 text-danger">
                    {failedLine}
                  </p>
                ) : null}
                <div className="mt-3">
                  {/* The note is the chat message's own words — the one Field template (a long, boxed TypedRow). */}
                  <div className="sn-frame px-4">
                    <TypedRow
                      boxed
                      long
                      name="Note"
                      value={note}
                      empty="Add a note"
                      placeholder="Add a note"
                      maxLength={4000}
                      autoCapitalize="sentences"
                      readOnly={sending}
                      onType={setNote}
                      onKeep={(t) => setNote(t)}
                      data="logo-note"
                    />
                  </div>
                  <div className="mt-3 flex justify-end">
                    {allDone ? (
                      <ActionButton tone="brand" main icon={Check} label="Done" onClick={onClose} />
                    ) : failedIds.length > 0 && !sending ? (
                      <ActionButton tone="brand" main icon={Send} label="Try again" onClick={() => send(failedIds)} />
                    ) : (
                      <ActionButton
                        tone="brand"
                        main
                        icon={Send}
                        label={pickedOpen.length === 0 ? 'Pick a supplier' : `Send to ${formatCount(pickedOpen.length)} ${pickedOpen.length === 1 ? 'supplier' : 'suppliers'}`}
                        waiting={pickedOpen.length === 0}
                        busy={sending ? 'Sending…' : false}
                        onClick={() => send(pickedOpen)}
                      />
                    )}
                  </div>
                </div>
              </>
            )}

            {read.manual.status === 'ok' && read.manual.rows.length > 0 ? (
              <div className="mt-6" data-logo-manual="">
                <p className="mb-2 text-sn-13 text-ink/60">Added by you, not on Setnayan, so there is no chat. Share the file from your phone.</p>
                <ul className="sn-frame overflow-hidden">
                  {read.manual.rows.map((m) => (
                    <li key={m.id} className="flex min-h-14 items-center gap-2.5 border-t border-ink/10 px-3 py-2 first:border-t-0">
                      <Avatar initials={m.initials} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sn-15 font-semibold text-ink">{m.name}</span>
                        {m.category ? <span className="mt-0.5 block text-sn-12 text-ink/60">{m.category}</span> : null}
                      </span>
                      <ActionButton tone="neutral" icon={Share} label="Share…" onClick={shareOut} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </div>
    </Sheet>
  );
}
