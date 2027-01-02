'use client';

/**
 * 👥 THE PEOPLE COLUMN — desktop only (event chapters slice 10; the prototype's "Desktop · 1440 and 1280": the day · the
 * opened chapter · the people). What needs you, every supplier and the chapters they serve, the coordinator, the
 * Host/MC, and Release — each a row, never a tab or a thumb strip.
 *
 * 🧭 SIMPLEST SCHEDULE (owner 3 Dec 2026, drawing `prototypes/schedule_simplest_2026-12-03/`):
 *   · NEEDS YOU lists the supplier requests and every booked supplier on no chapter, each with ONE neutral press —
 *     "Add to <the chapter their trade usually serves>" — that applies at once with Undo (the host's own assign,
 *     `set_supplier_where` from Suppliers › Booked, never a fork). No usual chapter → the press opens the chapters.
 *   · A name is read in full, wrapped — never cut (the church's long name, fault 16).
 *   · Release ▸ opens Release itself (fault 11), not Schedule settings.
 * A supplier with a chapter is a door: tap one to see the day as them (View as is Pro; on a Free event the row reads).
 * The phone shows Needs you in a sheet from the pinned row's "N need you ›" (`NeedsYou`, the same rows).
 */
import type { ReactNode } from 'react';
import { Plus, Volume2 } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { chapterSuppliers } from '@/lib/schedule-chapters';
import { initialsOf } from '@/lib/day-list';
import { formatCount } from '@/lib/format-number';
import { lensAllowed } from '@/lib/schedule-view-as';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import { useChapters } from './chapters-context';
import type { ReleaseState } from './announce-button';

const HEAD = 'pb-1 text-xs uppercase tracking-[0.06em] text-gold-deep';

/** "Not released" · "Released" · "Couldn’t read" — Release's state in a word (a failed read is said, never "Not released"). */
export function releaseWords(r: ReleaseState): string {
  if (r.kind === 'unread') return 'Couldn’t read';
  return r.releasedAt ? 'Released' : 'Not released';
}

function Face({ name, dashed = false }: { name: string; dashed?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid h-7 w-7 flex-none place-items-center rounded-full text-xs font-semibold ${dashed ? 'border border-dashed border-ink/35 text-ink/60' : 'bg-ink/[0.07] text-ink/75'}`}
    >
      {initialsOf(name)}
    </span>
  );
}

/** 📋 What needs you: the requests (handed up by the day) and the suppliers on no chapter, each with one press. */
export function NeedsYou({ needs }: { needs: ReactNode }) {
  const ch = useChapters();
  if (!ch) return null;
  const waiting = ch.needsChapter;
  if (!needs && waiting.length === 0) return <p className="text-sn-md text-ink/70">Nothing is waiting on you.</p>;
  return (
    <div data-people-needs-list="">
      {needs}
      <ul>
        {waiting.map((s) => (
          <li key={s.id} data-people-needs-chapter={s.id} className="flex min-h-14 flex-wrap items-center gap-2.5 border-b border-ink/10 py-2">
            <Face name={s.name} dashed />
            {/* In the narrow side column the press goes under the name: beside it, the name had one word to a line. */}
            <span className="min-w-0 flex-[1_1_9rem]">
              <span className="block text-sn-base font-semibold text-ink">{s.name}</span>
              <span className="block text-xs text-ink/70">Needs a chapter</span>
            </span>
            {ch.canEdit ? (
              s.chapterId ? (
                <ActionButton
                  tone="neutral"
                  icon={Plus}
                  label={`Add to ${s.chapterLabel}`}
                  data-people-add-to={s.chapterId}
                  onClick={() => ch.addToChapter(s.id, s.chapterId!)}
                  className="ml-auto shrink-0"
                />
              ) : ch.chapters.length > 0 ? (
                <PickMenu
                  label={`Add ${s.name} to`}
                  value=""
                  buttonText="Add to…"
                  options={ch.chapters.map((c) => ({ key: c.block_id, label: c.label }))}
                  onPick={(k) => ch.addToChapter(s.id, k)}
                  dataAttr="data-people-add-pick"
                  compact
                  dim
                />
              ) : null
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SchedulePeople({
  needs,
  release = null,
  onRelease,
}: {
  needs: ReactNode;
  /** 📣 Release's state; null = this person cannot release (the section is not drawn). */
  release?: ReleaseState | null;
  onRelease?: () => void;
}) {
  const ch = useChapters();
  if (!ch) return null;
  const onEvery = ch.suppliers.filter((s) => s.everyChapter);
  const hostIds = new Set((ch.viewAs?.data.suppliers ?? []).filter((s) => s.host).map((s) => s.vendor_id));
  const served = new Map<string, string[]>();
  for (const c of ch.chapters) {
    for (const s of chapterSuppliers(c, ch.moments, ch.tasks, ch.suppliers)) {
      if (s.everyChapter) continue;
      served.set(s.id, [...(served.get(s.id) ?? []), c.label]);
    }
  }
  const mayView = (id: string) => Boolean(ch.viewAs && lensAllowed(ch.viewAs.pro, { kind: 'supplier', vendorId: id, crew: null }));
  const row = (id: string, name: string, line: string, kind: string) => {
    const inner = (
      <>
        <Face name={name} />
        <span className="min-w-0">
          <span className="block text-sn-base font-semibold text-ink">{name}</span>
          <span className="block text-xs text-ink/70">{line}</span>
        </span>
      </>
    );
    return (
      <li key={`${kind}:${id}`}>
        {mayView(id) ? (
          <button
            type="button"
            data-people-row={id}
            onClick={() => ch.setLens({ kind: 'supplier', vendorId: id, crew: null })}
            className="sn-press flex min-h-12 w-full items-center gap-2.5 border-b border-ink/10 py-2 text-left"
          >
            {inner}
          </button>
        ) : (
          <div data-people-row={id} className="flex min-h-12 w-full items-center gap-2.5 border-b border-ink/10 py-2">
            {inner}
          </div>
        )}
      </li>
    );
  };
  const waitingIds = new Set(ch.needsChapter.map((n) => n.id));
  const plain = ch.suppliers.filter((s) => !s.everyChapter && !hostIds.has(s.id) && !waitingIds.has(s.id));
  const needCount = ch.needsChapter.length;
  return (
    <div className="space-y-5 font-sans" data-schedule-people-pane="">
      <section>
        <h3 className={HEAD}>Needs you{needCount > 0 ? ` · ${formatCount(needCount)}` : ''}</h3>
        <NeedsYou needs={needs} />
      </section>
      {plain.length > 0 ? (
        <section>
          <h3 className={HEAD}>Suppliers</h3>
          <ul>{plain.map((s) => row(s.id, s.name, served.get(s.id)?.join(' · ') ?? (ch.over ? 'No chapter' : 'No chapter yet'), 'sup'))}</ul>
        </section>
      ) : null}
      {onEvery.length > 0 || hostIds.size > 0 ? (
        <section>
          <h3 className={HEAD}>{hostIds.size > 0 ? 'Coordinator and Host / MC' : 'Coordinator'}</h3>
          <ul>
            {onEvery.map((s) => row(s.id, s.name, 'Every chapter', 'coord'))}
            {ch.suppliers.filter((s) => hostIds.has(s.id)).map((s) => row(s.id, s.name, 'Host / MC', 'host'))}
          </ul>
        </section>
      ) : null}
      {release ? (
        <section>
          <h3 className={HEAD}>Release</h3>
          <div className="flex min-h-14 items-center gap-2.5 border-b border-ink/10 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-sn-base font-semibold text-ink">Each guest’s full schedule</span>
              <span className="block text-xs text-ink/70" data-people-release-state="">
                {releaseWords(release)}
              </span>
            </span>
            <ActionButton tone="neutral" icon={Volume2} label="Release" onClick={() => onRelease?.()} data-people-release="" className="shrink-0" />
          </div>
        </section>
      ) : null}
    </div>
  );
}
