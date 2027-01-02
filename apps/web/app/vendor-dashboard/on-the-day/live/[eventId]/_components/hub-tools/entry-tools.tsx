'use client';

/**
 * THE SIX ROW TEMPLATES — Checklist · Per-person sheet · Live timeline · Counter · Ordered list · Plan (dated) — one
 * component each, ONE shared row store, drawn for any hub tool record whose template they are (DECISION_LOG 2026-10-28 "HUB TOOLS (8 TEMPLATES)": "8
 * components fed by Admin › Categories › Hub tools, never per-service copies"; drawing `prototypes/hub_tools_working_2026-10-28/`).
 * 23 Nov: Tech rider (checklist) · Personalisation list (per-person) · Quantity vs guests (counter). 24 Nov: the Ordered
 * list (Chair schedule · Reservation slots · Brackets & scoring), ▲ ▼ like the Set list; Brackets keeps a score. Part 2:
 * the Live timeline (seven tools — the time on the left, the NOW row, "Next ›" ticks it, Back un-ticks the last) and the
 * dated Plan (the Wellness plan — a date and the activity in plain words, no note). A row's time or day is read ONLY
 * through `rowMinute` / `hhmmOf` / `rowDay` (`lib/hub-tool-entries.ts`), never as the raw `qty`.
 *
 * Every press writes through the ONE dispatcher (`hubToolEntry`, on-the-day/actions.ts) at once; the row moves first and
 * comes back with a plain reason when the write is refused. A row leaves by its swipe, with Undo (owner 2026-11-03:
 * "SWIPE LEFT TO DELETE ON EVERY LIST ROW — NO VISIBLE ✕ ON ROWS"). `save` is the dispatcher unless a lab hands one in.
 */
import { useEffect, useRef, useState, type ComponentType, type SVGProps } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronLeft, ChevronRight, Minus, Pencil, Plus } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { FormRows, TypedRow } from '@/app/_components/form-row';
import { TimeRow } from '@/app/_components/form-row-time';
import { DateRow } from '@/app/_components/form-row-date';
import { dayWords } from '@/lib/calendar-grid';
import { clockWords } from '@/lib/timeline';
import { SwipeToDelete } from '@/app/_components/swipe-to-delete';
import { deleteWithUndo } from '@/app/_components/undo/delete-with-undo';
import { setTwo } from '@/app/vendor-dashboard/_components/set-two/parts';
import { formatCount } from '@/lib/format-number';
import {
  ENTRY_LABEL_MAX,
  ENTRY_NOTE_MAX,
  ENTRY_QTY_MAX,
  checklistProgress,
  counterModel,
  dayQty,
  hhmmOf,
  initialsOf,
  minuteQty,
  rowDay,
  rowDayNumber,
  rowMinute,
  runningOrder,
  type HubToolEntry,
} from '@/lib/hub-tool-entries';
import { hubToolEntry, type HubToolEntryResult } from '../../../../actions';

type Icon = ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number | string }>;
export type HubToolSave = (eventId: string, input: unknown) => Promise<HubToolEntryResult>;

type Common = {
  eventId: string;
  toolKey: string;
  title: string;
  icon: Icon;
  initial: readonly HubToolEntry[];
  /** The dispatcher; a lab hands in its own so the tool runs on sample data. */
  save?: HubToolSave;
};

const tempId = () => `tmp_${Math.random().toString(36).slice(2, 10)}`;

/** The row store every template shares: optimistic, reverting, with one plain error line. */
function useEntries(eventId: string, initial: readonly HubToolEntry[], save: HubToolSave) {
  const [rows, setRows] = useState<HubToolEntry[]>(() => [...initial]);
  const [error, setError] = useState<string | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  async function write(input: Record<string, unknown>, undo: () => void): Promise<HubToolEntryResult> {
    setError(null);
    let res: HubToolEntryResult;
    try {
      res = await save(eventId, input);
    } catch {
      res = { ok: false, error: 'That didn’t save — check your signal and try again.' };
    }
    if (!res.ok) {
      undo();
      setError(res.error);
    }
    return res;
  }

  function add(fields: { toolKey: string; label: string; note?: string; qty?: number }) {
    const id = tempId();
    const row: HubToolEntry = { id, label: fields.label, note: fields.note ?? '', done: false, qty: fields.qty ?? 0 };
    setRows((r) => [...r, row]);
    void write({ op: 'add', ...fields }, () => setRows((r) => r.filter((x) => x.id !== id))).then((res) => {
      if (res.ok && res.entryId) setRows((r) => r.map((x) => (x.id === id ? { ...x, id: res.entryId! } : x)));
    });
  }

  function patch(id: string, next: Partial<HubToolEntry>, input: Record<string, unknown>) {
    const before = rowsRef.current.find((x) => x.id === id);
    if (!before || id.startsWith('tmp_')) return;
    setRows((r) => r.map((x) => (x.id === id ? { ...x, ...next } : x)));
    void write({ ...input, entryId: id }, () => setRows((r) => r.map((x) => (x.id === id ? before : x))));
  }

  function remove(row: HubToolEntry) {
    if (row.id.startsWith('tmp_')) return;
    let at = -1;
    deleteWithUndo({
      label: `“${row.label}” removed`,
      hide: () => {
        at = rowsRef.current.findIndex((x) => x.id === row.id);
        setRows((r) => r.filter((x) => x.id !== row.id));
      },
      restore: () =>
        setRows((r) => {
          if (r.some((x) => x.id === row.id)) return r;
          const next = [...r];
          next.splice(at < 0 ? next.length : Math.min(at, next.length), 0, row);
          return next;
        }),
      commit: () => save(eventId, { op: 'remove', entryId: row.id }),
      failed: `Couldn’t remove “${row.label}”. It’s back — try again.`,
    });
  }

  return { eventId, save, rows, setRows, error, setError, write, add, patch, remove };
}

/** The tool's head: its mark, its name, and its one count. */
function ToolHead({ icon: Ic, title, end }: { icon: Icon; title: string; end?: string }) {
  return (
    <h3 className="flex items-center gap-2">
      <Ic aria-hidden className="h-5 w-5 text-[color:var(--m-slate-2)]" strokeWidth={1.75} />
      <span className="min-w-0 flex-1">{title}</span>
      {end ? <span className="text-sn-md font-semibold tabular-nums text-[color:var(--m-slate-2)]">{end}</span> : null}
    </h3>
  );
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? (
    <p role="alert" className="!mb-1 !mt-2 !text-[color:rgb(var(--color-danger))]" data-hub-tool-error="">
      {error}
    </p>
  ) : null;
}

/**
 * The add box every template ends with — the ONE Field template (`TypedRow`, owner 1 Nov 2026), as the domain and
 * category add boxes draw it: it follows what is typed (`onType`), ⏎ ENTER ADDS (`onEnter`, "ENTER STILL ADDS IN ONE-LINE
 * ADD BOXES"), and the button beside it adds too. A per-person sheet asks a second line (what to write).
 */
function AddRow({
  name,
  placeholder,
  second,
  onAdd,
  addWord = 'Add',
  when,
}: {
  name: string;
  placeholder: string;
  /** A second line (the per-person sheet's "what to write"). */
  second?: string;
  /** `at` is the picked time ("14:05") or day ("2026-11-28") when the box asks one; '' otherwise. */
  onAdd: (label: string, note: string, at: string) => void;
  addWord?: string;
  /** A time or a day the row needs before it adds (the live timeline · the dated Plan). */
  when?: WhenAsk;
}) {
  const [label, setLabel] = useState('');
  const [note, setNote] = useState('');
  const [at, setAt] = useState('');
  const [round, setRound] = useState(0);
  const ready = (l: string) => l.trim() !== '' && (!when || at !== '');
  const submit = (typed?: string) => {
    const l = (typed ?? label).trim();
    if (!ready(l)) return;
    onAdd(l, note.trim(), at);
    setLabel('');
    setNote('');
    setAt('');
    setRound((n) => n + 1); // a fresh, empty row for the next one
  };
  return (
    <div className="mt-3" data-hub-tool-add="">
      <FormRows width="wide" key={round}>
        {when ? <WhenRow ask={when} value={at} onKeep={setAt} onType={setAt} data={`hub-tool-add-${when.kind}`} /> : null}
        <TypedRow
          name={name}
          value={label}
          empty={placeholder}
          placeholder={placeholder}
          maxLength={ENTRY_LABEL_MAX}
          onType={setLabel}
          onKeep={(t) => setLabel(t)}
          onEnter={second ? undefined : (t) => submit(t)}
          data="hub-tool-add-label"
        />
        {second ? (
          <TypedRow
            name={second}
            value={note}
            empty="Optional"
            placeholder={second}
            maxLength={ENTRY_NOTE_MAX}
            onType={setNote}
            onKeep={(t) => setNote(t)}
            onEnter={() => submit()}
            data="hub-tool-add-note"
          />
        ) : null}
      </FormRows>
      <div className="mt-2 flex justify-end">
        <ActionButton tone="brand" icon={Plus} label={addWord} onClick={() => submit()} disabled={!ready(label)} data-hub-tool-add-button="" />
      </div>
    </div>
  );
}

/** The tick every checklist and per-person row leads with (44 px press). */
function Tick({ done, label, onPress }: { done: boolean; label: string; onPress: () => void }) {
  return (
    <button
      type="button"
      onClick={onPress}
      aria-pressed={done}
      aria-label={done ? `Mark “${label}” not done` : `Mark “${label}” done`}
      className="grid h-11 w-11 shrink-0 place-items-center"
      data-hub-tool-tick={done ? 'on' : 'off'}
    >
      <span
        className={`grid h-6 w-6 place-items-center rounded-md border transition-colors duration-sn-micro ${
          done ? 'border-transparent bg-sn-accent text-sn-on-accent' : 'border-[color:var(--m-line)] text-transparent'
        }`}
      >
        <Check aria-hidden className="h-4 w-4" strokeWidth={2.5} />
      </span>
    </button>
  );
}

/**
 * A row being edited in place — the ONE Field template again: each line keeps (and saves) when it is kept, and Done
 * closes the editor.
 */
function EditRow({
  row,
  first,
  second,
  when,
  onSave,
  onDone,
}: {
  row: HubToolEntry;
  /** The first line's name (default: Name beside a second line, else Item). */
  first?: string;
  second?: string;
  /** The row's time or day, kept on its own (the live timeline · the dated Plan). */
  when?: { ask: WhenAsk; value: string; onKeep: (v: string) => void };
  onSave: (label: string, note: string) => void;
  onDone: () => void;
}) {
  return (
    <div className="px-3 py-2" data-hub-tool-edit="">
      <FormRows width="wide">
        {when ? <WhenRow ask={when.ask} value={when.value} onKeep={when.onKeep} data={`hub-tool-edit-${when.ask.kind}`} /> : null}
        <TypedRow
          name={first ?? (second ? 'Name' : 'Item')}
          value={row.label}
          maxLength={ENTRY_LABEL_MAX}
          required
          onKeep={(t) => {
            if (t.trim() && t.trim() !== row.label) onSave(t.trim(), row.note);
          }}
          data="hub-tool-edit-label"
        />
        {second ? (
          <TypedRow
            name={second}
            value={row.note}
            empty="Optional"
            maxLength={ENTRY_NOTE_MAX}
            onKeep={(t) => {
              if (t.trim() !== row.note) onSave(row.label, t.trim());
            }}
            data="hub-tool-edit-note"
          />
        ) : null}
      </FormRows>
      <div className="mt-2 flex justify-end">
        <ActionButton tone="ok" icon={Check} label="Done" onClick={onDone} data-hub-tool-edit-done="" />
      </div>
    </div>
  );
}

// ── ① CHECKLIST ────────────────────────────────────────────────────────────

export function ChecklistTool({ eventId, toolKey, title, icon, initial, save = hubToolEntry, placeholder, empty }: Common & { placeholder: string; empty: string }) {
  const { rows, error, add, patch, remove } = useEntries(eventId, initial, save);
  const [editing, setEditing] = useState<string | null>(null);
  const { done, total } = checklistProgress(rows);
  return (
    <div data-hub-tool={toolKey} data-hub-template="checklist">
      <ToolHead icon={icon} title={title} end={total > 0 ? `${formatCount(done)} of ${formatCount(total)} ready` : undefined} />
      {rows.length === 0 ? <p data-hub-tool-empty="">{empty}</p> : null}
      <ul className="-mx-3">
        {rows.map((r) =>
          editing === r.id ? (
            <li key={r.id}>
              <EditRow
                row={r}
                onDone={() => setEditing(null)}
                onSave={(label) => patch(r.id, { label }, { op: 'edit', label, note: r.note })}
              />
            </li>
          ) : (
            <SwipeToDelete key={r.id} as="li" label={`Remove “${r.label}”`} word="Remove" onDelete={() => remove(r)} radiusClass="" surfaceClass="bg-frame">
              <div className={`${setTwo.row} !gap-1 !py-0`} data-hub-tool-row="">
                <Tick done={r.done} label={r.label} onPress={() => patch(r.id, { done: !r.done }, { op: 'tick', done: !r.done })} />
                <span className={`min-w-0 flex-1 text-sn-lg ${r.done ? 'text-[color:var(--m-slate-2)] line-through' : 'text-ink'}`}>{r.label}</span>
                <ActionButton tone="neutral" iconOnly icon={Pencil} label="Edit" name={`Edit “${r.label}”`} onClick={() => setEditing(r.id)} />
              </div>
            </SwipeToDelete>
          ),
        )}
      </ul>
      <ErrorLine error={error} />
      <AddRow name="What you need" placeholder={placeholder} onAdd={(label) => add({ toolKey, label })} />
    </div>
  );
}

// ── ② PER-PERSON SHEET ─────────────────────────────────────────────────────

export function PerPersonTool({
  eventId,
  toolKey,
  title,
  icon,
  initial,
  save = hubToolEntry,
  second,
  empty,
}: Common & { second: string; empty: string }) {
  const { rows, error, add, patch, remove } = useEntries(eventId, initial, save);
  const [editing, setEditing] = useState<string | null>(null);
  const { done, total } = checklistProgress(rows);
  return (
    <div data-hub-tool={toolKey} data-hub-template="per_person">
      <ToolHead icon={icon} title={title} end={total > 0 ? `${formatCount(done)} of ${formatCount(total)} done` : undefined} />
      {rows.length === 0 ? <p data-hub-tool-empty="">{empty}</p> : null}
      <ul className="-mx-3">
        {rows.map((r) =>
          editing === r.id ? (
            <li key={r.id}>
              <EditRow
                row={r}
                second={second}
                onDone={() => setEditing(null)}
                onSave={(label, note) => patch(r.id, { label, note }, { op: 'edit', label, note })}
              />
            </li>
          ) : (
            <SwipeToDelete key={r.id} as="li" label={`Remove ${r.label}`} word="Remove" onDelete={() => remove(r)} radiusClass="" surfaceClass="bg-frame">
              <div className={`${setTwo.row} !gap-1 !py-0`} data-hub-tool-row="">
                <Tick done={r.done} label={r.label} onPress={() => patch(r.id, { done: !r.done }, { op: 'tick', done: !r.done })} />
                <span aria-hidden className={`${setTwo.rowIcon} mr-2 text-sn-sm font-bold`}>
                  {initialsOf(r.label)}
                </span>
                <span className={setTwo.rowBody}>
                  <b className={`${setTwo.rowTitle} ${r.done ? 'text-[color:var(--m-slate-2)] line-through' : ''}`}>{r.label}</b>
                  {r.note ? <span className={setTwo.rowSub}>{r.note}</span> : null}
                </span>
                <ActionButton tone="neutral" iconOnly icon={Pencil} label="Edit" name={`Edit ${r.label}`} onClick={() => setEditing(r.id)} />
              </div>
            </SwipeToDelete>
          ),
        )}
      </ul>
      <ErrorLine error={error} />
      <AddRow name="Name" placeholder="Their name" second={second} addWord="Add person" onAdd={(label, note) => add({ toolKey, label, note })} />
    </div>
  );
}

// ── ④ COUNTER — against the guests coming ──────────────────────────────────

/** How long a run of ＋ / − presses waits before it is written as one number. */
const COUNT_SETTLE_MS = 400;

/** An answer that hasn't come by now counts as "we don't know", and the number is read again. */
const COUNT_ANSWER_MS = 12_000;
const COUNT_READ_AGAIN_MS = [1_200, 4_000] as const;

/**
 * ＋ / − on a row's count — the Counter's and a scored Ordered list's: the number moves at once, and what was pressed is
 * sent once the presses settle, as "so many more", one send at a time per row. The answer says what stands, with anybody
 * else's count in it. When a send is refused, or no answer comes (it may have landed all the same), the number is READ
 * again and what stands is shown: never guessed. Leaving the page sends what still waits.
 */
function useCountSteps({ eventId, save, setRows, setError }: Pick<ReturnType<typeof useEntries>, 'eventId' | 'save' | 'setRows' | 'setError'>) {
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const waiting = useRef(new Map<string, number>());
  const sending = useRef(new Set<string>());

  /** The dispatcher's answer, or null when none came. */
  async function ask(id: string, by: number): Promise<HubToolEntryResult | null> {
    let late: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        save(eventId, { op: 'step', entryId: id, by }),
        new Promise<null>((r) => {
          late = setTimeout(() => r(null), COUNT_ANSWER_MS);
        }),
      ]);
    } catch {
      return null;
    } finally {
      clearTimeout(late);
    }
  }

  /** What stands on the server, plus what this phone has not sent yet. */
  function show(id: string, qty: number) {
    const stands = Math.max(0, qty + (waiting.current.get(id) ?? 0));
    setRows((r) => r.map((x) => (x.id === id ? { ...x, qty: stands } : x)));
  }

  async function readAgain(id: string): Promise<number | null> {
    for (const wait of COUNT_READ_AGAIN_MS) {
      await new Promise((r) => setTimeout(r, wait));
      const now = await ask(id, 0);
      if (now?.ok && now.qty !== undefined) return now.qty;
    }
    return null;
  }

  async function send(id: string) {
    timers.current.delete(id);
    if (sending.current.has(id)) return;
    sending.current.add(id);
    setError(null);
    for (let by = waiting.current.get(id) ?? 0; by !== 0; by = waiting.current.get(id) ?? 0) {
      const carried = by;
      waiting.current.delete(id);
      const res = await ask(id, carried);
      if (res?.ok) {
        if (res.qty !== undefined) show(id, res.qty);
        continue;
      }
      setError(res ? res.error : 'No answer came back. Checking the count…');
      const stands = await readAgain(id);
      if (stands !== null) {
        show(id, stands);
        if (!res) setError('The signal dropped. The count you see is the one that’s saved.');
      } else if (res) {
        setRows((r) => r.map((x) => (x.id === id ? { ...x, qty: Math.max(0, x.qty - carried) } : x)));
      } else {
        setError('We couldn’t check this count. Check your signal, then reload before you go on.');
      }
    }
    sending.current.delete(id);
  }
  const latest = useRef(send);
  latest.current = send;

  useEffect(() => {
    const t = timers.current;
    return () =>
      t.forEach((x, id) => {
        clearTimeout(x);
        void latest.current(id);
      });
  }, []);

  return function step(row: HubToolEntry, by: number) {
    if (row.id.startsWith('tmp_')) return;
    const next = Math.max(0, Math.min(ENTRY_QTY_MAX, row.qty + by));
    if (next === row.qty) return;
    setRows((r) => r.map((x) => (x.id === row.id ? { ...x, qty: next } : x)));
    waiting.current.set(row.id, (waiting.current.get(row.id) ?? 0) + (next - row.qty));
    const t = timers.current.get(row.id);
    if (t) clearTimeout(t);
    timers.current.set(row.id, setTimeout(() => void send(row.id), COUNT_SETTLE_MS));
  };
}

export function CounterTool({
  eventId,
  toolKey,
  title,
  icon,
  initial,
  save = hubToolEntry,
  attending,
  placeholder,
  empty,
}: Common & {
  /** The coming guests — the page's ONE headcount read (the Headcount row's own number); null = couldn't read. */
  attending: number | null;
  placeholder: string;
  empty: string;
}) {
  const entries = useEntries(eventId, initial, save);
  const { rows, error, add, remove } = entries;
  const step = useCountSteps(entries);

  return (
    <div data-hub-tool={toolKey} data-hub-template="counter">
      {/* The coming count is drawn ONCE, in the page's Headcount row; the counter compares against it and never repeats it (root map: one fact, shown once). */}
      <ToolHead icon={icon} title={title} end={attending == null ? 'guests: couldn’t read' : undefined} />
      {rows.length === 0 ? <p data-hub-tool-empty="">{empty}</p> : null}
      <ul className="-mx-3">
        {rows.map((r) => {
          const m = counterModel(r.qty, attending);
          return (
            <SwipeToDelete key={r.id} as="li" label={`Remove ${r.label}`} word="Remove" onDelete={() => remove(r)} radiusClass="" surfaceClass="bg-frame">
              <div className="px-3 py-3" data-hub-tool-row="" data-hub-counter={r.qty}>
                <div className="flex items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-sn-lg">{r.label}</b>
                    <span className="block text-sn-md text-[color:var(--m-slate-2)]" data-hub-counter-gap={m.gap?.kind ?? 'unread'}>
                      {m.base == null
                        ? 'Guests coming couldn’t be read — the count is still yours.'
                        : m.gap!.kind === 'even'
                          ? 'Exactly one each for the guests coming'
                          : m.gap!.kind === 'short'
                            ? `${formatCount(m.gap!.by)} short of the guests coming`
                            : `${formatCount(m.gap!.by)} more than the guests coming`}
                    </span>
                  </span>
                  <span className={`${setTwo.big} tabular-nums`} aria-live="polite">
                    {formatCount(r.qty)}
                  </span>
                </div>
                {m.pct != null ? (
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[color:var(--m-line)]" aria-hidden>
                    <div
                      className="h-full rounded-full bg-sn-accent transition-[width] duration-sn-micro"
                      style={{ width: `${m.pct}%` }}
                    />
                  </div>
                ) : null}
                <div className="mt-2 flex items-center justify-end gap-2">
                  <ActionButton tone="neutral" icon={Minus} label="Less" name={`One less ${r.label}`} disabled={r.qty === 0} onClick={() => step(r, -1)} data-hub-counter-step="minus" />
                  <ActionButton tone="brand" filled icon={Plus} label="More" name={`One more ${r.label}`} onClick={() => step(r, 1)} data-hub-counter-step="plus" />
                </div>
              </div>
            </SwipeToDelete>
          );
        })}
      </ul>
      <ErrorLine error={error} />
      <AddRow name="What you’re counting" placeholder={placeholder} addWord="Count it" onAdd={(label) => add({ toolKey, label, qty: 0 })} />
    </div>
  );
}

// ── ⑤ ORDERED LIST — rows in order, one place up or down (the Set list's ▲ ▼) ────────────────────────────────────

/** Swap two rows by id — the move, and its undo. */
function swapIds(rows: readonly HubToolEntry[], a: string, b: string): HubToolEntry[] {
  const i = rows.findIndex((x) => x.id === a);
  const j = rows.findIndex((x) => x.id === b);
  if (i < 0 || j < 0) return [...rows];
  const next = [...rows];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

export function OrderedListTool({
  eventId,
  toolKey,
  title,
  icon,
  initial,
  save = hubToolEntry,
  first,
  placeholder,
  second,
  empty,
  scored = false,
}: Common & {
  /** The add box's first line (what a row is: a name, a slot, a team). */
  first: string;
  placeholder: string;
  /** The second line (a call time, a note, a group). */
  second: string;
  empty: string;
  /** Brackets & scoring: each row keeps a score (`qty`) with ＋ / −. */
  scored?: boolean;
}) {
  const entries = useEntries(eventId, initial, save);
  const { rows, setRows, error, write, add, patch, remove } = entries;
  const step = useCountSteps(entries);
  const [editing, setEditing] = useState<string | null>(null);

  /** One place up or down: the row moves at once; a refused write moves it back. */
  function move(row: HubToolEntry, dir: 'up' | 'down') {
    if (row.id.startsWith('tmp_')) return;
    const i = rows.findIndex((x) => x.id === row.id);
    const j = dir === 'up' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= rows.length) return;
    const other = rows[j]!.id;
    setRows((r) => swapIds(r, row.id, other));
    void write({ op: 'move', entryId: row.id, dir }, () => setRows((r) => swapIds(r, row.id, other)));
  }

  return (
    <div data-hub-tool={toolKey} data-hub-template="ordered_list">
      <ToolHead icon={icon} title={title} end={rows.length > 0 ? `${formatCount(rows.length)} in order` : undefined} />
      {rows.length === 0 ? <p data-hub-tool-empty="">{empty}</p> : null}
      <ul className="-mx-3">
        {rows.map((r, i) =>
          editing === r.id ? (
            <li key={r.id}>
              <EditRow
                row={r}
                first={first}
                second={second}
                onDone={() => setEditing(null)}
                onSave={(label, note) => patch(r.id, { label, note }, { op: 'edit', label, note })}
              />
            </li>
          ) : (
            <SwipeToDelete key={r.id} as="li" label={`Remove “${r.label}”`} word="Remove" onDelete={() => remove(r)} radiusClass="" surfaceClass="bg-frame">
              <div className="px-3 py-1" data-hub-tool-row="" data-hub-order={i + 1}>
                <div className="flex min-h-14 min-w-0 items-center gap-2">
                  <span aria-hidden className={`${setTwo.rowIcon} text-sn-sm font-bold tabular-nums`}>
                    {formatCount(i + 1)}
                  </span>
                  <span className={setTwo.rowBody}>
                    <b className={setTwo.rowTitle}>{r.label}</b>
                    {r.note ? <span className={setTwo.rowSub}>{r.note}</span> : null}
                  </span>
                  {scored ? (
                    <span className={`${setTwo.big} tabular-nums`} aria-live="polite" data-hub-score={r.qty}>
                      {formatCount(r.qty)}
                    </span>
                  ) : null}
                  {!scored ? <MoveButtons row={r} first={i === 0} last={i === rows.length - 1} onMove={move} /> : null}
                  {!scored ? <ActionButton tone="neutral" iconOnly icon={Pencil} label="Edit" name={`Edit “${r.label}”`} onClick={() => setEditing(r.id)} /> : null}
                </div>
                {scored ? (
                  <div className="flex items-center justify-end gap-2 pb-2">
                    <ActionButton tone="neutral" iconOnly icon={Minus} label="Less" name={`One point less for ${r.label}`} disabled={r.qty === 0} onClick={() => step(r, -1)} data-hub-score-step="minus" />
                    <ActionButton tone="brand" filled iconOnly icon={Plus} label="More" name={`One point more for ${r.label}`} onClick={() => step(r, 1)} data-hub-score-step="plus" />
                    <MoveButtons row={r} first={i === 0} last={i === rows.length - 1} onMove={move} />
                    <ActionButton tone="neutral" iconOnly icon={Pencil} label="Edit" name={`Edit “${r.label}”`} onClick={() => setEditing(r.id)} />
                  </div>
                ) : null}
              </div>
            </SwipeToDelete>
          ),
        )}
      </ul>
      <ErrorLine error={error} />
      <AddRow name={first} placeholder={placeholder} second={second} addWord="Add" onAdd={(label, note) => add({ toolKey, label, note, qty: scored ? 0 : undefined })} />
    </div>
  );
}

function MoveButtons({ row, first, last, onMove }: { row: HubToolEntry; first: boolean; last: boolean; onMove: (row: HubToolEntry, dir: 'up' | 'down') => void }) {
  return (
    <>
      <ActionButton tone="neutral" iconOnly icon={ArrowUp} label="Up" name={`Move “${row.label}” up`} disabled={first} onClick={() => onMove(row, 'up')} data-hub-move="up" />
      <ActionButton tone="neutral" iconOnly icon={ArrowDown} label="Down" name={`Move “${row.label}” down`} disabled={last} onClick={() => onMove(row, 'down')} data-hub-move="down" />
    </>
  );
}

// ── ③ LIVE TIMELINE — rows by the time they happen; NOW is the first not done, "Next ›" ticks it ────────────────────

/** "When" on an add box or an edited row: a time (the live timeline) or a day (the dated Plan). */
type WhenAsk = { kind: 'time' | 'day'; name: string };

function WhenRow({ ask, value, onKeep, onType, data }: { ask: WhenAsk; value: string; onKeep: (v: string) => void; onType?: (v: string) => void; data: string }) {
  return ask.kind === 'time' ? (
    <TimeRow name={ask.name} value={value} empty="Pick a time" onKeep={(t) => onKeep(t)} onType={onType} data={data} />
  ) : (
    <DateRow name={ask.name} value={value || null} empty="Pick a date" onKeep={(d) => onKeep(d)} data={data} />
  );
}

/** The NOW (or NEXT) mark on the row the day is at — the drawing's pill. */
function AtMark({ word }: { word: string }) {
  return (
    <span className="shrink-0 rounded-full bg-sn-accent px-2 py-0.5 text-sn-2xs font-bold tracking-wide text-sn-on-accent" data-hub-at="">
      {word}
    </span>
  );
}

export function LiveTimelineTool({
  eventId,
  toolKey,
  title,
  icon,
  initial,
  save = hubToolEntry,
  first,
  placeholder,
  second,
  empty,
}: Common & {
  /** What a row is (a pick-up, a stop, a cue). */
  first: string;
  placeholder: string;
  /** The second line (a route, the song, who triggers it). */
  second: string;
  empty: string;
}) {
  const { rows, error, add, patch, remove } = useEntries(eventId, initial, save);
  const [editing, setEditing] = useState<string | null>(null);
  const run = runningOrder(rows, rowMinute);
  const now = run.rows.find((x) => x.now)?.entry ?? null;
  const lastDone = [...run.rows].reverse().find((x) => x.entry.done)?.entry ?? null;
  const tick = (row: HubToolEntry, done: boolean) => patch(row.id, { done }, { op: 'tick', done });

  return (
    <div data-hub-tool={toolKey} data-hub-template="live_timeline">
      <ToolHead
        icon={icon}
        title={title}
        end={run.total === 0 ? undefined : run.nowId ? `${formatCount(run.done)} of ${formatCount(run.total)} done` : 'All done'}
      />
      {rows.length === 0 ? <p data-hub-tool-empty="">{empty}</p> : null}
      <ul className="-mx-3">
        {run.rows.map(({ entry: r, when, now: isNow }) =>
          editing === r.id ? (
            <li key={r.id}>
              <EditRow
                row={r}
                first={first}
                second={second}
                when={{
                  ask: { kind: 'time', name: 'Time' },
                  value: hhmmOf(r.qty),
                  onKeep: (t) => {
                    const qty = minuteQty(t);
                    if (qty !== null && t !== hhmmOf(r.qty)) patch(r.id, { qty }, { op: 'count', qty });
                  },
                }}
                onDone={() => setEditing(null)}
                onSave={(label, note) => patch(r.id, { label, note }, { op: 'edit', label, note })}
              />
            </li>
          ) : (
            <SwipeToDelete key={r.id} as="li" label={`Remove “${r.label}”`} word="Remove" onDelete={() => remove(r)} radiusClass="" surfaceClass="bg-frame">
              <div
                className={`flex min-h-14 items-center gap-2.5 px-3 py-1 transition-opacity duration-sn-micro ${isNow ? 'bg-sn-accent/10' : ''} ${r.done ? 'opacity-50' : ''}`}
                data-hub-tool-row=""
                data-hub-timeline-row={isNow ? 'now' : r.done ? 'done' : 'ahead'}
              >
                <span className={`w-16 shrink-0 whitespace-nowrap text-sn-md font-bold tabular-nums ${isNow ? 'text-sn-accent' : 'text-ink'}`} data-hub-time="">
                  {when === null ? '—' : clockWords(when)}
                </span>
                <span className={setTwo.rowBody}>
                  <b className={setTwo.rowTitle}>{r.label}</b>
                  {r.note ? <span className={setTwo.rowSub}>{r.note}</span> : null}
                </span>
                {isNow ? <AtMark word="NOW" /> : null}
                <ActionButton tone="neutral" iconOnly icon={Pencil} label="Edit" name={`Edit “${r.label}”`} onClick={() => setEditing(r.id)} />
              </div>
            </SwipeToDelete>
          ),
        )}
      </ul>
      {run.total > 0 ? (
        <div className="mt-3 flex justify-end gap-2">
          <ActionButton
            tone="neutral"
            icon={ChevronLeft}
            label="Back"
            name={lastDone ? `Back to “${lastDone.label}”` : 'Back'}
            disabled={!lastDone}
            onClick={() => lastDone && tick(lastDone, false)}
            data-hub-timeline="back"
          />
          <ActionButton
            tone="brand"
            filled
            icon={ChevronRight}
            label="Next"
            name={now ? `Done with “${now.label}” — next` : 'Next'}
            disabled={!now}
            onClick={() => now && tick(now, true)}
            data-hub-timeline="next"
          />
        </div>
      ) : null}
      <ErrorLine error={error} />
      <AddRow
        name={first}
        placeholder={placeholder}
        second={second}
        when={{ kind: 'time', name: 'Time' }}
        onAdd={(label, note, at) => {
          const qty = minuteQty(at);
          if (qty !== null) add({ toolKey, label, note, qty });
        }}
      />
    </div>
  );
}

// ── ⑥ PLAN, DATED — the Wellness plan: sessions by their day, the activity in plain words, ticked when done ─────────

export function DatedPlanTool({
  eventId,
  toolKey,
  title,
  icon,
  initial,
  save = hubToolEntry,
  first,
  placeholder,
  empty,
}: Common & { first: string; placeholder: string; empty: string }) {
  const { rows, error, add, patch, remove } = useEntries(eventId, initial, save);
  const [editing, setEditing] = useState<string | null>(null);
  const run = runningOrder(rows, rowDayNumber);

  return (
    <div data-hub-tool={toolKey} data-hub-template="plan">
      <ToolHead icon={icon} title={title} end={run.total > 0 ? `${formatCount(run.done)} of ${formatCount(run.total)} done` : undefined} />
      {rows.length === 0 ? <p data-hub-tool-empty="">{empty}</p> : null}
      <ul className="-mx-3">
        {run.rows.map(({ entry: r, now: isNext }) => {
          const day = rowDay(r.qty);
          return editing === r.id ? (
            <li key={r.id}>
              <EditRow
                row={r}
                first={first}
                when={{
                  ask: { kind: 'day', name: 'Date' },
                  value: day ?? '',
                  onKeep: (d) => {
                    const qty = dayQty(d);
                    if (qty !== null && d !== day) patch(r.id, { qty }, { op: 'count', qty });
                  },
                }}
                onDone={() => setEditing(null)}
                onSave={(label) => patch(r.id, { label }, { op: 'edit', label, note: '' })}
              />
            </li>
          ) : (
            <SwipeToDelete key={r.id} as="li" label={`Remove “${r.label}”`} word="Remove" onDelete={() => remove(r)} radiusClass="" surfaceClass="bg-frame">
              <div className={`${setTwo.row} !gap-1 !py-0`} data-hub-tool-row="" data-hub-plan-row={isNext ? 'next' : r.done ? 'done' : 'ahead'}>
                <Tick done={r.done} label={r.label} onPress={() => patch(r.id, { done: !r.done }, { op: 'tick', done: !r.done })} />
                <span className={setTwo.rowBody}>
                  <b className={`${setTwo.rowTitle} ${r.done ? 'text-[color:var(--m-slate-2)] line-through' : ''}`}>{r.label}</b>
                  <span className={setTwo.rowSub} data-hub-day="">
                    {day ? dayWords(day) : 'No date'}
                  </span>
                </span>
                {isNext ? <AtMark word="NEXT" /> : null}
                <ActionButton tone="neutral" iconOnly icon={Pencil} label="Edit" name={`Edit “${r.label}”`} onClick={() => setEditing(r.id)} />
              </div>
            </SwipeToDelete>
          );
        })}
      </ul>
      <ErrorLine error={error} />
      <AddRow
        name={first}
        placeholder={placeholder}
        when={{ kind: 'day', name: 'Date' }}
        addWord="Add session"
        onAdd={(label, _note, at) => {
          const qty = dayQty(at);
          if (qty !== null) add({ toolKey, label, qty });
        }}
      />
    </div>
  );
}
