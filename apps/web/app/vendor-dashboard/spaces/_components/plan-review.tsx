'use client';

/**
 * 📐 "HERE IS WHAT WE READ" — the review of a read floor plan (owner 5 Dec 2026, "Approve as drawn"; drawing specs
 * `prototypes/venue_blueprint_upload_2026-12-05/index.html` screens 3a · 3b · 4a · 4b · 6; DECISION_LOG 2026-12-05
 * "VENUES READ A FLOOR PLAN INTO SPACES").
 *
 *   · The plan drawn back (halls, airwalls dashed, doors numbered, the foyer grey), then one row per hall: name, size
 *     with where it came from (Written · From the scale bar · From your length · You typed it), doors, fixed things,
 *     and an Add switch. A press on a hall opens its sheet to fix (name, floor size, Connects to, every door, fixed).
 *   · No sizes read → "One length you know": a wall ▾ and its metres; every size is worked out from it. Never guessed.
 *   · Add these halls stays off, with its reason under it, until every hall switched on has a size and no doors clash.
 *   · Nothing is saved here. The parent saves with ONE dispatcher step (`op: 'addFromPlan'`).
 *
 * Pure edits come from `lib/floor-plan-read.ts`, so the screen and its tests agree. Every control is shipped:
 * Sheet · FormRows · TypedRow · ChosenRow · SwitchRow · ActionButton · ShopNotice · ShopPill · LockedFeature.
 */
import { useId, useMemo, useState } from 'react';
import { Check, ChevronLeft, Plus, RotateCw } from 'lucide-react';
import { Sheet } from '@/app/_components/sheet';
import { ActionButton } from '@/components/action-button';
import { ChosenRow, FormRows, SwitchRow, TypedRow } from '@/app/_components/form-row';
import { LockedFeature } from '@/app/_components/lock/locked-feature';
import { ShopNotice, ShopPill } from '../../_components/kit';
import {
  FIXED_WORDS,
  PLAN_WORDS,
  SIZE_FROM_WORDS,
  applyOneLength,
  clashLineFor,
  clashWords,
  cleanMetres,
  doorClashes,
  drawPlan,
  hallTail,
  namesShort,
  joinedWords,
  lengthChoices,
  parseMetres,
  readyToAdd,
  setPartner,
  sizeShort,
  sqmWords,
  workedOutWords,
  type FloorPlanRead,
  type ReadDoor,
  type SizeFrom,
} from '@/lib/floor-plan-read';
import { ALONGS, WALLS, type Along, type Wall } from '@/lib/space-tables';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { paidNeed } from './space-sheet';
import styles from './read-plan.module.css';

const SOURCE_TONE: Record<SizeFrom, 'success' | 'ink' | 'warn'> = { written: 'success', scale: 'success', length: 'ink', typed: 'ink', none: 'warn' };

export function SourceMark({ from }: { from: SizeFrom }) {
  return (
    <ShopPill tone={SOURCE_TONE[from]} className="ml-1 align-middle">
      {SIZE_FROM_WORDS[from]}
    </ShopPill>
  );
}

/** The drawing's head on every floor-plan screen (2a–4b, the hall sheet): ‹ · the title over its line. Drawn as the
 *  Sheet's own `head`, so it stays put while the body scrolls. */
export function PlanHead({ id, title, line, onBack, backLabel = 'Back' }: { id: string; title: string; line: string; onBack: () => void; backLabel?: string }) {
  return (
    <div className="flex min-h-14 items-start gap-1 border-b border-ink/10 bg-frame px-2 py-1.5" data-read-plan-head="">
      <button type="button" onClick={onBack} aria-label={backLabel} className="sn-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink" data-read-plan-back="">
        <ChevronLeft aria-hidden className="h-5 w-5" strokeWidth={2} />
      </button>
      <div className="min-w-0 pt-2.5">
        <h2 id={id} className="text-sn-xl font-semibold leading-tight text-ink">
          {title}
        </h2>
        <p className="text-sn-md text-ink/70">{line}</p>
      </div>
    </div>
  );
}

export function PlanReview({
  read,
  setRead,
  askedLength,
  workedFrom,
  onWorkedFrom,
  proOpen,
  givenNames,
  planPrice,
  pending,
  refusal,
  onAdd,
  onReadAgain,
}: {
  read: FloorPlanRead;
  setRead: (next: FloorPlanRead) => void;
  /** The read had no size when it came in: "One length you know" stays on screen (so a length can be changed). */
  askedLength: boolean;
  /** The one length the venue gave (metres), once it was applied. */
  workedFrom: number | null;
  onWorkedFrom: (metres: number) => void;
  /** Every paid plan (or the paywall off): the read names are kept. Below Plus they are given (Hall001 …). */
  proOpen: boolean;
  /** Below Plus: the generic name each hall switched on will get, in order (`namesForRun`). */
  givenNames: readonly string[];
  planPrice: string | null;
  pending: boolean;
  /** Why the last save was refused (which step), drawn here: nothing half-made stays. */
  refusal: string | null;
  onAdd: () => void;
  onReadAgain: () => void;
}) {
  const [hallOpen, setHallOpen] = useState<number | null>(null);
  const [lengthKey, setLengthKey] = useState<string>('');
  const [typed, setTyped] = useState('');
  const choices = useMemo(() => lengthChoices(read), [read]);
  const pick = lengthKey || choices.find((c) => c.key.startsWith('front:'))?.key || '';
  const ready = readyToAdd(read);
  const drawn = drawPlan(read);
  const halls = read.halls.map((h, i) => [h, i] as const).filter(([h]) => !h.area);
  const areas = read.halls.map((h, i) => [h, i] as const).filter(([h]) => h.area);
  const onOrder = read.halls.map((h, i) => [h, i] as const).filter(([h]) => h.add).map(([, i]) => i);
  const givenFor = (i: number) => (proOpen ? null : givenNames[onOrder.indexOf(i)] ?? null);

  const applyLength = (key: string, text: string) => {
    const metres = parseMetres(text);
    if (metres === null) return;
    setRead(applyOneLength(read, key, metres));
    onWorkedFrom(metres);
  };

  // Drawing 4a: while no hall has a size, the halls are one row ("Quezon 1 · 2 · 3 · Sizes: waiting for one length");
  // a press opens each (to switch one off), and a length gives them their own rows (4b).
  const [each, setEach] = useState(false);
  const waiting = askedLength && workedFrom === null && !each && halls.length > 1 && halls.every(([h]) => h.widthM === null);

  const toggle = (i: number) => setRead({ ...read, halls: read.halls.map((h, k) => (k === i ? { ...h, add: !h.add } : h)) });

  return (
    <div data-plan-review="" className="space-y-1">
      {askedLength && workedFrom === null ? (
        <ShopNotice tone="warn" role="status">
          <b className="block">{PLAN_WORDS.noSizesTitle}</b>
          {PLAN_WORDS.noSizesLine}
        </ShopNotice>
      ) : null}
      {askedLength && workedFrom !== null ? (
        <ShopNotice tone="success" role="status">
          <b className="block">{workedOutWords(workedFrom)}</b>
          Check each one. Change any you know.
        </ShopNotice>
      ) : null}
      {read.notRead.length > 0 ? (
        <ul className="list-disc pl-5 text-sn-md text-ink/70" data-plan-not-read="">
          {read.notRead.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      ) : null}

      <div className={styles.cols}>
        <div>
          {drawn ? <PlanDrawing drawn={drawn} /> : null}
          {drawn ? (
            <div className={`${styles.legend} text-sn-sm text-ink/70`}>
              <span>
                <i className={`${styles.dot} ${styles.dotMain}`} />
                Main door
              </span>
              <span>
                <i className={`${styles.dot} ${styles.dotService}`} />
                Service door
              </span>
              <span>
                <i className={styles.dash} />
                Airwall
              </span>
              {drawn.fixed.some((f) => f.kind === 'pillar') ? (
                <span>
                  <i className={`${styles.dot} ${styles.dotFix}`} />
                  Pillar
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        <div>
          {askedLength ? (
            <FormRows width="wide" data="plan-one-length">
              <p className="pt-3 text-sn-sm font-semibold uppercase tracking-widest text-ink/70">{PLAN_WORDS.oneLength}</p>
              <ChosenRow
                name={PLAN_WORDS.whichWall}
                line={PLAN_WORDS.whichWallLine}
                value={pick}
                options={choices.map((c) => ({ key: c.key, label: c.label }))}
                onPick={(k) => {
                  setLengthKey(k);
                  if (typed) applyLength(k, typed);
                }}
                dataAttr="data-plan-length-wall"
              />
              <TypedRow
                name={PLAN_WORDS.itsLength}
                value={typed}
                inputMode="numeric"
                maxLength={6}
                empty="Metres"
                note={PLAN_WORDS.itsLengthLine}
                clean={(t) => t.replace(/[^\d.,]/g, '')}
                check={(t) => (t && parseMetres(t) === null ? 'Metres, more than 0 and up to 500.' : null)}
                onKeep={(t) => {
                  setTyped(t);
                  applyLength(pick, t);
                }}
              />
            </FormRows>
          ) : null}

          <ul className="mt-1" data-plan-halls="">
            {waiting ? (
              <li className="flex min-h-14 items-center gap-3 border-t border-ink/10 py-1.5" data-plan-halls-waiting="">
                <button type="button" className="sn-press min-w-0 flex-1 text-left" onClick={() => setEach(true)} aria-expanded={false}>
                  <span className="block text-sn-lg font-medium text-ink">{namesShort(halls.map(([h]) => h.name))}</span>
                  <span className="block text-sn-md text-ink/70">{PLAN_WORDS.waiting}</span>
                </button>
                <ShopPill tone="warn">{SIZE_FROM_WORDS.none}</ShopPill>
              </li>
            ) : null}
            {(waiting ? [] : halls).map(([h, i]) => (
              <li key={i} className="flex min-h-14 items-center gap-3 border-t border-ink/10 py-1.5" data-plan-hall={i} data-plan-hall-on={h.add ? 'on' : 'off'}>
                <button type="button" className="sn-press min-w-0 flex-1 text-left" onClick={() => setHallOpen(i)} aria-haspopup="dialog">
                  <span className={`block text-sn-lg font-medium ${h.add ? 'text-ink' : 'text-ink/60'}`}>
                    {givenFor(i) ? (
                      <>
                        {givenFor(i)} <span className="text-ink/50">· {h.name}</span>
                      </>
                    ) : (
                      h.name
                    )}
                  </span>
                  <span className="block truncate text-sn-md text-ink/70">
                    {sizeShort(h)}
                    <SourceMark from={h.from} />
                    {hallTail(read, i) ? ` · ${hallTail(read, i)}` : ''}
                  </span>
                </button>
                <PlainSwitch on={h.add} label={`Add ${h.name}`} onChange={() => toggle(i)} />
              </li>
            ))}
            {(waiting ? [] : areas).map(([h, i]) => (
              <li key={i} className="flex min-h-14 items-center gap-3 border-t border-ink/10 py-1.5" data-plan-area={i} data-plan-hall-on={h.add ? 'on' : 'off'}>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sn-lg font-medium ${h.add ? 'text-ink' : 'text-ink/60'}`}>{h.name}</span>
                  <span className="block truncate text-sn-md text-ink/70">
                    {h.widthM !== null ? `${sizeShort(h)} · ` : ''}not a hall{hallTail(read, i) ? ` · ${hallTail(read, i)}` : ''}
                  </span>
                </span>
                <PlainSwitch on={h.add} label={`Add the ${h.name.toLowerCase()} as a space`} onChange={() => toggle(i)} />
              </li>
            ))}
            {(waiting ? [] : read.joined).map((g, gi) => (
              <li key={g.join('-')} className="flex min-h-14 items-center gap-3 border-t border-ink/10 py-1.5" data-plan-joined={g.join('+')}>
                <span className="min-w-0 flex-1">
                  <span className="block text-sn-lg font-medium text-ink">Joined</span>
                  <span className="block truncate text-sn-md text-ink/70">Airwalls: {joinedWords(read, g)}</span>
                </span>
                <PlainSwitch
                  on={!read.joinedOff.includes(gi)}
                  label="Offer them joined"
                  onChange={() => setRead({ ...read, joinedOff: read.joinedOff.includes(gi) ? read.joinedOff.filter((x) => x !== gi) : [...read.joinedOff, gi] })}
                />
              </li>
            ))}
          </ul>

          {refusal ? (
            <ShopNotice tone="danger" role="alert" className="mt-3">
              {refusal}
            </ShopNotice>
          ) : null}

          <div className="mt-4 flex flex-col gap-2 lg:flex-row-reverse lg:items-center">
            <ActionButton
              tone="brand"
              main
              icon={Plus}
              label={PLAN_WORDS.addThese}
              className="!h-11 w-full lg:w-auto lg:flex-1"
              disabled={!ready.ok || pending}
              onClick={onAdd}
              data-plan-add=""
            />
            {!ready.ok ? (
              <p className="text-center text-sn-md text-ink/70" data-plan-why="">
                {ready.why}
              </p>
            ) : null}
            <ActionButton tone="brand" quiet icon={RotateCw} label={PLAN_WORDS.readAgain} className="!h-11 w-full lg:w-auto" disabled={pending} onClick={onReadAgain} data-plan-read-again="" />
          </div>
        </div>
      </div>

      {hallOpen !== null && read.halls[hallOpen] ? (
        <HallSheet
          key={hallOpen}
          read={read}
          i={hallOpen}
          setRead={setRead}
          onClose={() => setHallOpen(null)}
          proOpen={proOpen}
          given={givenFor(hallOpen)}
          planPrice={planPrice}
        />
      ) : null}
    </div>
  );
}

/** The plan drawn back (drawing screen 3a): halls tinted, airwalls dashed, doors numbered, unknown sizes "? × ? m". */
function PlanDrawing({ drawn }: { drawn: NonNullable<ReturnType<typeof drawPlan>> }) {
  const tints = [styles.hall0, styles.hall1, styles.hall2];
  let n = 0;
  return (
    <svg className={styles.plan} viewBox={`0 0 ${drawn.w} ${drawn.h}`} role="img" aria-label="The plan as we read it: halls, airwalls dashed, doors numbered" data-plan-drawing="">
      {drawn.halls.map((h) => (
        <rect key={`r${h.i}`} className={h.area ? styles.area : tints[n++ % 3]} x={h.x} y={h.y} width={h.w} height={h.h} />
      ))}
      {drawn.halls.map((h) => (
        <rect key={`w${h.i}`} className={styles.wall} x={h.x} y={h.y} width={h.w} height={h.h} />
      ))}
      {drawn.airwalls.map((a, k) => (
        <g key={`a${k}`}>
          {/* The shared wall under an airwall is lifted first, so the dashes read as a partition, not a wall. */}
          <line className={styles.airBed} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} />
          <line className={styles.air} x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} />
        </g>
      ))}
      {drawn.fixed.map((f, k) =>
        f.kind === 'pillar' ? (
          <circle key={`f${k}`} className={styles.fix} cx={f.x} cy={f.y} r={4} />
        ) : (
          <g key={`f${k}`}>
            <rect className={styles.fixBox} x={f.x} y={f.y} width={f.w} height={f.h} rx={2} />
            {f.w >= 30 && f.h >= 12 ? (
              <text className={styles.mute} x={f.x + f.w / 2} y={f.y + f.h / 2 + 3} textAnchor="middle">
                {FIXED_WORDS[f.kind]}
              </text>
            ) : null}
          </g>
        ),
      )}
      {drawn.back ? (
        <text className={styles.mute} x={drawn.w / 2} y={14} textAnchor="middle">
          {drawn.back}
        </text>
      ) : null}
      {drawn.halls.map((h) => (
        <g key={`t${h.i}`}>
          <text className={h.area ? styles.mute : styles.name} x={h.x + h.w / 2} y={h.y + h.h / 2 - (h.area ? 0 : 4)} textAnchor="middle">
            {h.area ? `${h.name}${h.known ? ` · ${h.size}` : ''}` : h.name}
          </text>
          {h.area ? null : (
            <text className={h.known ? styles.mute : styles.unknown} x={h.x + h.w / 2} y={h.y + h.h / 2 + 10} textAnchor="middle">
              {h.size}
            </text>
          )}
        </g>
      ))}
      {drawn.doors.map((d) => (
        <g key={`d${d.no}`} data-plan-door={d.no}>
          <circle className={d.clash ? styles.doorClash : d.kind === 'main' ? styles.doorMain : styles.doorService} cx={d.x} cy={d.y} r={7} />
          <text className={styles.doorNo} x={d.x} y={d.y + 3} textAnchor="middle">
            {d.no}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** The house switch on its own, at a row's right edge (a hall row's Add) — the same button and track as `SwitchRow`. */
function PlainSwitch({ on, label, onChange }: { on: boolean; label: string; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onChange} className={SWITCH_BUTTON} data-plan-switch={on ? 'on' : 'off'}>
      <SwitchTrack on={on} />
    </button>
  );
}

const DOOR_KIND_OPTIONS = [
  { key: 'main', label: 'Main' },
  { key: 'service', label: 'Service' },
  { key: 'none', label: 'Not a door' },
];

/** One hall's sheet (drawing screens 3a sheet · 3b): fix the name, the size, Connects to, each door, fixed things. */
function HallSheet({
  read,
  i,
  setRead,
  onClose,
  proOpen,
  given,
  planPrice,
}: {
  read: FloorPlanRead;
  i: number;
  setRead: (next: FloorPlanRead) => void;
  onClose: () => void;
  proOpen: boolean;
  given: string | null;
  planPrice: string | null;
}) {
  const headingId = useId();
  const h = read.halls[i]!;
  const doors = read.doors.filter((d) => d.hall === i);
  const clashes = doorClashes(read.doors, read.halls).filter((c) => c.hall === i);
  const others = read.halls.map((x, k) => [x, k] as const).filter(([x, k]) => k !== i && !x.area);
  const metres = (t: string) => t.replace(/[^\d.,]/g, '').slice(0, 6);

  const setHall = (patch: Partial<typeof h>) => setRead({ ...read, halls: read.halls.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  const setDoor = (no: number, patch: Partial<ReadDoor>) => setRead({ ...read, doors: read.doors.map((d) => (d.no === no ? { ...d, ...patch } : d)) });
  const setSide = (side: 'widthM' | 'lengthM', t: string) => {
    const m = cleanMetres(Number(t.replace(',', '.')));
    const next = { ...h, [side]: t.trim() ? m : null };
    const both = next.widthM !== null && next.lengthM !== null;
    setHall({ [side]: next[side], from: both ? 'typed' : 'none' });
  };

  return (
    <Sheet open onClose={onClose} labelledById={headingId} rise page full head={<PlanHead id={headingId} title={h.name} line={PLAN_WORDS.hallLine} onBack={onClose} />}>
      <div className="px-5 pb-6 pt-4" data-plan-hall-sheet={i}>
        {clashes.map((c, k) => (
          <ShopNotice key={`${c.wall}-${c.along}`} tone="warn" role="status" className={k === 0 ? undefined : 'mt-3'}>
            <b className="block">{clashWords(c)}</b>
            Move one. We keep three places per wall.
          </ShopNotice>
        ))}

        <div className="mt-1">
          {proOpen ? (
            <FormRows width="wide">
              <TypedRow name="Name" value={h.name} required maxLength={80} note={`As written: ${h.written}`} onKeep={(t) => setHall({ name: t.trim().replace(/\s+/g, ' ') || h.name })} />
            </FormRows>
          ) : (
            <FormRows width="wide">
              <LockedFeature lock="space_names" need={paidNeed(planPrice)} line={`Given for you: ${given ?? 'Hall001'} · as written: ${h.written}`} data="plan-name-lock" />
            </FormRows>
          )}
        </div>

        <FormRows width="wide" data="plan-hall-size">
          <TypedRow
            name="Floor width (m)"
            value={h.widthM !== null ? String(h.widthM) : ''}
            inputMode="numeric"
            maxLength={6}
            empty="Add"
            clean={metres}
            note={
              <>
                {sqmWords(h) || 'Width × length.'}
                <SourceMark from={h.from} />
              </>
            }
            onKeep={(t) => setSide('widthM', t)}
          />
          <TypedRow name="Floor length (m)" value={h.lengthM !== null ? String(h.lengthM) : ''} inputMode="numeric" maxLength={6} empty="Add" clean={metres} onKeep={(t) => setSide('lengthM', t)} />
          {others.length > 0 ? (
            <ChosenRow
              name="Connects to"
              line="Through the airwall · one hall"
              value={h.connectsTo === null ? '' : String(h.connectsTo)}
              options={[{ key: '', label: 'None' }, ...others.map(([x, k]) => ({ key: String(k), label: x.name }))]}
              onPick={(k) => setRead({ ...read, halls: setPartner(read.halls, i, k === '' ? null : Number(k)) })}
              dataAttr="data-plan-connects"
            />
          ) : null}
        </FormRows>

        <p className="pt-4 text-sn-sm font-semibold uppercase tracking-widest text-ink/70">Doors · {doors.filter((d) => d.keep).length}</p>
        {doors.length === 0 ? <p className="py-2 text-sn-md text-ink/70">No doors read. Add them later in the hall&rsquo;s Base layout.</p> : null}
        {doors.map((d) => {
          const clash = clashLineFor(d, clashes);
          return (
            <div key={d.no} className={clash ? styles.clashRow : undefined} data-plan-door-row={d.no} data-plan-door-clash={clash ? '' : undefined}>
              <FormRows width="short">
                <ChosenRow
                  name={`Door ${d.no}`}
                  line={clash ?? (d.into ? `Into ${d.into.replace(/^(into|to)\s+/i, '')}` : undefined)}
                  value={d.keep ? d.kind : 'none'}
                  options={DOOR_KIND_OPTIONS}
                  onPick={(k) => (k === 'none' ? setDoor(d.no, { keep: false }) : setDoor(d.no, { keep: true, kind: k as ReadDoor['kind'] }))}
                  dataAttr={`data-plan-door-kind-${d.no}`}
                />
                {d.keep ? (
                  <>
                    <ChosenRow name="Wall" value={d.wall} options={WALLS.map((w) => ({ key: w.key, label: w.label }))} onPick={(k) => setDoor(d.no, { wall: k as Wall })} dataAttr={`data-plan-door-wall-${d.no}`} />
                    <ChosenRow name="Along it" value={d.along} options={ALONGS.map((a) => ({ key: a.key, label: a.label }))} onPick={(k) => setDoor(d.no, { along: k as Along })} dataAttr={`data-plan-door-along-${d.no}`} />
                  </>
                ) : null}
              </FormRows>
            </div>
          );
        })}

        <p className="pt-4 text-sn-sm font-semibold uppercase tracking-widest text-ink/70">Fixed things</p>
        {h.fixed.length === 0 ? <p className="py-2 text-sn-md text-ink/70">None read · pillars, stage or a built-in bar</p> : null}
        <FormRows width="narrow">
          {h.fixed.map((f, k) => (
            <SwitchRow
              key={k}
              name={FIXED_WORDS[f.kind]}
              line={[f.wall ? `${WALLS.find((w) => w.key === f.wall)?.label ?? ''} wall` : '', f.widthM !== null && f.lengthM !== null ? `${f.widthM} × ${f.lengthM} m` : ''].filter(Boolean).join(' · ') || 'Size not read'}
              on={f.keep}
              onChange={(on) => setHall({ fixed: h.fixed.map((x, j) => (j === k ? { ...x, keep: on } : x)) })}
              attrs={{ 'data-plan-fixed': f.kind }}
            />
          ))}
        </FormRows>

        <ActionButton tone="brand" main icon={Check} label="Done" className="!h-11 mt-4 w-full" onClick={onClose} data-plan-hall-done="" />
      </div>
    </Sheet>
  );
}
