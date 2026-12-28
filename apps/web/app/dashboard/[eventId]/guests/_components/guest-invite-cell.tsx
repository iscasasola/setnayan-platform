'use client';

import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { Check, Link2, MessageCircle, MessagesSquare, PhoneCall, Send, Share, Undo2 } from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import { useHeadPin } from '@/app/_components/inspector/use-head-pin';
import { ActionButton } from '@/components/action-button';
import { Handed } from './handed';
import { buildGuestInviteMessage, type InviteEventFacts } from '@/lib/guest-invite-message';
import {
  INVITE_APP_NAMES,
  inviteAppHint,
  inviteAppPlan,
  inviteAppSaid,
  isTouchDevice,
  runInviteAppPlan,
  type InviteApp,
} from '@/lib/invite-app-links';
import { saveImageToDevice } from '@/lib/save-to-device';
import { useGuestActions } from './guest-actions-context';
import { hearAction } from './hear-action';
import { SentOrNotYet } from './sent-or-not-yet';
import { useAskOnReturn } from '@/lib/ask-on-return';
import { Popover } from './overlay-primitives';
import { GUEST_QUICK_ROW, GuestTicketStatusProvider } from './guest-card-quick';
import {
  shareInvite,
  ticketFileName,
  ticketUrl,
  useTicketFile,
  type SendInviteGuest,
} from './send-invite';

/*
 * ⚖ ITS OWN FILE, NOT `send-invite.tsx` — BECAUSE OF THE MAKER'S BUDGET.
 * `send-invite.tsx` is in the Event Hub Maker's first load (launch/page.tsx →
 * guests/claims/page.tsx → SendInviteActions), and the Maker has a measured
 * JS ceiling (`scripts/check-maker-js-budget.mjs`). The Guest list's column
 * and its panel are only ever drawn on the Guest list, so they live here and
 * cost the Maker nothing. Everything that DECIDES what is sent — the share,
 * the ticket file, its name and route — stays in `send-invite.tsx` and is
 * imported, so the card and the column still cannot drift apart.
 */

/**
 * COPY TICKET — the guest's Digital ticket onto the clipboard as an IMAGE, so it
 * pastes straight into Messenger or Viber on a computer (owner 2026-09-30:
 * *"we do not copy the QR Code, we copy the Digital Ticket"*).
 *
 * 🪤 THE BLOB IS HANDED OVER AS A PROMISE. Safari refuses `clipboard.write`
 * once the click's activation is spent, and an `await fetch()` before it
 * spends it; `ClipboardItem` accepts the pending blob, which keeps the write
 * inside the click.
 *
 * A browser that refuses an image on the clipboard (older Firefox, some
 * in-app browsers) gets the PNG as a file instead (`saveImageToDevice`, so it
 * never opens a new page). A guest with NO ticket — the route's one 404, for a
 * guest who replied they can't come — is said as that, not as a failure.
 */
export async function copyTicketImage(
  guestId: string,
  fileName: string,
): Promise<'copied' | 'saved' | 'none' | 'failed'> {
  const url = ticketUrl(guestId);
  try {
    if (typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function') {
      const png = fetch(url, { credentials: 'same-origin' })
        .then((r) => {
          if (!r.ok) throw new Error(`ticket ${r.status}`);
          return r.blob();
        })
        .then((b) => (b.type === 'image/png' ? b : new Blob([b], { type: 'image/png' })));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      return 'copied';
    }
  } catch {
    /* Refused, or no ticket — find out which below. */
  }
  const probe = await fetch(url, { credentials: 'same-origin' }).catch(() => null);
  if (probe?.status === 404) return 'none';
  const saved = await saveImageToDevice(url, fileName);
  return saved === 'failed' ? 'failed' : 'saved';
}

/**
 * 🎟 How long the card's Send invite waits, inside the tap, for a ticket still on its way before it opens the share
 * sheet anyway (owner 2026-12-08). Measured in the iOS app's web view (build 9, 2026-12-08): a share called 3 s after
 * the tap still opens the sheet. WebKit and Chrome both keep a tap's activation for 5 s, so 3 s leaves margin.
 */
export const TICKET_WAIT_MS = 3000;

/**
 * The ticket as soon as it is here, or `null` once `ms` pass without it. `read` returns the file as it is NOW
 * (`undefined` = still on its way, `null` = there is none).
 */
export async function ticketWithin(
  read: () => File | null | undefined,
  ms: number = TICKET_WAIT_MS,
  step = 100,
): Promise<File | null> {
  const until = Date.now() + ms;
  for (;;) {
    const got = read();
    if (got !== undefined) return got;
    if (Date.now() >= until) return null;
    await new Promise((r) => setTimeout(r, step));
  }
}

/**
 * INVITE · ⋯ + THE STATUS LINE — one pair, drawn the same on the guest card, a
 * desktop row and a phone row (owner 2026-09-30, the approved Fable designs:
 * `guest_card_invite_simple` · `guest_list_rows`). Before this the card had its
 * own Send invite · Copy message block and the column its own button; the pair
 * is now ONE control in three widths, so a row and the card can never send two
 * different things or say two different things about what was sent.
 *
 * 🔑 NOT A SECOND SENDER. The same message (`buildGuestInviteMessage`), the same
 * Digital ticket fetched ahead of the tap (`useTicketFile`), the same share
 * (`shareInvite`), and the same ONE writer for Sent ✓ (`setGuestInvitationSent`,
 * which revalidates this page and the Invitation page, so "to invite" falls).
 *
 *   · A PHONE — one tap opens the share sheet with the message AND their
 *     Digital ticket (owner 2026-09-30: the ticket, never the bare QR).
 *     An app taking it is the couple's send → ✓ Sent. Closing it sends nothing.
 *   · BOTH — WhatsApp · Viber · Messenger first, as rows of this ONE sheet
 *     (owner 2026-10-26: *"Viber/Whatsapp invite buttons"*). What each does on a
 *     phone and on a computer is `inviteAppPlan` (lib/invite-app-links.ts).
 *     🔑 OPENING AN APP IS NOT A SEND — we cannot see the host press send there,
 *     so an app row never stamps; it says what happened and offers Mark as sent.
 *     On a phone, "More apps…" IS the share above (message + ticket).
 *   · A COMPUTER — a small box with three steps in order: 1 Copy message ·
 *     2 Copy ticket · 3 Mark as sent. Each ticks green as it is done. 🔑 A COPY
 *     IS NOT A SEND, so only step 3 stamps — the computer cannot know the chat
 *     went out.
 *
 * The status line under it: "Not sent · Not linked" / "✓ Sent Sep 30 · Linked".
 * `linked` is null when the page could not measure it — then the line says
 * nothing about an account rather than "Not linked".
 *
 * 🪤 THE TICKET IS FETCHED ONLY FOR A ROW ON SCREEN, AND ONLY ON A PHONE. The
 * card is one row; a list of 180 rows asking the server to draw 180 tickets on
 * arrival is a cost nobody asked for. A row that has been seen keeps its file,
 * so a tap rarely waits on the network. When it must (the card's ticket still
 * drawing), it waits at most `TICKET_WAIT_MS` — see `cardSend`. An older iOS that
 * spends the tap's activation on that wait refuses the share, which falls to our
 * menu exactly as before: never worse than the old behaviour.
 */
export function GuestInviteCell({
  eventId,
  guest,
  facts,
  template,
  layout = 'row',
  more,
  quick,
  ticket,
  linked = null,
}: {
  eventId: string;
  guest: SendInviteGuest;
  facts: InviteEventFacts;
  template: string | null;
  /**
   * 'card' — the guest card's top · 'row' — a desktop row · 'phone' — a phone row (status to the right) ·
   * 'icon' — the Guest list ROW's Share: one icon button, no status line, no ⋯ (owner 2026-10-27, "GUEST ROW = SHARE +
   * DELETE"). On a phone it opens the phone's own share sheet at once; on a computer it opens this same sheet.
   */
  layout?: 'card' | 'row' | 'phone' | 'icon';
  /** A row's own extra controls after its Invite (the no-link line's New QR). The card's moved into its opened ticket (20 Nov). */
  more?: React.ReactNode;
  /**
   * 'card' only — the OTHER quick actions, drawn after Send invite in the card's one quick row (Call · Seat · Note;
   * drawing § 3, 20 Nov 2026). Send invite is this cell's own button: the card's ONE send.
   */
  quick?: React.ReactNode;
  /** 'card' only — "Their ticket", the one row under the quick actions; it reads this cell's status words. */
  ticket?: React.ReactNode;
  /** Whether an account holds this invitation; null = not measured, so not said. */
  linked?: boolean | null;
}) {
  const [sentAt, setSentAt] = useState<string | null>(guest.sentAt);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<{ message: boolean; ticket: boolean; link: boolean }>({
    message: false,
    ticket: false,
    link: false,
  });
  // The sheet's shape: a phone shares; a computer copies in three steps.
  const [touch, setTouch] = useState(false);
  // 🪤 WHAT THE DEVICE IS — never the sheet's shape. `rowShare` sets `touch` false on a phone to draw the app rows, and
  // the app links used to read that same switch: on a phone's browser Messenger opened messenger.com and Viber only
  // copied (owner 2026-11-26). The WhatsApp · Viber · Messenger links read THIS, measured at every open.
  const [phone, setPhone] = useState(false);
  const [said, setSaid] = useState<
    | { kind: 'ticket-saved' }
    | { kind: 'no-ticket' }
    | { kind: 'manual'; text: string }
    | { kind: 'error'; text: string }
    | { kind: 'app'; text: string }
    | null
  >(null);
  const [pending, startTransition] = useTransition();
  const { setGuestInvitationSent } = useGuestActions();
  const ref = useRef<HTMLButtonElement>(null);
  /* 📌 THE SAME INVITE, PINNED (owner 2026-10-26: *"Let the invite … button pin to the top when it goes out of screen"*).
     On the card, while this Invite is scrolled up under the panel's sticky header, a compact copy of it sits in that
     header (before ✕). It is this component's own button — the same `invite()`, the same sheet, the same Sent ✓ — drawn
     into the header's slot (`useHeadPin`), and gone again the moment this one is back in view. The sheet anchors under
     whichever of the two was pressed. 🔒 `guests/_components/the-card-head-sits-above-its-body.test.ts`. */
  const pinRef = useRef<HTMLButtonElement>(null);
  const [from, setFrom] = useState<'body' | 'head'>('body');
  const pin = useHeadPin(ref, layout === 'card');
  const titleId = useId();
  const first = guest.firstName?.trim() || guest.fullName.split(/\s+/)[0] || 'them';
  // 📨 An app opened, or something was copied to paste elsewhere — on the way back, ask "Sent / Not yet" (owner 2026-10-27).
  const back = useAskOnReturn();

  useEffect(() => setSentAt(guest.sentAt), [guest.sentAt]);

  /*
    ⚡ THE TICKET IS FETCHED WHEN THE SHEET OPENS, ON A PHONE, FOR A GUEST WHO
    HAS ONE — never because a row scrolled into view (owner, live iPhone test
    2026-10-02: the card took seconds to open, and the Problems log showed
    `/api/guest/pass-card` timing out under it). Every phone row used to ask the
    server to draw a 1080 × 1440 ticket as it came on screen, and the open card
    asked again at once — a queue of renders the tap then waited behind. Invite
    now opens a sheet, so the Share is a SECOND tap: the file is fetched between
    the two, and Share waits for it rather than sending without it.
  */
  /*
    📲 THE CARD'S SEND INVITE IS THE DEVICE'S SHARE SHEET, AT ONCE (owner 2026-11-26, replacing 2026-11-05's
    "always our menu": *"it was supposed to be a Send Invite … on the share, we get to see where they want to send it"*).
    — and for a computer, *"Computer too"*). A share sheet must open inside the tap, so the ticket cannot be fetched
    after it: the ONE open card, on any device that has a share sheet, fetches its ticket when it is drawn. Still never a list row — rows wait for their sheet (the 2026-10-02 rule above).
  */
  const [cardShares, setCardShares] = useState(false);
  useEffect(() => {
    if (layout === 'card') setCardShares(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, [layout]);
  const fileName = ticketFileName(guest.fullName);
  const file = useTicketFile(
    guest.guestId,
    fileName,
    ((open && touch) || cardShares) && Boolean(guest.inviteUrl) && guest.hasTicket !== false,
    guest.ticketVersion,
  );
  // 🎟 The ticket as it is NOW, for a tap that is waiting on it (`cardSend` → `ticketWithin`) — state read inside an
  // async handler is the value from the render that made the handler, so the wait reads this instead.
  const fileNow = useRef(file);
  useEffect(() => {
    fileNow.current = file;
  }, [file]);
  // The card's Send invite while its sheet is on the way (a ticket still drawing, then iOS's 1–3 s to present it).
  const [opening, setOpening] = useState<string | null>(null);

  const sentDay = sentAt
    ? new Date(sentAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' })
    : null;
  const statusWords = (
    <>
      {sentAt ? (
        <>
          <span className="text-success-700">✓</span> Sent {sentDay}
        </>
      ) : layout === 'card' ? (
        'Not sent yet'
      ) : (
        'Not sent'
      )}
      {linked === null ? null : ` · ${linked ? 'Linked' : 'Not linked'}`}
    </>
  );
  const status = (
    <p
      className={`text-xs ${layout === 'phone' ? 'ml-auto text-right' : ''} ${sentAt ? 'text-ink/70' : 'text-ink/50'}`}
      data-guest-invite-status=""
    >
      {statusWords}
    </p>
  );

  if (!guest.inviteUrl) {
    // 📤 A row's Share is drawn only for a guest with their own link (`rowVerbsFor` → 'share'); nothing to say here.
    if (layout === 'icon') return null;
    /* 🪪 The card keeps its shape with no link yet: Send invite waits (New QR, inside their ticket, gives them one), the
       other quick actions and the ticket row are where they always are. */
    if (layout === 'card') {
      return (
        <div className="space-y-3" data-guest-invite-pair="card" data-guest-invite-cell="no-link">
          <div className={GUEST_QUICK_ROW} data-guest-quick-actions="">
            <ActionButton tone="brand" main waiting icon={Share} label="Send invite" name={`Send invite — ${first} has no personal link yet. New QR, in their ticket, gives them one.`} data-testid="guest-card-share" />
            {quick}
          </div>
          <GuestTicketStatusProvider words={<>No link yet{linked === null ? null : ` · ${linked ? 'Linked' : 'Not linked'}`}</>}>{ticket}</GuestTicketStatusProvider>
        </div>
      );
    }
    return (
      <div className={layout === 'phone' ? 'flex items-center gap-2' : 'space-y-1'} data-guest-invite-cell="no-link">
        <div className="flex items-center gap-1.5">
          <span
            className="text-xs text-ink/45"
            title={`${first} has no personal link yet — New QR gives them one.`}
          >
            No link yet
          </span>
          {more ? <Handed>{more}</Handed> : null}
        </div>
        {status}
      </div>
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
      // 🔌 `hearAction`: a failed request answers like a refusal — the sheet stays and the line below is said.
      const res = await hearAction(() => setGuestInvitationSent(eventId, guest.guestId, sent));
      if (res.ok) {
        setSentAt(res.sentAt);
        setSaid(null);
        if (sent) setOpen(false);
      } else {
        setSaid({
          kind: 'error',
          text: res.error ? res.error : sent ? 'We couldn’t save that it was sent. Try again.' : 'We couldn’t undo that just now. Try again.',
        });
      }
    });
  }

  /*
    ⚖ INVITE OPENS THE SHEET, AT EVERY WIDTH (owner, live iPhone test
    2026-10-02: *"there is NO copy-link anywhere for a guest's personal
    invitation — Invite only opens the share sheet with a PNG ticket"*). A
    phone used to jump straight into the system share, so there was nowhere to
    put anything beside it. Now Invite opens this small sheet, and on a phone
    its first row IS that share (message + ticket, unchanged), with Copy
    invitation link right under it. A computer keeps its three steps.
  */
  function invite(at: 'body' | 'head' = 'body') {
    setFrom(at);
    setSaid(null);
    setDone({ message: false, ticket: false, link: false });
    setTouch(isTouchDevice());
    setPhone(isTouchDevice());
    setOpen(true);
  }

  // A phone: the share sheet, message + ticket together. A computer never gets
  // this row — its share sheet (Mail, AirDrop) is not where Messenger and Viber
  // live — and a phone whose sheet refuses falls back to the three steps.
  async function share() {
    setSaid(null);
    const out = await shareInvite(file ?? null, message);
    if (out === 'shared') return mark(true);
    if (out === 'closed') return;
    setTouch(false);
  }

  /*
    📤 THE ROW'S SHARE — THE ONE SEND BUTTON (owner 2026-10-27: *"yes i want a 1 button"* · *"share and delete only"*).
    🔒 SHARE ALWAYS OPENS OUR OWN MENU, ON EVERY DEVICE (owner 2026-11-05: on the phone's browser Share jumped straight to
    the iPhone's system share sheet while the iPhone app opened ours — he prefers ours). So the press never calls the
    system sheet: it opens THIS cell's sheet — WhatsApp · Viber · Messenger · More apps… · Copy message · Copy invitation
    link — drawn the same everywhere (`setTouch(false)`: the app rows, never the phone's one-row share). The system sheet
    is only behind "More apps…" (`viaApp('more')` → `share()` → `shareInvite`), which the user chooses. Never a second sender.
  */
  function rowShare(at: 'body' | 'head' = 'body') {
    invite(at);
    setTouch(false);
  }

  /*
    📲 THE CARD'S SEND INVITE (owner 2026-11-26 — see `cardShares` above). Any device with a share sheet: that sheet at once,
    the message + their ticket (`shareInvite`, the one share); the host picks the app and the person there. An app
    taking it stamps Sent ✓; closing the sheet is nothing. A sheet that refuses opens this cell's own menu instead —
    never a dead tap. A device with no share sheet at all (Firefox on a computer) gets the menu (`rowShare`).
    🎟 A TICKET STILL ON ITS WAY WAITS, IT DOES NOT FALL TO THE MENU (owner, live iPad 2026-12-08, Send invite on a
    card he had just opened showed "Invite Elvie" — WhatsApp · Viber · Messenger: *"Still not a share button"*). The
    ticket is drawn by the server when the card opens, which can take seconds; this used to send that tap to the menu.
    Now the tap waits for it up to `TICKET_WAIT_MS` and then opens the sheet — with the ticket, or, if it is still not
    here, with the message alone (it carries their link, which holds the ticket). Measured in the iOS app's own web view
    (build 9, simulator, 2026-12-08): a share called 3 s after the tap still opens the sheet with its PNG.
    ⏳ `opening` keeps the button pressed with its step in words until the sheet closes: iOS takes 1–3 s to present
    the sheet, the first tap looked dead, and a second tap CANCELLED the first sheet (AbortError) — now it does nothing.
  */
  async function cardSend(at: 'body' | 'head') {
    if (typeof navigator.share !== 'function') return rowShare(at);
    if (opening) return;
    setSaid(null);
    setOpening(file === undefined ? 'Getting ticket…' : 'Opening…');
    try {
      const ticket = file === undefined ? await ticketWithin(() => fileNow.current) : file;
      if (file === undefined) setOpening('Opening…');
      const out = await shareInvite(ticket, message);
      if (out === 'shared') return mark(true);
      if (out === 'closed') return;
      rowShare(at);
    } finally {
      setOpening(null);
    }
  }

  /*
    WHATSAPP · VIBER · MESSENGER · MORE APPS… — the host's own app, the same
    message. 'More apps…' is the share above. Every other row opens or copies
    and SAYS which; none stamps Sent ✓ (we only opened their app), so the line
    it leaves offers Mark as sent.
  */
  async function viaApp(app: InviteApp) {
    setSaid(null);
    const text = message(false);
    const plan = inviteAppPlan(app, text, { touch: phone, share: typeof navigator.share === 'function' });
    if (plan.kind === 'share') return share();
    // Armed AT the press: opening an app can hide this page before the promise below settles.
    if (!sentAt) back.arm();
    const out = await runInviteAppPlan(plan, text, phone);
    setSaid(out === 'manual' ? { kind: 'manual', text } : { kind: 'app', text: inviteAppSaid(app, plan, first) });
  }

  /*
    COPY INVITATION LINK — the ONE way a host takes just a guest's personal
    link. The link is the one the card and the row were handed (`inviteUrl`,
    spelled by `invitationLinkOn` — the tail `buildInvitationUrl` in lib/qr.ts
    ends in), so what is copied is what their QR and NFC tag open. A copy is
    not a send: it never stamps Sent ✓.
  */
  async function copyLink() {
    const link = guest.inviteUrl ?? '';
    if (!sentAt) back.arm(); // armed AT the press, before any await
    try {
      await navigator.clipboard.writeText(link);
      setDone((d) => ({ ...d, link: true }));
    } catch {
      setSaid({ kind: 'manual', text: link });
    }
  }

  async function copyMessage() {
    const text = message(false);
    if (!sentAt) back.arm(); // armed AT the press, before any await
    try {
      await navigator.clipboard.writeText(text);
      setDone((d) => ({ ...d, message: true }));
    } catch {
      setSaid({ kind: 'manual', text });
    }
  }

  async function copyTicket() {
    // No ticket exists for them — say so, never ask the route for a 404.
    if (guest.hasTicket === false) {
      setSaid({ kind: 'no-ticket' });
      return;
    }
    const out = await copyTicketImage(guest.guestId, fileName);
    if (out === 'copied' || out === 'saved') setDone((d) => ({ ...d, ticket: true }));
    setSaid(
      out === 'saved'
        ? { kind: 'ticket-saved' }
        : out === 'none'
          ? { kind: 'no-ticket' }
          : out === 'failed'
            ? { kind: 'error', text: 'We couldn’t get the ticket just now. Try again.' }
            : null,
    );
  }

  const step =
    'flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 text-left text-[13px] font-medium text-ink transition-colors hover:bg-ink/5 disabled:opacity-60';
  const num = (n: number, ok: boolean) => (
    <span
      aria-hidden
      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
        ok ? 'bg-success-600 text-cream' : 'bg-ink text-cream'
      }`}
    >
      {ok ? '✓' : n}
    </span>
  );

  const APP_ICON = { whatsapp: MessageCircle, viber: PhoneCall, messenger: MessagesSquare } as const;
  const device = { touch: phone, share: typeof navigator !== 'undefined' && typeof navigator.share === 'function' };
  // Title + one short line each; what happens in full is in the ⓘ beside "Invite …".
  const twoLines = (title: string, hint: string) => (
    <span className="min-w-0 flex-1 leading-tight">
      <span className="block">{title}</span>
      <span className="block text-[11.5px] font-normal text-ink/55">{hint}</span>
    </span>
  );
  const appRows = (['whatsapp', 'viber', 'messenger'] as const).map((app) => {
    const Icon = APP_ICON[app];
    return (
      <button key={app} type="button" onClick={() => viaApp(app)} className={step} data-invite-app={app}>
        <Icon aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.8} />
        {twoLines(INVITE_APP_NAMES[app], inviteAppHint(app, device))}
      </button>
    );
  });

  // Beside the share on a phone, under the three steps on a computer — one row.
  const copyLinkRow = (
    <button type="button" onClick={copyLink} className={step} data-guest-invite-copy-link="">
      <Link2 aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.8} />
      <span className="flex-1">Copy invitation link</span>
      {done.link ? <span className="text-xs text-success-700">Copied</span> : null}
    </button>
  );

  // The sheet (shared by every layout) and the "Did you send?" question on the way back.
  const sheet = open ? (
    <Popover anchorRef={from === 'head' && pin.pinned ? pinRef : ref} onClose={() => setOpen(false)} width={296} role="dialog" labelledById={titleId}>
      <div className="space-y-1 p-1.5" data-guest-invite-panel="">
        <div className="px-1 pb-1">
          <InfoTip label={`Invite ${first}`} labelId={titleId} labelClassName="text-sm font-medium text-ink" align="start">
            WhatsApp{phone ? ' and Viber open' : ' opens'} with the message ready — you pick {first} and press send.
            {phone ? '' : ' Viber on a computer can’t take a message from a link, so we copy it.'} Messenger can’t take one
            either: we copy it and open Messenger for you to paste. Nothing goes out until you send it in your app.
          </InfoTip>
        </div>
        <div role="group" aria-label="Send in an app" data-invite-apps="">
          {appRows}
        </div>
        {touch ? (
          <>
            <button
              type="button"
              onClick={share}
              disabled={pending || file === undefined}
              className={step}
              data-guest-invite-share=""
            >
              <Share aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              {twoLines(INVITE_APP_NAMES.more, file === undefined ? 'Getting their ticket…' : inviteAppHint('more', device))}
            </button>
            {copyLinkRow}
          </>
        ) : (
          <>
        <div aria-hidden className="mx-2.5 my-1 border-t border-ink/[0.08]" />
        <button type="button" onClick={copyMessage} className={step} data-guest-invite-copy="">
          {num(1, done.message)}
          <span className="flex-1">Copy message</span>
          {done.message ? <span className="text-xs text-success-700">Copied</span> : null}
        </button>
        <button type="button" onClick={copyTicket} className={step} data-guest-invite-copy-ticket="">
          {num(2, done.ticket)}
          <span className="flex-1">Copy ticket</span>
          {done.ticket ? <span className="text-xs text-success-700">Copied</span> : null}
        </button>
        {sentAt ? (
          <p className="flex min-h-[44px] items-center gap-2.5 px-2.5 text-[13px] text-ink" data-guest-invite-sent="">
            {num(3, true)}
            <span className="flex-1">Sent {sentDay}</span>
            <ActionButton tone="neutral" quiet icon={Undo2} label="Undo" onClick={() => mark(false)} disabled={pending} />
          </p>
        ) : (
          <button type="button" onClick={() => mark(true)} disabled={pending} className={step} data-guest-invite-mark="">
            {num(3, false)}
            <span className="flex-1">{pending ? 'Saving…' : 'Mark as sent'}</span>
          </button>
        )}
        {copyLinkRow}
        <p className="border-t border-ink/[0.06] px-2.5 pt-2 text-xs leading-relaxed text-ink/60">
          Paste the message, then paste the ticket in the chat.
        </p>
          </>
        )}
        <div aria-live="polite" className="space-y-1.5 px-1">
          {said?.kind === 'ticket-saved' ? (
            <p className="text-xs text-ink/75">Your browser saved the ticket as a file instead — attach it to the message.</p>
          ) : null}
          {said?.kind === 'no-ticket' ? (
            <p className="text-xs text-ink/75">
              {first} has no ticket yet. The message still carries their link.
            </p>
          ) : null}
          {said?.kind === 'manual' ? (
            <>
              <p className="text-xs text-ink/75">The copy was blocked — select it and copy it.</p>
              <textarea
                className="w-full rounded-lg border border-ink/15 bg-white dark:bg-raised p-2 text-xs leading-relaxed text-ink"
                readOnly
                value={said.text}
                rows={5}
                onFocus={(e) => e.currentTarget.select()}
              />
            </>
          ) : null}
          {said?.kind === 'app' ? (
            <>
              <p className="text-xs leading-relaxed text-ink/75" data-invite-app-said="">
                {said.text}
              </p>
              {touch && !sentAt ? (
                <button type="button" onClick={() => mark(true)} disabled={pending} className={step} data-guest-invite-mark="">
                  <Check aria-hidden className="h-4 w-4 shrink-0 text-success-700" strokeWidth={2.25} />
                  <span className="flex-1">{pending ? 'Saving…' : 'Mark as sent'}</span>
                </button>
              ) : null}
            </>
          ) : null}
          {said?.kind === 'error' ? (
            <p role="alert" className="text-xs text-danger-700">
              {said.text}
            </p>
          ) : null}
        </div>
      </div>
    </Popover>
  ) : null;
  const askBack = (
    <SentOrNotYet
      open={back.asking && !sentAt}
      name={first}
      onSent={() => {
        back.settle();
        mark(true);
      }}
      onNotYet={back.settle}
    />
  );

  /* 📤 THE ROW'S SHARE — one neutral icon button, named for its guest; it sits in the row's buttons as their own child
     (`display: contents`), so the row's fit states and its 44-px phone rule size it like Delete. */
  if (layout === 'icon') {
    return (
      <span className="contents" data-guest-invite-pair="icon" data-sent={sentAt ? 'true' : undefined}>
        <ActionButton
          ref={ref}
          tone="neutral"
          icon={Share}
          label="Share"
          name={sentAt ? `Share ${guest.fullName}’s invitation — sent ${sentDay}` : `Share ${guest.fullName}’s invitation`}
          onClick={() => rowShare()}
          disabled={pending}
        />
        {sheet}
        {askBack}
      </span>
    );
  }

  /* 🪪 THE CARD'S QUICK ROW AND ITS TICKET ROW (owner-approved drawing `guests_redesign_2026-11-20_fable.html` § 3, "Yes,
     build it" 20 Nov 2026 — it replaces the 27 Oct "ticket row = three icon buttons"): SEND INVITE is the first of the
     four quick actions, with its word, filled — still the card's ONE send (`cardSend`: the device's share sheet at once, message + ticket, owner
      2026-11-26; no share sheet, or one that refuses, gets this cell's own menu — the app rows + Copy). The other
     three (`quick`: Call · Seat · Note) follow it in the same row. Under it, "Their ticket" is ONE row (`ticket`) wearing
     this cell's status in words; NFC · New QR · Unlink account are labelled buttons inside the opened ticket.
     🔒 guests/_components/the-ticket-row-is-three-icons.test.ts · the-guest-card-is-the-20-nov-card.test.ts */
  if (layout === 'card') {
    const shareName = sentAt ? `Send invite to ${guest.fullName} — sent ${sentDay}` : `Send invite to ${guest.fullName}`;
    return (
      <div className="space-y-3" data-guest-invite-pair="card">
        <div className={GUEST_QUICK_ROW} data-guest-quick-actions="">
          <span className="contents" data-guest-invite-cell="" data-sent={sentAt ? 'true' : undefined}>
            <ActionButton
              ref={ref}
              tone="brand"
              main
              icon={Share}
              label="Send invite"
              name={shareName}
              onClick={() => cardSend('body')}
              disabled={pending}
              busy={opening}
              aria-haspopup="dialog"
              data-testid="guest-card-share"
            />
          </span>
          {quick}
        </div>
        <GuestTicketStatusProvider words={statusWords}>{ticket}</GuestTicketStatusProvider>
        {more ? <Handed>{more}</Handed> : null}
        {pin.pinned && pin.slot
          ? createPortal(
              <span className="sn-inspector-pin" data-guest-invite-pinned="">
                <ActionButton
                  ref={pinRef}
                  tone="neutral"
                  iconOnly
                  icon={Share}
                  label="Send invite"
                  name={shareName}
                  onClick={() => cardSend('head')}
                  disabled={pending}
                  busy={opening}
                />
              </span>,
              pin.slot,
            )
          : null}
        {sheet}
        {askBack}
      </div>
    );
  }

  return (
    <div
      className={layout === 'phone' ? 'flex w-full items-center gap-2' : 'space-y-1'}
      data-guest-invite-pair={layout}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        {/* The forward step is the filled brand button (components/action-button.tsx). Its word is "Invite"; its NAME says
            who it is for and whether it went, so a list of forty is not forty identical "Invite"s to a screen reader. */}
        <span className="contents" data-guest-invite-cell="" data-sent={sentAt ? 'true' : undefined}>
          <ActionButton
            ref={ref}
            tone="brand"
            main
            icon={Send}
            label="Invite"
            name={sentAt ? `Invite ${guest.fullName} — sent ${sentDay}` : `Invite ${guest.fullName}`}
            onClick={() => invite('body')}
            disabled={pending}
            aria-haspopup="dialog"
            className="relative z-20"
          />
        </span>
      </div>
      {status}
      {sheet}
      {askBack}
    </div>
  );
}
