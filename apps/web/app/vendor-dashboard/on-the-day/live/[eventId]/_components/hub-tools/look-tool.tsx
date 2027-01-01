import type { ComponentType, SVGProps } from 'react';
import { Check } from 'lucide-react';
import { setTwo } from '@/app/vendor-dashboard/_components/set-two/parts';
import { formatCount } from '@/lib/format-number';
import { dayWords } from '@/lib/calendar-grid';
import { clockWords } from '@/lib/timeline';
import { checklistProgress, entryTemplateOf, isScoredTool, rowDay, rowDayNumber, rowMinute, runningOrder, type HubToolEntry } from '@/lib/hub-tool-entries';
import type { VendorSet } from '@/lib/vendor-sets';

/**
 * A HUB TOOL TO LOOK AT — the same rows as `entry-tools.tsx`, for somebody whose role reads the day and changes nothing
 * in it (a Helper; Event Crew without this event). No tick, count, add box or swipe is drawn, so none is dead: the page
 * says once who makes the changes (`DAY_ONLY_LOOKS`). One component for the six templates: what a row says differs, how
 * it is read does not.
 */

type Icon = ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number | string }>;

function Head({ icon: Ic, title, end }: { icon: Icon; title: string; end?: string }) {
  return (
    <h3 className="flex items-center gap-2">
      <Ic aria-hidden className="h-5 w-5 text-[color:var(--m-slate-2)]" strokeWidth={1.75} />
      <span className="min-w-0 flex-1">{title}</span>
      {end ? <span className="text-sn-md font-semibold tabular-nums text-[color:var(--m-slate-2)]">{end}</span> : null}
    </h3>
  );
}

export function LookTool({ toolKey, title, icon, entries }: { toolKey: string; title: string; icon: Icon; entries: readonly HubToolEntry[] }) {
  const template = entryTemplateOf(toolKey);
  const counts = template === 'counter' || isScoredTool(toolKey);
  const ticks = !counts && template !== 'ordered_list';
  const rows =
    template === 'live_timeline'
      ? runningOrder(entries, rowMinute).rows.map((r) => r.entry)
      : template === 'plan'
        ? runningOrder(entries, rowDayNumber).rows.map((r) => r.entry)
        : entries;
  const { done, total } = checklistProgress(entries);
  /** When a row is: the time of a live timeline, the day of a dated plan. */
  const when = (r: HubToolEntry): string | null => {
    if (template === 'live_timeline') {
      const at = rowMinute(r.qty);
      return at === null ? null : clockWords(at);
    }
    if (template === 'plan') {
      const day = rowDay(r.qty);
      return day ? dayWords(day) : 'No date';
    }
    return null;
  };
  return (
    <div data-hub-tool={toolKey} data-hub-tool-look="">
      <Head icon={icon} title={title} end={ticks && total > 0 ? `${formatCount(done)} of ${formatCount(total)} done` : undefined} />
      {rows.length === 0 ? <p data-hub-tool-empty="">Nothing on this list yet.</p> : null}
      <ul className="-mx-3">
        {rows.map((r) => {
          const sub = [when(r), r.note].filter(Boolean).join(' · ');
          return (
            <li key={r.id} className={setTwo.row} data-hub-tool-row="">
              <span className={setTwo.rowBody}>
                <b className={`${setTwo.rowTitle} ${ticks && r.done ? 'text-[color:var(--m-slate-2)] line-through' : ''}`}>{r.label}</b>
                {sub ? <span className={setTwo.rowSub}>{sub}</span> : null}
              </span>
              {counts ? <span className={`${setTwo.big} tabular-nums`}>{formatCount(r.qty)}</span> : null}
              {ticks && r.done ? <Check role="img" aria-label="Done" className="h-5 w-5 shrink-0 text-[color:var(--m-slate-2)]" strokeWidth={2.5} /> : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The act's sets, to look at: each set with its songs in order. */
export function LookSets({ title, icon, sets }: { title: string; icon: Icon; sets: readonly VendorSet[] }) {
  return (
    <div data-hub-tool="set_list" data-hub-tool-look="">
      <Head icon={icon} title={title} end={sets.length > 0 ? formatCount(sets.length) : undefined} />
      {sets.length === 0 ? <p data-hub-tool-empty="">No sets yet.</p> : null}
      <ul className="-mx-3">
        {sets.map((s) => (
          <li key={s.setId} className={setTwo.row}>
            <span className={setTwo.rowBody}>
              <b className={setTwo.rowTitle}>{s.name}</b>
              <span className="block text-sn-md text-[color:var(--m-slate-2)]">
                {[s.slotLabel, ...s.songs.map((x, i) => `${i + 1}. ${x.title}`)].join(' · ')}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
