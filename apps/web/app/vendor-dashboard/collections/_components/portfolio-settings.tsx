'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckSquare, ChevronRight, ImagePlus } from 'lucide-react';
import { MenuSettingsButton } from '@/app/_components/menu-settings-button';
import { useToast } from '@/app/_components/toast/toast-provider';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { DatesRow } from '../../customers/_components/dates-row';
import { portfolioCountLabel } from '@/lib/portfolio-count-label';
import { COLLECTION_SECTION_NAME as SECTION_NAME, WHO_BADGE, collectionRows, type CollectionsInput } from '@/lib/supplier-collections';
import { draftLine, pruneDraft, withDraft, type PageSaved } from '@/lib/supplier-page-draft';
import { usePageDraft } from '../../website/_components/use-page-draft';
import { SHEET_LABEL } from '@/app/_components/sheet-groups';

/** The gallery editor's one address: "All albums" rises on it and its fold opens (`CollectionsList`). Told again when the
 *  address already ends in it (a second press after ✕), as the browser says nothing then. */
function openGalleryEditor() {
  if (window.location.hash === '#gallery-media') window.dispatchEvent(new HashChangeEvent('hashchange'));
  else window.location.hash = 'gallery-media';
}

/** One album Show can play: a collection's key or a group album's "<group>:<key>". */
export type ShowChoice = { key: string; title: string };

/** "Not picked yet" is a choice inside the dropdown (HOUSE_TEMPLATES T16), never an empty control. */
export const SHOW_NONE = 'none';

/**
 * 🖼 PORTFOLIO ⚙ — the shipped `MenuSettingsButton` sheet for the Portfolio tab (THE ONE BUILD A3 W15 Phase A, lane C4).
 *
 * WHO SEES WHAT — moved IN from the collections list (owner 9 Nov: *"Shouldnt this be in settings?"*; DECISION_LOG
 * "PORTFOLIO PROTOTYPE APPROVED FOR BUILD 5"; owner 11 Nov "SUPPLIER ASKS b–e ANSWERED" (d): the collections stay in
 * Portfolio and their who-sees-it controls live in the Portfolio's OWN ⚙ — NOT Shop › Settings):
 *   · Who sees each collection: On my page · Private · Shared with a couple. Only a collection a shipped column makes
 *     switchable (the page gallery, `pageSwitch`) gets the dropdown; the rest say who sees them, read-only.
 *   · 🔑 THE PAGE DROPDOWN IS A PAGE DRAFT CHANGE, NOT A SAVE — the same browser draft Your page applies (`usePageDraft`),
 *     so nothing reaches couples until Apply on Your page: "Shown on your page after Apply", word for word as before.
 *   · Show plays: ONE dropdown (approved (5)) — it was the ✓ circle on every row. The ▶ stays in the thumb row's menu.
 * THE SHOP'S PHOTOS — "12 photos" and the rule in the uploader's words (no count since 2026-11-23: storage is the only
 * limit); Storage plans NOT ON SALE YET (no price shown or typed). ✂ No "What Show includes" toggles (map row 70 INVENTED).
 * 🔒 collections/the-portfolio-is-collections.test.ts · website/your-page-applies-once.test.ts
 */
export function PortfolioSettings({
  photos,
  cover = false,
  vendorId,
  input,
  saved,
  showChoices,
  picked,
  onPick,
  onPlay = null,
  onSelectPhotos = null,
  addPhotos = false,
}: {
  /** Drawn on the Portfolio band: the cover's ink (`MenuSettingsButton`'s own `cover` look). */
  cover?: boolean;
  photos: number;
  vendorId: string;
  input: CollectionsInput;
  saved: PageSaved;
  /** The albums that hold photos — what Show can play. */
  showChoices: readonly ShowChoice[];
  picked: string | null;
  onPick: (key: string | null) => void;
  /** ▶ Play the picked album full screen. `null` = nothing picked yet (the button waits, greyed). */
  onPlay?: (() => void) | null;
  /** ✋ SELECT PHOTOS (owner 3 Dec 2026, answer 5: the phone's other door into select mode, besides the hold). */
  onSelectPhotos?: (() => void) | null;
  /** 🖼 ADD PHOTOS (25 Dec 2026): opens the shipped gallery editor (`#gallery-media`). With one photo in, the page's only
   *  other door is the ＋ that comes up when a search matches nothing (owner 19 Nov, kept as drawn). */
  addPhotos?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const { draft, setDraft } = usePageDraft(vendorId, saved);
  const shown = withDraft(saved, draft);
  const rows = collectionRows({ ...input, page: { ...input.page, shown: shown.sections.portfolio } });
  const waiting = draftLine(draft, saved);

  // The menu closes by stepping Back through its own history entry, and that Back lands a moment later. "All albums"
  // rising before it lands would be closed by it, so rise once it has landed (or shortly).
  const leaveFor = (next: () => void) => {
    setOpen(false);
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      window.removeEventListener('popstate', go);
      window.setTimeout(next, 0);
    };
    window.addEventListener('popstate', go);
    window.setTimeout(go, 400);
  };

  const togglePage = (next: boolean) => {
    if (next === shown.sections.portfolio) return;
    setDraft((cur) => pruneDraft({ ...cur, sections: { ...shown.sections, portfolio: next } }, saved));
    toast.success(next ? 'Shown on your page after Apply' : 'Taken off your page after Apply');
  };

  return (
    <MenuSettingsButton menu="portfolio" open={open} onOpenChange={setOpen} cover={cover}>
      <div className="px-4 pb-6 pt-1" data-portfolio-settings="">
        {addPhotos ? (
          <button type="button" onClick={() => leaveFor(openGalleryEditor)} className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left" data-portfolio-add-photos="">
            <ImagePlus aria-hidden className="h-5 w-5 flex-none text-ink/60" strokeWidth={1.9} />
            <span className="block text-sn-lg font-medium text-ink">Add photos</span>
          </button>
        ) : null}
        {onSelectPhotos ? (
          // ✋ The Memories ⚙'s own row (`data-memories-select-start`): "All albums" rises in select mode.
          <button
            type="button"
            onClick={() => leaveFor(onSelectPhotos)}
            className="flex min-h-[56px] w-full items-center gap-3 py-2 text-left"
            data-portfolio-select-start=""
          >
            <CheckSquare aria-hidden className="h-5 w-5 flex-none text-ink/60" strokeWidth={1.9} />
            <span className="block text-sn-lg font-medium text-ink">Select photos</span>
          </button>
        ) : null}
        {waiting ? (
          <Link
            href="/vendor-dashboard/website"
            className="sn-press mb-2 flex min-h-11 items-center gap-2 rounded-xl bg-[color-mix(in_srgb,rgb(var(--color-warn))_12%,transparent)] px-3 py-2 text-[13.5px] font-medium text-ink"
            data-collections-waiting=""
          >
            <span className="min-w-0 flex-1">{waiting} — Apply on Your page</span>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-sn-accent" strokeWidth={2} />
          </Link>
        ) : null}

        <p className={`pt-2 ${SHEET_LABEL}`}>Who sees each collection</p>
        <ul className="divide-y divide-ink/10" data-portfolio-who="">
          {rows.map((r) => (
            <li key={r.key} className="flex min-h-[56px] items-center gap-3 py-2" data-portfolio-who-row={r.key}>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[15px] font-medium text-ink">{SECTION_NAME[r.key]}</b>
                <small className="block truncate text-[12.5px] text-[color:var(--m-slate-2)]">{r.line}</small>
              </span>
              {r.pageSwitch ? (
                <PickMenu
                  label={`Who sees ${SECTION_NAME[r.key]}`}
                  value={shown.sections.portfolio ? 'page' : 'private'}
                  options={[
                    { key: 'page', label: WHO_BADGE.page.word },
                    { key: 'private', label: WHO_BADGE.private.word },
                  ]}
                  onPick={(k) => togglePage(k === 'page')}
                  dataAttr="data-portfolio-who-pick"
                  className="min-h-11 max-w-[52%] flex-none"
                />
              ) : (
                <span
                  className="inline-flex min-h-10 max-w-[52%] flex-none items-center rounded-full bg-[color:var(--m-paper-2)] px-3 text-[13px] text-[color:var(--m-slate-2)]"
                  data-portfolio-who-word={r.key}
                >
                  <span className="truncate">{WHO_BADGE[r.who].word}</span>
                </span>
              )}
            </li>
          ))}
        </ul>

        <p className={`pt-5 ${SHEET_LABEL}`}>Show plays</p>
        <div className="space-y-1.5 pt-1.5" data-portfolio-show-plays="">
          <PickMenu
            label="Show plays"
            value={picked ?? SHOW_NONE}
            options={[{ key: SHOW_NONE, label: 'Not picked yet' }, ...showChoices.map((c) => ({ key: c.key, label: c.title }))]}
            onPick={(k) => onPick(k === SHOW_NONE ? null : k)}
            dataAttr="data-portfolio-show-pick"
            className="min-h-11 w-full"
          />
          <button
            type="button"
            disabled={!onPlay}
            onClick={() => {
              setOpen(false);
              onPlay?.();
            }}
            className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-[14px] font-semibold text-[color:var(--m-paper)] disabled:opacity-35"
            data-portfolio-show-button=""
          >
            Show ▶
          </button>
          <p className="text-[13px] text-[color:var(--m-slate-2)]">{onPlay ? 'Plays this album full screen.' : 'Pick an album first.'}</p>
        </div>

        <p className={`pt-5 ${SHEET_LABEL}`}>Your photos</p>
        <div className="divide-y divide-ink/10">
          <DatesRow
            data="portfolio-free"
            title={portfolioCountLabel(photos)}
            line="No limit on portfolio photos — your plan’s storage is the only one. Taking one off frees its space."
          />
        </div>
      </div>
    </MenuSettingsButton>
  );
}
