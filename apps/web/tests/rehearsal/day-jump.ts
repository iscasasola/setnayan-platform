/**
 * THE DAY JUMP — a test event stands on another day of its life, without waiting for the date.
 *
 * The SQL (`day-jump.sql`) says how and what moves. This is the one list of stages, and the one way to run it with
 * psql. The caller decides WHERE it may run, and refuses everything else first:
 *   · the release rehearsal (`whole-event.spec.ts`) — `assertLocalUrl`, this machine only;
 *   · a staging copy (`scripts/staging/day-jump.ts`) — `stagingTarget`, never production.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';

export const DAY_JUMP_STAGES = {
  planning: 'Planning: 120 days before',
  invitation: 'Invitation: 45 days before',
  week_before: 'Week before: 7 days before',
  the_day: 'The Day: today',
  morning_after: 'Morning after: yesterday',
  month_after: 'A month after: 31 days ago',
} as const;
export type DayJumpStage = keyof typeof DAY_JUMP_STAGES;

export function isDayJumpStage(v: unknown): v is DayJumpStage {
  return typeof v === 'string' && Object.hasOwn(DAY_JUMP_STAGES, v);
}

export type DayJumpResult = { stage: DayJumpStage; from: string; to: string; days: number; rows: number; tables: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The settings `day-jump.sql` reads. Only a uuid and a known stage ever reach the SQL. */
export function dayJumpSettingsSql(eventId: string, stage: DayJumpStage): string {
  if (!UUID.test(eventId)) throw new Error('day jump: the event id is not a uuid');
  if (!isDayJumpStage(stage)) throw new Error(`day jump: no stage called "${String(stage)}"`);
  return `SELECT set_config('day_jump.event_id', '${eventId}', false), set_config('day_jump.stage', '${stage}', false);`;
}

export const DAY_JUMP_RESULT_SQL = `SELECT current_setting('day_jump.result') AS result;`;

/** Runs the jump with psql, in one transaction. ⛔ The caller has already refused a live address. */
export function runDayJump(db: URL, eventId: string, stage: DayJumpStage): DayJumpResult {
  const r = spawnSync(
    'psql',
    ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-1',
     '-c', dayJumpSettingsSql(eventId, stage), '-f', path.join(__dirname, 'day-jump.sql'), '-c', DAY_JUMP_RESULT_SQL],
    {
      env: {
        ...process.env,
        PGHOST: db.hostname,
        PGPORT: db.port || '5432',
        PGUSER: decodeURIComponent(db.username || 'postgres'),
        PGPASSWORD: decodeURIComponent(db.password || ''),
        PGDATABASE: db.pathname.replace(/^\//, '') || 'postgres',
      },
      encoding: 'utf8',
    },
  );
  if (r.error) throw new Error(`day jump: psql did not run (${(r.error as NodeJS.ErrnoException).code ?? 'unknown'})`);
  const line = (r.stdout ?? '').split('\n').find((l) => l.startsWith('{'));
  if (r.status !== 0 || !line) throw new Error(`day jump failed:\n${(r.stderr ?? '').trim()}`);
  return JSON.parse(line) as DayJumpResult;
}
