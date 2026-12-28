/**
 * RELEASE REHEARSAL — moves one of the rehearsal's events to another day, from the command line.
 *
 *   REHEARSAL_DB_URL=… pnpm exec tsx tests/rehearsal/day-jump.mts <stage>
 *
 * The workflow runs it before the control sweep, so every screen can be pressed on The Day or after it, not only
 * 60 days before. ⛔ This machine only (`assertLocalUrl`).
 */
import { FIXTURE } from './fixture';
import { assertLocalUrl } from './local-only';
import { DAY_JUMP_STAGES, isDayJumpStage, runDayJump } from './day-jump';

const db = assertLocalUrl(process.env.REHEARSAL_DB_URL ?? '', 'the rehearsal database');
const stage = process.argv[2] ?? '';
if (!isDayJumpStage(stage)) {
  console.error(`::error title=Day jump::pick a day: ${Object.keys(DAY_JUMP_STAGES).join(' · ')}`);
  process.exit(1);
}
const r = runDayJump(db, FIXTURE.eventId, stage);
console.log(`${DAY_JUMP_STAGES[stage]} · ${r.from} → ${r.to} (${r.rows} rows in ${r.tables} tables)`);
// The sweep opens the event's own date page: hand it the new date.
if (process.env.GITHUB_ENV) (await import('node:fs')).appendFileSync(process.env.GITHUB_ENV, `SWEEP_EVENT_DATE=${r.to}\n`);
