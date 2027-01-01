'use client';

import type { ClaimWord } from '@/lib/service-card-checks';
import { shownAddress } from '@/lib/shop-address';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Award,
  BarChart3,
  Camera,
  Crown,
  ExternalLink,
  EyeOff,
  ImagePlus,
  Megaphone,
  Pencil,
  Plus,
  Puzzle,
  Settings,
  Share,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import { ShopDoorScreen } from '@/app/vendor-dashboard/_components/shop-door-screen';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { VendorAvatar } from '@/app/_components/vendor-avatar';
import { formatCount } from '@/lib/format-number';
import { CopyButton } from '@/app/_components/copy-button';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { useToast } from '@/app/_components/toast/toast-provider';
import type { LogoFrame } from '@/lib/open-shop-logo';
import { shareShopLink, shopPhotoCardPath } from '@/lib/share-shop-link';
import type { BusinessProfileItem } from '@/lib/vendor-profile';
import type { LockedIdentityFieldKey } from '@/lib/vendor-corrections';
import type { PortfolioUploadFacts } from '@/lib/portfolio-upload-facts';
import { ImageBadge } from '@/app/_components/image-badge';
import { badgeImageOf } from '@/lib/shop-badge-row';
import { verifiedBadge } from '@/lib/shop-badges';
import { VIEW_SHOP_CLOSE, viewShopSrc } from '@/lib/view-shop-frame';
import type { AwardsModel } from '@/lib/shop-awards';
import { AwardsCard } from './badges-list';
import { PhotoPickLabel } from '../../_components/portfolio-upload';
import { CoverPhotoMenu, LogoPhotoMenu, PickedLogoFiles } from './photo-menus';
import { ProfileChecklistEditor } from './profile-checklist-editor';
import type { ProfileFieldData } from './editable-row';
import { YOUR_PAGE_HREF } from './shop-gear-sections';
import { SHOP_TOOL_HREF } from './shop-sections';
import { DETAILS_ARE_CHANGED_BY, OWNERS_SEAT, type ShopPageSeat } from '@/lib/shop-page-editor';
import { AboutEditor, ShopOldAnchors } from './shop-face-parts';

/**
 * 🏪 THE SHOP FACE — five-tab supplier dashboard (owner 1 Dec 2026; drawing `supplier_five_tabs_2026-12-01`, frames
 * shop · shop-new · shop-fail; specs bd61aa71). The shop's public page EDITED IN PLACE, top to bottom:
 *
 *   cover ("Change cover" → the shipped `CoverPhotoMenu`) · logo (tap = the picker, then the shipped `LogoPhotoMenu`
 *   framer) · name ✎ · Setnayan Verified (status only, never a button) · category · city · Since ✎ · About ✎ ·
 *   a dashed "Add …" slot wherever a couple would see a blank (`businessProfileChecklist`; each vanishes once filled) ·
 *   three live numbers · View my page (the one main button) + Share (quiet) · the six-tool grid.
 *
 * ✎ EDITS ARE THE SHIPPED EDITORS, IN A SHEET: name · details are Your details' own rows (`ProfileChecklistEditor`,
 * the /profile folds' editor, with its "Ask to change" rows for a verified shop); About is Your page's About, saved by
 * its own action (`applyVendorPageDraft`, which still asks fair presentation). Nothing is re-coded here.
 *
 * Every sheet's address (`?view=logo|cover`, `?edit=name|details|about`) is written with `history.replaceState` — a tap
 * never asks the server (🔒 the-shop-sheets-open-without-a-request.test.ts); the address still opens it on arrival.
 */
export type FaceData = {
  name: string;
  initials: string;
  logoUrl: string | null;
  logoFrame: LogoFrame;
  logoUnavailable: boolean;
  coverUrl: string | null;
  isVerified: boolean;
  /** The shop's service categories, by their taxonomy words. null = the service read was refused. */
  categories: string[] | null;
  city: string | null;
  since: number | null;
  /** Your page's About. "" = none yet (an "Add" slot); null = the read was refused (said, never a slot). */
  about: string | null;
  /** The three live numbers — null = that read was refused ("Couldn't read", never 0). */
  numbers: { views: number | null; inquiries: number | null; cardsLive: number | null };
  checklist: BusinessProfileItem[];
  checklistComplete: boolean;
  fields: ProfileFieldData;
  asks: { requestOnly: readonly LockedIdentityFieldKey[]; pending: readonly string[] };
  publicPath: string | null;
  shareUrl: string | null;
  slug: string | null;
  /** Couples can see the page (admin-approved). Before that, View my page opens the team preview. */
  websiteLive: boolean;
  uploadFacts: PortfolioUploadFacts;
  /** Which pens are drawn; absent (a lab) = the owner's. */
  seat?: ShopPageSeat;
  /** ⚖️ The fair-presentation words the About note asks (null = unread: the note still runs on the built-in words). */
  fairWords: ClaimWord[] | null;
  /** 🏅 The Awards card's model (`lib/shop-awards.ts`) — null = the read was refused (said, never "0 earned"). */
  awards: AwardsModel | null;
  /** 🏅 The badges the shop picked for that card (`store_layout.badges`); null / absent = never picked, or unread. */
  awardPicks?: readonly string[] | null;
};

/** Write one address param WITHOUT a request (a fresh `history.replaceState`, so `useSearchParams` follows). */
export function replaceAddressParam(key: string, value: string | null) {
  try {
    const url = new URL(window.location.href);
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    const qs = url.searchParams.toString();
    window.history.replaceState(null, '', `${url.pathname}${qs ? `?${qs}` : ''}`);
  } catch {
    /* an address that cannot be written still shows the right sheet (the state is what draws it) */
  }
}

type FaceSheet = 'logo' | 'cover' | 'name' | 'details' | 'about';
const SHEET_ADDRESS: Readonly<Record<FaceSheet, readonly [param: string, value: string]>> = {
  logo: ['view', 'logo'],
  cover: ['view', 'cover'],
  name: ['edit', 'name'],
  details: ['edit', 'details'],
  about: ['edit', 'about'],
};
function sheetInAddress(params: { get(k: string): string | null }): FaceSheet | null {
  for (const [id, [param, value]] of Object.entries(SHEET_ADDRESS) as Array<[FaceSheet, readonly [string, string]]>) {
    if (params.get(param) === value) return id;
  }
  return null;
}

/** Which /profile rows each ✎ opens — Your details' own folds (`DETAILS_CHECKLIST_KEYS`), as the face groups them. */
const SHEET_KEYS: Readonly<Record<'name' | 'details', readonly string[]>> = {
  name: ['business_name', 'business_owner_name'],
  details: ['services', 'maps_pin', 'in_business_since_year', 'venue_size', 'contact_phone', 'contact_email'],
};
const SHEET_TITLE: Readonly<Record<FaceSheet, string>> = {
  logo: 'Logo',
  cover: 'Cover photo',
  name: 'Name',
  details: 'Your details',
  about: 'About',
};

/** The dashed slot's words for each checklist gap (the logo has its own dashed circle). */
const SLOT_WORD: Readonly<Record<string, string>> = {
  business_name: 'Add your shop name',
  business_owner_name: 'Add the business owner',
  maps_pin: 'Add your address',
  contact_phone: 'Add a contact number',
  contact_email: 'Add your email',
  in_business_since_year: 'Add the year you started',
  services: 'Add what you do',
  venue_size: 'Add your room size',
};
const slotSheetOf = (key: string): 'name' | 'details' => (SHEET_KEYS.name.includes(key) ? 'name' : 'details');

const READ_FAILED = 'Couldn’t read';

/**
 * `answers` — 📸 the photos couples shared, waiting for the shop's answer (`CouplePhotosToAnswer`, server-streamed). It
 * draws NOTHING when none wait, so the drawn face is unchanged; when some do, it is the one place Today's and the
 * notification's `#couple-photos` door lands (`SHOP_COUPLE_PHOTOS_HREF`).
 */
export function ShopFace({ d, answers = null }: { d: FaceData; answers?: ReactNode }) {
  const params = useSearchParams();
  const asked = sheetInAddress(params);
  // A link to a sheet this person's role doesn't open stays on the face, which says who changes it.
  const allowed = d.seat ?? OWNERS_SEAT;
  const inAddress = asked && (asked === 'cover' || asked === 'about' ? allowed.page : allowed.manages) ? asked : null;
  const [sheet, setSheet] = useState<FaceSheet | null>(inAddress);
  useEffect(() => setSheet(inAddress), [inAddress]);
  const [logoFiles, setLogoFiles] = useState<File[] | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);

  const openSheet = (id: FaceSheet) => {
    setSheet(id);
    replaceAddressParam(...SHEET_ADDRESS[id]);
  };
  const closeSheet = (id: FaceSheet) => {
    setSheet(null);
    replaceAddressParam(SHEET_ADDRESS[id][0], null);
    if (id === 'logo') setLogoFiles(null);
  };

  const logoItem = d.checklist.find((i) => i.key === 'logo') ?? null;
  const seat = allowed;
  const logoPicks = seat.manages && !d.isVerified && !d.logoUnavailable;
  const gaps = seat.manages ? d.checklist.filter((i) => !i.ok && i.key !== 'logo') : [];
  const where = [
    ...(d.categories === null ? [`${READ_FAILED} your services`] : d.categories.slice(0, 2)),
    ...(d.city ? [d.city] : []),
    ...(d.since ? [`Since ${d.since}`] : []),
  ];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-3 px-4 pb-32 pt-3" data-shop-tab="" data-shop-face="">
      <ShopOldAnchors />
      {!d.websiteLive ? (
        <p className="flex items-start gap-2 text-sn-md text-[color:var(--m-slate-2)]" data-shop-not-public="">
          <EyeOff aria-hidden className="mt-0.5 h-4 w-4 flex-none" strokeWidth={1.75} />
          {d.checklistComplete
            ? 'Not in Find yet. Your shop shows once Setnayan checks your papers.'
            : 'Not in Find yet. Fill the dashed parts below first.'}
        </p>
      ) : null}

      {/* 🖼 THE PAGE, AS COUPLES SEE IT — edited in place. */}
      <section className="sn-frame sn-frame-flush" aria-label="Your page" data-shop-page="" data-tour="shop-details">
        <div className="relative h-36 bg-[color:var(--surface-soft)]" data-shop-cover="" data-tour="shop-cover-photo">
          {d.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={d.coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" data-shop-cover-photo="" />
          ) : !seat.page ? null : (
            <button
              type="button"
              onClick={() => openSheet('cover')}
              className="sn-press absolute inset-2 flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[rgb(var(--color-link))] text-sn-base font-semibold text-[rgb(var(--color-link))]" // no-card-ok: a pressable dashed slot
              data-shop-slot="cover"
            >
              <ImagePlus aria-hidden className="h-5 w-5" strokeWidth={1.75} />
              Add a cover photo
            </button>
          )}
          {d.coverUrl && seat.page ? (
            <button
              type="button"
              onClick={() => openSheet('cover')}
              // 🌗 Over a photo the neutral button's see-through grey vanished in light mode (screenshot fixes, 2 Dec 2026):
              // it wears the frame's own solid fill and lift — ink on the white card in light, the raised card in dark.
              className={actionButtonClass('neutral', { extra: 'absolute right-2 top-2 !bg-frame shadow-sn-frame' })}
              data-shop-change-cover=""
            >
              <Camera aria-hidden strokeWidth={1.9} />
              <span className="lbl">Change cover</span>
            </button>
          ) : null}
        </div>

        <div className="space-y-2 px-4 pb-4">
          {/* 📷 THE LOGO IS THE BUTTON (owner 19 Nov): a tap opens the picker, then the framer. A verified shop's logo
              changes by request, so there the tap opens the Logo sheet (its "Ask to change" row). */}
          <div className="-mt-10 flex" data-tour="shop-logo">
            {logoPicks ? (
              <PhotoPickLabel
                className="relative block shrink-0 rounded-full"
                data="shop-logo"
                onPick={(files) => {
                  setLogoFiles(files);
                  openSheet('logo');
                }}
              >
                <span className="sr-only">{d.logoUrl ? 'Change your logo' : 'Add your logo'}</span>
                <LogoFace d={d} />
              </PhotoPickLabel>
            ) : !seat.manages ? (
              <span className="relative shrink-0" data-shop-logo="">
                <LogoFace d={d} still />
              </span>
            ) : (
              <button type="button" onClick={() => openSheet('logo')} className="relative shrink-0 rounded-full" aria-label="Your logo — view or change" data-shop-logo="">
                <LogoFace d={d} />
              </button>
            )}
          </div>
          {d.logoUnavailable ? <p className="text-sn-sm text-[rgb(var(--color-warn))]">Couldn&rsquo;t load your logo just now.</p> : null}

          <div className="flex items-center gap-2">
            <h1 className="min-w-0 truncate text-sn-3xl font-bold text-ink" data-shop-name="">
              {d.name}
            </h1>
            {seat.manages ? <EditPen label="Edit your name" onClick={() => openSheet('name')} data="name" /> : null}
          </div>

          {/* 🏅 Status only — couples see the same seal (`verifiedBadge`). Papers live in Settings › Papers. */}
          {d.isVerified ? (
            <p className="flex items-center gap-1.5 text-sn-base font-semibold text-[rgb(var(--color-ok))]" data-shop-seal="verified">
              <span className="inline-flex leading-[0]">
                <ImageBadge {...badgeImageOf(verifiedBadge())} uid="face-verified" size={22} label="Setnayan Verified" />
              </span>
              Setnayan Verified
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-sn-base text-[color:var(--m-slate-2)]" data-shop-seal="not-yet">
              <ShieldCheck aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              Not verified yet
            </p>
          )}

          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 text-sn-base text-[color:var(--m-slate-2)]" data-shop-where="">
              {where.length ? where.join(' · ') : 'What you do · where'}
            </p>
            {seat.manages ? <EditPen label="Edit what you do, where and since" onClick={() => openSheet('details')} data="details" /> : null}
          </div>
          {!seat.manages ? (
            <p className="text-sn-sm text-[color:var(--m-slate-2)]" data-shop-who-edits="">
              {seat.page ? DETAILS_ARE_CHANGED_BY : seat.why}
            </p>
          ) : null}

          {d.about === null ? (
            <p className="text-sn-base text-[rgb(var(--color-warn))]" data-shop-about="unread">
              {READ_FAILED} your About just now.
            </p>
          ) : d.about ? (
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 text-sn-lg text-ink" data-shop-about="">
                {d.about}
              </p>
              {seat.page ? <EditPen label="Edit your About" onClick={() => openSheet('about')} data="about" /> : null}
            </div>
          ) : null}

          {/* ➕ THE GAPS — where a couple would see a blank, a dashed slot; each vanishes once filled. */}
          {gaps.map((g) => (
            <Slot key={g.key} word={SLOT_WORD[g.key] ?? `Add ${g.label.toLowerCase()}`} onClick={() => openSheet(slotSheetOf(g.key))} data={g.key} />
          ))}
          {d.about === '' && seat.page ? <Slot word="Add a short About" onClick={() => openSheet('about')} data="about" /> : null}
        </div>
      </section>

      {/* 🔢 THREE LIVE NUMBERS — each from the reader Business already counts with; a refused read is said. */}
      <dl className="sn-frame sn-frame-flush grid grid-cols-3 divide-x divide-[color:var(--m-line)]" data-shop-numbers="">
        <Num value={d.numbers.views} word="Views this week" data="views" />
        <Num value={d.numbers.inquiries} word="Inquiries this week" data="inquiries" />
        <Num value={d.numbers.cardsLive} word="Cards live" data="cards-live" />
      </dl>

      {/* 👀 THE ONE MAIN BUTTON + a quiet Share. */}
      <div className="flex items-center gap-2" data-shop-view-row="">
        {d.publicPath ? (
          <ActionButton
            tone="brand"
            main
            icon={<ExternalLink aria-hidden strokeWidth={2} />}
            label="View my page"
            onClick={() => setViewOpen(true)}
            className="min-w-0 flex-1"
            title={d.websiteLive ? 'Your page, as clients see it' : 'Your page — a preview for your team'}
          />
        ) : (
          <ActionButton tone="brand" main icon={<ExternalLink aria-hidden strokeWidth={2} />} label="View my page" waiting className="min-w-0 flex-1" />
        )}
        <ActionButton tone="neutral" quiet icon={<Share aria-hidden strokeWidth={1.9} />} label="Share" onClick={() => setShareOpen(true)} disabled={!d.shareUrl} />
      </div>

      {/* 🧰 THE SIX TOOLS — one tap each. */}
      <nav aria-label="Shop tools" className="grid grid-cols-3 gap-3" data-shop-tools="">
        <ToolTile href={SHOP_TOOL_HREF.business} icon={BarChart3} word="Business" data="business" />
        <ToolTile href={SHOP_TOOL_HREF.promote} icon={Megaphone} word="Promote" data="promote" />
        <ToolTile href={SHOP_TOOL_HREF.toolkit} icon={Puzzle} word="Toolkit" data="toolkit" />
        <ToolTile href={SHOP_TOOL_HREF.badges} icon={Award} word="Badges" data="badges" />
        <ToolTile href={SHOP_TOOL_HREF.plan} icon={Crown} word="Plan" data="plan" />
        <ToolTile href={SHOP_TOOL_HREF.settings} icon={Settings} word="Settings" data="settings" tour="shop-gear" />
      </nav>

      {/* 🏅 AWARDS — N of M earned, the earned art small, the one next line (board 0, owner 14 Dec). */}
      <AwardsCard model={d.awards} picked={d.awardPicks ?? null} />

      {answers}

      {shareOpen && d.shareUrl ? <ShareSheet url={d.shareUrl} slug={d.slug} name={d.name} onClose={() => setShareOpen(false)} /> : null}
      {viewOpen && d.publicPath ? <ViewShopScreen path={d.publicPath} live={d.websiteLive} shareUrl={d.shareUrl} onClose={() => setViewOpen(false)} /> : null}

      <FaceSheetFrame open={sheet === 'logo'} onClose={() => closeSheet('logo')} title={SHEET_TITLE.logo} data="logo">
        <PickedLogoFiles.Provider value={logoFiles}>
          <LogoPhotoMenu logoUrl={d.logoUrl} logoItem={logoItem} logoFields={d.fields} isVerified={d.isVerified} />
        </PickedLogoFiles.Provider>
      </FaceSheetFrame>
      <FaceSheetFrame open={sheet === 'cover'} onClose={() => closeSheet('cover')} title={SHEET_TITLE.cover} data="cover">
        <CoverPhotoMenu coverUrl={d.coverUrl} facts={seat.owned ? d.uploadFacts : null} chooseHref={`${YOUR_PAGE_HREF}#cover`} />
      </FaceSheetFrame>
      {(['name', 'details'] as const).map((k) => (
        <FaceSheetFrame key={k} open={sheet === k} onClose={() => closeSheet(k)} title={SHEET_TITLE[k]} data={k}>
          <ProfileChecklistEditor
            items={d.checklist.filter((i) => SHEET_KEYS[k].includes(i.key))}
            data={d.fields}
            isVerified={d.isVerified}
            showProgress={false}
            asks={d.asks}
          />
        </FaceSheetFrame>
      ))}
      <FaceSheetFrame open={sheet === 'about'} onClose={() => closeSheet('about')} title={SHEET_TITLE.about} data="about">
        <AboutEditor vendorId={d.uploadFacts.vendorProfileId} initial={d.about ?? ''} words={d.fairWords} onSaved={() => closeSheet('about')} />
      </FaceSheetFrame>
    </div>
  );
}

function LogoFace({ d, still = false }: { d: FaceData; /** Drawn without the camera: this person doesn't change it. */ still?: boolean }) {
  if (!d.logoUrl && !d.logoUnavailable && !still) {
    return (
      <span
        className="grid h-20 w-20 place-items-center rounded-full border-2 border-dashed border-[rgb(var(--color-link))] bg-[color:var(--surface-soft)] text-[rgb(var(--color-link))]" // no-card-ok: the logo's dashed slot, a pressable
        data-shop-slot="logo"
      >
        <Plus aria-hidden className="h-7 w-7" strokeWidth={1.75} />
      </span>
    );
  }
  return (
    <span className="relative block">
      <VendorAvatar
        logoUrl={d.logoUrl}
        frame={d.logoFrame}
        initials={d.initials}
        className="flex h-20 w-20 items-center justify-center rounded-full text-sn-2xl font-semibold ring-4 ring-[color:var(--m-paper)]"
      />
      {still ? null : (
        <span className="absolute -bottom-0.5 -right-0.5 grid h-7 w-7 place-items-center rounded-full bg-[color:var(--m-paper)] text-ink shadow-sn-sm">
          <Camera aria-hidden className="h-4 w-4" strokeWidth={1.9} />
        </span>
      )}
    </span>
  );
}

function EditPen({ label, onClick, data }: { label: string; onClick: () => void; data: string }) {
  return <ActionButton tone="neutral" iconOnly icon={<Pencil aria-hidden strokeWidth={1.9} />} label={label} onClick={onClick} name={`shop-edit-${data}`} />;
}

function Slot({ word, onClick, data }: { word: string; onClick: () => void; data: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="sn-press flex min-h-12 w-full items-center gap-2 rounded-lg border-2 border-dashed border-[rgb(var(--color-link))] px-3 text-left text-sn-base font-semibold text-[rgb(var(--color-link))]" // no-card-ok: a pressable dashed slot
      data-shop-slot={data}
    >
      <Plus aria-hidden className="h-5 w-5 flex-none" strokeWidth={2} />
      {word}
    </button>
  );
}

function Num({ value, word, data }: { value: number | null; word: string; data: string }) {
  return (
    <div className="px-3 py-3" data-shop-number={data}>
      <dd className={value === null ? 'text-sn-base font-semibold text-[rgb(var(--color-warn))]' : 'text-sn-3xl font-bold tabular-nums text-ink'}>
        {value === null ? READ_FAILED : formatCount(value)}
      </dd>
      <dt className="text-sn-sm text-[color:var(--m-slate-2)]">{word}</dt>
    </div>
  );
}

function ToolTile({ href, icon: Icon, word, data, tour }: { href: string; icon: LucideIcon; word: string; data: string; tour?: string }) {
  return (
    <Link href={href} className="sn-frame sn-press flex flex-col items-center gap-2 text-center" data-shop-tool={data} data-tour={tour}>
      <span className="grid h-12 w-12 place-items-center rounded-lg bg-[color:var(--surface-soft)] text-[rgb(var(--color-link))]">
        <Icon aria-hidden className="h-6 w-6" strokeWidth={1.75} />
      </span>
      <span className="text-sn-base font-semibold text-ink">{word}</span>
    </Link>
  );
}

/** A face sheet: the shipped door screen at half height (`ShopDoorScreen half` = the shared `Sheet`). */
function FaceSheetFrame({ open, onClose, title, data, children }: { open: boolean; onClose: () => void; title: string; data: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <ShopDoorScreen title={title} onClose={onClose} data={`shop-${data}`} half>
      <div className="px-4 pb-6 pt-3" data-shop-sheet={data}>
        {children}
      </div>
    </ShopDoorScreen>
  );
}

/**
 * The Share door's three presses — Copy · Save · Share — are ONE shape at ONE width (T19, the Button Rule: owner 9 Nov
 * "buttons uniform, rows balanced"; Build 5 · Lane A slice 2 — they were three odd-width chips). Each sits at the end of
 * its own row, so they line up as one column of equal pills.
 */
const SHARE_DOOR_W = 'w-[7.25rem] shrink-0';
export const SHARE_DOOR_PRESS = actionButtonClass('neutral', { extra: SHARE_DOOR_W });

/** 🔗 Share (v96): Copy your link · Photo card · the phone's share sheet. Nothing to read — browser-only. */
function ShareSheet({ url, slug, name, onClose }: { url: string; slug: string | null; name: string; onClose: () => void }) {
  const toast = useToast();
  return (
    <ShopDoorScreen title="Share your shop" onClose={onClose} data="shop-share">
      <div className="divide-y divide-ink/10 px-4 pb-6" data-shop-sheet="share">
        <div className="flex items-center justify-between gap-3 py-3">
          <span className="min-w-0">
            <b className="block text-[14.5px] font-medium text-ink">Copy your link</b>
            <span className="block truncate text-[12.5px] text-ink/60">{shownAddress(url)}</span>
          </span>
          <CopyButton value={url} label="Copy" copiedLabel="Copied" className={SHARE_DOOR_PRESS} />
        </div>
        {slug ? (
          <div className="flex items-center justify-between gap-3 py-3">
            <span>
              <b className="block text-[14.5px] font-medium text-ink">Photo card</b>
              <span className="block text-[12.5px] text-ink/60">A ready image for Facebook and Instagram</span>
            </span>
            <SaveFileLink href={shopPhotoCardPath(slug)} filename={`${slug}-card.png`} className={SHARE_DOOR_PRESS} data-share-door-save="">
              {(s) => (
                <>
                  <Share aria-hidden strokeWidth={1.9} />
                  <span className="lbl">{s === 'saving' ? 'Saving…' : 'Save'}</span>
                </>
              )}
            </SaveFileLink>
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3 py-3">
          <span>
            <b className="block text-[14.5px] font-medium text-ink">Send to a client</b>
            <span className="block text-[12.5px] text-ink/60">Opens your phone&rsquo;s share sheet</span>
          </span>
          <button
            type="button"
            className={SHARE_DOOR_PRESS}
            data-share-door-share=""
            onClick={async () => {
              const r = await shareShopLink(url, name);
              if (r === 'copied') toast.success('Link copied.');
              else if (r === 'failed') toast.error('Couldn’t share just now — copy the link instead.');
            }}
          >
            <Share aria-hidden strokeWidth={1.9} />
            Share
          </button>
        </div>
      </div>
    </ShopDoorScreen>
  );
}

/**
 * 👀 VIEW SHOP — the shop as couples see it, risen full screen INSIDE the app (Shop tab map: "the public shop full screen
 * (no new tab)"; v119 `pageRise`: the page, with "Open in browser ↗" at the head). The page is the shop's own public
 * address, framed same-origin (`X-Frame-Options: SAMEORIGIN`, next.config.ts) — so it is exactly what couples get, never
 * a redrawn copy. Before the page is approved for couples it is the team preview, and the line says so.
 */
function ViewShopScreen({ path, live, shareUrl, onClose }: { path: string; live: boolean; shareUrl: string | null; onClose: () => void }) {
  const where = shareUrl ? shownAddress(shareUrl) : path;
  // ↩ The page carries "came from Shop" (its Back reads Back → Shop, in a new tab too), and inside this frame its Back
  // closes the frame — the supplier is on Shop as they left it (owner 21 Nov: "back should go back to their last screen
  // before they viewed it"). 🔒 lib/back-from-view-shop-returns-to-shop.test.ts
  const src = viewShopSrc(path);
  const frame = useRef<HTMLIFrameElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const onBack = () => close.current();
    el.addEventListener(VIEW_SHOP_CLOSE, onBack);
    return () => el.removeEventListener(VIEW_SHOP_CLOSE, onBack);
  }, []);
  return (
    <ShopDoorScreen
      title="Your page"
      line={`${where} · ${live ? 'as clients see it' : 'a preview for your team'}`}
      actions={
        <a href={src} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 rounded-full border border-ink/15 bg-raised px-3 text-[13px] font-medium text-ink" data-view-shop-browser="">
          Open in browser
          <ExternalLink aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
        </a>
      }
      fill
      onClose={onClose}
      data="shop-view"
    >
      <iframe ref={frame} src={src} title={live ? 'Your shop, as clients see it' : 'Your shop, a preview for your team'} className="min-h-0 w-full flex-1 border-0 bg-cream" data-view-shop-frame="" />
    </ShopDoorScreen>
  );
}
