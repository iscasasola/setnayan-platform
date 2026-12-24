'use client';
import { InfoTip } from '@/app/_components/info-tip';

/**
 * Library editor — the client-side wrapper around the Color Range Manipulator
 * that handles file uploads, asset selection from the existing library, palette
 * preview testing, and persistence via server actions.
 *
 * Per the 2026-05-21 lock, the workflow is "tap to pick photo, then edit and
 * colorize" — implemented here as a two-column layout:
 *   - LEFT: library grid + upload + new-asset metadata
 *   - RIGHT: Color Range Manipulator on the currently-selected asset
 */

import { ActionButton } from '@/components/action-button';
import { FieldPick } from '@/app/admin/_components/field-pick';
import { Archive, Check, Copy, Save, Sparkles, Trash2, Upload, X, XCircle } from 'lucide-react';
import { useMemo, useState, useTransition } from 'react';
import Image from 'next/image';
import { watermarkFile } from '@/lib/watermark';
import { useConfirm } from '@/app/_components/confirm-dialog';
import {
  ColorRangeManipulator,
  type ColorRangeMap,
  type PalettePreview,
} from './color-range-manipulator';
import {
  approveAsset,
  deleteAsset,
  getRandomHiggsfieldPrompt,
  rejectAsset,
  retireAsset,
  saveColorRanges,
  uploadAsset,
} from '../actions';
import { ScreenFindingsPanel } from './screen-findings-panel';
// ⚠ FROM THE ZERO-IMPORT MODULE, DELIBERATELY. This is a client component;
// `lib/moodboard-gallery-upload.ts` reaches `lib/supabase/admin.ts` through the
// taxonomy, so importing the findings vocabulary from there turns
// `lint-server-only-boundary` red.
import type { ScreenFindings } from '@/lib/moodboard-screen-findings';
import type { RandomMoodboardPrompt } from '@/lib/higgsfield-prompts';
import { useSaveLoader } from '@/components/sd-loader';
import { SUPPLIER_GALLERY_ASSET_TYPE } from '@/lib/moodboard-gallery-pure';
import { ADMIN_FRAME } from '@/app/admin/_components/admin-frame';

export type LibraryAsset = {
  asset_id: string;
  // 'florals' added 2026-06-09 (mood-board redesign — Flowers chapter).
  // 'supplier_gallery' added by MB10 (2026-09-03): a shop's own portfolio
  // photograph, credited to `vendor_profile_id`, with the inspiration slot in
  // `asset_subtype`. Listed here because THIS PAGE READS EVERY asset_type and
  // casts the column to this union — a fourth DB value with a three-value type
  // would be a cast that lies. Deliberately NOT added to the <select> below:
  // gallery rows are authored by the supplier upload page (MB11), never
  // hand-made here, and they carry a rights warranty this form cannot capture.
  asset_type: 'venue_scene' | 'figure_attire' | 'florals' | 'supplier_gallery';
  asset_subtype: string | null;
  label: string;
  storage_path: string;
  source: 'internet_placeholder' | 'higgsfield_generated' | 'stylist_upload';
  approved_at: string | null;
  retired_at: string | null;
  created_at: string;
  /** MB21 · what the content screen found. NULL = clean, or pre-MB21. */
  screen_findings: ScreenFindings | null;
  /** MB21 · when a reviewer refused it. Paired with the reason by a DB CHECK. */
  rejected_at: string | null;
  rejection_reason: string | null;
  public_url: string;
  color_ranges: ColorRangeMap;
};

type Props = {
  initialAssets: LibraryAsset[];
  /**
   * A8·G-10: the colour-tag read was refused. The tags are not known, so they are not drawn as empty and
   * "Save tags" is off — `saveColorRanges` replaces every range, so a save here would wipe the real tags.
   */
  tagsUnread?: boolean;
  /**
   * RW-306 · the inspiration part's display name by its stored key ("entourage_bouquets" → "Entourage
   * bouquets"), read on the server from the admin's parts (`getInspirationParts`). A shop's gallery photo
   * carries that key in `asset_subtype`; this page printed it raw ("SUPPLIER_GALLERY · ENTOURAGE_BOUQUETS").
   */
  partLabels?: Readonly<Record<string, string>>;
};

/** The words the Upload form's "Asset type" picker already shows — one list, read by the picker AND the cards. */
const ASSET_TYPE_OPTIONS = [
  { key: 'venue_scene', label: 'Venue scene' },
  { key: 'figure_attire', label: 'Figure attire' },
  { key: 'florals', label: 'Florals' },
] as const;

/** The words the Upload form's "Source" picker already shows — one list, read by the picker AND the header. */
const SOURCE_OPTIONS = [
  { key: 'internet_placeholder', label: 'Internet placeholder (V1 soft-beta only)' },
  { key: 'higgsfield_generated', label: 'Higgsfield-generated (V1.x)' },
  { key: 'stylist_upload', label: 'Stylist-approved upload (V1.x+)' },
] as const;

function assetTypeLabel(type: string): string {
  return ASSET_TYPE_OPTIONS.find((o) => o.key === type)?.label ?? type;
}

function sourceLabel(source: string): string {
  return SOURCE_OPTIONS.find((o) => o.key === source)?.label ?? source;
}

/**
 * Where a photo sits, in display words, never the stored codes. A shop's gallery photo reads
 * "Inspiration · <part>" — the supplier's own library words for the same row — and an unknown key falls back
 * to itself rather than vanishing.
 */
function assetWhere(a: Pick<LibraryAsset, 'asset_type' | 'asset_subtype'>, partLabels: Readonly<Record<string, string>>): string {
  if (a.asset_type === SUPPLIER_GALLERY_ASSET_TYPE) {
    const part = a.asset_subtype ? (partLabels[a.asset_subtype] ?? a.asset_subtype) : null;
    return part ? `Inspiration · ${part}` : 'Inspiration';
  }
  return `${assetTypeLabel(a.asset_type)}${a.asset_subtype ? ` · ${a.asset_subtype}` : ''}`;
}

const DEFAULT_PREVIEW_PALETTE: PalettePreview = {
  1: '#5b3d8c', // a deep purple — visually distinct from typical sampled colors
  2: '#0e7f6a',
  3: '#c97b4b', // terracotta, in honor of the brand
  4: '#d4af37', // gold
  5: '#22455e',
  6: '#a02c45',
};

export function LibraryEditor({ initialAssets, partLabels = {}, tagsUnread = false }: Props) {
  const [assets, setAssets] = useState<LibraryAsset[]>(initialAssets);
  const [selectedId, setSelectedId] = useState<string | null>(initialAssets[0]?.asset_id ?? null);
  const [isPending, startTransition] = useTransition();
  const save = useSaveLoader();
  // Shared error surface for all action failures. Replaces the 6 prior
  // `alert(...)` callsites flagged by pre-pilot audit cleanup 2026-05-30
  // — clears on next successful action OR explicit dismiss.
  const [actionError, setActionError] = useState<string | null>(null);
  // In-app confirm dialog replaces the 2 prior `confirm(...)` callsites.
  // Render `{dialog}` at the editor root so the modal can mount.
  const { confirm, dialog } = useConfirm();
  // MB21 · the reject-with-reason box, opened beside Publish.
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const selected = useMemo(
    () => assets.find((a) => a.asset_id === selectedId) ?? null,
    [assets, selectedId],
  );

  // Per-asset live color range map (kept locally so editing is responsive;
  // pushed to server on "Save tags").
  const [localMaps, setLocalMaps] = useState<Record<string, ColorRangeMap>>(() =>
    Object.fromEntries(initialAssets.map((a) => [a.asset_id, a.color_ranges])),
  );
  const [previewPalette, setPreviewPalette] = useState<PalettePreview>(DEFAULT_PREVIEW_PALETTE);
  const [randomPrompt, setRandomPrompt] = useState<RandomMoodboardPrompt | null>(null);
  const [promptCopied, setPromptCopied] = useState(false);

  function generatePrompt() {
    startTransition(async () => {
      try {
        const p = await getRandomHiggsfieldPrompt();
        setRandomPrompt(p);
        setPromptCopied(false);
      } catch (err) {
        setActionError(`Generate failed: ${(err as Error).message}`);
      }
    });
  }

  async function copyPrompt() {
    if (!randomPrompt) return;
    try {
      await navigator.clipboard.writeText(randomPrompt.prompt);
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 2000);
    } catch {
      // ignored — clipboard API not always available in dev
    }
  }

  function setMapForSelected(next: ColorRangeMap) {
    if (!selected) return;
    setLocalMaps((prev) => ({ ...prev, [selected.asset_id]: next }));
  }

  async function handleUpload(form: HTMLFormElement) {
    const formData = new FormData(form);
    startTransition(async () => {
      try {
        // Apply SETNAYAN watermark before upload (owner directive 2026-05-21:
        // all photos posted to the app get auto-watermark except event photos).
        const original = formData.get('file') as File | null;
        if (original) {
          const watermarked = await watermarkFile(original, {
            position: 'bottom-right',
            opacity: 0.55,
          });
          formData.set('file', watermarked);
        }

        const { assetId } = await uploadAsset(formData);
        // Optimistic: append a placeholder row; server will revalidate fully on next load
        const label = String(formData.get('label') ?? '');
        const assetType = String(formData.get('assetType') ?? '') as LibraryAsset['asset_type'];
        const assetSubtype = String(formData.get('assetSubtype') ?? '') || null;
        const source = (String(formData.get('source') ?? '') ||
          'internet_placeholder') as LibraryAsset['source'];
        // For immediate UX, store a blob URL of the watermarked file.
        const file = formData.get('file') as File | null;
        const blobUrl = file ? URL.createObjectURL(file) : '';
        const placeholder: LibraryAsset = {
          asset_id: assetId,
          asset_type: assetType,
          asset_subtype: assetSubtype,
          label,
          storage_path: 'pending',
          source,
          approved_at: null,
          retired_at: null,
          screen_findings: null,
          rejected_at: null,
          rejection_reason: null,
          created_at: new Date().toISOString(),
          public_url: blobUrl,
          color_ranges: {},
        };
        setAssets((prev) => [placeholder, ...prev]);
        setLocalMaps((prev) => ({ ...prev, [assetId]: {} }));
        setSelectedId(assetId);
        form.reset();
      } catch (err) {
        setActionError(`Upload failed: ${(err as Error).message}`);
      }
    });
  }

  function handleSaveTags() {
    if (!selected || tagsUnread) return;
    const map = localMaps[selected.asset_id] ?? {};
    startTransition(async () => {
      try {
        await save.run(() => saveColorRanges(selected.asset_id, map), {
          steps: ['Saving the tags'],
          hint: 'Saving',
        });
        // Reflect "saved" state into asset.color_ranges so subsequent re-selects load it
        setAssets((prev) =>
          prev.map((a) =>
            a.asset_id === selected.asset_id ? { ...a, color_ranges: map } : a,
          ),
        );
      } catch (err) {
        setActionError(`Save failed: ${(err as Error).message}`);
      }
    });
  }

  function handleApprove() {
    if (!selected) return;
    startTransition(async () => {
      try {
        await save.run(() => approveAsset(selected.asset_id), {
          steps: ['Approving the asset'],
          hint: 'Saving',
        });
        setAssets((prev) =>
          prev.map((a) =>
            a.asset_id === selected.asset_id
              ? {
                  ...a,
                  approved_at: new Date().toISOString(),
                  retired_at: null,
                  // The server clears both halves of the pairing; the optimistic
                  // row must too, or the editor keeps drawing a rejection that
                  // no longer exists.
                  rejected_at: null,
                  rejection_reason: null,
                }
              : a,
          ),
        );
      } catch (err) {
        setActionError(`Approve failed: ${(err as Error).message}`);
      }
    });
  }

  async function handleRetire() {
    if (!selected) return;
    const ok = await confirm({
      title: 'Retire this asset?',
      body: 'Retired assets stop appearing for hosts. The photo + tags stay in the database so you can un-retire later.',
      destructive: true,
      confirmLabel: 'Retire',
    });
    if (!ok) return;
    startTransition(async () => {
      try {
        await save.run(() => retireAsset(selected.asset_id), {
          steps: ['Retiring the asset'],
          hint: 'Saving',
        });
        setAssets((prev) =>
          prev.map((a) =>
            a.asset_id === selected.asset_id ? { ...a, retired_at: new Date().toISOString() } : a,
          ),
        );
      } catch (err) {
        setActionError(`Retire failed: ${(err as Error).message}`);
      }
    });
  }

  /**
   * MB21 · REJECT WITH A REASON.
   *
   * 🛑 A FREE-TEXT BOX, NOT A CONFIRM DIALOG. `useConfirm` answers yes/no, and
   * a yes/no rejection is precisely the thing this session exists to delete —
   * it is `retireAsset` with a different button. The supplier reads whatever is
   * typed here and it is the only thing they can act on, so the reason is the
   * feature and the button is the packaging.
   */
  function handleReject() {
    if (!selected) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setActionError(
        'Say what is wrong with the photo — the supplier sees this sentence.',
      );
      return;
    }
    startTransition(async () => {
      try {
        setActionError(null);
        await save.run(() => rejectAsset(selected.asset_id, reason), {
          steps: ['Sending the reason to the supplier'],
          hint: 'Saving',
        });
        const now = new Date().toISOString();
        setAssets((prev) =>
          prev.map((a) =>
            a.asset_id === selected.asset_id
              ? { ...a, rejected_at: now, rejection_reason: reason, retired_at: now }
              : a,
          ),
        );
        setRejectReason('');
        setRejectOpen(false);
      } catch (err) {
        setActionError(`Reject failed: ${(err as Error).message}`);
      }
    });
  }

  async function handleDelete() {
    if (!selected) return;
    const ok = await confirm({
      title: 'Delete this asset entirely?',
      body: 'Removes the photo + metadata. This cannot be undone — use Retire instead if you might want it back.',
      destructive: true,
      confirmLabel: 'Delete',
    });
    if (!ok) return;
    startTransition(async () => {
      try {
        await save.run(() => deleteAsset(selected.asset_id), {
          steps: ['Deleting the asset'],
          hint: 'Saving',
        });
        setAssets((prev) => prev.filter((a) => a.asset_id !== selected.asset_id));
        setSelectedId(null);
      } catch (err) {
        setActionError(`Delete failed: ${(err as Error).message}`);
      }
    });
  }

  return (
    <>
      {dialog}
      {actionError ? (
        <div
          role="alert"
          className="mb-4 flex items-start justify-between gap-3 rounded-md border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm text-terracotta-700"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="hover:text-ink text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70"
            aria-label="Dismiss error"
          >
            Dismiss
          </button>
        </div>
      ) : null}
    {/* RW-306 · `grid-cols-1` (minmax(0,1fr)) + `min-w-0` on each column: the tagging canvas draws at the
        photo's FULL width, and an implicit `auto` track sized itself to it — 584 px on a 390 px phone. Desktop
        keeps its 320 px + 1fr columns. */}
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">
      {/* LEFT: random-prompt generator + library grid + upload */}
      <div className="min-w-0 space-y-4">
        {/* Random Higgsfield prompt generator (owner directive 2026-05-21:
           "we can just click generate and it will make one everytime") */}
        <section className="bg-terracotta/5 py-4 border-t border-ink/10">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
            Random Higgsfield prompt
          </p>
          <div className="mb-3">
            <InfoTip label="About the prompt" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
              One click → a Filipino-first prompt with randomized asset type,
            subtype, and accent color. Copy it into Higgsfield, generate,
            then upload the result below.
            </InfoTip>
          </div>
          <ActionButton tone="brand" main icon={Sparkles} label={isPending ? 'Rolling…' : 'Generate random prompt'} type="button" onClick={generatePrompt} disabled={isPending} className="w-full" />
          {randomPrompt && (
            <div className="space-y-2 rounded-md border border-ink/15 bg-white p-3">
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
                  Label
                </p>
                <p className="text-sm font-medium text-ink">{randomPrompt.label}</p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[12px]">
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">Type</p>
                  <p className="text-ink">
                    {assetTypeLabel(randomPrompt.assetType)}
                    {' · '}
                    {randomPrompt.assetSubtype}
                  </p>
                </div>
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">Model</p>
                  <p className="text-ink">
                    {randomPrompt.recommendedModel} · {randomPrompt.aspectRatio}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
                  Accent · {randomPrompt.primaryAccentColor} on {randomPrompt.primaryAccentRegion}
                </p>
              </div>
              <details>
                <summary className="cursor-pointer text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
                  Prompt
                </summary>
                <p className="mt-2 whitespace-pre-wrap rounded border border-ink/10 bg-cream p-2 text-xs text-ink/80">
                  {randomPrompt.prompt}
                </p>
              </details>
              <ActionButton tone="neutral" icon={Copy} label={promptCopied ? '✓ Copied' : 'Copy prompt to clipboard'} type="button" onClick={copyPrompt} className="w-full" />
            </div>
          )}
        </section>

        <section className="py-4 border-t border-ink/10">
          <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
            Upload new
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleUpload(e.currentTarget);
            }}
            className="space-y-3"
          >
            <input
              name="file"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              required
              className="block w-full text-sm"
            />
            <input
              name="label"
              type="text"
              required
              placeholder="Label"
              className="w-full rounded-md border border-ink/15 bg-white px-3 py-2 text-sm focus:border-terracotta focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <FieldPick
                name="assetType"
                label="Asset type"
                required
                defaultValue="venue_scene"
                className="min-h-11 w-full"
                options={[...ASSET_TYPE_OPTIONS]}
              />
              <input
                name="assetSubtype"
                type="text"
                placeholder="Subtype"
                className="rounded-md border border-ink/15 bg-white px-2 py-2 text-sm"
              />
            </div>
            <FieldPick
              name="source"
              label="Source"
              defaultValue="internet_placeholder"
              className="min-h-11 w-full"
              options={[...SOURCE_OPTIONS]}
            />
            <ActionButton tone="brand" main icon={Upload} label={isPending ? 'Uploading…' : 'Upload + tag'} type="submit" disabled={isPending} className="w-full" />
          </form>
        </section>

        <section className="py-4 border-t border-ink/10">
          <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
            Library ({assets.length})
          </p>
          {assets.length === 0 ? (
            <p className="text-sm text-ink/55">Empty — upload a photo to begin.</p>
          ) : (
            <ul className="space-y-2">
              {assets.map((a) => (
                <li key={a.asset_id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(a.asset_id)}
                    className={`flex w-full items-center gap-3 rounded-md border p-2 text-left transition ${
                      selectedId === a.asset_id
                        ? 'border-terracotta bg-terracotta/5'
                        : 'border-ink/10 hover:border-ink/30'
                    }`}
                  >
                    <Image
                      src={a.public_url}
                      alt={a.label || `${a.asset_type} thumbnail`}
                      width={48}
                      height={48}
                      loading="lazy"
                      className="h-12 w-12 flex-shrink-0 rounded object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{a.label}</p>
                      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
                        {assetWhere(a, partLabels)}
                        {' · '}
                        {a.rejected_at
                          ? '✕ rejected'
                          : a.approved_at
                            ? '✓ approved'
                            : 'draft'}
                        {a.retired_at && !a.rejected_at ? ' · retired' : ''}
                        {/* 🔑 THE QUEUE HAS TO LOOK DIFFERENT. Before MB21 a
                            flagged photo and a spotless one were byte-identical
                            in this list, so "send it to a human" had no way of
                            reaching the human's eye. */}
                        {a.screen_findings && !a.approved_at && !a.rejected_at
                          ? ' · ⚑ needs review'
                          : ''}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* RIGHT: editor */}
      <div className="min-w-0 space-y-4">
        {selected ? (
          <>
            <header className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-ink">{selected.label}</h2>
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
                  {assetWhere(selected, partLabels)} · {sourceLabel(selected.source)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <ActionButton tone="brand" main icon={Save} label="Save tags" type="button" onClick={handleSaveTags} disabled={isPending || tagsUnread} />
                {!selected.approved_at && (
                  <ActionButton tone="ok" icon={Check} label="Publish" type="button" onClick={handleApprove} disabled={isPending} />
                )}
                {!selected.rejected_at && (
                  <ActionButton tone="danger" icon={X} label="Reject…" type="button" onClick={() => setRejectOpen((v) => !v)} disabled={isPending} />
                )}
                {selected.approved_at && !selected.retired_at && (
                  <ActionButton tone="neutral" icon={Archive} label="Retire" type="button" onClick={handleRetire} disabled={isPending} />
                )}
                <ActionButton tone="danger" icon={Trash2} label="Delete" type="button" onClick={handleDelete} disabled={isPending} />
              </div>
            </header>
            {tagsUnread ? (
              <p role="alert" className="text-[13px] text-ink/70" data-tags-unread="">
                Couldn&rsquo;t read the colour tags, so Save tags is off. Refresh to try again.
              </p>
            ) : null}

            {/* 🔑 MB21 · THE FINDING REACHES THE PIXEL. `findings` is read off
                the selected asset, never hard-coded — a-finding-reaches-the-
                admin.test.ts pins this mount for exactly that reason. */}
            <ScreenFindingsPanel findings={selected.screen_findings} />

            {selected.rejected_at ? (
              <div className="rounded-lg border border-danger-300 bg-danger-50 px-4 py-3 text-sm text-danger-700">
                <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70">
                  Rejected · the supplier sees this
                </p>
                <p className="mt-1">{selected.rejection_reason}</p>
              </div>
            ) : null}

            {rejectOpen && !selected.rejected_at ? (
              <div className="space-y-2 rounded-lg border border-danger-300 bg-danger-50 p-3">
                <label
                  htmlFor="reject-reason"
                  className="block text-sm font-medium text-ink"
                >
                  Why can’t we publish this? The supplier reads this sentence.
                </label>
                <textarea
                  id="reject-reason"
                  name="rejectReason"
                  rows={2}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="there’s a phone number on the sign behind the cake"
                  className="w-full rounded-md border border-ink/15 bg-white px-3 py-2 text-sm focus:border-terracotta focus:outline-none"
                />
                <div className="flex gap-2">
                  <ActionButton tone="danger" main icon={<XCircle aria-hidden strokeWidth={1.9} />} onClick={handleReject} disabled={isPending} label="Reject with this reason" />
                  <ActionButton tone="neutral" icon={X} label="Cancel" type="button" onClick={() => setRejectOpen(false)} />
                </div>
              </div>
            ) : null}

            <ColorRangeManipulator
              // One editor per picture: without it the last picture's samples were carried onto the next one, and Save kept them.
              key={selected.asset_id}
              imageSrc={selected.public_url}
              initialMap={localMaps[selected.asset_id] ?? {}}
              onChange={setMapForSelected}
              previewPalette={previewPalette}
            />

            <details className={`${ADMIN_FRAME} p-3`}>
              <summary className="cursor-pointer text-sm font-medium text-ink">
                Preview palette (used in the &ldquo;Preview with palette&rdquo; toggle)
              </summary>
              <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
                {[1, 2, 3, 4, 5, 6].map((slotId) => (
                  <div key={slotId} className="space-y-1">
                    <label
                      htmlFor={`preview-slot-${slotId}`}
                      className="block text-center text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/70"
                    >
                      Slot {slotId}
                    </label>
                    <input
                      id={`preview-slot-${slotId}`}
                      type="color"
                      value={previewPalette[slotId] ?? '#000000'}
                      onChange={(e) =>
                        setPreviewPalette((prev) => ({ ...prev, [slotId]: e.target.value }))
                      }
                      className="block h-10 w-full cursor-pointer rounded border border-ink/20"
                    />
                  </div>
                ))}
              </div>
              <div className="mt-2">
                <InfoTip label="About the preview" align="start" labelClassName="text-[13px] font-semibold text-ink/70">
                  These are the colors that will be applied to each tagged slot when previewing.
                In production this comes from the host&apos;s master palette.
                </InfoTip>
              </div>
            </details>
          </>
        ) : (
          <div className="flex h-64 items-center justify-center border-dashed text-sm text-ink/55 border-t border-ink/10">
            Upload a photo or pick one from the library to begin tagging.
          </div>
        )}
      </div>
    </div>
    </>
  );
}
