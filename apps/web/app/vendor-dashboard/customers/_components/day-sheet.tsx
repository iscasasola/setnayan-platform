import { supplierChatHref } from '@/lib/upcoming-schedule-door';
import Link from 'next/link';
import { BellRing, CalendarX2, ChevronLeft, Clock, MapPin, MessageSquare, QrCode, RotateCcw, Users } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { SWITCH_BUTTON, SwitchTrack } from '@/app/_components/switch-track';
import { CALENDAR_HATCH } from '@/lib/calendar-grid';
import { closureReason, dayLongWords, rangeWords, SET_HOW_MANY_A_DAY_HREF, type DayAnswer, type DayGroup } from '@/lib/vendor-dates';
import { formatCount } from '@/lib/format-number';
import { SupplierSubmit } from '../../_components/supplier-submit';
import { DatesRow, RowTile } from './dates-row';
import { StayConfirmForm, StayForm } from '@/app/_components/stay-form';
import { Badge } from '@/app/_components/badge';
import { availabilityName, type AvailabilityStyle } from '@/lib/availability-styles';
import { CountBarView } from './count-bar';

/**
 * CUSTOMERS › DATES › A DAY (S-PR3, redrawn to the 2026-10-14 approved prototype `SCREENS.day`; plan § 8 gap 11).
 *
 *   ‹ Dates · "Sat, Dec 12" · "in 2 months"
 *   THE ANSWER LINE — Free · Still has room · Full · Not available (one coloured word + a few plain words)
 *   the day, schedule by schedule (a group heading with "room for 1 more" when the shop runs several): what is not
 *     available (its hours), what is booked here (→ the customer card), the bookings from outside (by time)
 *   the couples asking (Chat each) · "Holding this date · N of M" (the plan's ceiling, read live) · the waiting list
 *     (Tell them) · the shop's own holds (Reopen)
 *   Not available (a switch) · Who works it · Show a QR (the booked QR with this date filled)
 *
 * Every write is the SHIPPED action (`calendar/actions.ts`), handed in, coming back to this day (`return_date`).
 *
 * ⚠ "Who works it" IS READ, NOT PICKED. No column records who works a given day; the shop's team is assigned to
 * SERVICES (`vendor_team_service_assignments`), so the row says whose services are booked that day — a dropdown with
 * nothing to save would be a fake door.
 */

type Action = (formData: FormData) => void | Promise<void>;

export type DaySheetClosure = {
  blockId: string;
  label: string;
  startDate: string;
  endDate: string;
  scope: string;
  /** "Every Sunday" for a repeat; '' for a one-off. */
  repeatWords: string;
};

export type DaySheetData = {
  day: string;
  today: string;
  /** "in 2 months · Main schedule" — the day's distance, and the schedule on show. */
  sub: string;
  backHref: string;
  /** The day's one answer; null when the shop has no schedule (then "Not set"). */
  answer: DayAnswer | null;
  /** The day, schedule by schedule. One schedule → one group, drawn without its heading. */
  groups: DayGroup[];
  /** Couples in an open conversation about an unbooked event on this day. */
  /** `agreed`: the shop said yes, the first payment is not in yet — Booked, never asking (F-W1-68). */
  holders: { threadId: string; eventId?: string | null; title: string; line: string; agreed?: boolean }[];
  /** The holders read reached the end — else the count says "at least". */
  holdersMeasured: boolean;
  /** The ceiling on couples holding one date (`whitelistPerDate`, the same on every plan since 2026-10-23, read live); null = no limit. */
  holdingCeiling: number | null;
  waiting: number;
  /** ALL-DAY closures covering the day (the switch's subject). Part-day blocks are rows in their group. */
  closures: DaySheetClosure[];
  /** The shop's own hard holds / approve-first on this day (the older day controls). */
  holds: { key: string; scope: string; title: string; line: string }[];
  /** Only the owner and a manager close or open a day; for everyone else it is told, with no control that would refuse. */
  looksOnly?: boolean;
  /** Whose services are booked today — null when nothing is. */
  whoWorks: string | null;
  /** The booked QR with this date filled (`/vendor-dashboard/invite?mode=locked&date=`). */
  qrHref: string;
  /** 🖥 Step 4 · on a computer: the group whose bookings the right column lists (`?grp=`), and the link it is set by. */
  pickedGroup?: string | null;
  groupHrefBase?: string;
  /**
   * A VENUE'S DAY, PER HALL (owner 2026-10-14 🏛): the answer ("Hall B · Hall C free · Hall A booked"), a row per hall,
   * and "Joined halls" — each card using several halls, free or saying which hall is taken. Null for other shops.
   */
  venue?: {
    answer: { tone: 'ok' | 'bad'; word: string; line: string } | null;
    halls: { key: string; title: string; line: string; badge: { tone: 'ok' | 'quiet'; word: string }; href: string | null }[];
    joined: { key: string; title: string; line: string; free: boolean }[];
  } | null;
};

const ANSWER_TONE: Record<DayAnswer['tone'], string> = {
  ok: 'rgb(var(--color-ok))',
  warn: 'rgb(var(--color-warn))',
  bad: 'rgb(var(--color-danger))',
};

export function DaySheet({
  data,
  actions,
}: {
  data: DaySheetData;
  actions: { addManualBlock: Action; removeBlock: Action; setCalendarDayState: Action; notifyWaitlistSlot: Action };
}) {
  const { day, today } = data;
  const back = (
    <>
      <input type="hidden" name="return_to" value="dates" />
      <input type="hidden" name="return_date" value={day} />
      <input type="hidden" name="return_month" value={day.slice(0, 7)} />
    </>
  );
  const single = data.closures.length === 1 ? data.closures[0]! : null;
  const blockedOn = data.closures.length > 0;
  const many = data.groups.length > 1;
  // 🖥 STEP 4 · ON A COMPUTER, TWO COLUMNS (drawing 2026-11-19): the day's groups and bars on the left, the tapped
  // group's bookings on the right, and the tools row under the left column. The phone is one column, as before.
  const split = !data.venue && data.groups.length > 0;
  const picked = split ? (data.groups.find((g) => g.poolId === data.pickedGroup) ?? data.groups[0]!) : null;
  const holding = data.holders.filter((h) => !h.agreed).length + data.waiting;

  return (
    <div data-dates-day={day} className={split ? 'tab:grid tab:grid-cols-[1.1fr_1fr] tab:items-start tab:gap-6' : undefined}>
      <div data-dates-day-left="">
      <Link href={data.backHref} className="sn-press -ml-1 inline-flex min-h-11 items-center gap-1 text-[15px] font-medium text-ink" data-dates-day-back="">
        <ChevronLeft aria-hidden className="h-5 w-5 text-sn-accent" strokeWidth={2} />
        Dates
      </Link>
      <h2 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-ink" aria-label={dayLongWords(day)}>
        {/* "Sunday, October 18" — the prototype's long title; the year only when it is not this one. */}
        {day.slice(0, 4) === today.slice(0, 4) ? dayLongWords(day).replace(/, \d{4}$/, '') : dayLongWords(day)}
      </h2>
      {data.sub ? <p className="mt-1 text-[14px] text-ink/60">{data.sub}</p> : null}

      {/* THE ANSWER LINE (prototype `.answer`): one coloured word, then what is true. A venue answers per hall. */}
      {data.venue?.answer ? (
        <p className="mt-2 text-[17px] leading-snug" style={{ color: ANSWER_TONE[data.venue.answer.tone] }} data-dates-day-answer={data.venue.answer.word}>
          <b className="font-semibold">{data.venue.answer.word}</b> · {data.venue.answer.line}
        </p>
      ) : data.answer ? (
        <p className="mt-2 text-[17px] leading-snug" style={{ color: ANSWER_TONE[data.answer.tone] }} data-dates-day-answer={data.answer.word}>
          <b className="font-semibold">{data.answer.word}</b> · {data.answer.line}
        </p>
      ) : (
        <p className="mt-2 text-[15px] text-ink/70" data-dates-day-answer="not-set">
          Set how many events you take a day so clients see if your date is open.{' '}
          <Link href={SET_HOW_MANY_A_DAY_HREF} className="font-semibold text-ink underline underline-offset-2" data-dates-set-it="">
            Set it
          </Link>
        </p>
      )}

      <div className="mt-3" data-dates-day-rows="">
        {data.venue ? (
          <div data-dates-day-halls="">
            {data.venue.halls.map((h) => (
              <DatesRow key={h.key} data="hall" lead={<RowTile><MapPin strokeWidth={1.75} /></RowTile>} title={h.title} line={h.line} badge={h.badge} href={h.href} />
            ))}
            {data.venue.joined.length > 0 ? (
              <>
                <p className="border-t border-ink/10 pb-0.5 pt-3.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink/55" data-dates-day-joined="">
                  Joined halls
                </p>
                {data.venue.joined.map((j) => (
                  <DatesRow
                    key={j.key}
                    data="joined"
                    lead={<RowTile><MapPin strokeWidth={1.75} /></RowTile>}
                    title={j.title}
                    line={j.line}
                    badge={j.free ? { tone: 'ok', word: 'Free' } : { tone: 'quiet', word: 'Not available' }}
                  />
                ))}
              </>
            ) : null}
          </div>
        ) : null}
        {(data.venue ? [] : data.groups).map((g) => (
          <div key={g.poolId} data-dates-day-group={g.poolId} data-dates-day-group-style={g.style ?? ''}>
            {many || g.bar || g.style ? (
              <GroupHeading g={g} href={split && data.groupHrefBase ? `${data.groupHrefBase}${g.poolId}` : null} picked={picked?.poolId === g.poolId} />
            ) : null}
            {g.bar ? <CountBarView bar={g.bar} /> : null}
            {/* On a computer the rows move to the right column (the tapped group's). */}
            <div className={split ? 'tab:hidden' : undefined}>
            {g.rows.map((r) => (
              <DatesRow
                key={r.key}
                data={r.kind}
                title={r.title}
                line={r.line || undefined}
                wrap="all"
                badge={r.badge}
                href={r.href ?? null}
                lead={r.kind === 'blocked' ? <RowTile><CalendarX2 strokeWidth={1.75} /></RowTile> : r.kind === 'outside' ? <RowTile><Users strokeWidth={1.75} /></RowTile> : undefined}
              />
            ))}
            </div>
          </div>
        ))}

        {data.holders.map((h) => (
          <DatesRow
            key={h.threadId}
            data="holder"
            title={h.agreed ? h.title : `${h.title} asking`}
            line={h.line}
            badge={h.agreed ? { tone: 'ok', word: 'Booked' } : { tone: 'wait', word: 'Asking' }}
            end={<ActionButton tone="info" icon={<MessageSquare aria-hidden strokeWidth={1.9} />} label="Chat" href={supplierChatHref(h.eventId, h.threadId)} />}
          />
        ))}

        {holding > 0 ? (
          <DatesRow
            data="holding"
            lead={<RowTile><Clock strokeWidth={1.75} /></RowTile>}
            title="Holding this date"
            line={
              data.holdersMeasured
                ? data.holdingCeiling === null
                  ? `${formatCount(holding)} · no limit`
                  : `${formatCount(holding)} of ${formatCount(data.holdingCeiling)} · the most for one date`
                : 'Some conversations couldn’t load'
            }
            strong={data.holdersMeasured ? formatCount(holding) : `${formatCount(holding)}+`}
          />
        ) : null}

        {data.waiting > 0 ? (
          <DatesRow
            data="waiting"
            title="On the waiting list"
            line={`${formatCount(data.waiting)} ${data.waiting === 1 ? 'client' : 'clients'} · for when a seat opens`}
            end={
              <StayForm door="supCalendar.notifyWaitlistSlot" action={actions.notifyWaitlistSlot}>
                {back}
                <input type="hidden" name="requested_date" value={day} />
                <SupplierSubmit tone="neutral" icon={<BellRing aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />} label="Tell them" pendingLabel="Telling…" />
              </StayForm>
            }
          />
        ) : null}

        {data.holds.map((h) => (
          <DatesRow
            key={h.key}
            data="hold"
            lead={<i aria-hidden className="block h-4 w-5 shrink-0 rounded-sm" style={{ backgroundImage: CALENDAR_HATCH }} />}
            title={h.title}
            line={h.line}
            end={data.looksOnly ? undefined :
              <StayForm door="supCalendar.setCalendarDayState" action={actions.setCalendarDayState}>
                {back}
                <input type="hidden" name="state_date" value={day} />
                <input type="hidden" name="scope" value={h.scope} />
                <input type="hidden" name="day_state" value="open" />
                <SupplierSubmit tone="neutral" icon={<RotateCcw aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />} label="Reopen" pendingLabel="Reopening…" />
              </StayForm>
            }
          />
        ))}
      </div>

      <div className="mt-5 border-t border-ink/10" data-dates-day-tools="">
        {/* Two all-day closures on one day: each its own row (Open asks once). One or none: the switch. */}
        {data.closures.length > 1
          ? data.closures.map((c) => (
              <DatesRow
                key={c.blockId}
                data="closure"
                lead={<i aria-hidden className="block h-4 w-5 shrink-0 rounded-sm" style={{ backgroundImage: CALENDAR_HATCH }} />}
                title={c.label}
                line={`${c.repeatWords || rangeWords(c.startDate, c.endDate, today)} · ${c.scope}`}
                end={
                  data.looksOnly ? undefined : <StayConfirmForm door="supCalendar.removeBlock" action={actions.removeBlock} title="Open these days again?" confirmLabel="Open them" message={openMessage(c, today)}>
                    {back}
                    <input type="hidden" name="block_id" value={c.blockId} />
                    <SupplierSubmit tone="danger" icon={<RotateCcw aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.9} />} label="Open" pendingLabel="Opening…" />
                  </StayConfirmForm>
                }
              />
            ))
          : null}
        {data.closures.length <= 1 && !(data.looksOnly && !single) ? (
          <DatesRow
            data="block-switch"
            lead={<RowTile><CalendarX2 strokeWidth={1.75} /></RowTile>}
            title="Not available"
            line={single ? [closureReason(single.label), single.repeatWords || rangeWords(single.startDate, single.endDate, today)].filter(Boolean).join(' · ') : 'Nothing new can take it'}
            end={
              data.looksOnly ? undefined : single ? (
                <StayConfirmForm door="supCalendar.removeBlock" action={actions.removeBlock} title="Open this day again?" confirmLabel="Open it" destructive={false} message={openMessage(single, today)}>
                  {back}
                  <input type="hidden" name="block_id" value={single.blockId} />
                  <button type="submit" role="switch" aria-checked="true" aria-label="Not available" className={SWITCH_BUTTON}>
                    <SwitchTrack on />
                  </button>
                </StayConfirmForm>
              ) : (
                <StayForm door="supCalendar.addManualBlock" action={actions.addManualBlock}>
                  {back}
                  <input type="hidden" name="scope" value="org" />
                  <input type="hidden" name="start_date" value={day} />
                  <input type="hidden" name="end_date" value={day} />
                  <button type="submit" role="switch" aria-checked={blockedOn} aria-label="Not available" className={SWITCH_BUTTON}>
                    <SwitchTrack on={blockedOn} />
                  </button>
                </StayForm>
              )
            }
          />
        ) : null}

        {data.whoWorks ? <DatesRow data="who" title="Who works it" line={data.whoWorks} badge={{ tone: 'quiet', word: 'Team' }} /> : null}

        <DatesRow
          data="qr"
          lead={<RowTile><QrCode strokeWidth={1.75} /></RowTile>}
          title="Show a QR"
          line="Booked here · this date"
          href={data.qrHref}
        />
      </div>
      </div>
      {picked ? (
        <div className="hidden tab:block tab:rounded-2xl tab:bg-frame tab:shadow-sn-frame tab:p-3.5" data-dates-day-right={picked.poolId}>
          <h3 className="text-[17px] font-semibold text-ink">Who has it · {picked.label}</h3>
          {picked.rows.map((r) => (
            <DatesRow
              key={r.key}
              data={r.kind}
              title={r.title}
              line={r.line || undefined}
              badge={r.badge}
              href={r.href ?? null}
              lead={r.kind === 'blocked' ? <RowTile><CalendarX2 strokeWidth={1.75} /></RowTile> : r.kind === 'outside' ? <RowTile><Users strokeWidth={1.75} /></RowTile> : undefined}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * A style's tag on the heading, in plain words only ("Made to order", "By the piece") — never an AV code (owner, final
 * drawing spaces_final_screens_2026-11-19.html, DECISION_LOG ba647712).
 */
function tagWords(style: AvailabilityStyle): string {
  return style === 'piece' ? 'By the piece' : availabilityName(style);
}

/**
 * One group's heading: its name, its style in plain words (step 4), and — for a group with no Day bar — today's right-hand word.
 * On a computer it is the link that picks the group for the right column.
 */
function GroupHeading({ g, href, picked }: { g: DayGroup; href: string | null; picked: boolean }) {
  const right = g.bar ? null : (
    <span className="text-[13px] font-medium normal-case tracking-normal" style={{ color: ANSWER_TONE[g.right.tone === 'warn' ? 'warn' : g.right.tone] }}>
      {g.right.word}
    </span>
  );
  const cls = 'flex items-center gap-2 border-t border-ink/10 pb-0.5 pt-3.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-ink/55';
  const name = (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span className="truncate">{g.label}</span>
      {g.style ? (
        <Badge tone="quiet" data="dates-group-style">
          {tagWords(g.style)}
        </Badge>
      ) : null}
    </span>
  );
  return (
    <>
      <p className={`${cls} ${href ? 'tab:hidden' : ''}`} data-dates-day-group-head="">
        {name}
        {right}
      </p>
      {href ? (
        <Link
          href={href}
          scroll={false}
          aria-current={picked ? 'true' : undefined}
          className={`${cls} sn-press hidden min-h-11 tab:flex ${picked ? 'text-ink' : ''}`}
          data-dates-day-group-pick={g.poolId}
        >
          {name}
          {right}
        </Link>
      ) : null}
    </>
  );
}

/** What opening a closure opens — the one day, the whole range, or every day a repeat covers. */
function openMessage(c: DaySheetClosure, today: string): string {
  if (c.repeatWords) return `This removes “${c.repeatWords}” — every one of those days opens again.`;
  if (c.startDate === c.endDate) return `${rangeWords(c.startDate, c.endDate, today)} becomes bookable on Setnayan again.`;
  return `This opens the whole block — ${rangeWords(c.startDate, c.endDate, today)}.`;
}
