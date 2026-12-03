'use client';

/**
 * S6 · THE SERVICE CARD KNOWS ITS STATE (owner-approved drawing `prototypes/suppliers_simplest_2026-12-02/`, 3 Dec
 * 2026). Drawn on the shop's grown card only for a couple whose event the shop page has already checked as their own
 * (`coupleEventId`). Two pieces, both from ONE `CardInList` (`lib/card-in-list.ts`):
 *
 *   • `CardListBox` — under the card's name: "✓ In your list · <state line>", Compare with N others ›, ★ Put in my set,
 *     ✕ Take off my list.
 *   • `CardListMain` — the card's ONE main button, by state, in the thumb row where "Choose this service" was.
 *
 * Every write is a shipped action: ＋ Add to list `saveVendorToPicks` (as Find's ＋), the ★ `setBuildPick` /
 * `removeBuildPick` (as My list's ★), Take off my list `deleteVendor` (which refuses a supplier money has moved to).
 * Ask for a quote is the shop page's own Inquire (`#get-in-touch`), exactly the press "Choose this service" was.
 */
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronRight, Columns2, Lock, MessageCircle, Plus, Star, X } from 'lucide-react';
import { ActionButton, actionButtonClass } from '@/components/action-button';
import { PeekToast } from '@/app/_components/toast/peek-toast';
import { saveVendorToPicks } from '@/app/(shell)/explore/actions';
import { removeBuildPick, setBuildPick } from '@/app/dashboard/[eventId]/vendors/build-pick-actions';
import { deleteVendor } from '@/app/dashboard/[eventId]/vendors/actions';
import { CARD_LIST_WORDS, type CardInList } from '@/lib/card-in-list';

export const CARD_LIST_UNREAD = 'Couldn’t read your list';

type Toast = { tone: 'ok' | 'bad'; words: string; retry?: () => void };

function useCardWrites() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [toast, setToast] = useState<Toast | null>(null);
  const run = (write: () => Promise<boolean>, ok: string, bad: string) =>
    start(async () => {
      let done = false;
      try {
        done = await write();
      } catch {
        done = false;
      }
      if (done) {
        setToast({ tone: 'ok', words: ok });
        // one-render: keep (no-revalidate) — the writes revalidate the couple's Suppliers page, never this shop page; this redraws the card's box.
        router.refresh();
      } else setToast({ tone: 'bad', words: bad, retry: () => run(write, ok, bad) });
    });
  const toastNode = toast ? (
    <PeekToast tone={toast.tone} data="card-in-list" onGone={() => setToast(null)} onRetry={toast.retry}>
      {toast.words}
    </PeekToast>
  ) : null;
  return { pending, run, toastNode };
}

export function CardListBox({ view, eventId }: { view: CardInList | 'unread'; eventId: string }) {
  const { pending, run, toastNode } = useCardWrites();
  if (view === 'unread') {
    return (
      <p className="mx-4 my-3 rounded-[var(--m-r-14)] bg-frame px-3 py-2 text-sn-sm text-ink/70" data-card-in-list="unread">
        {CARD_LIST_UNREAD}
      </p>
    );
  }
  if (!view.inList) return null;
  const star = view.star;
  const link = 'sn-press flex min-h-11 w-full items-center gap-2 text-left text-sn-sm text-link disabled:opacity-60';
  return (
    <div className="mx-4 my-3 rounded-[var(--m-r-14)] bg-frame px-3 py-1 shadow-sn-frame" data-card-in-list={view.state}>
      <p className="flex min-h-11 items-center gap-2 text-sn-sm text-ink">
        <Check aria-hidden className="h-4 w-4 shrink-0 text-cat-booked" strokeWidth={2} />
        <span>
          <b>{CARD_LIST_WORDS.inList}</b> · <span data-card-list-line="">{view.line}</span>
        </span>
      </p>
      {view.compare ? (
        <a href={view.compare.href} className={link} data-card-list-compare="">
          <Columns2 aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span className="flex-1">{view.compare.words}</span>
          <ChevronRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
        </a>
      ) : null}
      {star ? (
        <button
          type="button"
          className={link}
          aria-pressed={star.on}
          disabled={pending}
          data-card-list-star={star.on ? 'on' : 'off'}
          onClick={() =>
            run(
              async () =>
                (star.on
                  ? await removeBuildPick({ eventId, planGroupId: star.planGroupId, vendorId: star.vendorId })
                  : await setBuildPick({ eventId, planGroupId: star.planGroupId, vendorId: star.vendorId })
                ).ok,
              star.on ? 'Taken out of your set' : 'Put in your set',
              star.on ? 'Couldn’t take them out of your set.' : 'Couldn’t put them in your set.',
            )
          }
        >
          <Star aria-hidden className={`h-4 w-4 shrink-0 ${star.on ? 'fill-current text-terracotta' : ''}`} strokeWidth={1.75} />
          <span>{star.on ? CARD_LIST_WORDS.inSet : CARD_LIST_WORDS.putInSet}</span>
        </button>
      ) : null}
      {view.canRemove ? (
        <button
          type="button"
          className={link}
          disabled={pending}
          data-card-list-remove=""
          onClick={() =>
            run(
              async () => {
                const fd = new FormData();
                fd.set('event_id', eventId);
                fd.set('vendor_id', view.vendorId);
                await deleteVendor(fd);
                return true;
              },
              'Taken off your list',
              // deleteVendor refuses a supplier money has moved to, and says why on My list.
              'Couldn’t take them off. Open My list to see why.',
            )
          }
        >
          <X aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <span>{CARD_LIST_WORDS.takeOff}</span>
        </button>
      ) : null}
      {toastNode}
    </div>
  );
}

export function CardListMain({
  view,
  eventId,
  vendorProfileId,
  serviceId,
  shopName,
  canAsk,
  onAsk,
}: {
  view: CardInList | 'unread';
  eventId: string;
  vendorProfileId: string;
  serviceId: string;
  shopName: string;
  /** The shop page has its Inquire (`inquireMode === 'anchor'`). */
  canAsk: boolean;
  /** Close the card, so the page's Inquire pop-up opens over the page (the shipped "Choose this service" press). */
  onAsk: () => void;
}) {
  const { pending, run, toastNode } = useCardWrites();
  const ask = (main: boolean) =>
    canAsk ? (
      <a
        href="#get-in-touch"
        data-inquire-service={serviceId}
        onClick={onAsk}
        className={actionButtonClass('brand', main ? { main: true, extra: 'flex-1' } : { extra: 'flex-1' })}
        data-card-list-main={main ? 'ask' : undefined}
      >
        <MessageCircle aria-hidden className="h-4 w-4" strokeWidth={1.75} />
        <span>{CARD_LIST_WORDS.ask}</span>
      </a>
    ) : null;
  if (view === 'unread') return ask(true);
  const m = view.main;
  if (m.kind === 'ask') return ask(true);
  if (m.kind === 'add') {
    return (
      <>
        {ask(false)}
        <ActionButton
          tone="brand"
          main
          icon={Plus}
          label={m.label}
          busy={pending ? 'Adding…' : false}
          className="flex-1"
          data-card-list-main="add"
          onClick={() =>
            run(
              async () => {
                const fd = new FormData();
                fd.set('vendor_profile_id', vendorProfileId);
                fd.set('event_id', eventId);
                fd.set('service_id', serviceId);
                const res = await saveVendorToPicks(fd);
                return res.status === 'ok' || res.status === 'already_saved';
              },
              `${shopName} added to your list`,
              `Couldn’t add ${shopName}.`,
            )
          }
        />
        {toastNode}
      </>
    );
  }
  return (
    <ActionButton
      tone="brand"
      main
      icon={m.kind === 'pay' ? Lock : MessageCircle}
      label={m.label}
      href={m.href}
      className="flex-1"
      data-card-list-main={m.kind}
    />
  );
}
