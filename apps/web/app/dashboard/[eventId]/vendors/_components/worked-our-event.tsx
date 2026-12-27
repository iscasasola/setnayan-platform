'use client';

/**
 * 🤝 THEY WORKED OUR EVENT — for 30 days after the event the hosts name a shop that worked it (`lib/work-credits.ts`).
 * No reminder, and a review only from the button here. The shop is asked first. Nothing here names a fee: the hosts read
 * "Waiting for their answer" or "Not listed yet", whatever the shop is reading.
 */
import { useEffect, useId, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Ban, Check, MessageSquareText, Plus } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { ConfirmDialog } from '@/app/_components/confirm-dialog';
import { Sheet } from '@/app/_components/sheet';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { eventFilesAction, type EventFilesState } from '@/app/_actions/event-files-actions';
import { pesoFromCentavos } from '@/lib/accepted-quote-terms';
import { hostCreditLine, type HostCredit, type HostCreditsFace } from '@/lib/work-credits';

const NOT_THROUGH = 'We couldn’t reach Setnayan. Check this list before trying again.';
const notThrough = (): EventFilesState => ({ status: 'error', message: NOT_THROUGH });
type Shop = { id: string; name: string; city: string | null };

export function WorkedOurEvent({ eventId, face }: { eventId: string; face: HostCreditsFace }) {
  const router = useRouter();
  const headId = useId();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<HostCredit | null>(null);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();

  const send = async (op: string, fields: Record<string, string>): Promise<EventFilesState> => {
    const fd = new FormData();
    fd.set('op', op);
    fd.set('event_id', eventId);
    fd.set('return_path', `/dashboard/${eventId}/vendors`);
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    return eventFilesAction({ status: 'idle' }, fd);
  };
  const press = (op: string, shopId: string, then?: () => void, more: Record<string, string> = {}) =>
    start(async () => {
      const r = await send(op, { vendor_profile_id: shopId, ...more }).catch(notThrough);
      setSaid(r.status === 'done' || r.status === 'error' ? { ok: r.status === 'done', text: r.message } : null);
      if (r.status === 'done') then?.();
    });

  const price = (r: HostCredit, say: 'host_yes' | 'host_no') => press('creditprice', r.shopId, undefined, { credit_id: r.creditId, say, price: String((r.priceAsk ?? 0) / 100) });

  return (
    <section className="sn-frame px-4 py-3" aria-labelledby={headId} data-worked-our-event="">
      <div className="flex items-center gap-2">
        <h2 id={headId} className="min-w-0 flex-1 text-sn-base font-semibold text-ink">
          They worked our event
        </h2>
        {face.canAdd ? (
          <ActionButton
            tone="brand"
            icon={Plus}
            label="Add"
            name="Add a supplier who worked our event"
            aria-haspopup="dialog"
            onClick={() => {
              setSaid(null);
              setAdding(true);
            }}
          />
        ) : null}
      </div>
      <p className="mt-1 text-sn-sm text-ink/70">
        Name a supplier who was there. We ask them first. Once they are listed, they show in your Story and can add their photos.
        {face.until ? ` You can add until ${face.until}.` : ''}
      </p>
      {said ? (
        <p role={said.ok ? 'status' : 'alert'} className={`mt-2 text-sn-sm ${said.ok ? 'text-[rgb(var(--color-ok))]' : 'text-[rgb(var(--color-danger))]'}`} data-worked-said="">
          {said.text}
        </p>
      ) : null}

      {face.rows === null ? (
        <p role="alert" className="mt-2 text-sn-sm text-[rgb(var(--color-warn))]" data-worked-unread="">
          Couldn’t load who you added. Reload the page to try again.
        </p>
      ) : (
        <ul>
          {face.rows.map((r) => (
            <SwipeToDelete
              key={r.creditId}
              as="li"
              label={`Remove ${r.name}`}
              word="Remove"
              disabled={busy || r.status === 'declined' || r.status === 'lapsed'}
              radiusClass=""
              surfaceClass="bg-[rgb(var(--sn-frame-bg))]"
              className="border-t border-ink/10 first:mt-2"
              onDelete={(close) => {
                close();
                setRemoving(r);
              }}
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3" data-worked-row={r.status}>
              <span className="min-w-0 flex-1 basis-40">
                <b className="block break-words text-sn-base font-semibold text-ink">{r.name}</b>
                <span className="block text-sn-sm text-ink/70">{hostCreditLine(r.status)}</span>
                {r.priceAsk !== null ? <span className="block text-sn-sm text-ink">They say the price was {pesoFromCentavos(r.priceAsk)}. Is that right?</span> : null}
              </span>
              {r.priceAsk !== null ? (
                <span className="flex flex-none gap-2" data-worked-price="">
                  <ActionButton tone="ok" icon={Check} label="Yes" name={`Yes, we paid ${r.name} that`} disabled={busy} onClick={() => price(r, 'host_yes')} />
                  <ActionButton tone="neutral" icon={Ban} label="No" name={`No, we did not pay ${r.name} that`} disabled={busy} onClick={() => price(r, 'host_no')} />
                </span>
              ) : null}
              {r.status === 'accepted' && !r.reviewed ? (
                <ActionButton
                  tone="neutral"
                  icon={MessageSquareText}
                  label="Leave a review"
                  name={`Leave a review for ${r.name}`}
                  disabled={busy}
                  onClick={() => press('creditreview', r.shopId, () => router.push(`/dashboard/${eventId}/vendors/${r.creditId}/review`))}
                />
              ) : null}
              </div>
            </SwipeToDelete>
          ))}
        </ul>
      )}

      <AddShopSheet
        open={adding}
        onClose={() => setAdding(false)}
        search={(q) => send('creditsearch', { q }).catch(notThrough)}
        busy={busy}
        said={said && !said.ok ? said.text : null}
        onPick={(s) => press('creditadd', s.id, () => setAdding(false))}
      />
      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.name ?? 'them'}?`}
        body={`Their name and their photos leave your Story.${face.until ? ` You can add them again until ${face.until}.` : ''}`}
        confirmLabel="Remove"
        cancelLabel="Keep"
        destructive
        equalRow
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const r = removing;
          setRemoving(null);
          if (r) press('creditremove', r.shopId);
        }}
      />
    </section>
  );
}

function AddShopSheet({
  open,
  onClose,
  search,
  busy,
  said,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  search: (q: string) => Promise<EventFilesState>;
  busy: boolean;
  said: string | null;
  onPick: (s: Shop) => void;
}) {
  const titleId = useId();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; shops: readonly Shop[]; error: string | null } | null>(null);
  const turn = useRef(0);
  const ask = useRef(search);
  ask.current = search;
  const typed = q.trim();
  useEffect(() => {
    const mine = ++turn.current;
    if (!open || typed.length < 2) return;
    const t = window.setTimeout(async () => {
      const r = await ask.current(typed);
      // A slow answer never replaces a newer one.
      if (mine !== turn.current) return;
      setFound({ q: typed, shops: r.status === 'shops' ? r.shops : [], error: r.status === 'error' ? r.message : null });
    }, 250);
    return () => window.clearTimeout(t);
  }, [typed, open]);
  const shown = found && found.q === typed && typed.length >= 2 ? found : null;

  return (
    <Sheet open={open} onClose={onClose} labelledById={titleId}>
      <div className="px-4 pb-6" data-worked-add="">
        <h2 id={titleId} className="pr-12 pt-1 text-sn-xl font-semibold text-ink">
          Who worked your event?
        </h2>
        <input
          type="search"
          value={q}
          maxLength={80}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search a shop on Setnayan"
          aria-label="Search a shop on Setnayan"
          className="input-field mt-3 w-full"
        />
        {said ? (
          <p role="alert" className="mt-2 text-sn-sm text-[rgb(var(--color-danger))]">
            {said}
          </p>
        ) : null}
        <div aria-live="polite">
          {shown?.error ? (
            <p className="mt-3 text-sn-sm text-[rgb(var(--color-danger))]">{shown.error}</p>
          ) : shown && shown.shops.length === 0 ? (
            <p className="mt-3 text-sn-sm text-ink/70">No shop by that name on Setnayan.</p>
          ) : typed.length >= 2 && !shown ? (
            <p className="mt-3 text-sn-sm text-ink/70">Searching…</p>
          ) : null}
        </div>
        <ul className="mt-2">
          {(shown?.shops ?? []).map((s) => (
            <li key={s.id} className="flex items-center gap-3 border-t border-ink/10 py-2 first:border-t-0" data-worked-found={s.id}>
              <span className="min-w-0 flex-1">
                <b className="block break-words text-sn-base font-semibold text-ink">{s.name}</b>
                {s.city ? <span className="block text-sn-sm text-ink/70">{s.city}</span> : null}
              </span>
              <ActionButton tone="brand" icon={Plus} label="Add" name={`Add ${s.name}`} disabled={busy} onClick={() => onPick(s)} />
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}
