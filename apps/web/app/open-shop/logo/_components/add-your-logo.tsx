'use client';

import { startTransition, useActionState, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Check, Clock, ImagePlus } from 'lucide-react';

import { FileUpload } from '@/app/_components/file-upload';
import { FirstRunBrand } from '@/app/_components/first-run-brand';
import { useOpenShopHead } from '../../_components/open-shop-layer';
import '@/app/vendor-dashboard/_components/supplier-look.css';
import { PictureFrameControl } from '@/app/_components/picture-frame-control';
import { updateVendorProfileField, type FieldSaveResult } from '@/app/vendor-dashboard/actions';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { PhotoPickLabel, PortfolioUploadBody } from '@/app/vendor-dashboard/_components/portfolio-upload';
import type { PortfolioUploadFacts } from '@/lib/portfolio-upload-facts';
import { OPEN_SHOP_STEP_COUNT } from '@/lib/open-shop-error-field';
import { LOGO_AND_COVER_DONE_TITLE, LOGO_AND_COVER_TITLE } from '@/lib/supplier-onboarding';
import { DEFAULT_LOGO_FRAME, LOGO_FRAME_INPUTS, SHOP_LOGO_UPLOAD, type LogoFrame } from '@/lib/open-shop-logo';
import { LOGO_LATER } from '@/lib/open-shop-validation';
import { storedPictureFrame } from '@/lib/picture-frame';
import { NOT_THROUGH, notThroughAction } from '@/lib/not-through';

/** How long after the last finished change the save goes (prototype v21: ~600 ms after you let go). */
const SAVE_AFTER_MS = 600;
/** Continue leaves only once nothing has started again for this long (an upload landing starts its save). */
const SETTLE_MS = 200;

type SaveAction = (prev: FieldSaveResult | null, form: FormData) => Promise<FieldSaveResult>;

/**
 * "Add your logo" — one screen, right after the shop opens (owner, the 2026-11-06 gate walk, A2), framed by dragging
 * and pinching the circle itself (owner 7 Nov, prototype v21, A3 — the shared `PictureFrameControl`). Every change
 * SAVES ON ITS OWN (*"change and save automatically"*): the upload, then each finished drag / pinch / zoom, ~600 ms
 * after the last one, through My Shop's own logo save — so the logo and its frame have one writer. One status, in
 * place: "Saving…" → "✓ Logo saved". Nothing re-renders the screen (a save never resets the screen).
 * Skip lands on Today before a logo is in; once it is saved, Continue does. Continue pressed while a photo is still on
 * its way saves it first, then goes on.
 *
 * 🖼 AND THE COVER PHOTO, UNDER IT (owner 2026-12-01, the two-step sign-up: *"we want logo and cover photo"*). A shop's
 * cover is its first Portfolio photo (or one picked on Your page — `photo-menus.tsx`, "your first Portfolio photo
 * becomes it"), so the cover is added through THE SHIPPED portfolio uploader (`PhotoPickLabel` → `PortfolioUploadBody`,
 * the same door as Shop › Cover photo › Upload photo): no new column, no second uploader. Optional, like the logo — a
 * skipped one stays on Today's first steps.
 */
export function AddYourLogo({
  vendorProfileId,
  shopName,
  storedLogoRef: logoUrl,
  displayUrl,
  frame: savedFrame,
  saveAction = updateVendorProfileField,
  doneHref = '/vendor-dashboard',
  cover = null,
}: {
  vendorProfileId: string;
  shopName: string;
  /** The stored `r2://` ref — a FORM value posted back, never rendered (the picture is `displayUrl`). */
  storedLogoRef: string | null;
  displayUrl: string | null;
  frame: LogoFrame;
  /** The save. Always `updateVendorProfileField` in the app; the dev lab hands in a stand-in that writes nothing. */
  saveAction?: SaveAction;
  /** W1-B21 — where Continue / Skip go: the plan offer a supplier arrived for (`?plan=`), else Today. */
  doneHref?: string;
  /** 🖼 The cover photo's uploader facts (the shop and its stored Portfolio list). Absent: no cover row (the dev lab). */
  cover?: PortfolioUploadFacts | null;
}) {
  const [ref, setRef] = useState<string>(logoUrl ?? '');
  const [preview, setPreview] = useState<string | null>(displayUrl);
  const [frame, setFrame] = useState<LogoFrame>(savedFrame ?? DEFAULT_LOGO_FRAME);
  const [state, save, saving] = useActionState<FieldSaveResult | null, FormData>(
    // 📶 A save whose request never arrived says so under the picture (its refusal line), never the error page.
    notThroughAction<FieldSaveResult | null>(saveAction, { ok: false, error: NOT_THROUGH }),
    null,
  );
  // A save is queued from the moment a change finishes until it is sent — "Saving…" covers that wait too.
  const [queued, setQueued] = useState(false);
  // The logo was in before this visit, or a save has succeeded here — then Continue, not Skip.
  const [hasSaved, setHasSaved] = useState(Boolean(logoUrl));
  // 🖼 The cover: already in (a Portfolio photo exists), or saved here. Files picked wait in the shipped uploader.
  const [coverIn, setCoverIn] = useState(Boolean(cover && cover.storedRefs.length > 0));
  const [coverFiles, setCoverFiles] = useState<File[] | null>(null);
  const [coverRound, setCoverRound] = useState(0);
  // 💾 A photo on its way is SAVED before Continue leaves (25 Dec 2026: a cover that had uploaded was lost without a word).
  const [logoUploading, setLogoUploading] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [goingOn, setGoingOn] = useState(false);
  const coverPart = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const anythingIn = hasSaved || coverIn;
  const timer = useRef<number | null>(null);
  const latest = useRef({ ref, frame });
  /** The logo the last sent save carried — '' for a removal — so its answer says whether a logo is now in. */
  const sent = useRef<string>(logoUrl ?? '');

  useEffect(() => {
    // Success is the action's answer, never the gesture (the SignInCard rule).
    if (state?.ok) setHasSaved(Boolean(sent.current));
  }, [state]);
  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  /** Queue the save. A removal saves too (an empty `logo_url` clears the logo and its frame) — "Changes save on their own". */
  function saveSoon(next: { ref?: string; frame?: LogoFrame }, removing = false) {
    latest.current = { ...latest.current, ...next };
    if (!latest.current.ref && !removing) return;
    setQueued(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      const f = storedPictureFrame(latest.current.frame);
      const form = new FormData();
      form.set('field', 'logo');
      form.set('logo_url', latest.current.ref);
      form.set(LOGO_FRAME_INPUTS.x, String(f.x));
      form.set(LOGO_FRAME_INPUTS.y, String(f.y));
      form.set(LOGO_FRAME_INPUTS.zoom, String(f.zoom));
      sent.current = latest.current.ref;
      setQueued(false);
      startTransition(() => {
        save(form);
      });
    }, SAVE_AFTER_MS);
  }

  const onItsWay = logoUploading || queued || saving || coverBusy;
  // Whatever did not go in keeps the person here, with its own words on the screen.
  const notIn = Boolean((state && !state.ok) || coverFiles);
  useEffect(() => {
    if (!goingOn || onItsWay) return;
    const t = window.setTimeout(() => {
      if (!notIn) return router.push(doneHref);
      setGoingOn(false);
      if (coverFiles) coverPart.current?.scrollIntoView({ block: 'start' });
    }, SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [goingOn, onItsWay, notIn, coverFiles, doneHref, router]);
  // The picked cover's progress, and any words about it, sit under the button that was pressed: bring them up.
  useEffect(() => {
    if (coverFiles) coverPart.current?.scrollIntoView({ block: 'start' });
  }, [coverFiles]);

  const status = queued || saving ? 'saving' : state?.ok ? 'saved' : null;
  // ⤴ A step of the one open-shop layer (final check B2): its title and "<shop> is open." ride in the head; ✕ lands
  // where Skip and Continue go — the shop is open.
  useOpenShopHead({ title: anythingIn ? LOGO_AND_COVER_DONE_TITLE : LOGO_AND_COVER_TITLE, line: `${shopName} is open.`, leaveTo: doneHref });

  return (
    /* 🧱 THE WIZARD'S OWN SHELL (walk 13 Nov 2026, F-W1-08). This screen used to be a centred card — no progress, the
       button floating mid-page, and the whole block re-centring (jumping) as the picture and its controls grew in. It
       now wears `/open-shop`'s frame: top-aligned, the wordmark over the five step bars (all filled — the shop is open),
       the step's title + line, and the same sticky bottom bar holding the one button. */
    // ⤴ Inside the one open-shop layer, in the supplier look (final check B2): no page shell, no warm page.
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-clip overscroll-contain" data-open-shop-logo="" data-supplier-look="">
      <div className="flex flex-1 flex-col gap-[18px] px-4 pt-6 md:mx-auto md:w-full md:max-w-[620px] md:px-7 md:pb-9">
        <div className="grid gap-3">
          <FirstRunBrand color="var(--m-ink)" size={13} />
          <div className="flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={OPEN_SHOP_STEP_COUNT} aria-valuenow={OPEN_SHOP_STEP_COUNT} aria-label="Your shop is open" data-open-shop-segments="">
            {Array.from({ length: OPEN_SHOP_STEP_COUNT }, (_, i) => i + 1).map((n) => (
              <div key={n} className="h-1 flex-1 rounded-full" style={{ background: 'rgb(var(--color-mulberry))' }} />
            ))}
          </div>
        </div>
        {/* The title and "<shop> is open." are in the layer's head; the rest of the line stays here. */}
        <p className="text-sm" style={{ color: 'var(--m-slate)' }}>
          Couples see your logo on every supplier card. Changes save on their own.
        </p>
        {state && !state.ok ? (
          <p
            className="mt-4 rounded-lg p-3 text-xs"
            style={{ background: 'var(--m-orange-4)', color: 'var(--m-ink)' }}
            role="alert"
          >
            {state.error}
          </p>
        ) : null}
        <div className="flex-1 space-y-4">
          {/* The circle IS the editor (prototype v21): it comes first, the bare picture and nothing over it. Once a
              picture is in, the upload below draws no second picture — only `[Replace photo] [Remove]` (`pills`). */}
          <PictureFrameControl
            imageUrl={ref ? preview : null}
            frame={frame}
            onChange={setFrame}
            onCommit={(f) => saveSoon({ frame: f })}
            status={status}
            savedLabel="Logo saved"
            alt="Your logo, as couples see it"
            tipTitle="The circle is what couples see"
          />
          <FileUpload
            bucket="media"
            pathPrefix={`vendors/${vendorProfileId}/logo`}
            name="logo_url"
            variant="square"
            roundPreview
            pills={{ replace: 'Replace photo' }}
            unsavedHint={null}
            onBusy={setLogoUploading}
            onRefused={(says) => {
              if (says.length > 0) setGoingOn(false);
            }}
            currentValue={ref || null}
            initialDisplayUrls={logoUrl && displayUrl ? { [logoUrl]: displayUrl } : {}}
            onChange={(v) => {
              const next = Array.isArray(v) ? (v[0] ?? '') : (v ?? '');
              setRef(next);
              if (!next) setPreview(null);
              // A new picture starts centred and saves the moment its upload is in.
              if (next) saveSoon({ ref: next, frame: latest.current.frame });
              // Remove: the logo goes from the shop too, on its own (one writer, the same save).
              else saveSoon({ ref: '', frame: DEFAULT_LOGO_FRAME }, true);
            }}
            onFilePicked={(file) => {
              // The frame is set on the picture in hand — no wait for the upload to answer. A new picture starts centred.
              setFrame(DEFAULT_LOGO_FRAME);
              latest.current = { ...latest.current, frame: DEFAULT_LOGO_FRAME };
              try {
                setPreview(URL.createObjectURL(file));
              } catch {
                setPreview(null);
              }
            }}
            // 📏 The one logo rule, shared with Today's logo row (F-W1-09).
            maxSizeMB={SHOP_LOGO_UPLOAD.maxSizeMB}
            compressImage
            acceptedTypes={[...SHOP_LOGO_UPLOAD.acceptedTypes]}
            qrGuard
          />
          {/* Shipped copy, one line, until a logo is in (v21 drops the skip hint once it saves). */}
          {hasSaved ? null : (
            <span className="block text-xs" style={{ color: 'var(--m-slate-3)' }}>
              {LOGO_LATER.hint}
            </span>
          )}
          {cover ? (
            <div ref={coverPart} className="grid gap-2 border-t pt-4" style={{ borderColor: 'var(--m-line)' }} data-open-shop-cover="">
              <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                Cover photo
              </span>
              <span className="block text-xs" style={{ color: 'var(--m-slate-3)' }}>
                The big photo at the top of your page. Your first portfolio photo becomes it.
              </span>
              {coverFiles ? (
                <PortfolioUploadBody
                  key={coverRound}
                  facts={cover}
                  files={coverFiles}
                  saveWhenUploaded
                  onBusy={setCoverBusy}
                  onSaved={() => {
                    setCoverIn(true);
                    setCoverFiles(null);
                  }}
                />
              ) : (
                <span className="flex flex-wrap items-center gap-3">
                  {coverIn ? (
                    <span className="inline-flex items-center gap-1 text-sm font-medium" style={{ color: 'rgb(var(--color-ok))' }} data-open-shop-cover-in="">
                      <Check aria-hidden className="h-4 w-4" strokeWidth={2} />
                      Cover photo in
                    </span>
                  ) : null}
                  <PhotoPickLabel
                    className={actionButtonClass('neutral')}
                    data="open-shop-cover-pick"
                    onPick={(files) => {
                      setCoverFiles(files);
                      setCoverRound((r) => r + 1);
                    }}
                  >
                    <ImagePlus aria-hidden strokeWidth={1.9} />
                    <span className="lbl">{coverIn ? 'Add another photo' : 'Upload cover photo'}</span>
                  </PhotoPickLabel>
                </span>
              )}
            </div>
          ) : null}
        </div>
          {/* The thumb row: one content-width pill on the right (BUTTON_RULE) — in the wizard's sticky bottom bar. */}
          <div
            className="sticky bottom-0 z-10 -mx-4 mt-auto flex items-center justify-end gap-2.5 border-t px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 md:static md:mx-0 md:border-0 md:px-0 md:pb-0 md:pt-1"
            style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper)' }}
            data-open-shop-bar=""
          >
            {onItsWay || goingOn ? (
              <ActionButton
                tone="brand"
                main
                icon={ArrowRight}
                label="Continue"
                busy={goingOn ? 'Saving…' : null}
                onClick={() => setGoingOn(true)}
                data-testid="open-shop-logo-saving"
              />
            ) : anythingIn ? (
              <ActionButton tone="brand" main icon={ArrowRight} label="Continue" href={doneHref} data-testid="open-shop-logo-continue" />
            ) : (
              <ActionButton tone="neutral" icon={Clock} label="Skip for now" href={doneHref} data-testid="open-shop-logo-skip" />
            )}
          </div>
      </div>
    </div>
  );
}
