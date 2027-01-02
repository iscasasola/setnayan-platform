'use client';

import { useEffect, useRef, useState, useTransition, type MouseEvent, type ReactNode } from 'react';
import { Check, ChevronRight, Copy, Share, X } from 'lucide-react';
import { ActionButton, useFitRow } from '@/components/action-button';
import { LockMoveIcon } from '@/components/lock-move-icon';
import { formatCount } from '@/lib/format-number';
import { ChosenRow, FormRow, FormRows } from '@/app/_components/form-row';
import { readOneAtATime, type RsvpAskConfig } from '@/lib/rsvp-ask';
import type { KeepAnswer } from '@/lib/form-row';
import { HOW_GUESTS_ANSWER_ABOUT, HOW_GUESTS_ANSWER_LABEL, HOW_GUESTS_ANSWER_OPTIONS } from '@/lib/how-guests-answer';
/* 📬 Replies open ▾ · Replies close ▾ — the Maker's own part, mounted here too (R1: it was the Studio RSVP tile's). */
import { REPLIES_CLOSE_LABEL, REPLIES_CLOSE_NAME, REPLIES_OPEN_LABEL, RepliesWindowRows } from '../../launch/_components/replies-window-rows';
import {
  GUESTS_GET_IN_LABEL,
  guestsGetInPatch,
  guestsGetInPersonal,
  guestsGetInReplies,
  readGuestsGetIn,
} from '@/lib/who-can-reply';
import {
  FINALIZE_LOCKED_TITLE,
  FINALIZE_NOW_LABEL,
  FINALIZE_SHEET,
  REOPEN_LABEL,
  headcountLockedLine,
  headcountOpenLine,
  LOCK_MOVES_NO_PRICE,
  plannedCountLine,
} from '@/lib/headcount-row';
import { useGuestActions, useGuestsExcelSave, useOpenRequests } from '../../guests/_components/guest-actions-context';
import { GuestConfirmActions, GuestPopup } from '../../guests/_components/guest-popup';
import { plainRefusal } from '../../guests/_components/plain-refusal';
import { GuestsGetIn } from './guests-get-in';
import { RsvpAsks } from './rsvp-asks';
import { ReplyBy } from './reply-by';
import { formatReplyDay } from './reply-by';
import type { OneLink } from './one-link.server';
import { asksFrame, getInFrame, replyByFrame } from './setup-frames';
import { GUESTS_SETTINGS_CLUSTERS } from '@/lib/event-settings-record';

/** The lock card's tag while the list is open. */
export const LIST_OPEN = 'List open';
export const ONE_LINK_TITLE = 'Your one link';
/** Behind the one link's ⓘ. */
export const ONE_LINK_ABOUT = 'Whoever opens it is in.';
/** 📥 Requests to join — the row's words (prototype § 4). */
export const REQUESTS_TITLE = 'Requests to join';
export const REQUESTS_LINE = 'People who asked through the link';
/** Two buttons on a row never take more than this share of it: the name keeps the rest (the button rule's 3b). */
const ACTS = 'flex min-w-0 max-w-[58%] items-center gap-2';

export type HeadcountView = {
  locked: boolean;
  /** Who said yes, now (null = unread). */
  attending: number | null;
  /** The count Finalize would lock / has locked (`resolveLivePax` / `final_pax`). */
  heads: number | null;
  /** The guest count the hosts planned (`events.estimated_pax`) — said when it is what set `heads`. */
  planned: number | null;
  /** Every booked supplier priced by the head is already priced for this many (`lockMovesNoPrice`). */
  movesNoPrice: boolean;
};

/**
 * ⚙ GUESTS › SETUP — the guest settings the Event Hub Maker reads, each edited
 * in place (owner 2026-10-07: *"Setup?"* · *"guests settings is here"*;
 * DECISION_LOG "GUESTS › SETUP"; prototype `home_and_guests_2026-10-07_fable.html`
 * → Guests → Setup). Rows, in order, the words left and ONE control right:
 *
 *   1. How guests get in   `GuestsGetIn` (shared with the Maker)
 *   2. (Invitations — GONE, R4 slice 11: sending lives where the guests are — the List's "To invite" count door
 *      with its Invite N ›, and Select › ✉ Invite N; the run itself is `/guests/send`. The ⚙ holds settings only.)
 *   3. Your one link       link · Copy · Share + the QR (Open · Anyone with the link only)
 *   4. RSVP asks           `RsvpAsks` (shared) — "They reply" choices only
 *   4b. How guests answer  All at once · One by one (`oneAtATime`) — "They reply" choices only
 *   5. Reply by            `ReplyBy` (shared) — "They reply" choices only
 *   5b. Replies open/close `RepliesWindowRows` (the Maker's part) — "They reply" choices only
 *      🗂 4b and 5b MOVED HERE in R1 (owner 2026-10-27/28, "RSVP SETTINGS LIVE IN THE GUESTS ⚙"): the Studio RSVP tile
 *      was the only other place they lived, and it is gone. The words the reply page says (its eyebrow, question, hint,
 *      Yes / No) stay the Reply page's — typed on its lines in the Invitation stage, where guests read them.
 *   6. Finalize guest list ✓ Finalize now → one sheet, one way — every list
 *                          (owner 2026-10-07: *"finalize should be inside the
 *                          Setup. not on its current location"* — it left the
 *                          header above List · Map · Setup)
 *
 * 🔒 Since 11 Dec 2026 the rows stand in groups under the lock card, not in this order — see the return below.
 *
 * 🚫 No message field (owner: *"your message should be on the event hub
 * maker"*), no Nudge, no per-row Invite.
 *
 * 💾 One setting, two doors: How guests get in and the asks are `events.
 * rsvp_ask_config`, saved through the SAME draft door the Maker uses
 * (`hubDraftAction` intent=save, the WHOLE object each time) — so Setup and the
 * Maker can never hold two values. Like every Maker change, guests meet it
 * after Apply; the row says so while it waits. Reply by saves live (its one
 * writer, `updatePaxSettings`). Zero new server actions.
 */
export function GuestSetupRows({
  eventId,
  config,
  drafted,
  reply,
  oneLink,
  headcount,
  requests = null,
}: {
  eventId: string;
  /** Drafted-over-live `rsvp_ask_config` (sparse — an absent ask is ON). */
  config: RsvpAskConfig;
  /** The draft holds a different config from what guests see. */
  drafted: boolean;
  /** The reply-by date's own value + pricing view; null = could not be read. */
  reply: { own: string | null; pricingMode: 'realtime' | 'final_only'; fallback: string | null } | null;
  oneLink: OneLink;
  headcount: HeadcountView;
  /** Requests to join waiting (null = not counted — the row still opens the list). */
  requests?: number | null;
}) {
  /* The shipped actions — the dev lab hands in stand-ins (`guest-actions-context.tsx`). Held under their own names. */
  const { hubDraftAction, updatePaxSettings } = useGuestActions();
  const [local, setLocal] = useState<RsvpAskConfig>(config);
  const latest = useRef<RsvpAskConfig>(config);
  const saved = useRef<RsvpAskConfig>(config);
  const newest = useRef(0);
  const [waiting, setWaiting] = useState(drafted);
  const [error, setError] = useState<string | null>(null);

  /* Re-seed when the server's value changes (another tab, Apply in the Maker). */
  const configKey = JSON.stringify(config);
  useEffect(() => {
    const next = JSON.parse(configKey) as RsvpAskConfig;
    saved.current = next;
    latest.current = next;
    setLocal(next);
    setWaiting(drafted);
  }, [configKey, drafted]);

  const save = (patch: RsvpAskConfig, what: string): Promise<KeepAnswer> => {
    const next: RsvpAskConfig = { ...latest.current, ...patch };
    latest.current = next;
    setLocal(next); // on screen at the tap
    setError(null);
    const tap = ++newest.current;
    return (async (): Promise<KeepAnswer> => {
      let refused: string | null = null;
      try {
        const fd = new FormData();
        fd.set('intent', 'save');
        fd.set('patch', JSON.stringify({ events: { rsvp_ask_config: next } }));
        const r = await hubDraftAction(eventId, fd);
        if (r.ok) {
          saved.current = next;
          setWaiting(true);
        } else refused = plainRefusal(r.error, 'Please try again.');
      } catch {
        refused = 'Please try again.';
      }
      if (refused !== null && tap === newest.current) {
        latest.current = saved.current;
        setLocal(saved.current);
        /* The action's own words only if they are a plain sentence — never the database's (`plain-refusal.ts`). */
        setError(`${what} did not save, so it is back as it was. ${refused}`);
      }
      /* The row hears it too — but says nothing of its own: the sheet's one line above already did. */
      return refused === null ? { ok: true } : { ok: false, error: null };
    })();
  };
  /** ❓ How guests answer — the one writer of `oneAtATime` here; picking the stored answer writes nothing. */
  const oneAtATime = readOneAtATime(local);
  const pickAnswer = (value: string) => {
    const next = value === 'one';
    if (next !== oneAtATime) void save({ oneAtATime: next }, `“${HOW_GUESTS_ANSWER_LABEL}”`);
  };

  const getIn = readGuestsGetIn(local);
  const personal = guestsGetInPersonal(getIn);
  const replies = guestsGetInReplies(getIn);

  return (
    <div className="pb-6" data-guest-setup="" data-get-in={getIn}>
      {/* ONE list of the app's Form rows (`FormRows`): one field is open at a time. The three shared parts are handed the
          SAME frames the Maker hands them (`setup-frames.tsx`) — one part, one look, in both doors.
          🔒 THE ORDER (owner 11 Dec 2026, Guests settings redesign): the lock card, the screen's ONE main button → Guest
          list → Reply window → RSVP questions (F, 12 Dec: Plan the day left ⚙ for Show as). Two columns where the sheet has the
          room, one on a phone. */}
      <FormRows data="guest-setup">
        <div className="grid items-start gap-4 pt-4 lg:grid-cols-2">
          <div className={COLUMN}>
            <LockCard eventId={eventId} view={headcount} facts={replies ? replyFacts(local, reply) : []} />
            {replies ? (
              <Cluster name={GUESTS_SETTINGS_CLUSTERS[1]} className={`order-3 ${SMALL_PHONE_PILLS}`}>
                {reply ? (
                  <ReplyBy
                    layout="frame"
                    frame={replyByFrame}
                    eventId={eventId}
                    own={reply.own}
                    pricingMode={reply.pricingMode}
                    fallback={reply.fallback}
                    action={updatePaxSettings}
                  />
                ) : (
                  <FormRow data="reply-by" name="Reply by" attrs={{ 'data-setup-row': 'reply-by' }} problem="We couldn’t read it just now." />
                )}
                {/* 📬 When replies open and close — under the date they can close on, the same one object, drafted. */}
                <RepliesWindowRows config={local} setupRow="replies-window" onSave={(patch, what) => save(patch, what)} />
              </Cluster>
            ) : null}
          </div>
          <div className={COLUMN}>
            <Cluster name={GUESTS_SETTINGS_CLUSTERS[0]} className="order-2">
              {/* 📥 Someone is waiting → first in the card; nobody → under How guests get in. */}
              {requests ? <RequestsRow eventId={eventId} waiting={requests} /> : null}
              <div className={STACKED}>
                <GuestsGetIn frame={getInFrame} value={getIn} onPick={(v) => void save(guestsGetInPatch(v), `“${GUESTS_GET_IN_LABEL}”`)} />
              </div>
              {waiting ? (
                <p className="-mt-1 pb-2.5 pl-0.5 text-sn-sm text-ink/55" data-setup-waiting="">
                  Saved — guests see it after you Apply in the Event Hub Maker.
                </p>
              ) : null}
              {error ? (
                <p role="alert" className="-mt-1 pb-2.5 pl-0.5 text-sn-sm font-semibold text-danger-700">
                  {error}
                </p>
              ) : null}
              {getIn === 'one_qr' ? <OneLinkRow link={oneLink} /> : null}
              {requests ? null : <RequestsRow eventId={eventId} waiting={requests} />}
              <DownloadExcelRow />
            </Cluster>
            {replies ? (
              <Cluster name={GUESTS_SETTINGS_CLUSTERS[2]} className="order-4">
                {/* Short answers: each pill is as wide as its words, so the two names stay on one line. */}
                <FormRows width="auto" data="guest-setup-questions">
                  <RsvpAsks frame={asksFrame} config={local} onToggle={(field, v) => void save({ [field]: v }, 'That question')} />
                  {/* ❓ Any set of choices is ONE dropdown (owner 2026-09-28, "again") — the same PickMenu-in-a-Form-row as
                      How guests get in; what each choice means is behind the ⓘ and on its option. */}
                  <ChosenRow
                    data="how-guests-answer"
                    name={HOW_GUESTS_ANSWER_LABEL}
                    about={{ words: HOW_GUESTS_ANSWER_ABOUT }}
                    value={oneAtATime ? 'one' : 'all'}
                    options={HOW_GUESTS_ANSWER_OPTIONS}
                    onPick={pickAnswer}
                    dataAttr="data-setup-answer"
                    attrs={{ 'data-setup-row': 'answer' }}
                  />
                </FormRows>
              </Cluster>
            ) : null}
            {/* 👣 The March left ⚙ (F, owner 12 Dec 2026, "Approve F"): it is "Show as: March" in Show & sort; ⚙ holds
                settings only. */}
          </div>
        </div>
      </FormRows>
    </div>
  );
}

/** A column on a desk; on a phone both columns dissolve and each card's `order` makes the one stack. */
const COLUMN = 'contents lg:grid lg:min-w-0 lg:gap-4';

/** Under 375 px the Reply window's pills give the names room (the ⓘ sat on "Reply by" at 320). */
const SMALL_PHONE_PILLS = 'max-[374px]:[&_[data-form-row]>div:first-child>:last-child]:!w-[168px]';

/** How guests get in: its answers are long ("Open · Anyone with the link"), so its pill sits under the name, full width.
 *  The row itself stays the shared frame's — this only turns its one line into two. */
const STACKED =
  'border-t border-ink/10 first:border-t-0 [&_[data-setup-row]>div:first-child]:flex-col [&_[data-setup-row]>div:first-child]:items-stretch [&_[data-setup-row]>div:first-child]:gap-0 [&_[data-setup-row]>div:first-child]:pb-3 [&_[data-form-row-name]]:flex-none [&_[data-form-row-name]~*]:w-full';

/** One group: its small label, then its rows in one house frame. Nothing is drawn for a group with no rows. */
function Cluster({ name, className, children }: { name: string; className: string; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${className}`}>
      <p data-settings-cluster={name} className="pb-2 pl-1 font-mono text-sn-xs uppercase tracking-[0.14em] text-ink/55">
        {name}
      </p>
      <div className="sn-frame sn-frame-flush !overflow-visible !px-3 sm:!px-4">{children}</div>
    </div>
  );
}

type ReplyView = { own: string | null; fallback: string | null } | null;

/** The lock card's facts: what the Reply window rows say, read from the same values. An unread date is never a blank. */
function replyFacts(config: RsvpAskConfig, reply: ReplyView): Array<[string, string]> {
  const day = (iso: string | null | undefined) => (iso ? formatReplyDay(iso) : 'Not set');
  const opens = config.repliesOpen ?? 'with_invitation';
  const closes = config.repliesClose ?? 'on_the_day';
  return [
    ['Reply by', reply === null ? 'Couldn’t read' : day(reply.own ?? reply.fallback)],
    opens === 'now' || opens === 'closed'
      ? ['Replies', REPLIES_OPEN_LABEL[opens]]
      : [REPLIES_CLOSE_NAME, closes === 'on_date' ? day(config.repliesCloseOn) : REPLIES_CLOSE_LABEL[closes]],
  ];
}

/**
 * 📤 DOWNLOAD AS EXCEL — moved here from the List's ≡ (owner 3 Nov: the filter only filters). The Guests screen's shipped
 * save (`GuestsExcelContext`); not drawn where it is not provided.
 */
function DownloadExcelRow() {
  const excel = useGuestsExcelSave();
  if (!excel) return null;
  return (
    <FormRow data="excel" name="Download as Excel" line="Every guest, in one spreadsheet" attrs={{ 'data-setup-row': 'excel' }}>
      <ActionButton tone="neutral" icon={Share} label={excel.label} onClick={excel.save} data-testid="setup-excel" />
    </FormRow>
  );
}

/**
 * 📥 REQUESTS TO JOIN — people who asked through the link. On the Guests screen the press opens them IN PLACE
 * (`useOpenRequests`: the sheet closes, Asking to join opens on the List); elsewhere, or with no script, the row is
 * still the link to their list (`/guests/claims`).
 */
function RequestsRow({ eventId, waiting }: { eventId: string; waiting: number | null }) {
  const { setupDoorHref } = useGuestActions();
  const openRequests = useOpenRequests();
  return (
    <FormRow data="requests" name={REQUESTS_TITLE} line={REQUESTS_LINE} mark={waiting ? <span data-requests-dot="" className="block h-2 w-2 rounded-full bg-sn-accent" /> : null} attrs={{ 'data-setup-row': 'requests' }}>
      <ActionButton
        tone="neutral"
        icon={ChevronRight}
        label={waiting === null ? 'Open' : waiting === 0 ? 'None waiting' : `${waiting} waiting`}
        href={setupDoorHref(eventId, 'requests')}
        onClick={
          openRequests
            ? (e: MouseEvent<HTMLAnchorElement>) => {
                e.preventDefault();
                openRequests();
              }
            : undefined
        }
        data-testid="setup-requests"
      />
    </FormRow>
  );
}

/** 🔗 YOUR ONE LINK — Open · Anyone with the link only (G27): link · Copy · Share + the one QR. */
function OneLinkRow({ link }: { link: OneLink }) {
  const acts = useRef<HTMLSpanElement>(null);
  useFitRow(acts);
  const [copied, setCopied] = useState(false);
  if (!link.url) {
    return <FormRow data="one-link" name={ONE_LINK_TITLE} attrs={{ 'data-setup-row': 'one-link' }} line={link.notice} />;
  }
  const url = link.url;
  const shown = url.replace(/^https?:\/\//, '');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  const share = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ url });
        return;
      } catch {
        return; // the couple closed the share sheet
      }
    }
    await copy();
  };
  return (
    <FormRow
      data="one-link"
      name={ONE_LINK_TITLE}
      about={{ words: ONE_LINK_ABOUT }}
      attrs={{ 'data-setup-row': 'one-link' }}
      line={<span className="break-all">{shown}</span>}
      below={
        link.qrSvg ? (
          <div className="pb-3" data-setup-one-qr="">
            <div
              className="qr-slot mx-auto h-[168px] w-[168px] rounded-xl bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
              dangerouslySetInnerHTML={{ __html: link.qrSvg }}
            />
          </div>
        ) : null
      }
    >
      <span ref={acts} className={ACTS}>
        <ActionButton tone="neutral" icon={copied ? Check : Copy} label={copied ? 'Copied' : 'Copy'} onClick={copy} />
        <ActionButton tone="neutral" icon={Share} label="Share" onClick={share} />
      </span>
    </FormRow>
  );
}

/**
 * 🔒 THE LOCK CARD — the top of Guests ⚙ and its ONE main button (owner 11 Dec 2026: *"The Primary button here is the lock
 * Guestlist"*). Locking closes replies; the hosts can unlock (owner 2026-10-07: *"finalize means the guestlist is finalized
 * and guests cannot answer anymore. but the host of the event … always have the power to unfinalize it"*). Open → Lock guest
 * list → ONE confirm. Locked → the locked count and Unlock guest list. A refused press is said in the card.
 * The tag says whether the LIST is open, never "replies open": that is `replyWindow`'s answer (lib/reply-window.ts).
 */
/** 📵 What a press says when its request never answered. */
const UNHEARD = 'We couldn’t reach Setnayan — nothing changed. Check your connection and try again.';

function LockCard({ eventId, view, facts }: { eventId: string; view: HeadcountView; facts: Array<[string, string]> }) {
  const { setGuestListFinalized } = useGuestActions();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const heads = view.heads ?? view.attending ?? 0;
  const finalize = () =>
    start(async () => {
      setError(null);
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await setGuestListFinalized(eventId, true).catch(() => ({ ok: false as const, error: UNHEARD }));
      if (!res.ok) {
        setError(plainRefusal(res.error, 'Couldn’t lock the list. Try again.'));
        return;
      }
      setOpen(false);
    });
  /* ↻ The hosts' way back (owner 2026-10-07). This panel renders for the couple only
     (`invite-panel.tsx`), and `reopenGuestList` refuses anyone else on the server. */
  const reopen = () =>
    start(async () => {
      setError(null);
      // 📵 an unanswered request is a refusal said here, never the app's error screen (`a-failed-press-never-takes-the-hosts-screen.test.ts`)
      const res = await setGuestListFinalized(eventId, false).catch(() => ({ ok: false as const, error: UNHEARD }));
      if (!res.ok) {
        setError(plainRefusal(res.error, 'Couldn’t unlock the list. Try again.'));
        return;
      }
      // ⚡ Finalize and Reopen revalidate the guest list (`setGuestListFinalized`): the answer carries the redraw.
    });

  const count = view.locked ? view.heads : view.attending;
  const whyThisMany = plannedCountLine(view);
  return (
    <>
      <div
        data-form-row="finalize"
        data-setup-row="finalize"
        data-guest-list-finalize={view.locked ? 'finalized' : 'open'}
        className="sn-frame order-1 flex min-w-0 flex-col gap-4"
      >
        <div>
          <p className={`text-sn-sm font-bold ${view.locked ? 'text-ink/70' : 'text-success-700'}`}>{view.locked ? FINALIZE_LOCKED_TITLE : LIST_OPEN}</p>
          {count === null ? null : (
            <p className="mt-2 flex items-baseline gap-2">
              <b className="text-sn-title text-ink tabular-nums">{formatCount(count)}</b>
              <span className="text-sn-lg font-medium text-ink/70">{view.locked ? 'heads' : 'attending'}</span>
            </p>
          )}
          <p className="mt-2 text-sn-base text-ink/70">
            {view.locked ? headcountLockedLine(view.heads) : count === null ? 'We couldn’t count who is coming just now.' : headcountOpenLine()}
          </p>
          {view.locked && whyThisMany ? <p className="mt-1 text-sn-sm text-ink/60">{whyThisMany}</p> : null}
        </div>
        {!view.locked && facts.length > 0 ? (
          <dl className="grid grid-cols-2 gap-3 border-t border-ink/10 pt-3" data-lock-facts="">
            {facts.map(([name, value]) => (
              <div key={name} className="min-w-0">
                <dt className="text-sn-sm text-ink/60">{name}</dt>
                <dd className="text-sn-base font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {error && !open ? (
          <p role="alert" className="text-sn-sm font-semibold text-danger-700">
            {error}
          </p>
        ) : null}
        {/* ONE button, kept mounted through the change, so its lock shuts and opens where it stands (`LockMoveIcon`). */}
        <ActionButton
          tone={view.locked ? 'neutral' : 'brand'}
          main={!view.locked}
          className="w-full"
          icon={<LockMoveIcon shut={view.locked && !pending} />}
          label={!view.locked ? FINALIZE_NOW_LABEL : pending ? 'Unlocking…' : REOPEN_LABEL}
          disabled={view.locked && pending}
          aria-haspopup={view.locked ? undefined : 'dialog'}
          onClick={view.locked ? reopen : () => setOpen(true)}
          data-testid={view.locked ? 'setup-reopen' : 'setup-finalize-now'}
        />
      </div>
      {/* A confirm box (the approved gallery § 12): `GuestPopup kind="confirm"` draws it centred on <body> — above the bottom bar,
          dark and blurred behind, a tap on the dark closes it as "Not now", nothing behind works or scrolls. (It was the shared
          `Sheet` in a hand portal.) A press in flight cannot be closed away. */}
      {open ? (
        <GuestPopup kind="confirm" onClose={() => (pending ? undefined : setOpen(false))} labelledById="setup-finalize-title">
          <div className="flex flex-col gap-2" data-finalize-sheet="">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/55">{FINALIZE_SHEET.eyebrow}</p>
            <p id="setup-finalize-title" className="font-serif text-xl text-ink">
              {FINALIZE_SHEET.title(heads)}
            </p>
            {whyThisMany ? <p className="text-sn-base text-ink">{whyThisMany}</p> : null}
            {whyThisMany && view.movesNoPrice ? <p className="text-sn-base text-ink">{LOCK_MOVES_NO_PRICE}</p> : null}
            <p className="text-[14px] text-ink/75">{FINALIZE_SHEET.body()}</p>
            {error ? (
              <p role="alert" className="text-[13px] font-semibold text-danger-700">
                {error}
              </p>
            ) : null}
            {/* The confirm box's two buttons, side by side, the safe answer first (`GuestConfirmActions`). */}
            <div className="mt-2">
              <GuestConfirmActions
                keep={<ActionButton tone="neutral" icon={X} label={FINALIZE_SHEET.cancel} disabled={pending} onClick={() => setOpen(false)} />}
                go={
                  <ActionButton
                    tone="brand"
                    main
                    icon={<LockMoveIcon shut={pending} />}
                    label={pending ? 'Locking…' : FINALIZE_SHEET.confirm}
                    disabled={pending}
                    onClick={finalize}
                    data-testid="setup-finalize-go"
                  />
                }
              />
            </div>
          </div>
        </GuestPopup>
      ) : null}
    </>
  );
}
