'use client';

/**
 * 📱 CREW FOR THE DAY — Hub › Crew (owner 2026-10-29, DECISION_LOG "CREW JOIN THE SUPPLIER'S EVENT HUB BY QR — AND SEE
 * ONLY THE EVENT HUB"; prototype `hubCrew`): the phones on this event's crew, each with its state and role — a waiting
 * phone with **Allow**, an allowed one with its role ▾ (Member · Helper · Remove) — and the event's ONE crew QR with
 * Share · Save · Show. A forwarded QR admits nobody: every new phone waits here for the Allow. The pass ends after the
 * event by itself (the database's rule, not this screen's).
 *
 * 🗂 A row is a tap (owner 2026-11-04, "crew row opens what Member / Helper get"; prototype v59 `crewSheet`): it opens a
 * sheet with what the phone's role gets on the crew's Event Hub (`crewRoleGets` — the crew page's own rule), the other
 * role beside it, and its Role ▾ (Member · Helper · Remove from the crew) — the same writes as the row's own ▾.
 *
 * Every press writes on the caller's own session (`lib/crew-writes.ts` — the database is the boundary) and answers in
 * the row; a refused one says why and the row goes back.
 */
import { Fragment, useEffect, useRef, useState, useTransition } from 'react';
import { Check, Expand, QrCode, Share } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { Explain } from '@/app/_components/explain';
import { Sheet } from '@/app/_components/sheet';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { ChosenRow, FormRows } from '@/app/_components/form-row';
import { CREW_ROLE_LABEL, crewRoleGets, crewRowLine, crewToolsWords, type CrewRole, type CrewStatus } from '@/lib/crew-pass';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { changeCrew, type CrewChange } from '@/lib/crew-writes';
import { notThrough } from '@/lib/not-through';

export type CrewPanelPass = { passId: string; name: string; role: CrewRole; status: CrewStatus };
/** How often the open crew list asks the server again while its QR is live (the waiting phone's own beat). */
export const CREW_LIST_REASK_MS = 15_000;

export type CrewPanelQr = { url: string; svg: string; endsWords: string };

export function CrewPanel({
  shopId,
  eventId,
  eventName,
  coordinator,
  qr,
  passes,
  unreadable = false,
}: {
  /** The shop whose crew this is — the writes name it; the database checks the caller is its admin. */
  shopId: string;
  eventId: string;
  eventName: string;
  /** Is the shop the coordinator trade? Only then does a crew phone get the scanner — the words follow it. */
  coordinator: boolean;
  /** The event's crew QR, drawn server-side — null when it has not been made yet. */
  qr: CrewPanelQr | null;
  passes: readonly CrewPanelPass[];
  /** The crew read was refused — said, never an empty crew. */
  unreadable?: boolean;
}) {
  const [rows, setRows] = useState<readonly CrewPanelPass[]>(passes);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [showing, setShowing] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const router = useRouter();
  // 🔁 THE LIST FOLLOWS THE SERVER (QA walk, 15 Dec 2026). `rows` was seeded from `passes` once and never again, so the
  // re-read after every save below — and any later one — was drawn into nothing: a phone that scanned the QR while this
  // page was open stayed invisible (its owner looking at "waiting for Allow") until the supplier left the page and
  // came back. A fresh server answer is now taken, except while a save of ours is still on its way (its own optimistic
  // row must not flicker back); it is taken the moment that save settles.
  const drawnPasses = useRef(passes);
  useEffect(() => {
    if (pending || drawnPasses.current === passes) return;
    drawnPasses.current = passes;
    setRows(passes);
  }, [passes, pending]);
  // While the crew QR is live, ask again every 15 s — only while the page is looked at — so a phone that just scanned
  // shows up with its Allow. The same beat the waiting phone itself keeps (`app/join/crew/[token]` CrewWaitingRefresh).
  const liveQr = qr !== null && !unreadable;
  useEffect(() => {
    if (!liveQr) return;
    const id = setInterval(() => {
      // one-render: keep (retry) — nothing was written here; the crew list re-asks whether a new phone is waiting.
      if (document.visibilityState === 'visible') router.refresh();
    }, CREW_LIST_REASK_MS);
    return () => clearInterval(id);
  }, [liveQr, router]);
  const write = async (change: CrewChange) => {
    const res = await changeCrew(createClient(), shopId, eventId, change);
    // one-render: keep (client-write) — a browser-side table write answered nothing to render; re-read the crew list.
    if (res.ok) router.refresh();
    return res;
  };

  const decide = (p: CrewPanelPass, next: Partial<Pick<CrewPanelPass, 'status' | 'role'>>) => {
    const before = rows;
    setRows(rows.map((r) => (r.passId === p.passId ? { ...r, ...next } : r)));
    setError(null);
    start(async () => {
      // 📶 A dropped request is a refusal like any other: the row goes back and the line says why (never the error page).
      const res = await write({
        kind: 'decide',
        passId: p.passId,
        status: next.status === 'allowed' || next.status === 'removed' ? next.status : undefined,
        role: next.role,
      }).catch(notThrough);
      if (!res.ok) {
        setRows(before);
        setError(res.error);
      }
    });
  };
  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setError(null);
    start(async () => {
      const res = await fn().catch(notThrough);
      if (!res.ok) setError(res.error);
    });
  };
  const share = async () => {
    if (!qr) return;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: `Crew QR · ${eventName}`, url: qr.url });
        return;
      }
      await navigator.clipboard.writeText(qr.url);
      setNote('Link copied — send it to your crew.');
    } catch {
      /* the share sheet was closed — nothing to say */
    }
  };
  const save = () => {
    if (!qr) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([qr.svg], { type: 'image/svg+xml' }));
    a.download = `crew-qr-${eventName.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const live = rows.filter((r) => r.status !== 'removed');
  const removed = rows.filter((r) => r.status === 'removed');
  const opened = live.find((r) => r.passId === openId) ?? null;

  return (
    <div data-hub-crew="">
      <div className="flex items-center justify-between gap-2 pt-4">
        <p className="home-k2">Crew for the day</p>
        <Explain title="Crew for the day">
          Your crew scan the QR with any phone and land on your Hub for this event only — just the tools their
          role allows. Member = {crewToolsWords('member', coordinator)}; Helper = {crewToolsWords('helper', coordinator)}.
          {coordinator ? '' : ' The seat scanner is for a coordinator’s crew.'} No Today, Clients, Shop or money. A new
          phone waits for your Allow; the pass ends after the event.
        </Explain>
      </div>
      {error ? (
        <p role="alert" className="py-2 text-[13px] font-semibold text-[rgb(var(--color-danger))]">
          {error}
        </p>
      ) : null}
      {unreadable ? (
        <p className="py-3 text-[14px] text-[color:var(--m-slate-2)]">Couldn’t load your crew — try again in a moment.</p>
      ) : live.length === 0 && qr ? (
        <p className="py-3 text-[14px] text-[color:var(--m-slate-2)]">No phones yet — show them the QR below.</p>
      ) : null}
      {live.map((p) => (
        <div key={p.passId} className="flex min-h-14 items-center gap-3 border-b border-ink/10 py-2" data-crew-pass={p.status}>
          <span aria-hidden className="grid h-9 w-9 flex-none place-items-center rounded-full bg-sn-accent/10 text-[12px] font-semibold text-ink">
            {initials(p.name)}
          </span>
          {/* 🗂 The row's name and line are its tap — what this phone's role gets, in a sheet. */}
          <button
            type="button"
            onClick={() => setOpenId(p.passId)}
            aria-haspopup="dialog"
            className="sn-press min-w-0 flex-1 text-left"
            data-crew-row-open=""
          >
            <span className="block truncate text-[15px] text-ink">{p.name}</span>
            {/* The line WRAPS, never truncates: at 390 px the role ▾ and Allow leave it ~130 px, and "Wants to join ·
                Helper · scanner only" cut to "Helpe…" hid the one thing the Allow is deciding. It breaks only between
                its parts, so a line never starts on a "·". */}
            <span className={`block text-[13px] leading-snug ${p.status === 'waiting' ? 'text-[rgb(var(--color-warn))]' : 'text-[rgb(var(--color-ok))]'}`} data-crew-line="">
              {crewRowLine(p.status, p.role, coordinator)
                .split(' · ')
                .map((part, i, all) => (
                  <Fragment key={i}>
                    <span className="whitespace-nowrap">{i < all.length - 1 ? `${part} ·` : part}</span>
                    {i < all.length - 1 ? ' ' : null}
                  </Fragment>
                ))}
            </span>
          </button>
          <PickMenu
            label={`${p.name}’s role`}
            value={p.role}
            buttonText={CREW_ROLE_LABEL[p.role]}
            compact
            dataAttr="data-crew-role"
            options={[
              { key: 'member', label: CREW_ROLE_LABEL.member, hint: crewToolsWords('member', coordinator) },
              { key: 'helper', label: CREW_ROLE_LABEL.helper, hint: crewToolsWords('helper', coordinator) },
              { key: 'remove', label: 'Remove from the crew', hint: 'This phone leaves the Hub now' },
            ]}
            onPick={(k) => (k === 'remove' ? decide(p, { status: 'removed' }) : decide(p, { role: k as CrewRole }))}
          />
          {p.status === 'waiting' ? (
            <ActionButton tone="brand" main icon={Check} label="Allow" name={`Allow ${p.name}`} disabled={pending} onClick={() => decide(p, { status: 'allowed' })} />
          ) : null}
        </div>
      ))}
      {opened ? <CrewRowSheet pass={opened} coordinator={coordinator} pending={pending} onClose={() => setOpenId(null)} decide={(next) => {
        if (next.status === 'removed') setOpenId(null);
        decide(opened, next);
      }} /> : null}
      {/* 🔎 The thumb row's crew search (`HubThumbRow`) hides the rows that do not match; this says so when none is left. */}
      <p hidden className="py-3 text-[14px] text-[color:var(--m-slate-2)]" data-crew-none="">
        No one on this crew matches — a phone joins by the QR below.
      </p>

      {qr ? (
        <div className="mt-4 rounded-[var(--m-r-lg)] bg-[color:var(--m-paper-2)] p-4 text-center" data-crew-qr="">
          <div className="qr-slot mx-auto w-[220px] max-w-full rounded-xl bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr.svg }} />
          <p className="mt-2 text-[15px] font-medium text-ink">Crew QR · {eventName}</p>
          <p className="text-[13px] text-[color:var(--m-slate-2)]">One per event · they scan, you tap Allow · {qr.endsWords}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <ActionButton tone="brand" main icon={Share} label="Share" onClick={() => void share()} />
            <ActionButton tone="neutral" icon={Share} label="Save" onClick={save} />
            <ActionButton tone="neutral" icon={Expand} label="Show" onClick={() => setShowing(true)} />
          </div>
          {note ? <p className="pt-2 text-[13px] text-[color:var(--m-slate-2)]">{note}</p> : null}
          <div className="mt-2 flex justify-center">
            <PickMenu
              label="Crew QR"
              value={null}
              buttonText="More"
              compact
              dataAttr="data-crew-qr-more"
              options={[
                { key: 'replace', label: 'Replace the QR', hint: 'The printed one stops working; phones already in stay in' },
                { key: 'off', label: 'Turn the crew QR off', hint: 'Every phone on the crew leaves the Hub' },
              ]}
              onPick={(k) => run(() => write({ kind: k === 'replace' ? 'replace' : 'off' }))}
            />
          </div>
          <Sheet open={showing} onClose={() => setShowing(false)} labelledById="crew-qr-show" rise>
            <div className="px-5 pb-8 pt-5 text-center">
              <h2 id="crew-qr-show" className="text-[18px] font-medium text-ink">
                Crew QR · {eventName}
              </h2>
              <div className="qr-slot mx-auto mt-4 w-[320px] max-w-full rounded-xl bg-white p-3 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr.svg }} />
              <p className="mt-3 text-[13px] text-[color:var(--m-slate-2)]">Hold it up — each phone that scans waits for your Allow.</p>
            </div>
          </Sheet>
        </div>
      ) : unreadable ? null : (
        <div className="mt-4 rounded-[var(--m-r-lg)] bg-[color:var(--m-paper-2)] p-4 text-center" data-crew-qr="none">
          <QrCode aria-hidden className="mx-auto h-8 w-8 text-[color:var(--m-slate-2)]" strokeWidth={1.5} />
          <p className="mt-2 text-[15px] font-medium text-ink">No crew QR yet</p>
          <p className="text-[13px] text-[color:var(--m-slate-2)]">Make one for this event — your crew scan it with any phone.</p>
          <div className="mt-3 flex justify-center">
            <ActionButton tone="brand" main icon={QrCode} label="Make the crew QR" disabled={pending} onClick={() => run(() => write({ kind: 'make' }))} />
          </div>
        </div>
      )}

      {removed.length > 0 ? (
        <div className="pt-3" data-crew-removed="">
          <p className="home-k2">Removed</p>
          {removed.map((p) => (
            <div key={p.passId} className="flex min-h-12 items-center gap-3 border-b border-ink/10 py-1.5">
              <span className="min-w-0 flex-1 truncate text-[14px] text-[color:var(--m-slate-2)]">{p.name}</span>
              <ActionButton tone="neutral" quiet icon={Check} label="Let back in" name={`Let ${p.name} back in`} disabled={pending} onClick={() => decide(p, { status: 'allowed' })} />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** 🗂 What this phone's role gets — the row's sheet. The role's own list first, the other role in one line under it. */
function CrewRowSheet({
  pass,
  coordinator,
  pending,
  onClose,
  decide,
}: {
  pass: CrewPanelPass;
  coordinator: boolean;
  pending: boolean;
  onClose: () => void;
  decide: (next: Partial<Pick<CrewPanelPass, 'status' | 'role'>>) => void;
}) {
  const gets = crewRoleGets(pass.role, coordinator);
  const other: CrewRole = pass.role === 'member' ? 'helper' : 'member';
  return (
    <Sheet open onClose={onClose} labelledById="crew-row-sheet" rise>
      <div className="px-5 pb-6 pt-5" data-crew-row-sheet={pass.role}>
        <h2 id="crew-row-sheet" className="pr-12 text-[17px] font-semibold text-ink">
          {pass.name}
        </h2>
        <p className="text-[13px] text-[color:var(--m-slate-2)]">{crewRowLine(pass.status, pass.role, coordinator)}</p>
        <p className="home-k2 pt-4">What a {CREW_ROLE_LABEL[pass.role]} gets</p>
        <ul className="pt-1" data-crew-gets="">
          {gets.opens.map((line) => (
            <li key={line} className="flex gap-2 border-b border-ink/10 py-2 text-[14px] leading-snug text-ink">
              <Check aria-hidden className="mt-0.5 h-4 w-4 flex-none text-[rgb(var(--color-ok))]" strokeWidth={2} />
              <span>{line}</span>
            </li>
          ))}
        </ul>
        <p className="pt-2 text-[13px] leading-snug text-[color:var(--m-slate-2)]">{gets.never}</p>
        <p className="pt-2 text-[13px] leading-snug text-[color:var(--m-slate-2)]" data-crew-gets-other="">
          A {CREW_ROLE_LABEL[other]} gets {crewToolsWords(other, coordinator)}.
        </p>
        <FormRows width="wide">
          <ChosenRow
            name="Role"
            label={`${pass.name}’s role`}
            value={pass.role}
            options={[
              { key: 'member', label: CREW_ROLE_LABEL.member, hint: crewToolsWords('member', coordinator) },
              { key: 'helper', label: CREW_ROLE_LABEL.helper, hint: crewToolsWords('helper', coordinator) },
              { key: 'remove', label: 'Remove from the crew', hint: 'This phone leaves the Hub now' },
            ]}
            onPick={(k) => (k === 'remove' ? decide({ status: 'removed' }) : decide({ role: k as CrewRole }))}
            dataAttr="data-crew-row-role"
          />
        </FormRows>
        {pass.status === 'waiting' ? (
          <div className="mt-4 flex flex-wrap gap-2">
            <ActionButton tone="brand" main icon={Check} label="Allow" name={`Allow ${pass.name}`} disabled={pending} onClick={() => decide({ status: 'allowed' })} />
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}

function initials(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (w.length === 0) return '·';
  if (w.length === 1) return w[0]!.slice(0, 2).toUpperCase();
  return (w[0]![0]! + w[w.length - 1]![0]!).toUpperCase();
}
