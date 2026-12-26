'use client';

import { WHO_CAN_VIEW } from '@/lib/event-visibility';
import { StudioColourField } from './studio-colour-field';
import { OpenInPlace } from './open-in-place';
import { StudioWishList } from './studio-wish-list';
import { wishListSeenLine } from '@/lib/wish-list-studio';
import { useContext, useEffect, useRef, useState, useTransition, type ReactElement, type ReactNode } from 'react';
import { makerSave, requestMakerRefresh } from '@/lib/maker-refresh';
import { tellLookSample } from '@/lib/look-sample-store';
import { EGIFT_KIND_META, type EgiftMethodKind } from '@/lib/egift-kinds';
import { PabuyaCardList } from '@/app/_components/pabuya/pabuya-card-list';
import { useStudioActions } from './studio-actions-context';
import { cleanGiftRegistryUrl, GIFT_REGISTRY_URL_ERROR, GIFT_REGISTRY_URL_MAX } from '@/lib/gift-registry';
import { egiftEnabledFields, egiftMethodFields, egiftMethodNeedsSaving, registryFields } from '@/lib/studio-egifts-saves';
import { plainRefusal } from '../../guests/_components/plain-refusal';
import type { ManagerMethod } from '../../pabuya/_components/pabuya-manager';
import { HUB_LIVE_WORDS } from '../../website/_components/hub-draft-field';
import { tellTheForm } from '@/lib/tell-the-form';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import { setLaunchPhase, setOpenBrowse } from '../../website/editor/actions';
import { updateLandingPageVisibility } from '../../website/privacy/actions';
import { LaunchStdButton } from '../../studio/save-the-date/_components/launch-std-button';
import type { LaunchPhaseKey } from '../../website/editor/_components/launch-phase-choices';
import { MAKER_OPEN_RESET_EVENT } from '../../website/_components/maker-open-reset';
import { QrActions } from '@/app/_components/qr-actions';
import { FileUpload } from '@/app/_components/file-upload';
import { MAKER_STAY_FIELD } from '@/lib/maker-stay';
import {
  WHICH_VERSION_LABEL,
  WHICH_VERSION_OPTIONS,
  isWhichVersion,
  whichVersionLabel,
  whichVersionNow,
  whichVersionWrites,
  type WhichVersion,
} from '@/lib/which-version-guests-see';
import { useMaker } from './maker-context';
import { DetailsSelectContext } from './details-go';
import { ISeg, ISegmented } from '../../website/editor/_components/inspector-kit';
import { type LookSectionItemKey } from '@/lib/maker-details-items';
import { STUDIO_LOOK_TABS, type StudioLookTab } from '@/lib/studio-tile-defs';
import {
  STUDIO_GROUP,
  STUDIO_GROUP_HEAD,
  STUDIO_GROUP_HEAD_LINE,
  STUDIO_ROW,
  STUDIO_ROW_LABEL,
  STUDIO_ROW_PICK,
} from '@/lib/studio-skin';
import { hubDraftAction } from '../../website/hub-draft-actions';
import {
  HUB_MAIN_BLURS,
  HUB_MAIN_FOCUSES,
  HUB_MAIN_PATTERNS,
  HUB_MAIN_PATTERN_LABEL,
  hubMainTakes,
  type HubMainGround,
} from '@/lib/hub-canvas';
import { MAIN_GROUND_SHADES, MAIN_GROUND_SHADE_LABEL } from '@/lib/main-ground-shade';
import { fadeWords } from '@/lib/background-fade';
import { MAIN_COLOUR_JOB, MAIN_COLOUR_SLOTS, type MainColourDraft, type MainColourSlot } from '@/lib/main-colours';
import { MAIN_COLOUR_SLOTS as MOOD_MAIN_COLOUR_SLOTS } from '@/lib/colour-access';
import { StudioEventName } from './studio-event-name';
import { StudioVenues } from './studio-venues';
import { STUDIO_INFO_ROWS, StudioOpeningLine, StudioPhotosHeading, StudioWords, studioDraftKeep } from './studio-info';
import { ChosenRow, FactRow, FORM_ROW_BAND, FormRow, FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import { HubGoLiveRow } from './hub-go-live-row';
import { Fold } from '@/app/_components/fold';
import { ChevronDown, RotateCcw, Trash2 } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { StudioKindlyReply, StudioMenuEditor, StudioParents, StudioPosterPhoto } from './studio-prints-six';
import { StudioBlankPaper, StudioChartBody, StudioChartLayoutSetting, StudioChartPaper, type StudioPaper } from './print-paper';
import { StudioPrintsCarousel } from './studio-prints-carousel';
import { useRegisterSlide } from './prints-view-store';
import { StudioEverything, StudioFileChoice, StudioGuestPiece, StudioHubLookRow, StudioPieceDownload, StudioPrintSettings, StudioPrintSettingsDoor } from './studio-prints-settings';
import { BACKGROUND_MAIN_INFO } from '@/lib/background-source';

/**
 * 🧭 THE NEW MAKER'S STUDIO TOOLS, REDRAWN TO THE PROTOTYPE (owner 2026-10-06;
 * plan `EVENT_HUB_MAKER_STAGES_STUDIO_BUILD_PLAN_2026-10-06.md` §3 PR 4;
 * prototype `maker_two_dropdowns_owner_wireframe_2026-10-06_fable.html`
 * `infoForm` and the E-Gifts renderer). Drawn only while the new Maker is on
 * (`stagesStudio`, the one Maker since 2026-10-25, handed to `MakerDetails` as `studio`), and loaded
 * through `details-lazy.tsx` (the `maker-details` chunk) — never in the
 * Maker's first load.
 *
 * 🔑 NOTHING HERE IS A NEW WRITE. Every control posts through an action that
 * already ships (the E-Gifts page's own `saveEgiftMethod` /
 * `setEgiftMethodEnabled`), with the shipped fields; nothing is invented.
 */

/* ── shared bits ─────────────────────────────────────────────────────────── */

/** The prototype's group heading — a name and a small line beside it. */
export function StudioHeading({ title, line, data }: { title: string; line?: string; data?: string }) {
  return (
    <p data-studio-heading={data} className={STUDIO_GROUP_HEAD}>
      {title}
      {line ? <small className={STUDIO_GROUP_HEAD_LINE}>{line}</small> : null}
    </p>
  );
}

/**
 * 📍 A FACT SET ELSEWHERE, SHOWN READ-ONLY (owner 2026-10-06, DECISION_LOG
 * "DATE AND VENUE LIVE IN SUPPLIERS, NOT IN 'YOUR EVENT'"): the value as guests
 * read it, and where it is set. No field — nothing here can change it.
 */
export function StudioReadOnlyFact({ label, value, line, data }: { label?: string; value: string | null; line: string; data: string }) {
  /* 🧾 ONE QUIET LINE (owner 2026-10-08, the Info redesign): the Form row's own shown-not-typed answer — its name,
     the value as guests read it, and where it is changed. No pill: nothing here can be tapped. */
  return (
    <FormRows attrs={STUDIO_INFO_ROWS}>
      <FactRow name={label ?? ''} value={value} where={line} attrs={{ 'data-studio-read-only': data }} />
    </FormRows>
  );
}

/* ── 🎁 E-GIFTS ──────────────────────────────────────────────────────────── */

/** The four ways to give the prototype draws, in its order — the shipped kinds (`lib/egift-kinds.ts`). */
export const STUDIO_GIFT_KINDS = ['gcash', 'maya', 'bank', 'paypal'] as const satisfies readonly EgiftMethodKind[];

type GiftRow = { id: string | null; on: boolean; handle: string; accountName: string; qrRef: string; qrUrl: string | null };

function rowsFrom(methods: readonly ManagerMethod[]): Record<(typeof STUDIO_GIFT_KINDS)[number], GiftRow> {
  const out = {} as Record<(typeof STUDIO_GIFT_KINDS)[number], GiftRow>;
  for (const k of STUDIO_GIFT_KINDS) {
    /* The first of its kind — the one guests see first (the manager keeps any others). */
    const m = methods.find((x) => x.method_kind === k && x.is_enabled) ?? methods.find((x) => x.method_kind === k) ?? null;
    out[k] = {
      id: m?.egift_method_id ?? null,
      on: m?.is_enabled ?? false,
      handle: m?.handle ?? '',
      accountName: m?.account_name ?? '',
      qrRef: m?.qr_r2_key ?? '',
      qrUrl: m?.qrDisplayUrl ?? null,
    };
  }
  return out;
}

/** What a refused or dropped E-Gifts write says when the action gave no sentence of its own. */
const GIFT_NOT_SAVED = 'Please try again.';

type GiftKind = (typeof STUDIO_GIFT_KINDS)[number];

/**
 * 🎁 STUDIO › E-GIFTS (prototype `EDITORS.gifts`): What guests see on top, then
 * one switch per way to give with its fields under it, then the thank-you line
 * (handed in — the shipped `PabuyaMessageEditor`). Every write is the E-Gifts
 * page's own, LIVE as it has always been — and said so.
 *
 *  · switching a way ON that has no account yet opens its fields; the account is
 *    created (`saveEgiftMethod`) the first time a number is typed and kept;
 *  · switching it OFF hides it from guests (`setEgiftMethodEnabled`) — the
 *    manager's own Show / Hide, never a delete.
 *
 * 🧩 EVERY CONTROL IS A TEMPLATE'S (owner 2026-10-08/09, `INTERACTION_RULES.md` § 9; `app/_components/form-row.tsx`):
 *   a way = `SwitchRow` · its number and the name on the account, and the registry link = `TypedRow` (the pill with a pencil;
 *   tapping out or Enter keeps it — the same moment the old boxes saved, when they were left) · the QR = the shared
 *   `FileUpload` · what guests see = the guest page's own card list, shown not pressed (no control).
 * 🔑 WHAT EACH PRESS SENDS IS BUILT BY `lib/studio-egifts-saves.ts` — unchanged — and held by
 *   `studio-egifts-posts-the-same.test.ts`.
 * 🔴 A save that does not land SAYS SO under its row, in plain words (never the server's own text unless it is a sentence
 *   written for a person — `plainRefusal`), and never looks like a saved one: the switch goes back, the pill is not ticked.
 *   A write that THROWS (the network) used to say nothing at all; it says so now.
 */
export function StudioEgifts({
  eventId,
  methods,
  readOnlyWhy,
  mayTypeRegistry,
  thanks,
  registryUrl,
  openWishes,
}: {
  eventId: string;
  methods: readonly ManagerMethod[];
  /** Said in place of the ways' switches and fields when this seat reads them only; null = they are drawn. */
  readOnlyWhy: string | null;
  /** The registry link's field is the hosts' (`events` takes it from nobody else). */
  mayTypeRegistry: boolean;
  /** The thank-you line's shipped editor (`PabuyaMessageEditor`) — absent where the form draws it as its own item. */
  thanks?: ReactNode;
  /**
   * 🔗 The registry link as stored (`events.gift_registry_url`, owner 2026-10-07);
   * null = none yet; absent (undefined) = it could not be read — the field is
   * then not drawn, never shown empty over a link that exists.
   */
  registryUrl?: string | null;
  /**
   * 🎁 How many wishes are still open (owner 2026-10-08, E-Gifts › Wish list) —
   * "What guests see" then says so, while a way to give is on. Absent = the wish
   * list was not read, and the line says nothing about it.
   */
  openWishes?: number;
}) {
  /* The page's writes — the shipped actions, or (only in the dev lab) stand-ins that reach no database. */
  const { saveEgiftMethod, savePabuyaMessage, setEgiftMethodEnabled, qrUploadSend } = useStudioActions();
  const [rows, setRows] = useState(() => rowsFrom(methods));
  /* What is in each row right now, for a save that follows another (a ref: a keep reads it the instant it is made). */
  const now = useRef(rows);
  now.current = rows;
  /* The words as they are TYPED, for the preview only — never for a row's own value (a row compares what it keeps with what it held). */
  const [typing, setTyping] = useState<Partial<Record<`${GiftKind}:${'handle' | 'accountName'}`, string>>>({});
  const [registrySaved, setRegistrySaved] = useState(registryUrl ?? '');
  /* The link guests are shown under What guests see: what was just kept, at once — and the saved one again if it did not land. */
  const [registry, setRegistry] = useState(registryUrl ?? '');
  /* A way created here comes back from the server with its id (the Maker re-reads after a create). */
  useEffect(() => {
    const fresh = rowsFrom(methods);
    setRows((r) => {
      let changed = false;
      const next = { ...r };
      for (const k of STUDIO_GIFT_KINDS) {
        if (!r[k].id && fresh[k].id) {
          next[k] = { ...r[k], id: fresh[k].id };
          changed = true;
        }
        /* A QR saved here comes back with its permanent picture URL. */
        if (fresh[k].qrRef === r[k].qrRef && fresh[k].qrUrl !== r[k].qrUrl) {
          next[k] = { ...next[k], qrUrl: fresh[k].qrUrl };
          changed = true;
        }
      }
      return changed ? next : r;
    });
  }, [methods]);
  /* One plain line per way, under its switch: a switch or a QR that did not land. */
  const [problems, setProblems] = useState<Partial<Record<GiftKind, string>>>({});
  const say = (kind: GiftKind, text: string | null) =>
    setProblems((p) => {
      const next = { ...p };
      if (text) next[kind] = text;
      else delete next[kind];
      return next;
    });
  const [, start] = useTransition();
  const fd = (fields: Record<string, string>) => {
    const f = new FormData();
    f.set('event_id', eventId);
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
  };
  const storedOf = (id: string | null) => methods.find((m) => m.egift_method_id === id) ?? null;
  const toggle = (kind: GiftKind, on: boolean) => {
    const before = rows[kind];
    say(kind, null);
    setRows((r) => ({ ...r, [kind]: { ...r[kind], on } }));
    if (!before.id) return; // nothing to show or hide until its account is typed
    start(async () => {
      let why: string | null = null;
      try {
        const res = await makerSave(() => setEgiftMethodEnabled(fd(egiftEnabledFields(before.id!, on))), requestMakerRefresh);
        if (!res.ok) why = plainRefusal(res.error, GIFT_NOT_SAVED);
      } catch {
        why = GIFT_NOT_SAVED;
      }
      if (why === null) return;
      setRows((r) => ({ ...r, [kind]: before }));
      say(kind, `${why} Nothing else was changed.`);
    });
  };
  /**
   * Keep a way's number or its account name (a row's tap-out / Enter). Answers the row whether it landed — it says so under
   * itself and never ticks if not. Nothing is sent when nothing changed, and nothing is created from an empty number.
   */
  const keepWay = async (kind: GiftKind, field: 'handle' | 'accountName', text: string): Promise<{ ok: true } | { ok: false; error: string }> => {
    const row = { ...now.current[kind], [field]: text };
    now.current = { ...now.current, [kind]: row };
    setRows((r) => ({ ...r, [kind]: { ...r[kind], [field]: text } }));
    const original = storedOf(row.id);
    if (!egiftMethodNeedsSaving({ stored: original, accountName: row.accountName, handle: row.handle })) return { ok: true };
    say(kind, null);
    try {
      const res = await makerSave(
        () => saveEgiftMethod(fd(egiftMethodFields({ stored: original, kind, accountName: row.accountName, handle: row.handle }))),
        requestMakerRefresh,
      );
      return res.ok ? { ok: true } : { ok: false, error: plainRefusal(res.error, GIFT_NOT_SAVED) };
    } catch {
      return { ok: false, error: GIFT_NOT_SAVED };
    }
  };
  /**
   * 🔳 THE METHOD'S QR (controller 2026-10-07, owner: *"shouldn't we show the
   * actual QR instead?"*): the E-Gifts manager's own upload (the
   * `pabuya-qr/<event>` shelf), compressed on the phone, then the SHIPPED
   * `saveEgiftMethod` with `qr_r2_key` — which checks it is a real payment QR
   * (`checkPabuyaQrImage`) and says so if not. '' removes it. Live, like every
   * E-Gifts write. +0 server actions.
   */
  const saveQr = (kind: GiftKind, ref: string) => {
    const before = rows[kind];
    if (before.qrRef === ref) return;
    const original = storedOf(before.id);
    setRows((r) => ({ ...r, [kind]: { ...r[kind], qrRef: ref, qrUrl: ref ? r[kind].qrUrl : null } }));
    say(kind, null);
    start(async () => {
      let why: string | null = null;
      try {
        const res = await makerSave(
          () => saveEgiftMethod(fd(egiftMethodFields({ stored: original, kind, accountName: before.accountName, handle: before.handle, qrRef: ref }))),
          requestMakerRefresh,
        );
        if (!res.ok) why = plainRefusal(res.error, GIFT_NOT_SAVED);
      } catch {
        why = GIFT_NOT_SAVED;
      }
      if (why === null) return;
      setRows((r) => ({ ...r, [kind]: before }));
      say(kind, `${why} Nothing else was changed.`);
    });
  };
  /** 🔗 The registry link — kept when its row is left (the E-Gifts page's own write, live). */
  const keepRegistry = async (text: string): Promise<{ ok: true } | { ok: false; error: string }> => {
    const next = cleanGiftRegistryUrl(text);
    if (next === undefined) return { ok: false, error: GIFT_REGISTRY_URL_ERROR };
    if ((next ?? '') === registrySaved) return { ok: true };
    setRegistry(next ?? '');
    try {
      const res = await makerSave(() => savePabuyaMessage(fd(registryFields(next))), requestMakerRefresh);
      if (!res.ok) {
        setRegistry(registrySaved);
        return { ok: false, error: plainRefusal(res.error, GIFT_NOT_SAVED) };
      }
      setRegistrySaved(next ?? '');
      return { ok: true };
    } catch {
      setRegistry(registrySaved);
      return { ok: false, error: GIFT_NOT_SAVED };
    }
  };
  /* The ways drawn with their switch and fields: every one, or none for a seat that only reads them. */
  const waysToChange: readonly GiftKind[] = readOnlyWhy ? [] : STUDIO_GIFT_KINDS;
  const shownLink = cleanGiftRegistryUrl(registry);
  /* 🎁 The wish list as guests see it — only while a way to give is on (the one-setting rule). */
  const wishSeen = wishListSeenLine(openWishes ?? 0, methods);
  const seen = STUDIO_GIFT_KINDS.filter((k) => rows[k].on && (typing[`${k}:handle`] ?? rows[k].handle).trim()).map((k) => ({
    kind: k,
    label: methods.find((m) => m.egift_method_id === rows[k].id)?.label ?? EGIFT_KIND_META[k].defaultLabel,
    accountName: (typing[`${k}:accountName`] ?? rows[k].accountName).trim() || null,
    handle: (typing[`${k}:handle`] ?? rows[k].handle).trim() || null,
    note: null,
    qrUrl: methods.find((m) => m.egift_method_id === rows[k].id)?.qrDisplayUrl ?? null,
  }));
  return (
    <div data-studio-egifts="" className="flex flex-col">
      <StudioHeading title="What guests see" data="egifts-preview" />
      <div data-studio-egifts-preview="" className="pointer-events-none">
        <PabuyaCardList methods={seen} emptyHint={readOnlyWhy ? 'No way to give is on yet' : 'Switch on a way to give below'} />
        {shownLink ? (
          <p data-studio-egifts-registry-preview="" className="pt-2 text-[13px] text-ink/75">
            Registry · <span className="underline underline-offset-2">{new URL(shownLink).hostname}</span>
            {wishSeen ? ` · ${wishSeen}` : null}
          </p>
        ) : wishSeen ? (
          <p data-studio-egifts-wish-preview="" className="pt-2 text-[13px] text-ink/75">
            {wishSeen}
          </p>
        ) : null}
      </div>
      <StudioHeading title="Ways to give" line={readOnlyWhy ? undefined : 'switch on what you have'} />
      {readOnlyWhy ? (
        <p data-studio-egifts-read-only="" className="px-1.5 pb-2 text-sn-md text-ink/75">
          {readOnlyWhy}
        </p>
      ) : null}
      <div className={STUDIO_GROUP}>
        <FormRows data="egifts-ways">
          {waysToChange.map((k) => {
            const meta = EGIFT_KIND_META[k];
            const row = rows[k];
            return (
              <SwitchRow
                key={k}
                name={meta.defaultLabel}
                on={row.on}
                onChange={(v) => toggle(k, v)}
                data={`gift-${k}`}
                attrs={{ 'data-studio-gift': k }}
                problem={problems[k] ?? null}
                below={
                  row.on ? (
                    <>
                      <TypedRow
                        name={meta.handleLabel}
                        value={row.handle}
                        empty={meta.handlePlaceholder}
                        placeholder={meta.handlePlaceholder}
                        maxLength={200}
                        onType={(t) => setTyping((p) => ({ ...p, [`${k}:handle`]: t }))}
                        onKeep={(t) => keepWay(k, 'handle', t)}
                      />
                      {/* 🔳 Add your QR — the QR-first ways (GCash · Maya, `qrPrimary`); its picture with Remove once set. */}
                      {meta.qrPrimary ? (
                        <div data-studio-gift-qr={k}>
                          <FileUpload
                            bucket="thread-files"
                            pathPrefix={`pabuya-qr/${eventId}`}
                            label="Add your QR"
                            acceptedTypes={['image/png', 'image/jpeg', 'image/webp']}
                            maxSizeMB={5}
                            variant="square"
                            compressImage
                            send={qrUploadSend}
                            currentValue={row.qrRef || null}
                            initialDisplayUrls={row.qrRef && row.qrUrl ? { [row.qrRef]: row.qrUrl } : {}}
                            onChange={(v) => saveQr(k, typeof v === 'string' ? v : '')}
                          />
                        </div>
                      ) : null}
                      <TypedRow
                        name="Name on the account"
                        value={row.accountName}
                        maxLength={80}
                        onType={(t) => setTyping((p) => ({ ...p, [`${k}:accountName`]: t }))}
                        onKeep={(t) => keepWay(k, 'accountName', t)}
                      />
                    </>
                  ) : null
                }
              />
            );
          })}
          {mayTypeRegistry && registryUrl !== undefined ? (
            <TypedRow
              name="Registry link"
              data="gift-registry"
              attrs={{ 'data-studio-gift': 'registry' }}
              pillAttrs={{ 'data-studio-registry-input': '' }}
              value={registrySaved}
              empty="Paste a link (optional)"
              placeholder="Paste a link to your registry"
              inputMode="url"
              autoCapitalize="off"
              maxLength={GIFT_REGISTRY_URL_MAX}
              check={(t) => (cleanGiftRegistryUrl(t) === undefined ? GIFT_REGISTRY_URL_ERROR : null)}
              onKeep={keepRegistry}
            />
          ) : null}
        </FormRows>
      </div>
      {thanks ? (
        <>
          <StudioHeading title="What it says" />
          <div data-studio-egifts-thanks="" className={`${STUDIO_GROUP} py-3`}>
            {thanks}
          </div>
        </>
      ) : null}
      <p className="px-1.5 pt-1 text-center text-[12px] text-ink/50">{HUB_LIVE_WORDS}</p>
    </div>
  );
}

/* ── 🌐 INFO › YOUR EVENT HUB ────────────────────────────────────────────── */

/** What Your Event Hub's rows read — null when the read failed (said, never a guessed "Private"). */
export type StudioHubFacts = {
  visibility: 'public' | 'unlisted' | 'private';
  /** The pinned phase (`manualLaunchPhase`), null = Automatic. */
  pinned: LaunchPhaseKey | null;
  openBrowse: boolean;
  launched: boolean;
  scheduledAt: string | null;
};

/** A shipped Maker form's own landing: back on the address the couple is on (`lib/maker-stay.ts`). */
function stayForm(eventId: string, fields: Record<string, string>): FormData {
  const f = new FormData();
  f.set('event_id', eventId);
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  f.set('return_to', `${window.location.pathname}${window.location.search}`);
  f.set(MAKER_STAY_FIELD, '1');
  return f;
}

/** One row of a Look form: the name on the left, the control on the right (Look › Background's extras). */
function HubRow({ label, children, data }: { label: string; children: ReactNode; data: string }) {
  return (
    <div data-studio-hub-row={data} className={`${STUDIO_ROW} flex-wrap`}>
      <span className={`${STUDIO_ROW_LABEL} text-[14px] text-ink`}>{label}</span>
      {children}
    </div>
  );
}

/** Said ONCE at the head of the group — the rows under it that do not wait for ✓ Apply (owner: the address and access stay live). */
/** ⚙ A group's name in Event Hub settings — a title of its own, never a small-caps label (20 Nov "REGROUPED"). */
export const HUB_SETTINGS_GROUP = 'px-1 pb-1 pt-4 text-[14px] font-semibold text-ink';

export const STUDIO_LIVE_LINE = 'These change your Event Hub right away — not on ✓ Done: the address, Go live, who can view, which version guests see, and the Event Bar.';

/**
 * 🌐 "MORE FOR GUESTS" — the optional part of Info, FOLDED (owner 2026-10-08: *"prioritize only what they need to
 * input here"*; the designer's map rows 9–15; the gallery's § 19 Fold). Inside, as Form rows:
 *
 *   one amber line, once — which of these rows change the live Event Hub at once
 *   Event Hub address      the shipped `SlugField` (its own "is it free" check and Save: a live link is not kept by a tap out)
 *   Go live                `LaunchStdButton` (the ⋯ sheet's own)
 *   Who can view ▾         → `updateLandingPageVisibility`
 *   Which version ▾        → `setLaunchPhase` + `setOpenBrowse` — "All of them" is open browsing, ONE control
 *   Event Bar              the switch the work area registered (`MakerEventBar`)
 *   Show the event QR      drafted (`qr_shown`) — the QR, its look and Copy · Share · Download under it while on
 *
 * 🔑 WHICH ROWS SAVE LIVE AND WHICH WAIT FOR ✓ APPLY IS UNCHANGED — each control is the SHIPPED write.
 * What is inside stays mounted while the fold is shut (`Fold`), so nothing here stops posting.
 */
export function StudioHubSettings({
  eventId,
  slug,
  hub,
  address = null,
  qrShown = true,
  qrLook = null,
  livePath = null,
  bare = false,
}: {
  /**
   * ⚙ DRAWN IN THE HUB'S ⚙ EVENT HUB SETTINGS (owner 2026-10-30, DECISION_LOG "EVENT PRO (look redesign)"; 27 Oct
   * "INFO SPLITS BY WHAT IT IS ABOUT": the Hub's address stays in Event Hub ⚙): the same rows, open — no "More for
   * guests" fold around them, and the "these change right away" line is the group's ⓘ (the sheet draws it).
   */
  bare?: boolean;
  eventId: string;
  slug: string | null;
  hub: StudioHubFacts | null;
  /** The address's own editor (`SlugField`), drawn by the server. */
  address?: ReactNode;
  /** `events.qr_shown` as it stands (drafted over live). */
  qrShown?: boolean;
  /** The QR's Shape · Pattern · Colour (`QrLookControls`), drawn by the server. */
  qrLook?: ReactNode;
  /** The live address's path, for Copy · Share · Download. */
  livePath?: string | null;
}) {
  const maker = useMaker();
  const [who, setWho] = useState(hub?.visibility ?? 'private');
  const [version, setVersion] = useState<WhichVersion>(() => (hub ? whichVersionNow(hub) : 'auto'));
  const [open, setOpen] = useState(hub?.openBrowse ?? false);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const pickWho = (next: string) => {
    if (next === who || !WHO_CAN_VIEW.some((w) => w.key === next)) return;
    const before = who;
    setWho(next as typeof who);
    setError(null);
    start(async () => {
      try {
        await makerSave(() => updateLandingPageVisibility(stayForm(eventId, { visibility: next })), requestMakerRefresh, { ok: () => true });
      } catch {
        setWho(before);
        setError('“Who can view” did not save, so it is back as it was. Please try again.');
      }
    });
  };
  const pickVersion = (next: string) => {
    if (!isWhichVersion(next) || next === version) return;
    const before = { version, open };
    const writes = whichVersionWrites(next, { openBrowse: open });
    setVersion(next);
    setOpen(next === 'all');
    setError(null);
    start(async () => {
      try {
        if (writes.openBrowse !== null) await makerSave(() => setOpenBrowse(stayForm(eventId, { open_browse: writes.openBrowse! })), requestMakerRefresh, { ok: () => true });
        // Last: it lands back on this address (its redirect), with both columns written.
        await makerSave(() => setLaunchPhase(stayForm(eventId, { launch_phase: writes.launchPhase })), requestMakerRefresh, { ok: () => true });
      } catch (e) {
        /* A redirect is how a shipped action says "done" — it is not a failure. */
        if (e instanceof Error && /NEXT_REDIRECT/.test(e.message)) throw e;
        setVersion(before.version);
        setOpen(before.open);
        setError(`“${WHICH_VERSION_LABEL}” did not save, so it is back as it was. Please try again.`);
      }
    });
  };
  /* ⚙ THE HUB'S ⚙ › YOUR EVENT HUB, DRAWN AS THE PROTOTYPE DRAWS IT (owner 2026-10-30, verbatim: "Redraw to
     prototype"; `prototypes/build-contracts-2026-10-30/event-hub-pro/` `openSettings`): compact rows, one line each, in
     its order — the address inline with its Save · Show the event QR (switch) · Go live (switch) · Who can view ▾ ·
     Which version ▾ · Event Bar (switch). EVERY WRITE IS THE ONE THE FOLD BELOW MAKES — only the drawing is shorter:
     the address is `SlugField`/`AddressField` `compact`, Go live is `HubGoLiveRow` (the shipped launch panel's three
     actions, its question and its schedule kept), the two pickers are the same `ChosenRow` (the house `PickMenu`). */
  /* ⚙ EVENT HUB SETTINGS, REGROUPED (owner 20 Nov 2026, DECISION_LOG "MAKER: EVENT HUB SETTINGS REGROUPED" (1); the approved
     drawing v17 `gearSheet`): only what changes right away, one row style, in this order —
       SHARING · CHANGES RIGHT AWAY   Live for guests · Address · Who can view · Which version guests see
       ON EVERY PAGE                  Event Bar
       SHARE AND PRINT                Event QR (· Prints, the sheet's own row, drawn right after this group)
     History and Event info 🔒 follow in the sheet (`hub-settings.tsx`). Every write is the shipped one, moved. */
  const unread = (
    <p role="alert" className="py-3 text-[13px] text-danger-700" data-studio-hub-unread="">
      Your Event Hub settings could not be read just now. Nothing was changed — please reopen this in a moment.
    </p>
  );
  const compactRows = (
    <div data-studio-hub="" data-studio-hub-bare="" data-studio-hub-compact="" {...STUDIO_INFO_ROWS} className="flex flex-col pb-2">
      <section data-hub-settings-group="sharing">
        <p className={HUB_SETTINGS_GROUP}>Sharing · changes right away</p>
        <FormRows data="your-event-hub" width="short">
          {hub ? <HubGoLiveRow eventId={eventId} initialLaunched={hub.launched} initialScheduledAt={hub.scheduledAt} onLaunched={() => setWho('public')} /> : null}
          {address ? (
            <div data-form-row="address" data-studio-hub-row="address" className={FORM_ROW_BAND}>
              {address}
            </div>
          ) : null}
          {hub ? (
            <>
              <ChosenRow
                data="who-can-view"
                name="Who can view"
                line={WHO_CAN_VIEW.map((w) => w.label).join(' · ')}
                value={who}
                buttonText={WHO_CAN_VIEW.find((w) => w.key === who)?.label ?? 'Private'}
                options={WHO_CAN_VIEW}
                onPick={pickWho}
                dataAttr="data-studio-who-pick"
                attrs={{ 'data-studio-hub-row': 'who-can-view' }}
              />
              <ChosenRow
                data="which-version"
                name={WHICH_VERSION_LABEL}
                line="Automatic follows the date"
                value={version}
                buttonText={whichVersionLabel(version)}
                options={WHICH_VERSION_OPTIONS}
                onPick={pickVersion}
                dataAttr="data-studio-version-pick"
                attrs={{ 'data-studio-hub-row': 'which-version' }}
              />
            </>
          ) : (
            unread
          )}
        </FormRows>
      </section>
      {hub && maker?.eventBar ? (
        <section data-hub-settings-group="every-page">
          <p className={HUB_SETTINGS_GROUP}>On every page</p>
          <FormRows data="hub-every-page" width="short">
            <SwitchRow
              data="event-bar"
              name="Event Bar"
              line="The bar under the page for guests"
              about={{ words: 'The bar at the foot of your Event Hub that takes guests from page to page.' }}
              on={maker.eventBar.on}
              onChange={() => maker.eventBar?.toggle()}
              attrs={{ 'data-studio-switch': 'event-bar' }}
            />
          </FormRows>
        </section>
      ) : null}
      <section data-hub-settings-group="share-print">
        <p className={HUB_SETTINGS_GROUP}>Share and print</p>
        <FormRows data="hub-share-print" width="short">
          <StudioQrShown eventId={eventId} shown={qrShown} line="On the cover, the prints and the pass">
            {/* The QR's look (Shape · Pattern · Colour), one quiet row that opens in place — still mounted while shut, so
                nothing stops posting. Download QR · Write to NFC · Copy link left for the Hub's ⇪ Share (1 Dec 2026,
                drawing H3: "they live here now, one place only"; `hub-face.tsx` `HubShareButton`). */}
            {qrLook ? <StudioQrLookRow>{qrLook}</StudioQrLookRow> : null}
          </StudioQrShown>
        </FormRows>
      </section>
      {error ? (
        <p role="alert" className="pt-1 text-[12.5px] font-semibold text-danger-700">
          {error}
        </p>
      ) : null}
    </div>
  );
  if (bare) return compactRows;
  const body = (
      <div data-studio-hub="" {...STUDIO_INFO_ROWS} className="flex flex-col pb-2">
        {/* 🟠 ONE line, once, for the whole group — never a line per row. The address's own "Guests see this right
            away" (`HubSavesImmediately`) steps aside for it here. (In the ⚙ it is the group's ⓘ.) */}
        <p data-studio-live-line="" className="pb-2 text-[12.5px] font-medium leading-snug text-warn-700">
          {STUDIO_LIVE_LINE}
        </p>
        <FormRows data="your-event-hub">
          <FormRow
            data="address"
            name="Event Hub address"
            about={{ words: 'On every link, print and pass. Changing it changes your link — the old one still brings guests to the new one.' }}
            below={address ? <div className="pb-3 [&_[data-hub-saves-immediately]]:hidden">{address}</div> : null}
          />
          {hub ? (
            <>
              {/* The shipped Go live is a panel of its own (Launch now · Schedule for later · Preview), not a pill: it
                  sits UNDER the row's name, the row's whole width — never squeezed beside it. */}
              <FormRow
                data="go-live"
                name="Go live"
                attrs={{ 'data-studio-hub-row': 'go-live' }}
                below={
                  <div className="pb-3">
                    <LaunchStdButton eventId={eventId} slug={slug} initialLaunched={hub.launched} initialScheduledAt={hub.scheduledAt} />
                  </div>
                }
              />
              <ChosenRow
                data="who-can-view"
                name="Who can view"
                value={who}
                buttonText={WHO_CAN_VIEW.find((w) => w.key === who)?.label ?? 'Private'}
                options={WHO_CAN_VIEW}
                onPick={pickWho}
                dataAttr="data-studio-who-pick"
                attrs={{ 'data-studio-hub-row': 'who-can-view' }}
              />
              <ChosenRow
                data="which-version"
                name={WHICH_VERSION_LABEL}
                value={version}
                buttonText={whichVersionLabel(version)}
                options={WHICH_VERSION_OPTIONS}
                onPick={pickVersion}
                dataAttr="data-studio-version-pick"
                attrs={{ 'data-studio-hub-row': 'which-version' }}
              />
              {maker?.eventBar ? (
                <SwitchRow
                  data="event-bar"
                  name="Event Bar"
                  about={{ words: 'The bar at the foot of your Event Hub that takes guests from page to page.' }}
                  on={maker.eventBar.on}
                  onChange={() => maker.eventBar?.toggle()}
                  attrs={{ 'data-studio-switch': 'event-bar' }}
                />
              ) : null}
            </>
          ) : (
            <p role="alert" className="py-3 text-[13px] text-danger-700" data-studio-hub-unread="">
              Your Event Hub settings could not be read just now. Nothing was changed — please reopen this in a moment.
            </p>
          )}
          <StudioQrShown eventId={eventId} shown={qrShown}>
            {qrLook}
            <StudioQrActions slug={slug} path={livePath} />
          </StudioQrShown>
        </FormRows>
        {error ? (
          <p role="alert" className="pt-1 text-[12.5px] font-semibold text-danger-700">
            {error}
          </p>
        ) : null}
      </div>
  );
  return (
    <Fold data="more-for-guests" title="More for guests" summary="the address, who can view, the QR">
      {body}
    </Fold>
  );
}

/**
 * ⚙ THE QR'S LOOK, ONE QUIET ROW (the Hub's ⚙, owner 2026-10-30 "Redraw to prototype"): the prototype's QR box holds
 * the code and its Copy · Share · Download; the shipped Shape · Pattern · Colour (`QrLookControls`) open from this row,
 * in place (no "edit elsewhere"), and stay mounted while shut.
 */
export function StudioQrLookRow({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div data-studio-qr-look="">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="sn-press flex min-h-11 w-full items-center gap-2 rounded-xl text-left"
        data-studio-qr-look-toggle=""
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-medium text-ink">QR look</span>
          <small className="block text-[12.5px] text-ink/55">Shape · Pattern · Colour</small>
        </span>
        <ChevronDown aria-hidden className={`h-4 w-4 flex-none text-ink/45 transition-transform duration-sn-pill motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} strokeWidth={2} />
      </button>
      <div hidden={!open} className={open ? 'flex flex-col gap-1 pb-1' : 'hidden'}>
        {children}
      </div>
    </div>
  );
}

/** The QR's Copy · Share · Download — the shipped buttons (`QrActions`), on the live address. */
export function StudioQrActions({ slug, path }: { slug: string | null; path: string | null }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(path ? new URL(path, window.location.origin).toString() : null);
  }, [path]);
  if (!slug || !url) return null;
  return (
    <QrActions
      url={url}
      download={{ href: `/api/website/qr/${encodeURIComponent(slug)}`, filename: 'setnayan-event-qr.png' }}
      className="flex flex-wrap gap-1.5 pt-2"
    />
  );
}

/** Restore and Reset… are ONE size (the house button's 40 px), on one right edge. */
const QUIET_ACTION = 'w-[104px] !px-0';

/**
 * The form's quiet rows at the very bottom (prototype `infoForm`): Restore · drop the draft (the draft bar's own
 * Restore) · Reset… (the draft bar's ONE confirm, `MAKER_OPEN_RESET_EVENT`) · About. Settings had them in the shipped
 * Maker's lower third; the new Maker's phone frame has no Settings, so they live here — at the foot of Studio › Info.
 *
 * 🧱 ON THE TEMPLATES (owner 2026-10-08, with a picture of these rows: *"we better fix the buttons here as well"*):
 *   · each is a house row — its name, one quiet line of what it does, the action at the right (`FormRow`);
 *   · both are the house `ActionButton` (`components/action-button.tsx`, the button rule — icon + word, a 40-px pill);
 *   · "Restore" is its `neutral` tone (a hairline, ink word). With nothing to restore it is the button's WAITING look
 *     — grey and `aria-disabled`, still a button — never faded text;
 *   · "Reset…" is its `danger` tone (it was the gold `terracotta-700` family). Its "…" stays: it opens the draft
 *     bar's confirm, which asks once;
 *   · the two are the same width and height, on one right edge; "About" has no button.
 * 🔑 No handler, name or behaviour changed, and nothing here asks the server: Restore runs the draft bar's own
 * restore, Reset… only opens its confirm.
 */
export function StudioQuietRows() {
  const maker = useMaker();
  const draft = maker?.draft ?? null;
  return (
    <FormRows data="quiet" attrs={{ 'data-studio-quiet': '' }} className="mt-4">
      {draft ? (
        /* 🗑 The shipped Restore, renamed Discard changes (owner 10 Dec 2026): it opens the Done sheet on its one question. */
        <FormRow data="restore" name="Discard changes" line="Back to what guests see now" attrs={{ 'data-studio-quiet-row': 'restore' }}>
          <ActionButton tone="neutral" icon={Trash2} label="Discard" className={QUIET_ACTION} waiting={!draft.canRestore} onClick={() => draft.canRestore && draft.restore()} />
        </FormRow>
      ) : null}
      {draft ? (
        <FormRow data="reset" name="Reset" line="Start this stage over" attrs={{ 'data-studio-quiet-row': 'reset' }}>
          <ActionButton tone="danger" icon={RotateCcw} label="Reset…" className={QUIET_ACTION} onClick={() => window.dispatchEvent(new Event(MAKER_OPEN_RESET_EVENT))} />
        </FormRow>
      ) : null}
      <FormRow data="about" name="About" line="Made with Setnayan" attrs={{ 'data-studio-quiet-row': 'about' }} />
    </FormRows>
  );
}

/* ── 🌄 STUDIO › LOOK ────────────────────────────────────────────────────── */

/** The three, in the owner's words (DECISION_LOG 2026-10-08 "APPROVED — THE LOOK RESTUDY: BACKGROUND · ELEMENTS · MUSIC"). */
export const STUDIO_LOOK_LABEL: Readonly<Record<LookSectionItemKey, string>> = {
  background: 'Background',
  elements: 'Elements',
  music: 'Music',
};

/** Look's first tab — the theme, shown as the moving set. */
export const STUDIO_LOOK_THEME_LABEL = 'Theme';

/** What the main background IS (the owner: *"explain that this is the main background"*) — behind the Source row's ⓘ since 2026-10-08 (`BACKGROUND_MAIN_INFO`). */
export const STUDIO_MAIN_BACKGROUND_LINE = BACKGROUND_MAIN_INFO;

/**
 * 🌄 Look's ONE full-width bar — Background · Elements · Music (sections =
 * one `ISegmented`, INTERACTION_RULES §8; three since the 2026-10-08 restudy). A press opens that section's item —
 * the SAME Look editor Details draws (`LookPanel`), never a copy; opening
 * writes nothing. What the main background IS sits behind the Source row's ⓘ
 * (helper text lives behind ⓘ), no longer a paragraph under this bar.
 */
export function StudioLookBar({ item }: { item: StudioLookTab }) {
  const select = useContext(DetailsSelectContext);
  return (
    <div data-studio-look-bar={item} className="flex flex-col gap-2 pb-1">
      <ISegmented label="Look">
        {/* 🎬 Theme first — the whole Event Hub's one theme, shown as the moving set (owner 23 Nov 2026). */}
        {STUDIO_LOOK_TABS.map((k) => (
          <ISeg key={k} on={k === item} data={k} onClick={() => k !== item && select?.(k)} className="!text-[13px]">
            {k === 'theme' ? STUDIO_LOOK_THEME_LABEL : STUDIO_LOOK_LABEL[k]}
          </ISeg>
        ))}
      </ISegmented>
    </div>
  );
}


/* ── 🌄 LOOK › BACKGROUND — THE MAIN BACKGROUND'S EXTRAS ─────────────────── */

/** One drafted write through the ONE draft door (`hubDraftAction` intent=save) — never live. Sent inside `makerSave` by the handler that drew it. */
function draftSend(eventId: string, patch: Record<string, unknown>, door: typeof hubDraftAction = hubDraftAction) {
  const fd = new FormData();
  fd.set('intent', 'save');
  fd.set('patch', JSON.stringify(patch));
  return door(eventId, fd);
}

/** Did the draft door take it? A thrown save is a refusal, said by the caller. */
async function draftTook(send: Promise<{ ok: boolean }>): Promise<boolean> {
  try {
    return (await send).ok;
  } catch {
    return false;
  }
}

const NONE_LABEL = { blur: 'None', focus: 'Centre', pattern: 'None' } as const;
const BLUR_LABEL = { soft: 'Soft', strong: 'Strong' } as const;
const FOCUS_LABEL = { top: 'Top', bottom: 'Bottom', left: 'Left', right: 'Right' } as const;

/**
 * 🌄 THE MAIN BACKGROUND'S EXTRAS (owner 2026-10-06 DECISION_LOG "STUDIO › LOOK IS
 * THE GLOBAL LOOK"; stored 2026-10-07 "THE MISSING FIELDS ARE APPROVED"), under the
 * shipped "Behind every scene" — each a PickMenu, each only where it means
 * something:
 *   · Pattern ▾  None · Fine lines · Dots · Lace · Grid — a pattern on the
 *     Background colour, the prototype's Pattern type (picking one puts it
 *     behind every stage; None takes it off, back to just the colour);
 *   · Focus ▾    Centre · Top · Bottom · Left · Right — a photo or a clip;
 *   · Blur ▾     None · Soft · Strong — a photo, a clip or a moving background;
 *   · Shade ▾    Darker · Dark · As is · Light · Lighter — the same three; the
 *     guest page lays the veil and never crosses the contrast floor.
 * Every pick is DRAFTED on the main background (`widgets.hero.main`), counted on
 * ✓ and named on the Apply sheet ("Look · Background"); guests see it at Apply.
 */
export function StudioMainExtras({ eventId, main }: { eventId: string; main: HubMainGround | null }) {
  const [now, setNow] = useState<HubMainGround | null>(main);
  useEffect(() => setNow(main), [main]);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const takes = hubMainTakes(now);
  const shadeNow = (now as { shade?: unknown } | null)?.shade;
  const fadeSet = typeof shadeNow === 'number' ? shadeNow : null;
  const save = (next: HubMainGround) => {
    const before = now;
    setNow(next);
    setError(null);
    start(async () => {
      const ok = await draftTook(makerSave(() => draftSend(eventId, { widgets: { hero: { main: next } } }), requestMakerRefresh));
      if (!ok) {
        setNow(before);
        setError('That did not save, so it is back as it was. Please try again.');
      }
    });
  };
  /** The same main background with one extra set, or taken off (the default). */
  const withExtra = (key: 'shade' | 'blur' | 'focus', value: string | null): HubMainGround => {
    const { [key]: _drop, ...rest } = now as Record<string, unknown>;
    return (value ? { ...rest, [key]: value } : rest) as HubMainGround;
  };
  const extra = (key: 'shade' | 'blur' | 'focus'): string | null => {
    const v = (now as Record<string, unknown> | null)?.[key];
    return typeof v === 'string' ? v : null;
  };
  const pattern = now && 'ground' in now && now.ground === 'pattern' ? now.pattern : null;
  return (
    <div data-studio-main-extras="" className="flex flex-col">
      {/* 🧵 Pattern is a background of its own (the prototype's sixth type): a pick puts it behind every stage; None takes it off. */}
      <HubRow label="Pattern" data="pattern">
        <PickMenu
          label="Pattern"
          dataAttr="data-studio-pattern-pick"
            className={STUDIO_ROW_PICK}
          value={pattern ?? 'none'}
          options={[{ key: 'none', label: NONE_LABEL.pattern }, ...HUB_MAIN_PATTERNS.map((k) => ({ key: k, label: HUB_MAIN_PATTERN_LABEL[k] }))]}
          onPick={(k) => {
            if (k === (pattern ?? 'none')) return;
            save(k === 'none' ? { ground: 'none' } : { ground: 'pattern', pattern: k as (typeof HUB_MAIN_PATTERNS)[number] });
          }}
        />
      </HubRow>
      {takes.focus ? (
        <HubRow label="Focus" data="focus">
          <PickMenu
            label="Focus"
            dataAttr="data-studio-focus-pick"
            className={STUDIO_ROW_PICK}
            value={extra('focus') ?? 'centre'}
            options={[{ key: 'centre', label: NONE_LABEL.focus }, ...HUB_MAIN_FOCUSES.map((k) => ({ key: k, label: FOCUS_LABEL[k] }))]}
            onPick={(k) => k !== (extra('focus') ?? 'centre') && save(withExtra('focus', k === 'centre' ? null : k))}
          />
        </HubRow>
      ) : null}
      {takes.blur ? (
        <HubRow label="Blur" data="blur">
          <PickMenu
            label="Blur"
            dataAttr="data-studio-blur-pick"
            className={STUDIO_ROW_PICK}
            value={extra('blur') ?? 'none'}
            options={[{ key: 'none', label: NONE_LABEL.blur }, ...HUB_MAIN_BLURS.map((k) => ({ key: k, label: BLUR_LABEL[k] }))]}
            onPick={(k) => k !== (extra('blur') ?? 'none') && save(withExtra('blur', k === 'none' ? null : k))}
          />
        </HubRow>
      ) : null}
      {takes.shade ? (
        <HubRow label="Shade" data="shade">
          <PickMenu
            label="Shade"
            dataAttr="data-studio-shade-pick"
            className={STUDIO_ROW_PICK}
            /* 🎚 A position set on the Studio's fade bar (a number — `lib/background-fade.ts`) is shown as what it IS,
               ticked, never as "As is": this older list only offers the five named steps beside it. */
            value={fadeSet !== null ? 'fade' : (extra('shade') ?? 'as-is')}
            options={[...(fadeSet !== null ? [{ key: 'fade', label: fadeWords(fadeSet) }] : []), ...MAIN_GROUND_SHADES.map((k) => ({ key: k, label: MAIN_GROUND_SHADE_LABEL[k] }))]}
            onPick={(k) => k !== 'fade' && (fadeSet !== null || k !== (extra('shade') ?? 'as-is')) && save(withExtra('shade', k === 'as-is' ? null : k))}
          />
        </HubRow>
      ) : null}
      {error ? (
        <p role="alert" className="text-[13px] text-terracotta-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ── 🎨 LOOK › COLOURS — ONE OF THE FIVE, ON ITS OWN ─────────────────────── */

/** Each slot's name, as the Mood Board and the prototype say it (`lib/colour-access.ts`). */
const SLOT_NAME = MOOD_MAIN_COLOUR_SLOTS;

/**
 * 🎨 THE FIVE MAIN COLOURS, EACH WITH ITS JOB (owner 2026-10-06: *"the five Mood
 * Board colours, each with its job (Headings · Cards · Buttons · Background ·
 * Ornaments), editable here — one palette, not a copy"*; approved 2026-10-07).
 * A tap opens the phone's own colour picker for THAT colour; the pick is drafted
 * (`main_colours`, lib/main-colours.ts) — the slots changed and nothing else —
 * counted on ✓, named on the Apply sheet, laid into the Mood Board at Apply.
 */
export function StudioMainColours({
  eventId,
  colours,
  drafted,
}: {
  eventId: string;
  /** The five the page wears now (the draft over live). */
  colours: readonly string[];
  /** The slots already drafted (kept: each pick adds to them). */
  drafted: MainColourDraft;
}) {
  const [five, setFive] = useState<string[]>([...colours]);
  const [slots, setSlots] = useState<MainColourDraft>(drafted);
  useEffect(() => setFive([...colours]), [colours]);
  useEffect(() => setSlots(drafted), [drafted]);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  /* The draft door — the shipped action, or (only in the dev lab) its stand-in, so a lab pick reaches no database. */
  const { hubDraftAction: door } = useStudioActions();
  const pick = (slot: MainColourSlot, hex: string) => {
    const up = hex.toUpperCase();
    if (five[slot] === up) return;
    const before = { five, slots };
    const nextSlots = { ...slots, [String(slot)]: up } as MainColourDraft;
    const nextFive = five.map((c, i) => (i === slot ? up : c));
    setFive(nextFive);
    /* 🪟 Studio › Look's sample screen wears the colour from the tap (`look-sample.tsx`) — and goes back with a refusal. */
    tellLookSample(eventId, { five: nextFive });
    setSlots(nextSlots);
    setError(null);
    start(async () => {
      const ok = await draftTook(makerSave(() => draftSend(eventId, { events: { main_colours: nextSlots } }, door), requestMakerRefresh));
      if (!ok) {
        tellLookSample(eventId, { five: before.five });
        setFive(before.five);
        setSlots(before.slots);
        setError('That colour did not save, so it is back as it was. Please try again.');
      }
    });
  };
  return (
    <div data-studio-main-colours="" className="flex flex-col pt-1">
      {MAIN_COLOUR_SLOTS.map((slot) => (
        /* The prototype's `.lk-col` row; a tap opens the Mood Board's ONE colour sheet (owner 2026-10-08). */
        <div key={slot} data-studio-colour={slot}>
          <StudioColourField
            data={`main-${slot}`}
            name={SLOT_NAME[slot]}
            job={MAIN_COLOUR_JOB[slot]}
            value={five[slot] ?? '#000000'}
            palette={colours}
            slots
            onPick={(hex) => pick(slot, hex)}
          />
        </div>
      ))}
      {error ? (
        <p role="alert" className="pt-2 text-[13px] text-terracotta-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/* ── 🔳 INFO › YOUR EVENT HUB › QR ON / OFF ──────────────────────────────── */

/**
 * 🔳 THE EVENT QR, ON OR OFF (owner 2026-10-07, "THE MISSING FIELDS ARE
 * APPROVED"): off leaves the event QR off the prints and the guest page. On is
 * today's behaviour. Drafted (`qr_shown`) — guests see it at Apply.
 */
export function StudioQrShown({ eventId, shown, line, children }: { eventId: string; shown: boolean; line?: ReactNode; children?: ReactNode }) {
  const [on, setOn] = useState(shown);
  useEffect(() => setOn(shown), [shown]);
  const [error, setError] = useState<string | null>(null);
  return (
    <SwitchRow
      data="qr-shown"
      name="Show the event QR"
      line={line}
      about={{ words: 'On every print and pass; guests open your Event Hub by scanning it. Off, it leaves the prints and the guest page — at ✓ Done.' }}
      on={on}
      attrs={{ 'data-studio-qr-shown': '', 'data-studio-switch': 'qr-shown' }}
      onChange={(next) => {
        setOn(next);
        setError(null);
        /* ⚡ ONE drafted write, no render of the Maker (`studioDraftKeep`). */
        void studioDraftKeep(eventId, 'events:qr_shown', { qr_shown: next }).then((r) => {
          if (r.ok) return;
          setOn(!next);
          setError('That did not save, so it is back as it was. Please try again.');
        });
      }}
      problem={error}
      /* The QR, its look and Copy · Share · Download sit under the switch — still mounted while it is off. */
      below={children ? <div hidden={!on} data-studio-qr-under="" className={on ? 'flex flex-col gap-1 pb-3' : 'hidden'}>{children}</div> : null}
    />
  );
}

/* ── 🖨 PRINTS ────────────────────────────────────────────────────────────── */

/** The mark Studio › Prints' lists wear — the hairline runs between one list and the next (`lib/studio-details.ts`). */
export const STUDIO_PRINT_ROWS = { 'data-studio-print-rows': '' } as const;

/**
 * 🖨 A PRINT PIECE'S HEAD (owner 2026-10-08/09; its picture 2026-10-14) — its name, its CHOSEN size line, its size ▾ (the shipped
 * `PrintChoicePicker`'s addresses), its picture and its "Changed since you printed" line: since 2026-10-26 its slide of the Prints
 * carousel (`studio-prints-carousel.tsx`), registered here. The piece's Download is its other part (`StudioPieceDownload`).
 */
export function StudioPrintHead({
  name,
  line,
  picker,
  paper = null,
  changed = null,
  printed,
  tip,
}: {
  name: string;
  line: string;
  picker: { label: string; value: string; dataAttr?: string; options: Array<{ key: string; label: string; href: string }> } | null;
  paper?: StudioPaper | null;
  changed?: ReactNode;
  printed?: { eventId: string; piece: string; version: string | null };
  /** What the slide's ⓘ says — words the print already carried. */
  tip?: string;
}) {
  useRegisterSlide(paper?.item ?? name, 'head', { name, line, size: picker, ...(paper ? { paper } : {}), changed, printed, tip });
  return null;
}

/**
 * 🖨 ONE INCLUDE SWITCH of Studio › Prints (what a print includes — Parents · Opening line · E-Gifts · …): the Form row's SWITCH, posting through the print words
 * form wherever the switch is drawn (`SwitchRow fieldName formId` — a checkbox of that name, present when on and ABSENT when off, which is what the old native
 * checkbox posted). Its fields stay MOUNTED while it is off — only hidden — because the old switch revealed them with CSS and they still posted: unmounting
 * them would change what Save sends. Nothing posts until Save (the form's own submit, `SoftPost`).
 */
export function StudioIncludeSwitch({
  form,
  name,
  label,
  on,
  tip,
  disabled = false,
  note = null,
  children,
}: {
  form: string;
  name: string;
  label: string;
  on: boolean;
  tip?: string;
  disabled?: boolean;
  note?: ReactNode;
  children?: ReactNode;
}) {
  const [now, setNow] = useState(on);
  return (
    <FormRows data={`include-${name}`} attrs={STUDIO_PRINT_ROWS}>
      <SwitchRow
        name={label}
        about={tip ? { words: tip } : null}
        on={now}
        onChange={setNow}
        disabled={disabled}
        fieldName={name}
        formId={form}
        note={note}
        data={`include-${name}`}
        attrs={{ 'data-include': name }}
        below={
          children ? (
            <div hidden={!now} data-include-fields="" className={now ? 'flex flex-col gap-2 pb-3 pl-1' : 'hidden'}>
              {children}
            </div>
          ) : null
        }
      />
    </FormRows>
  );
}

/** 🖨 The seat plan's kind (3D · 2D · List) — a choice of three: the one dropdown, posting through the print words form as the radios did. */
export function StudioSeatKind({
  form,
  name,
  value,
  options,
  label = 'Show it as',
  dataAttr = 'data-seat-plan-kind',
}: {
  form: string;
  name: string;
  value: string;
  options: Array<[string, string]>;
  /** The row's name — the seat plan's "Show it as" unless another pick borrows the row (the passes' Corners). */
  label?: string;
  dataAttr?: string;
}) {
  const [now, setNow] = useState(value);
  /* 📮 A PERSON's pick tells the form (it posts on every press — `SoftPost autosave`); a render or a re-seed never does. */
  const carrier = useRef<HTMLInputElement>(null);
  const picked = useRef(false);
  useEffect(() => {
    if (!picked.current) return;
    picked.current = false;
    tellTheForm(carrier.current);
  }, [now]);
  return (
    <FormRows data="seat-kind" attrs={STUDIO_PRINT_ROWS}>
      <ChosenRow
        name={label}
        value={now}
        options={options.map(([key, label]) => ({ key, label }))}
        onPick={(k) => {
          picked.current = true;
          setNow(k);
        }}
        dataAttr={dataAttr}
      />
      <input ref={carrier} type="hidden" form={form} name={name} value={now} data-form-pick="" />
    </FormRows>
  );
}

/* 🖨 The print words form's Save (`StudioPrintSave`) was retired on 2026-10-21 (owner *"why is there a save here? when any press changes it
   right away?"*): every press posts the form itself (`SoftPost autosave`), and ⚙ Print settings says "Saved" in the house toast. */

/* 🎫 "The ticket guests save" rows, the all-in-one part and "Pass for ▾" were retired on 2026-10-17 (owner *"ok on prints"*): each guest
   print's View as ▾ · Download · All guests ◆ is `StudioGuestPiece`, Everything ◆ is `StudioEverything` (`studio-prints-settings.tsx`). */

/* ── ONE door for the lazy stand-in (`details-lazy.tsx` `StudioTool`) ────── */

/* ✍ What to bring, the Special message and the Opening line are `studio-info.tsx`'s rows (the Form row, one drafted
   write per kept answer) — they ride this one lazy door. */

/**
 * 🎁 THE WISH LIST, WIRED TO ITS ONE DOOR (owner 2026-10-08, E-Gifts › Wish list).
 * `StudioWishList` draws, and saves behind what it drew; THIS hands it the write:
 * the E-Gifts page's own `saveEgiftMethod`, which a form carrying `wish_op`
 * (save · delete · move · got) turns into a wish-list write — LIVE, like every
 * write above it, and +0 server actions.
 */
function StudioWishListLive(props: Omit<Parameters<typeof StudioWishList>[0], 'action'>) {
  /* The page's writes — the shipped action, or (only in the dev lab) its stand-in (`useStudioActions`). */
  const { saveEgiftMethod } = useStudioActions();
  return <StudioWishList {...props} action={saveEgiftMethod} />;
}

export type StudioToolProps =
  | ({ part: 'hub' } & Parameters<typeof StudioHubSettings>[0])
  | ({ part: 'fact' } & Parameters<typeof StudioReadOnlyFact>[0])
  | ({ part: 'venues' } & Parameters<typeof StudioVenues>[0])
  | { part: 'quiet' }
  | ({ part: 'gifts' } & Parameters<typeof StudioEgifts>[0])
  | ({ part: 'look' } & Parameters<typeof StudioLookBar>[0])
  | ({ part: 'main-extras' } & Parameters<typeof StudioMainExtras>[0])
  | ({ part: 'main-colours' } & Parameters<typeof StudioMainColours>[0])
  | ({ part: 'words' } & Parameters<typeof StudioWords>[0])
  /* ✍ The Photos heading (owner 2026-10-15) — the same one lazy door. */
  | ({ part: 'photos-heading' } & Parameters<typeof StudioPhotosHeading>[0])
  | ({ part: 'opening-line' } & Parameters<typeof StudioOpeningLine>[0])
  | ({ part: 'event-name' } & Parameters<typeof StudioEventName>[0])
  /* ⚖ A round-3 piece rides this one lazy door (2026-10-08) — a door of its own cost the Maker's first load. */
  | ({ part: 'open-in-place' } & Parameters<typeof OpenInPlace>[0])
  /* 🖨 Studio › Prints (2026-10-09) — one lazy door, no door of its own (the Maker's first load). */
  | ({ part: 'print-head' } & Parameters<typeof StudioPrintHead>[0])
  | ({ part: 'include-switch' } & Parameters<typeof StudioIncludeSwitch>[0])
  | ({ part: 'seat-kind' } & Parameters<typeof StudioSeatKind>[0])
  /* 🎁 E-Gifts › Wish list (owner 2026-10-08) rides the same door — never the Maker's first load. */
  | ({ part: 'wish-list' } & Parameters<typeof StudioWishListLive>[0])
  /* 🖨 Prints' six (owner "approved" 2026-10-13, `studio-prints-six.tsx`) — the same one door. */
  | ({ part: 'parents' } & Parameters<typeof StudioParents>[0])
  | ({ part: 'kindly-reply' } & Parameters<typeof StudioKindlyReply>[0])
  | ({ part: 'menu' } & Parameters<typeof StudioMenuEditor>[0])
  | ({ part: 'poster-photo' } & Parameters<typeof StudioPosterPhoto>[0])
  /* 🪧 The entrance seating chart's own row and, on a computer, its picture (owner 2026-10-14, `print-paper.tsx`). */
  | ({ part: 'chart' } & Parameters<typeof StudioChartPaper>[0])
  | ({ part: 'chart-body' } & Parameters<typeof StudioChartBody>[0])
  /* ✍ The blank seating sheet's Names and Paper (owner 14 Dec 2026, `print-paper.tsx`) — the same one door. */
  | ({ part: 'blank' } & Parameters<typeof StudioBlankPaper>[0])
  /* 🎠 Studio › Prints' carousel — one print per slide, its toolbar under it (owner 2026-10-26, `studio-prints-carousel.tsx`). */
  | ({ part: 'prints-carousel' } & Parameters<typeof StudioPrintsCarousel>[0])
  /* 🗂 An all-in-one file (◆ Event Pro) and one guest's pass, free (owner 2026-10-16). */
  /* 🖨 Print settings · one Download per piece · View as ▾ · All guests ◆ · Everything ◆ (owner 2026-10-17, `studio-prints-settings.tsx`). */
  | ({ part: 'print-settings' } & Parameters<typeof StudioPrintSettings>[0])
  /* ⚙ …and its one door, the Prints page's top bar ⚙ (owner 2026-10-31) — the same lazy door, no stand-in of its own. */
  | { part: 'print-settings-door' }
  /* 🎨 Your Event Hub look — ◆ every print wears it, 🔒 the door (owner 2026-10-21, `StudioHubLookRow`). */
  | ({ part: 'hub-look' } & Parameters<typeof StudioHubLookRow>[0])
  | ({ part: 'piece-download' } & Parameters<typeof StudioPieceDownload>[0])
  | ({ part: 'guest-piece' } & Parameters<typeof StudioGuestPiece>[0])
  | ({ part: 'everything' } & Parameters<typeof StudioEverything>[0])
  | ({ part: 'file-choice' } & Parameters<typeof StudioFileChoice>[0])
  | ({ part: 'chart-layout' } & Parameters<typeof StudioChartLayoutSetting>[0]);

export function StudioTool(props: StudioToolProps) {
  switch (props.part) {
    case 'hub':
      return <StudioHubSettings {...props} />;
    case 'fact':
      return <StudioReadOnlyFact {...props} />;
    case 'venues':
      return <StudioVenues {...props} />;
    case 'quiet':
      return <StudioQuietRows />;
    case 'gifts':
      return <StudioEgifts {...props} />;
    case 'look':
      return <StudioLookBar {...props} />;
    case 'main-extras':
      return <StudioMainExtras {...props} />;
    case 'main-colours':
      return <StudioMainColours {...props} />;
    case 'words':
      return <StudioWords {...props} />;
    case 'photos-heading':
      return <StudioPhotosHeading {...props} />;
    case 'opening-line':
      return <StudioOpeningLine {...props} />;
    case 'event-name':
      return <StudioEventName {...props} />;
    case 'open-in-place':
      return <OpenInPlace {...props} />;
    case 'print-head':
      return <StudioPrintHead {...props} />;
    case 'include-switch':
      return <StudioIncludeSwitch {...props} />;
    case 'seat-kind':
      return <StudioSeatKind {...props} />;
    case 'wish-list':
      return <StudioWishListLive {...props} />;
    case 'parents':
      return <StudioParents {...props} />;
    case 'kindly-reply':
      return <StudioKindlyReply {...props} />;
    case 'menu':
      return <StudioMenuEditor {...props} />;
    case 'poster-photo':
      return <StudioPosterPhoto {...props} />;
    case 'chart':
      return <StudioChartPaper {...props} />;
    case 'chart-body':
      return <StudioChartBody {...props} />;
    case 'blank':
      return <StudioBlankPaper {...props} />;
    case 'prints-carousel':
      return <StudioPrintsCarousel {...props} />;
    case 'print-settings':
      return <StudioPrintSettings {...props} />;
    case 'print-settings-door':
      return <StudioPrintSettingsDoor />;
    case 'hub-look':
      return <StudioHubLookRow {...props} />;
    case 'piece-download':
      return <StudioPieceDownload {...props} />;
    case 'guest-piece':
      return <StudioGuestPiece {...props} />;
    case 'everything':
      return <StudioEverything {...props} />;
    case 'file-choice':
      return <StudioFileChoice {...props} />;
    case 'chart-layout':
      return <StudioChartLayoutSetting {...props} />;
  }
}
