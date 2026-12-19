'use client';

import { NOT_THROUGH, isNotThrough, notThroughAction } from '@/lib/not-through';
import { NotThroughLine } from '@/app/vendor-dashboard/_components/not-through-line';
import { useActionState, useEffect, useRef, useState } from 'react';
import { Check, Images } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { useToast } from '@/app/_components/toast/toast-provider';
import { InstagramConnectCard } from '@/app/vendor-dashboard/_components/instagram-connect-card';
import { VideoLinksEditor } from '@/app/vendor-dashboard/_components/video-links-editor';
import type { VendorIgConnectionStatus, VendorIgMediaRow } from '@/lib/vendor-instagram-status';
import { updateVendorProfileField, type FieldSaveResult } from '../../actions';
import { CouldNotLoad } from './could-not-load';
import { PortfolioForm } from './portfolio-form';

/*
 * GALLERY & MEDIA — MOVED, NOT REWRITTEN, out of `website-editor.tsx` (simpler supplier dashboard step 5,
 * 2026-10-14). The website editor's curation controls became Your page's parts (`website/_components/page-parts.tsx`,
 * a draft and one Apply); the three media editors — portfolio photos, featured videos, Instagram — are what a
 * supplier ADDS, so they are Your collections' "Add photos" (`#gallery-media`, the Instagram callback's landing).
 * Each keeps its own Save: an upload is storing a photo, not publishing the page — whether the gallery shows is the
 * page's Photos switch.
 */
/* ─── Gallery & media (ALL TIERS) ───────────────────────────────────────────
 * The three editors relocated from the retired /vendor-dashboard/profile page
 * (2026-07-05): portfolio photos, featured videos, and Instagram. Every vendor
 * (Free included) can curate their gallery — these are NOT tier-gated.
 *
 * Portfolio + videos persist via the single-field `updateVendorProfileField`
 * action (the SAME parse/tier-cap/QR-guard/repost-hash the retired full form
 * used), each with an inline Save button that appears when the field is dirty
 * (matches the About/address save pattern in this editor). Instagram keeps its
 * own OAuth connect/callback/sync routes UNCHANGED. */
export function GalleryMedia({
  vendorProfileId,
  portfolioRefs,
  portfolioDisplayMap,
  portfolioMax,
  portfolioAllowanceUnread = false,
  walletBalance = null,
  labPicked,
  galleryVideoLinks,
  videosHere = true,
  igConfigured,
  igConnection,
  igUnavailable,
  igMedia,
  igFlash,
}: {
  vendorProfileId: string;
  portfolioRefs: string[];
  portfolioDisplayMap: Record<string, string>;
  portfolioMax: number;
  /** The shop's own allowance could not be read: say so — never "first 50 free" in its place. */
  portfolioAllowanceUnread?: boolean;
  /** 💳 The shop wallet the portfolio spends past its free room (owner 2026-10-23). `null` = unread — never 0. */
  walletBalance?: number | null;
  /** Dev lab only: refs already picked but not saved (frame port-spend). Production never passes it. */
  labPicked?: string[];
  galleryVideoLinks: string[];
  /** 🎬 false where the page edits the same links row by row (Portfolio › Video links, Build 2 §10 #35) — one column,
   *  one editor on a screen, so two forms never race to overwrite it. Default true: every other caller as before. */
  videosHere?: boolean;
  igConfigured: boolean;
  igConnection: VendorIgConnectionStatus | null;
  /* `connection: null` is ALSO what "never connected" looks like, so the card
     cannot tell the two apart on its own. */
  igUnavailable?: boolean;
  igMedia: VendorIgMediaRow[];
  igFlash: { kind: 'ok' | 'error'; message: string } | null;
}) {
  const toast = useToast();

  return (
    <section
      className="space-y-5"
    >
      <div className="flex items-center gap-1.5">
        <Images
          className="h-4 w-4"
          strokeWidth={1.75}
          aria-hidden
          style={{ color: 'var(--m-orange-2)' }}
        />
        <h3 className="text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
          Portfolio &amp; media
        </h3>
      </div>

      {/* Portfolio photos — same <FileUpload> the retired /profile page used (multiple · watermark · qrGuard), now
          priced: the free room, then the shop wallet (owner 2026-10-23, prototype shop_wallet_portfolio_credits). */}
      <PortfolioForm
        vendorProfileId={vendorProfileId}
        storedRefs={portfolioRefs}
        displayMap={portfolioDisplayMap}
        free={portfolioMax}
        allowanceUnread={portfolioAllowanceUnread}
        walletBalance={walletBalance}
        labPicked={labPicked}
        toast={toast}
      />

      {/* Featured videos — same <VideoLinksEditor> (all tiers · gallery_video_links).
          Paste YouTube/Vimeo (inline players) or Instagram/Facebook/TikTok (link-out). */}
      {videosHere ? (
        <GalleryForm
          field="gallery_videos"
          toast={toast}
          successToast="Videos saved."
          title="Featured videos"
          hint="YouTube, Vimeo, Instagram, Facebook or TikTok"
        >
          <VideoLinksEditor name="gallery_video_links" initial={galleryVideoLinks} />
        </GalleryForm>
      ) : null}

      {/* Instagram — same card + OAuth flow (unchanged routes under
          /api/vendor/instagram/**). Hidden until the Meta App env is set (it
          used to say "Coming soon"). Synced posts flow into the SAME unified
          public gallery. */}
      {igConfigured || igUnavailable ? (
        <div className="border-t pt-4" style={{ borderColor: 'var(--m-line)' }}>
          {igUnavailable ? <CouldNotLoad what="your Instagram connection" /> : null}
          <InstagramConnectCard
            configured={igConfigured}
            connection={igConnection}
            media={igMedia}
            flash={igFlash}
          />
        </div>
      ) : null}
    </section>
  );
}

/**
 * One relocated media editor wrapped in a save form. Uses `updateVendorProfileField`
 * (single-column patch — never nulls the other fields). Toasts the result and
 * only shows the Save button once the child inputs are dirty (tracked by
 * comparing the serialized FormData snapshot on input).
 */
function GalleryForm({
  field,
  title,
  hint,
  successToast,
  toast,
  children,
}: {
  field: 'portfolio' | 'gallery_videos';
  title: string;
  hint?: string;
  successToast: string;
  toast: ReturnType<typeof useToast>;
  children: React.ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(notThroughAction<FieldSaveResult | null>(updateVendorProfileField, { ok: false, error: NOT_THROUGH }, formRef), null);
  const [dirty, setDirty] = useState(false);

  // Toast the action result. On success, the field is clean again (the server
  // is now the source of truth for what was just saved).
  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast.success(successToast);
      setDirty(false);
    } else if (!isNotThrough(state.error)) {
      toast.error(state.error);
    }
  }, [state, successToast, toast]);

  return (
    <Row title={title} hint={hint}>
      <form
        ref={formRef}
        action={formAction}
        onInput={() => setDirty(true)}
        onChange={() => setDirty(true)}
        className="space-y-3"
      >
        <input type="hidden" name="field" value={field} />
        {children}
        <div className="flex justify-end">
          <ActionButton type="submit" tone="brand" icon={Check} label={pending ? 'Saving…' : 'Save'} disabled={!dirty || pending} />
        </div>
        <NotThroughLine said={state && !state.ok ? state.error : null} className="text-right" />
      </form>
    </Row>
  );
}

/* ─── Flat, hairline-divided section ────────────────────────────────────── */
function Row({
  title,
  hint,
  tight,
  children,
}: {
  title: string;
  hint?: string;
  tight?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={tight ? '' : 'border-t pt-4'}
      style={tight ? undefined : { borderColor: 'var(--m-line)' }}
    >
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
          {title}
        </h3>
        {hint ? (
          <span className="text-xs" style={{ color: 'var(--m-slate-3)' }}>
            {hint}
          </span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

