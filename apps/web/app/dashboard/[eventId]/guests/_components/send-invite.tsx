'use client';

import { InfoTip } from '@/app/_components/info-tip';
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { Check, Copy, Share, Send, Undo2 } from 'lucide-react';
import { SaveFileLink } from '@/app/_components/save-file-link';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import {
  INVITE_APP_NAMES,
  inviteAppHint,
  inviteAppPlan,
  inviteAppSaid,
  inviteDevice,
  runInviteAppPlan,
  type InviteApp,
} from '@/lib/invite-app-links';
import {
  buildGuestInviteMessage,
  defaultInviteTemplate,
  INVITE_PLACEHOLDERS,
  INVITE_TEMPLATE_MAX,
  inviteSendPath,
  type InviteEventFacts,
} from '@/lib/guest-invite-message';
import { setGuestInvitationSent } from '../../invitation/actions';
import { saveInviteMessage } from '../send/actions';
import { hearAction } from './hear-action';
import { SentOrNotYet } from './sent-or-not-yet';
import { useAskOnReturn } from '@/lib/ask-on-return';
import { SHEET_LABEL } from '@/app/_components/sheet-groups';

/**
 * SEND INVITE · COPY MESSAGE — one guest, their own link, from the couple's
 * own phone (owner 2026-09-29: *"maybe we can create a copy text"* → *"Here is
 * the link: / Here is your QR Code for the event … Save it"* → *"something we
 * can copy and send to them via third party apps like messenger"*).
 *
 * ── WHAT EACH BUTTON DOES, AND WHY IT IS THIS ─────────────────────────────
 *   · SEND INVITE — the phone's share sheet (Messenger · Viber · Messages):
 *       ⓵ the message AND the guest's DIGITAL TICKET (the pass-card PNG, in the
 *         couple's chosen ticket style), where the sheet takes a file
 *         (`navigator.canShare({ files })`);
 *       ⓶ the message alone where it does not — the link's page shows their ticket;
 *       ⓷ no share sheet at all (most desktops): the message is COPIED, and
 *         Download ticket + Mark as sent are offered beside it.
 *     🎫 THE TICKET, NOT THE QR (owner 2026-09-30: *"so what will show is not QR
 *     Code. it will be the Digital Ticket"* · *"we do not copy the QR Code, we
 *     copy the Digital Ticket"*). The QR is on the ticket.
 *     A share the phone completed stamps Sent ✓ (`invitation_sent_at`, through
 *     the ONE writer in `invitation/actions.ts`). Closing the sheet is not a
 *     failure and stamps nothing.
 *   · SEND IN AN APP ▾ — ONE dropdown: WhatsApp · Viber · Messenger (owner
 *     2026-10-26: *"Viber/Whatsapp invite buttons"*). What each does on a phone
 *     and a computer is `inviteAppPlan` (lib/invite-app-links.ts). 🔑 OPENING AN
 *     APP IS NOT A SEND, so a pick never stamps; it says what happened and offers
 *     "Mark as sent", exactly as a copy does. "More apps…" is Send itself (the
 *     phone's own share sheet), so it is not listed twice.
 *   · COPY MESSAGE — the full filled-in text, "Copied ✓", for couples who
 *     paste into Messenger/Viber themselves. 🔑 A COPY IS NOT A SEND, so it
 *     never stamps by itself; it OFFERS "Mark as sent".
 *
 * 🪤 THE TICKET FILE IS FETCHED BEFORE THE TAP. iOS Safari refuses a share that
 * is not inside the tap's user activation, and an `await fetch()` between the
 * tap and `navigator.share` can spend it. So the PNG (the same route the
 * guest's "Save my ticket" and the card's "Download ticket (PNG)" use,
 * `PASS_CARD_ROUTE?guest=<id>`) is fetched ahead, and the tap shares what is
 * already in hand. If it is not ready — or the guest has no ticket (they
 * replied they can't come) — the text-only share still works, and its wording
 * says the ticket is on the page the link opens.
 *
 * ⛔ WE SEND NOTHING. No SMS (V1), no email, no delivery on the couple's
 * behalf — every message leaves from the couple's own phone.
 */

export type SendInviteGuest = {
  guestId: string;
  /**
   * The message's `{name}` — the guest's name exactly as the couple entered it
   * (`guestFullName`: their Display name, else the five parts composed; owner
   * 2026-09-30 *"the name as given. to them"*). REQUIRED so no caller can build
   * a message that shortens it to a first name by leaving it out.
   */
  formalName: string | null;
  firstName: string | null;
  fullName: string;
  /** The guest's OWN invitation link, or null when they have no QR token yet. */
  inviteUrl: string | null;
  sentAt: string | null;
  /**
   * Whether a Digital ticket exists for them (`guestHasTicket`). False → the
   * ticket is never asked for: the route would answer 404 for a guest who
   * cannot come, and that "failure" was landing in the Problems log.
   */
  hasTicket?: boolean;
  /** Their ticket's version (`TicketVersion`) — the Share then fetches the SAME cached address the card shows. */
  ticketVersion?: TicketVersion;
};

type ShareNav = Navigator & {
  canShare?: (data: { files?: File[]; text?: string }) => boolean;
};

/**
 * The route one guest's Digital ticket is drawn at — the couple's chosen style.
 * `PASS_CARD_ROUTE` in `lib/pass-card.ts`, spelled here rather than imported:
 * this file is in the Maker's and the shared first load, and importing that
 * module for one string pulled it into a new shared chunk (measured — the
 * shared-bundle ceiling sits at 0.0KB headroom). A guard holds the two equal.
 */
export const TICKET_ROUTE = '/api/guest/pass-card';

export function ticketUrl(guestId: string, version?: string | null): string {
  const base = `${TICKET_ROUTE}?guest=${encodeURIComponent(guestId)}`;
  // 🎟 With its version the address is cached for a year (`passCardTicketVersion`): asked for once per
  // version, then drawn from the phone's own cache — no request on any later open.
  return version ? `${base}&v=${encodeURIComponent(version)}` : base;
}

/**
 * A ticket's version as a surface hands it in: absent (the old, revalidating address), known, or still on
 * its way from the server (a promise streamed with the guest card, so the card never waits for it).
 */
export type TicketVersion = string | null | Promise<string | null> | undefined;

/** `{ ready: false }` while a streamed version is still coming; then the version to put in the address. */
export function useTicketVersion(version: TicketVersion): { ready: boolean; v: string | null } {
  const pending = Boolean(version) && typeof (version as Promise<unknown>).then === 'function';
  const [got, setGot] = useState<{ from: TicketVersion; v: string | null } | null>(null);
  useEffect(() => {
    if (!pending) return;
    let alive = true;
    (version as Promise<string | null>).then(
      (v) => alive && setGot({ from: version, v: typeof v === 'string' ? v : null }),
      () => alive && setGot({ from: version, v: null }),
    );
    return () => {
      alive = false;
    };
  }, [pending, version]);
  if (!pending) return { ready: true, v: typeof version === 'string' ? version : null };
  return got && got.from === version ? { ready: true, v: got.v } : { ready: false, v: null };
}

/** The ticket's file name — "Maria-Santos-ticket.png"; the route's own header wins when it sends one. */
export function ticketFileName(name: string): string {
  const who = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '');
  return `${who || 'Guest'}-ticket.png`;
}

/**
 * The guest's Digital ticket as a File, fetched ahead of the tap (see the 🪤
 * above). `undefined` while it is still on its way — so a Share can wait for
 * it instead of sending the message without the ticket — and `null` when there
 * is none (no ticket, a device that cannot share files, or not asked yet).
 */
export function useTicketFile(
  guestId: string,
  name: string,
  enabled: boolean,
  version?: TicketVersion,
): File | null | undefined {
  const [file, setFile] = useState<File | null | undefined>(null);
  const tv = useTicketVersion(version);
  useEffect(() => {
    setFile(null);
    if (!enabled || !tv.ready) return;
    const nav = typeof navigator !== 'undefined' ? (navigator as ShareNav) : null;
    // Only a device that can share files needs the bytes.
    if (!nav || typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return;
    setFile(undefined);
    let alive = true;
    fetch(ticketUrl(guestId, tv.v), { credentials: 'same-origin' })
      .then(async (r) => {
        if (!r.ok) return null;
        // The route names the file the way "Save my ticket" does — use that.
        const said = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1];
        return { blob: await r.blob(), fileName: said || name };
      })
      .then((got) => {
        if (!alive) return;
        setFile(got ? new File([got.blob], got.fileName, { type: got.blob.type || 'image/png' }) : null);
      })
      .catch(() => {
        /* No ticket → the text-only share, which still carries the link. */
        if (alive) setFile(null);
      });
    return () => {
      alive = false;
    };
  }, [guestId, name, enabled, tv.ready, tv.v]);
  return file;
}

/**
 * THE ONE SHARE — the phone's sheet with the message and, where the sheet takes
 * a file, the guest's Digital ticket. Shared by `SendInviteActions` (the guest card and the
 * one-by-one run) and `GuestInviteCell` (the Guest list's Invite column), so a
 * row and a card can never send two different things.
 *
 *   'shared' — an app took it: the couple's send, stamp Sent ✓.
 *   'closed' — they closed the sheet: not a failure, nothing was sent.
 *   'copy'   — no sheet, or it refused (a webview without file sharing, a
 *              spent activation): fall back to copying, which always works.
 */
export async function shareInvite(
  file: File | null,
  message: (ticketAttached: boolean) => string,
): Promise<'shared' | 'closed' | 'copy'> {
  const nav = typeof navigator !== 'undefined' ? (navigator as ShareNav) : null;
  const path = inviteSendPath({
    share: typeof nav?.share === 'function',
    filesOk: Boolean(file && nav?.canShare?.({ files: [file] })),
  });
  if (!nav || path === 'copy') return 'copy';
  try {
    await nav.share(
      path === 'files' && file ? { files: [file], text: message(true) } : { text: message(false) },
    );
    return 'shared';
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') return 'closed';
    return 'copy';
  }
}

type Said =
  | { kind: 'copied' } // Copy message — offers Mark as sent
  | { kind: 'copied-desktop' } // Send invite with no share sheet — copy + Download ticket + Mark as sent
  | { kind: 'manual'; text: string } // clipboard blocked — the text, selectable
  | { kind: 'app'; text: string } // an app was opened (or its message copied) — offers Mark as sent
  | { kind: 'error'; text: string };

export function SendInviteActions({
  eventId,
  guest,
  facts,
  template,
  onSentChange,
  size = 'card',
  extra,
}: {
  eventId: string;
  guest: SendInviteGuest;
  facts: InviteEventFacts;
  template: string | null;
  onSentChange?: (sentAt: string | null) => void;
  /** 'run' draws the full-width phone buttons of the one-by-one run. */
  size?: 'card' | 'run';
  /** Drawn beside Copy message (the run's Skip). */
  extra?: React.ReactNode;
}) {
  const [sentAt, setSentAt] = useState<string | null>(guest.sentAt);
  const [said, setSaid] = useState<Said | null>(null);
  const [pending, startTransition] = useTransition();
  const manualRef = useRef<HTMLTextAreaElement>(null);
  const first = guest.firstName?.trim() || guest.fullName.split(/\s+/)[0] || 'them';
  const file = useTicketFile(guest.guestId, ticketFileName(guest.fullName), Boolean(guest.inviteUrl), guest.ticketVersion);
  // 📨 Copy and "Send in an app" LEAVE Setnayan — on the way back, ask "Sent / Not yet" (owner 2026-10-27).
  const back = useAskOnReturn();

  useEffect(() => {
    setSentAt(guest.sentAt);
    setSaid(null);
  }, [guest.guestId, guest.sentAt]);

  useEffect(() => {
    if (said?.kind === 'manual') manualRef.current?.select();
  }, [said]);

  if (!guest.inviteUrl) {
    return (
      <p role="status" className="text-[13px] text-ink/70">
        <InfoTip label={`${first} has no personal link yet, so there is nothing to send.`} labelAs="span" labelClassName="text-ink/70" align="start">
          Re-issue their QR on the Invitation page to give them one.
        </InfoTip>
      </p>
    );
  }

  const message = (ticketAttached: boolean) =>
    buildGuestInviteMessage({
      ...facts,
      formalName: guest.formalName,
      firstName: guest.firstName,
      guestName: guest.fullName,
      inviteUrl: guest.inviteUrl ?? '',
      template,
      ticketAttached,
    }) ?? '';

  function mark(sent: boolean) {
    startTransition(async () => {
      // 🔌 `hearAction`: a failed request answers like a refusal — the page stays and the line below is said.
      const res = await hearAction(() => setGuestInvitationSent(eventId, guest.guestId, sent));
      if (res.ok) {
        setSentAt(res.sentAt);
        setSaid(null);
        onSentChange?.(res.sentAt);
      } else {
        setSaid({
          kind: 'error',
          text: res.error ? res.error : sent
            ? 'We couldn’t save that it was sent. Try “Mark as sent” again.'
            : 'We couldn’t undo that just now. Try again.',
        });
      }
    });
  }

  async function copyText(kind: 'copied' | 'copied-desktop') {
    const text = message(false);
    // They will paste it somewhere else — ask when they come back. Armed AT the press, before any await.
    if (!sentAt) back.arm();
    try {
      await navigator.clipboard.writeText(text);
      setSaid({ kind });
    } catch {
      // Clipboard blocked (some in-app browsers) — hand them the text, selected.
      setSaid({ kind: 'manual', text });
    }
  }

  async function send() {
    const out = await shareInvite(file ?? null, message);
    // The phone handed it to an app — that is the couple's send.
    if (out === 'shared') return mark(true);
    // They closed the sheet — not a failure, and nothing was sent.
    if (out === 'closed') return;
    await copyText('copied-desktop');
  }

  // WhatsApp · Viber · Messenger — opens or copies, SAYS which, and never stamps (see the docblock).
  async function viaApp(key: string) {
    const app = key as InviteApp;
    const device = inviteDevice();
    const text = message(false);
    const plan = inviteAppPlan(app, text, device);
    if (plan.kind === 'share') return send();
    // Armed AT the press: opening an app can hide this page before the promise below settles.
    if (!sentAt) back.arm();
    const out = await runInviteAppPlan(plan, text, device.touch);
    setSaid(out === 'manual' ? { kind: 'manual', text } : { kind: 'app', text: inviteAppSaid(app, plan, first) });
  }
  const appDevice = inviteDevice();
  const appMenu = (
    <span className="contents" data-send-invite-apps="">
      <PickMenu
        label={`Send to ${first} in an app`}
        buttonText="Send in an app"
        value={null}
        options={(['whatsapp', 'viber', 'messenger'] as const).map((app) => ({
          key: app,
          label: INVITE_APP_NAMES[app],
          hint: inviteAppHint(app, appDevice),
        }))}
        onPick={viaApp}
        className={`border border-ink/15 ${size === 'run' ? 'min-h-12 w-full justify-center text-sm' : 'min-h-11'}`}
      />
    </span>
  );

  const big = size === 'run';
  /* THE BUTTON RULE (`components/action-button.tsx`): the forward step is the filled brand button; Copy is its
     neighbour (neutral); Undo is the quiet one. The run's full-width phone buttons are the same buttons, stretched. */
  const wide = big ? 'w-full' : undefined;

  return (
    <div data-send-invite="" className="space-y-2">
      <div className={big ? 'flex flex-col gap-2' : 'flex flex-wrap items-center gap-2'}>
        <span className="contents" data-send-invite-share="">
          <ActionButton
            tone="brand"
            main
            icon={Send}
            label={big ? `Send to ${first}` : sentAt ? 'Send again' : 'Send invite'}
            onClick={send}
            disabled={pending}
            className={wide}
          />
        </span>
        {appMenu}
        <div className={big ? 'flex gap-2' : 'contents'}>
          <span className="contents" data-send-invite-copy="">
            <ActionButton
              tone="neutral"
              icon={said?.kind === 'copied' ? Check : Copy}
              label={said?.kind === 'copied' ? 'Copied ✓' : 'Copy message'}
              onClick={() => copyText('copied')}
              disabled={pending}
              className={big ? 'flex-1' : undefined}
            />
          </span>
          {extra}
        </div>
      </div>

      {/* What just happened, in one line — and the one next thing. */}
      <div aria-live="polite" className="space-y-2">
        {sentAt ? (
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink" data-send-invite-sent="">
            <Check aria-hidden className="h-4 w-4 text-success-600" strokeWidth={2.25} />
            <span className="font-medium">Sent ✓</span>
            <span className="text-ink/70">
              {/* A fixed zone: the server (UTC) and the phone must draw the same day, or the card fails to hydrate. */}
              {new Date(sentAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' })}
            </span>
            <ActionButton tone="neutral" quiet icon={Undo2} label="Undo" onClick={() => mark(false)} disabled={pending} />
          </p>
        ) : null}

        {said?.kind === 'copied' || said?.kind === 'copied-desktop' ? (
          <div className="space-y-1.5 text-[13px] text-ink/75">
            <p>
              {said.kind === 'copied-desktop'
                ? `Message copied — paste it to ${first} in Messenger or Viber, and add their ticket.`
                : `Copied — paste it to ${first} in Messenger or Viber.`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {said.kind === 'copied-desktop' ? (
                <SaveFileLink
                  href={ticketUrl(guest.guestId)}
                  filename={ticketFileName(guest.fullName)}
                  className={`${actionButtonClass('neutral')} min-h-11`}
                >
                  {(state) => (
                    <>
                      <Share aria-hidden strokeWidth={1.9} />
                      <span className="lbl">{state === 'saving' ? 'Saving…' : 'Download ticket'}</span>
                    </>
                  )}
                </SaveFileLink>
              ) : null}
              {sentAt ? null : (
                <span className="contents" data-send-invite-mark="">
                  <ActionButton
                    tone="brand"
                    main
                    icon={Check}
                    label={pending ? 'Saving…' : 'Mark as sent'}
                    onClick={() => mark(true)}
                    disabled={pending}
                  />
                </span>
              )}
            </div>
          </div>
        ) : null}

        {said?.kind === 'manual' ? (
          <div className="space-y-1.5">
            <p className="text-[13px] text-ink/75">
              Your phone blocked the copy — select the message below and copy it.
            </p>
            <textarea
              className="w-full rounded-xl border border-ink/15 bg-white dark:bg-raised p-3 text-sm leading-relaxed text-ink"
              ref={manualRef}
              readOnly
              value={said.text}
              rows={8}
            />
            {sentAt ? null : (
              <ActionButton tone="neutral" quiet icon={Check} label="Mark as sent" onClick={() => mark(true)} disabled={pending} />
            )}
          </div>
        ) : null}

        {said?.kind === 'app' ? (
          <div className="space-y-1.5 text-[13px] text-ink/75" data-send-invite-app-said="">
            <p>{said.text}</p>
            {sentAt ? null : (
              <ActionButton tone="brand" main icon={Check} label={pending ? 'Saving…' : 'Mark as sent'} onClick={() => mark(true)} disabled={pending} />
            )}
          </div>
        ) : null}

        {said?.kind === 'error' ? (
          <p role="alert" className="text-[13px] text-danger-700">
            {said.text}
          </p>
        ) : null}
      </div>

      <SentOrNotYet
        open={back.asking && !sentAt}
        name={first}
        onSent={() => {
          back.settle();
          mark(true);
        }}
        onNotYet={back.settle}
      />
    </div>
  );
}

/**
 * REWORD IT ONCE, FOR EVERYBODY — a plain box, and the message it makes for a
 * real guest right under it. Placeholders fill themselves; "Use our wording"
 * goes back (stored as null, so our improvements reach them).
 */
export function InviteMessageEditor({
  eventId,
  facts,
  template,
  sample,
  onSaved,
}: {
  eventId: string;
  facts: InviteEventFacts;
  template: string | null;
  /** A real guest to preview on. */
  sample: SendInviteGuest | null;
  onSaved: (template: string | null) => void;
}) {
  const ours = defaultInviteTemplate({ solemn: facts.solemn });
  const [text, setText] = useState(template ?? ours);
  const [state, setState] = useState<'idle' | 'saved' | 'error'>('idle');
  const [pending, startTransition] = useTransition();
  const boxId = useId();

  useEffect(() => {
    setText(template ?? ours);
  }, [template, ours]);

  const preview = buildGuestInviteMessage({
    ...facts,
    formalName: sample ? sample.formalName : 'Ms. Maria Santos',
    firstName: sample?.firstName ?? 'Maria',
    guestName: sample?.fullName ?? 'Maria',
    inviteUrl: sample?.inviteUrl ?? 'https://www.setnayan.com/…',
    template: text,
  });

  function save(next: string) {
    startTransition(async () => {
      // 🔌 `hearAction`: a failed request answers like a refusal — the message being written stays in the box.
      const res = await hearAction(() => saveInviteMessage(eventId, next));
      if (res.ok) {
        setState('saved');
        setText(res.template ?? ours);
        onSaved(res.template);
      } else {
        setState('error');
      }
    });
  }

  return (
    <div data-invite-message-editor="" className="space-y-3">
      <label htmlFor={boxId} className="block text-sm font-medium text-ink">
        Your message — for every guest
      </label>
      <textarea
        className="w-full rounded-xl border border-ink/15 bg-white dark:bg-raised p-3 text-[15px] leading-relaxed text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mulberry"
        id={boxId}
        value={text}
        maxLength={INVITE_TEMPLATE_MAX}
        onChange={(e) => {
          setText(e.target.value);
          setState('idle');
        }}
        rows={9}
      />
      <p className="text-xs leading-relaxed text-ink/70">
        These fill themselves for each guest:{' '}
        {INVITE_PLACEHOLDERS.map((p, i) => (
          <span key={p.token}>
            {i > 0 ? ' · ' : ''}
            <code className="rounded bg-ink/5 px-1 text-xs text-ink/80 tabular-nums">{p.token}</code> {p.says}
          </span>
        ))}
        . Their link is always included.
      </p>
      <div className="rounded-xl bg-ink/[0.04] p-3">
        <p className={SHEET_LABEL}>
          {sample ? `What ${sample.firstName?.trim() || sample.fullName} gets` : 'What a guest gets'}
        </p>
        <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-ink/85">{preview}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton tone="brand" main icon={Check} label={pending ? 'Saving…' : 'Save for every guest'} onClick={() => save(text)} disabled={pending} />
        <ActionButton
          tone="neutral"
          quiet
          icon={Undo2}
          label="Use our wording"
          onClick={() => save('')}
          disabled={pending || (template === null && text === ours)}
        />
        <span aria-live="polite" className="text-sm">
          {state === 'saved' ? <span className="text-success-700">Saved ✓</span> : null}
          {state === 'error' ? <span className="text-danger-700">We couldn’t save it — try again.</span> : null}
        </span>
      </div>
    </div>
  );
}

/*
 * The guest card's own Send invite · Copy message block (`GuestSendInvite`) is
 * gone (owner 2026-09-30, the Fable guest card): the card now draws the SAME
 * Invite · ⋯ pair as a Guest list row (`GuestInviteCell`, guest-invite-cell.tsx),
 * and the message's wording is changed once, on the one-by-one page.
 */
