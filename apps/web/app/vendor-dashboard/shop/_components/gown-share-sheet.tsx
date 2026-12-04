'use client';

/**
 * 👗 SHARE A DESIGN — Shop › Your widgets › Attire Maker › Looks (drawing `prototypes/gown_maker_way_in_2026-12-03/`,
 * frames B1–B8; owner "Approve all four", 3 Dec 2026, questions 2 and 4). The shop picks one of its saved Looks, the
 * event it is for, and how the couple joins:
 *
 *   · Shortlist — the shop's shipped Shortlist QR (`/{shop}/invite`) with `?look=`: one code, any number of couples.
 *                 The scan adds the shop to their shortlist and posts this look in their chat ("From the shop").
 *   · Booked    — the shop's shipped Booked QR form (Customers › QR codes), opened with the look attached: the date and
 *                 the deal stay on that form; the code works once, for one couple, and posts the look the same way.
 *
 * Nothing new is stored: the look is the shop's own row, re-checked on the server at every read and scan. No price.
 * Every state is drawn: the looks loading (Ghost), couldn't read (B8), no looks yet (B7), making the code (B5).
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, Plus, QrCode, RefreshCw, RotateCw, Shirt } from 'lucide-react';
import { GownSketch, gownSketchConfig } from '@/app/_components/plan3d/kit/gown-sketch';
import { ActionButton } from '@/components/action-button';
import { Sheet } from '@/app/_components/sheet';
import { PillSelector } from '@/app/_components/pill-selector';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { QrCard } from '@/app/_components/qr-card';
import { EmptyState } from '@/app/_components/states/empty-state';
import { ErrorState } from '@/app/_components/states/error-state';
import { Sk } from '@/components/skeletons';
import { gownAction } from '@/app/_components/gown-maker/gown-call';
import type { GownShareRead } from '@/app/_components/gown-maker/gown-actions';
import { gownBookedShareHref } from '@/lib/supplier-qr-codes';

type ShareAs = 'shortlist' | 'booked';
type Load = { s: 'loading' } | { s: 'failed'; message: string } | { s: 'ok'; data: GownShareRead };
type Made = { s: 'none' } | { s: 'making' } | { s: 'failed'; message: string } | { s: 'ok'; url: string; svg: string; title: string; line: string };

const ANY_EVENT = '';
const JOIN_OPTIONS = [
  { key: 'shortlist', label: 'Shortlist' },
  { key: 'booked', label: 'Booked' },
] as const;
const JOIN_LINE: Record<ShareAs, string> = {
  shortlist: 'Adds your shop to their shortlist and opens this design in your chat. One code, any number of couples.',
  booked: 'Books them with you and opens this design in your chat. Works once, for one couple. Their date and the deal go on the next screen.',
};

export function GownShareSheet({
  open,
  onClose,
  onDesignLook,
  seed,
  madeSeed,
}: {
  open: boolean;
  onClose: () => void;
  onDesignLook: () => void;
  /** Labs only: the share read without a call ('failed' draws B8, 'loading' holds the Ghost). */
  seed?: GownShareRead | 'failed' | 'loading';
  /** Labs only: the code already being made (B5) or made (B6). */
  madeSeed?: { s: 'making' } | { s: 'ok'; url: string; svg: string; title: string; line: string };
}) {
  const [load, setLoad] = useState<Load>(
    seed === 'failed' ? { s: 'failed', message: 'Couldn’t read your looks.' } : seed && seed !== 'loading' ? { s: 'ok', data: seed } : { s: 'loading' },
  );
  const [look, setLook] = useState('');
  const [event, setEvent] = useState(ANY_EVENT);
  const [as, setAs] = useState<ShareAs>('shortlist');
  const [made, setMade] = useState<Made>(madeSeed ?? { s: 'none' });
  const read = useCallback(() => {
    setLoad({ s: 'loading' });
    void gownAction({ op: 'share' })
      .then((r) => {
        if (r.ok && r.op === 'share') {
          setLoad({ s: 'ok', data: r });
          setLook((cur) => (r.looks.some((l) => l.id === cur) ? cur : r.looks[0]?.id ?? ''));
          setEvent((cur) => (r.eventTypes.some((t) => t.key === cur) ? cur : r.eventTypes.find((t) => t.key === 'wedding')?.key ?? ANY_EVENT));
        } else setLoad({ s: 'failed', message: r.ok ? 'Couldn’t read your looks.' : r.message });
      })
      .catch(() => setLoad({ s: 'failed', message: 'Couldn’t read your looks.' }));
  }, []);
  useEffect(() => {
    if (seed) {
      if (seed !== 'failed' && seed !== 'loading') {
        setLook((cur) => cur || seed.looks[0]?.id || '');
        setEvent((cur) => cur || seed.eventTypes[0]?.key || ANY_EVENT);
      }
      return;
    }
    if (open) {
      setMade({ s: 'none' });
      read();
    }
  }, [open, read, seed]);

  const data = load.s === 'ok' ? load.data : null;
  const lookName = data?.looks.find((l) => l.id === look)?.name ?? '';
  const eventLabel = data?.eventTypes.find((t) => t.key === event)?.label ?? 'Any event';

  const make = async () => {
    if (!look) return;
    if (as === 'booked') {
      // B4: the shipped Booked QR form, opened with the look attached (its date, deal and refusals stay its own).
      window.location.assign(gownBookedShareHref(look, event || null));
      return;
    }
    setMade({ s: 'making' });
    const r = await gownAction({ op: 'share_qr', lookId: look, eventType: event || null });
    if (r.ok && r.op === 'share_qr') setMade({ s: 'ok', url: r.url, svg: r.svg, title: r.lookName, line: `${r.eventLabel ?? 'Any event'} · Shortlist` });
    else setMade({ s: 'failed', message: r.ok ? 'Couldn’t make the QR. Nothing was made; try again.' : r.message });
  };

  let body;
  // The ready sheet's main button rides the sheet's foot, so it stays in reach while the sheet opens at half.
  let foot: ReactNode = null;
  if (load.s === 'loading') {
    body = (
      <div className="grid gap-3" aria-busy="true" data-gown-share="loading">
        <Sk className="h-11 w-full" />
        <Sk className="h-11 w-full" />
        <Sk className="h-11 w-2/3" />
      </div>
    );
  } else if (load.s === 'failed') {
    // B8: never "No saved looks yet" on a failed read.
    body = (
      <div data-gown-share="failed">
        <ErrorState
          title="Couldn’t read your looks"
          broke={load.message}
          survived="The codes you already shared still work."
          todo="Nothing was made. Try again in a moment."
          actions={<ActionButton tone="brand" main icon={RotateCw} label="Try again" onClick={read} />}
        />
      </div>
    );
  } else if (!load.data.looks.length) {
    // B7: the fact, one action (the shop's own designer: Add a look).
    body = (
      <div data-gown-share="empty">
        <EmptyState
          readPermitted
          Icon={Shirt}
          title="No saved looks yet"
          blurb="Design a gown on the mannequin and save it as a look. Then share it here."
          action={<ActionButton tone="brand" main icon={Plus} label="Design a look" onClick={onDesignLook} />}
        />
      </div>
    );
  } else if (made.s === 'making') {
    // B5: the title and the choices as themselves; only the code is grey.
    body = (
      <div className="grid justify-items-center gap-2 py-4" aria-busy="true" data-gown-share="making">
        <b className="text-sn-lg text-ink">{lookName}</b>
        <p className="text-sn-md text-ink/70">{`${eventLabel} · Shortlist`}</p>
        <Sk className="h-[200px] w-[200px]" />
        <p className="text-sn-md text-ink/70">Making the QR…</p>
      </div>
    );
  } else if (made.s === 'ok') {
    // B6: the shipped QrCard (dark on white in both themes) + Make another.
    body = (
      <div className="grid gap-3" data-gown-share="done">
        <QrCard
          svg={made.svg}
          url={made.url}
          title={made.title}
          line={made.line}
          filename={`gown-design-${made.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
          data="gown-share"
          note={<>Scan to open this design in a chat with {load.data.shopName}.</>}
        />
        <ActionButton tone="neutral" icon={RefreshCw} label="Make another" onClick={() => setMade({ s: 'none' })} />
      </div>
    );
  } else {
    // B2 / B4: Design ▾ · Event ▾ · They join as — each with its name above (drawing B2).
    const { looks, eventTypes } = load.data;
    const picked = looks.find((l) => l.id === look) ?? null;
    const eventName = event === ANY_EVENT ? 'Any event' : eventTypes.find((t) => t.key === event)?.label ?? 'Pick an event';
    body = (
      <div className="grid gap-2" data-gown-share="ready">
        <Field name="Design">
          <PickMenu
            label="Design"
            value={look}
            options={looks.map((l) => ({ key: l.id, label: l.name }))}
            onPick={setLook}
            dataAttr="data-gown-share-look"
            className="flex w-full min-h-12 items-center gap-3 rounded-2xl bg-[color:var(--m-paper-2)] px-3 py-1.5 text-left"
            trigger={
              <>
                <LookThumb look={picked} />
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-sn-lg text-ink">{picked?.name ?? 'Pick a look'}</b>
                  <span className="block text-sn-md text-ink/70">From your looks</span>
                </span>
                <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-sn-accent" strokeWidth={1.9} />
              </>
            }
          />
        </Field>
        <Field name="Event">
          <PickMenu
            label="Event"
            value={event}
            options={[...eventTypes.map((t) => ({ key: t.key, label: t.label })), { key: ANY_EVENT, label: 'Any event' }]}
            onPick={setEvent}
            dataAttr="data-gown-share-event"
            className="flex w-full min-h-11 items-center gap-3 rounded-2xl bg-[color:var(--m-paper-2)] px-4 py-1.5 text-left"
            trigger={
              <>
                <b className="min-w-0 flex-1 truncate text-sn-lg text-ink">{eventName}</b>
                <ChevronDown aria-hidden className="h-4 w-4 shrink-0 text-sn-accent" strokeWidth={1.9} />
              </>
            }
          />
        </Field>
        {made.s === 'failed' ? (
          <p className="text-sn-md" role="alert" data-gown-share-failed="">
            {made.message}
          </p>
        ) : null}
      </div>
    );
    foot = (
      <div className="grid gap-2 border-t border-ink/10 px-4 pb-3 pt-2">
        {/* They join as, what that choice does, and the button: pinned together so the half-height sheet never cuts them. */}
        <Field name="They join as">
          <PillSelector label="They join as" value={as} options={JOIN_OPTIONS} onPick={(k) => setAs(k as ShareAs)} data="gown-share-as" />
        </Field>
        <p className="text-sn-md text-ink/75" data-gown-share-join-line="">{JOIN_LINE[as]}</p>
        <ActionButton tone="brand" main icon={QrCode} label={made.s === 'failed' ? 'Try again' : 'Make the QR'} onClick={make} disabled={!look} className="w-full" data-gown-share-make="" />
      </div>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} labelledById="gown-share-title" foot={foot ?? undefined}>
      <div className="grid gap-2 p-4 pt-1">
        {/* The house sheet title (drawing B2), the ✕ floating beside it. */}
        <h2 id="gown-share-title" className="pr-12 text-sn-2xl font-bold text-ink">
          Share a design
        </h2>
        {body}
      </div>
    </Sheet>
  );
}

/** A control's name above it (drawing B2: Design · Event · They join as). */
function Field({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <p className="text-sn-md font-semibold text-ink/80">{name}</p>
      {children}
    </div>
  );
}

/** The look's photo when the shop added one, else the design card's small gown figure, drawn from the look itself. */
function LookThumb({ look }: { look: GownShareRead['looks'][number] | null }) {
  return (
    <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-sn-sm bg-[color:var(--m-paper)] text-ink" data-gown-share-thumb={look?.photoUrl ? 'photo' : 'figure'}>
      {look?.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- the shop's own look photo, 40 px
        <img src={look.photoUrl} alt="" width={40} height={40} className="h-10 w-10 object-cover" />
      ) : (
        <GownSketch design={gownSketchConfig(look?.config)} className="h-9 w-7" />
      )}
    </span>
  );
}
