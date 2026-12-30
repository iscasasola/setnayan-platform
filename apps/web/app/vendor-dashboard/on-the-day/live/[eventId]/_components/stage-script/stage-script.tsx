import type { ReactNode } from 'react';
import { Clock, EyeOff, Megaphone, Mic, Radio, ScrollText } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import {
  buildStageScript,
  nextTimingLabel,
  type StageAnnouncement,
  type StageScriptBlock,
  type StageScriptEntry,
  type StageScriptModel,
} from '@/lib/stage-script';
import type { SpecializationSurfaceProps } from '../specialization-registry';
import { lentScheduleState, nextAdvanceAction, remainingBlockCount } from '@/lib/floor-command';
import { deriveRunOfShow } from '@/lib/run-of-show';
import { DEFAULT_EVENT_TZ, onlyTimedBlocks } from '@/lib/schedule';
import { fetchStageNotes } from '@/lib/stage-notes';
import { StageNotesCard } from '../stage-notes-card';
import { fetchMyAreaGrants } from '@/lib/my-area-grants.server';
import { ScheduleUpdater } from '../floor-command/schedule-updater';
import { Badge } from '@/app/_components/badge';
import { InfoTip } from '@/app/_components/info-tip';

/**
 * SCRIPT & CUES — the host / MC specialization surface (`stage_script`).
 *
 * Registered in `specialization-registry.tsx`; mounted by the frame only for an
 * entitled, booked, authenticated host on the day of their event. This file is a
 * RENDERER — every decision it draws (what is on now, what is coming, which note
 * must never be read aloud, which card sits on top) is made by the pure
 * `buildStageScript` in `lib/stage-script.ts` and unit-tested there.
 *
 * ── THE READ, AND WHY IT IS THE ONLY ONE ───────────────────────────────────
 *
 * One query: this event's `event_schedule_blocks`, under the CALLER's client so
 * `event_schedule_blocks_booked_vendor_read` decides scope (full timeline, minus
 * the coordinator's unreleased prep). No admin client anywhere on this path.
 *
 * The two things a host might expect and will NOT find here, both deliberate:
 *
 *   • The wedding-party ROSTER that the couple's downloadable emcee script
 *     prints. `guests` is readable only by event members; a booked vendor is not
 *     one, and forcing it with the admin client would be precisely the guest-PI
 *     exposure the standing DPO/NPC item governs. Absent beats elevated.
 *   • Coordinator BROADCASTS. `coordinator_broadcasts` is member/moderator/admin
 *     only, so a host would have seen a permanently empty card — a fake door.
 *
 * Announcements are therefore the couple's own `notes` on their blocks, which is
 * both the readable source and the right one: a note on a block is the couple
 * telling the host what to say at that moment.
 *
 * ── THE ONE THING THIS UI MUST NEVER GET WRONG ─────────────────────────────
 *
 * A booked vendor sees PRIVATE blocks too. The host is holding a live
 * microphone, so every private line is rendered with an explicit "don't read
 * aloud" marker rather than being styled merely a little differently — and it is
 * never dropped, because a host who is told nothing about a private moment is
 * worse off than one who is told and told to keep quiet. The `publicFacing`
 * flag driving that marker is pinned exhaustively in `lib/stage-script.test.ts`.
 */

/** Exactly the columns `buildStageScript` consumes — a subset of the row a
 *  booked vendor may select. */
const BLOCK_COLUMNS =
  'block_id,label,block_type,start_at,end_at,location,notes,is_public,sort_order,parent_block_id,run_state,actual_start_at';

export async function StageScript({
  eventId,
  vendorProfileId,
  coupleName,
}: SpecializationSurfaceProps) {
  const supabase = await createClient();
  const [blocksRes, scriptsRes] = await Promise.all([
    // ⏰ A Time-TBA chapter cannot be run on the day — left out, never a 12:00 AM cue (onlyTimedBlocks).
    onlyTimedBlocks(supabase.from('event_schedule_blocks').select(BLOCK_COLUMNS).eq('event_id', eventId))
      .order('start_at', { ascending: true })
      .order('sort_order', { ascending: true }),
    // HIS OWN LINES for this wedding (owner-locked 2026-08-01). Scoped to his
    // profile, under the caller's client — `vendor_block_scripts` is
    // vendor-private and its RLS is the only thing deciding this read.
    //
    // Best-effort: a failure here must NEVER cost him the desk. The couple's
    // program is the load-bearing half; his own lines are an addition to it, so
    // the desk degrades to exactly what it rendered before this feature existed.
    supabase
      .from('vendor_block_scripts')
      .select('block_id, body')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', vendorProfileId),
  ]);
  const { data, error } = blocksRes;

  // A read failure and an empty library are the same value here, deliberately:
  // both mean "no lines to show", and neither is a reason to withhold the
  // program he is standing on stage to run.
  const myLines = new Map<string, string>();
  for (const r of (scriptsRes.data ?? []) as Array<{ block_id: string; body: string }>) {
    if (r.body?.trim()) myLines.set(r.block_id, r.body.trim());
  }

  if (error) {
    return (
      <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]">
        <strong className="font-semibold text-ink">We couldn&rsquo;t load the program just now.</strong> Your other
        tools on this screen are unaffected — reopen this screen to try again.
      </p>
    );
  }

  // Normalise at the boundary rather than trusting the cast, matching the
  // defensiveness of the shipped `fetchRunOfShowBlocks`:
  //   • `run_state` — coerced to 'upcoming' when absent, so a row predating the
  //     run-of-show migration cannot land the desk in a phase that is neither
  //     "not started" nor "running".
  //   • `is_public` — required to be strictly TRUE. Anything else (null, absent,
  //     a future tri-state) reads as PRIVATE, so the failure direction of an
  //     unexpected value is "don't read this aloud", never the reverse.
  const blocks: StageScriptBlock[] = (
    (data ?? []) as unknown as Record<string, unknown>[]
  ).map((r) => ({
    ...(r as unknown as StageScriptBlock),
    run_state: (r.run_state as StageScriptBlock['run_state'] | null) ?? 'upcoming',
    is_public: r.is_public === true,
  }));
  const model = buildStageScript({ blocks });

  if (model.phase === 'empty') {
    return (
      <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]">
        <InfoTip
          label={`${coupleName} hasn’t built their timeline yet.`}
          labelClassName="font-semibold text-ink"
          ariaLabel="About your script"
          align="start"
        >
          Your script and cue card appear here once they do — nothing for you to set up.
        </InfoTip>
      </p>
    );
  }

  // Notes the coordinator addressed to THIS supplier. Read with the caller's
  // own client — the policy names the recipient, so this returns their notes
  // and nobody else's, and grants no other access to the event.
  const stageNotes = await fetchStageNotes(supabase, eventId, vendorProfileId);

  /*
   * DAY-8 · THE SEGMENTS HE IS RUNNING, WHEN THE COUPLE HAS LENT THEM.
   *
   * The control already existed — `ScheduleUpdater`, mounted on the
   * COORDINATOR's surface — and this desk read the same blocks and rendered no
   * way to touch them. So an emcee holding `schedule: 'edit'`, a loan the couple
   * had already granted through the delegate grid, watched his own segments run
   * late and could do nothing. Nothing rendered wrongly; the control simply was
   * not here, which is why neither a search for the capability nor a test over
   * this file could find it.
   *
   * 🔑 THE RULE IS NOT RE-STATED HERE. `lentScheduleState` is the same function
   * `buildFloorCommand` calls, so the two surfaces cannot drift about who may
   * retime — and the WRITE is gated independently, server-side, by
   * `decideMayAdvance`. This decides only whether to draw the control.
   *
   * 🔑 AND NOTHING IS DRAWN WHEN IT IS NOT LENT. No padlock, no greyed panel, no
   * "ask for access" — running the programme is not this desk's job by default,
   * and a closed panel for a thing he was never meant to hold is furniture. The
   * coordinator's surface DOES show a reason when a panel is shut, because there
   * it is a missing half of that person's own job. Same rule, different role.
   * (`StageNotesCard` above makes exactly this choice for the same reason.)
   *
   * Best-effort, like his own lines above: `fetchMyAreaGrants` returns `{}` for
   * an unreadable grant, which resolves to "not lent" and simply draws nothing.
   * A grants read that failed must never cost him the program he is standing on
   * stage to run.
   */
  // The empty fallback is ANNOTATED, not inferred: a bare `() => ({})` widens the
  // union to include `{}`, and `grants.schedule` then stops compiling. Naming the
  // type keeps "unreadable grants" and "no grants" the same shape.
  const grants: Awaited<ReturnType<typeof fetchMyAreaGrants>> = await fetchMyAreaGrants(
    eventId,
  ).catch(() => ({}));
  const advance = nextAdvanceAction(blocks, new Date());
  const lent = lentScheduleState(grants.schedule ?? null, advance);

  return (
    <div className="space-y-4">
      {stageNotes.length > 0 ? (
        <StageNotesCard eventId={eventId} notes={stageNotes} />
      ) : null}
      {lent.state === 'ready' ? (
        <Card icon={Clock} title="Your segments">
          <ScheduleUpdater
            eventId={eventId}
            action={advance}
            remaining={remainingBlockCount(blocks)}
            driftMinutes={deriveRunOfShow(blocks, new Date(), DEFAULT_EVENT_TZ).driftMinutes}
            parts={blocks}
            onLoan
          />
        </Card>
      ) : null}
      {model.order.map((card) =>
        card === 'cue' ? (
          <CueCard key={card} model={model} myLines={myLines} />
        ) : card === 'announcements' ? (
          <AnnouncementsCard key={card} items={model.announcements} />
        ) : (
          <ScriptCard key={card} entries={model.script} myLines={myLines} />
        ),
      )}
    </div>
  );
}

/** One section of the desk — a small grey capitals label over its rows, divided
 *  by one hairline (design template rule 2: no card per block). */
function Card({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Radio;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-[color:var(--m-line)] pt-3">
      <h4 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[color:var(--m-slate-2)]">
        <Icon aria-hidden className="h-3.5 w-3.5 shrink-0 text-gild" strokeWidth={1.75} />
        {title}
      </h4>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/**
 * "Don't read aloud" — the private-block marker. A worded badge, not a colour:
 * the whole point is that it survives a glance on a dim venue floor.
 */
function PrivateBadge() {
  return (
    <Badge tone="no">
      <EyeOff aria-hidden className="mr-1 h-3 w-3" strokeWidth={2} />
      Don&rsquo;t read aloud
    </Badge>
  );
}

/**
 * HIS LINE — the words he wrote for this moment (owner-locked 2026-08-01).
 *
 * ── TYPOGRAPHY IS THE SAFETY CONTROL ───────────────────────────────────────
 *
 * On a PUBLIC moment the line is set in the reading serif at the largest size
 * on the card: it is the one thing read at arm's length under stage lighting,
 * and the eye learns that serif means SAY THIS.
 *
 * On a PRIVATE moment the read-aloud typography is deliberately WITHHELD — ink
 * plate, UI face, a "not for the mic" chip — so a half-second glance in a dark
 * hall can never mistake staging notes for copy. This works WITH the shipped
 * `PrivateBadge` above it, not instead of it.
 *
 * The colour carries none of that meaning: strip every hue and the say /
 * don't-say boundary is still legible from the words and the shapes alone.
 */
function MyLine({ body, publicFacing }: { body: string; publicFacing: boolean }) {
  if (!publicFacing) {
    return (
      <div className="mt-2 border-l-2 border-ink bg-[color:var(--m-paper-2)] px-3 py-2">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--m-slate-2)]">
          <span className="bg-ink px-1.5 py-0.5 font-bold text-paper">Not for the mic</span>
          Your note
        </p>
        <p className="mt-1 text-sm leading-relaxed text-ink">{body}</p>
      </div>
    );
  }
  return (
    <div className="mt-2 border-l-2 border-gild bg-gild/10 px-3 py-2">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink">
        <Mic aria-hidden className="h-3 w-3 text-gild" strokeWidth={2} />
        Your line
      </p>
      <p className="mt-1 font-pahina text-[1.05rem] leading-relaxed text-ink">{body}</p>
    </div>
  );
}

/** The glance card: what you say now, what is next, how far off the plan you are. */
function CueCard({
  model,
  myLines,
}: {
  model: StageScriptModel;
  myLines: ReadonlyMap<string, string>;
}) {
  const { cue } = model;
  const nowLine = cue.now ? myLines.get(cue.now.blockId) : undefined;
  const nextLine = cue.next ? myLines.get(cue.next.blockId) : undefined;
  const timing = cue.next ? nextTimingLabel(cue.next.minutesAway, cue.next.startAt) : null;
  return (
    <Card icon={Radio} title="On now">
      <p className="text-2xl font-bold leading-snug text-ink">
        {cue.headline}
      </p>

      {cue.drift ? (
        <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-[color:var(--m-slate-2)]">
          Running {cue.drift}
        </p>
      ) : null}

      {cue.now ? (
        <div className="mt-3 space-y-1.5 border-l-2 border-gild/60 pl-3">
          <p className="text-sm tabular-nums text-[color:var(--m-slate-2)]">{cue.now.time}</p>
          {cue.now.cue ? <p className="text-sm leading-relaxed text-ink">{cue.now.cue}</p> : null}
          {cue.now.note ? (
            <div className="space-y-1">
              {!cue.now.publicFacing ? <PrivateBadge /> : null}
              <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]">{cue.now.note}</p>
            </div>
          ) : null}
          {/* His words sit closest to the moment — it is what he needs fastest. */}
          {nowLine ? <MyLine body={nowLine} publicFacing={cue.now.publicFacing} /> : null}
        </div>
      ) : null}

      {cue.next ? (
        <div className="mt-3 border-t border-[color:var(--m-line)] pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--m-slate-2)]">
            Next
            {timing ? ` · ${timing}` : ''}
          </p>
          <p className="mt-1 text-sm font-medium text-ink">
            {cue.next.label}{' '}
            <span className="text-sm font-normal tabular-nums text-[color:var(--m-slate-2)]">{cue.next.time}</span>
          </p>
          {cue.next.note ? (
            <div className="mt-1 space-y-1">
              {!cue.next.publicFacing ? <PrivateBadge /> : null}
              <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]">{cue.next.note}</p>
            </div>
          ) : null}
          {/* Shown under NEXT too, so he can pre-read while the current moment runs. */}
          {nextLine ? <MyLine body={nextLine} publicFacing={cue.next.publicFacing} /> : null}
        </div>
      ) : null}
    </Card>
  );
}

/** The full running script, top to bottom, with each block's state. */
function ScriptCard({
  entries,
  myLines,
}: {
  entries: StageScriptEntry[];
  myLines: ReadonlyMap<string, string>;
}) {
  return (
    <Card icon={ScrollText} title="Running script">
      <ol className="divide-y divide-[color:var(--m-line)]">
        {entries.map((e) => (
          <li
            key={e.blockId}
            className={`py-2.5 ${e.depth === 1 ? 'ml-4 border-l border-[color:var(--m-line)] pl-3' : ''} ${
              e.state === 'done' ? 'opacity-70' : ''
            }`}
          >
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="text-sm tabular-nums text-[color:var(--m-slate-2)]">{e.time}</span>
              <span
                className={`text-sm text-ink ${e.depth === 0 ? 'font-semibold' : 'font-medium'}`}
              >
                {e.label}
              </span>
              {e.state === 'live' ? (
                <Badge tone="ok">On now</Badge>
              ) : null}
              {!e.publicFacing ? <PrivateBadge /> : null}
            </div>
            {e.cue ? <p className="mt-0.5 text-sm leading-relaxed text-[color:var(--m-slate-2)]">{e.cue}</p> : null}
            {e.note ? (
              <p className="mt-0.5 text-sm leading-relaxed text-[color:var(--m-slate-2)]">{e.note}</p>
            ) : null}
            {e.location ? (
              <p className="mt-0.5 text-sm text-[color:var(--m-slate-2)]">
                {e.location}
              </p>
            ) : null}
            {/* A block with no line of his shows nothing extra — the desk never
                nags mid-show. Counting what is unwritten belongs to prep. */}
            {myLines.has(e.blockId) ? (
              <MyLine body={myLines.get(e.blockId)!} publicFacing={e.publicFacing} />
            ) : null}
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** The couple's own words, lifted out of the program so they cannot be missed. */
function AnnouncementsCard({ items }: { items: StageAnnouncement[] }) {
  return (
    <Card icon={Megaphone} title="Announcements">
      {items.length === 0 ? (
        <p className="text-sm leading-relaxed text-[color:var(--m-slate-2)]">
          The couple hasn’t written notes on the program yet. Whatever they write shows here, in their words.
        </p>
      ) : (
        <ul className="divide-y divide-[color:var(--m-line)]">
          {items.map((a) => (
            <li key={a.blockId} className={`py-2.5 ${a.state === 'done' ? 'opacity-70' : ''}`}>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-sm tabular-nums text-[color:var(--m-slate-2)]">{a.time}</span>
                <span className="text-sm font-medium text-ink">{a.blockLabel}</span>
                {!a.publicFacing ? <PrivateBadge /> : null}
              </div>
              <p className="mt-0.5 text-sm leading-relaxed text-[color:var(--m-slate-2)]">{a.note}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
