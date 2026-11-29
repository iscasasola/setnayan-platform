/**
 * A MOVED POST IS HANDED TO FACEBOOK IN THE SAME STEP (owner 29 Nov "yes" · 30 Nov "Go").
 *
 * On 29 Nov a catch-up migration moved five posts at 05:11 Manila. The hand-off to Facebook is cron-free (owner,
 * 28 Nov): it runs on a visit, and only admin pages and a filtered supplier view carried it. Nobody visited one until
 * 12:25, so the 10:00 post missed. Whatever puts a post on a slot now hands it over in the same step:
 *
 *   • the flush itself      — re-slot, then hand-off, in one run (lib/social/flush.ts);
 *   • Post now              — clears the throttle and runs the flush before it answers;
 *   • Move · Add photo · Retry · a new announcement — clear the throttle and run the flush right after the response;
 *   • a migration           — clears last_flush_at, and the deploy job that applied it visits the front page,
 *                             which carries the flush (app/(hub)/page.tsx; app/home-carries-the-cron-free-jobs.test.ts).
 *
 * Fails on main: actions.ts has no handOverNow, deploy-prod.yml makes no visit after db push.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '../strip-comments';

const WEB = join(__dirname, '..', '..');
const REPO = join(WEB, '..', '..');
const strip = (src: string) => stripComments(src);
const ACTIONS = strip(readFileSync(join(WEB, 'app', 'admin', 'social-queue', 'actions.ts'), 'utf8'));
const FLUSH = strip(readFileSync(join(WEB, 'lib', 'social', 'flush.ts'), 'utf8'));
const DEPLOY = readFileSync(join(REPO, '.github', 'workflows', 'deploy-prod.yml'), 'utf8');

/** The body of one function in actions.ts, from its declaration to the next top-level declaration. */
function fnBody(name: string): string {
  const start = ACTIONS.search(new RegExp(`(export )?async function ${name}\\b`));
  assert.ok(start >= 0, `${name} is not in actions.ts`);
  const rest = ACTIONS.slice(start + 1);
  const next = rest.search(/\n(export )?(async )?function |\nconst [A-Z_]+ =/);
  return next < 0 ? rest : rest.slice(0, next);
}

test('handOverNow clears the flush throttle and runs the flush after the response', () => {
  const body = fnBody('handOverNow');
  assert.match(body, /social_publish_settings[\s\S]*last_flush_at:\s*null/);
  assert.match(body, /after\(\(\) => runSocialFlush\(\)/);
});

for (const [name, flag] of [
  ['moveSocialPost', 'moved'],
  ['addSocialPostPhoto', 'photo_added'],
  ['retrySocialPost', 'retried'],
  ['createAnnouncement', 'announcement_created'],
] as const) {
  test(`${name} hands the post over before it answers`, () => {
    const body = fnBody(name);
    const handOver = body.indexOf('await handOverNow(');
    const answer = body.indexOf(`okRedirect('${flag}'`);
    assert.ok(handOver > 0, `${name} leaves the post waiting for the next visitor`);
    assert.ok(answer > handOver, `${name} must hand over before okRedirect('${flag}')`);
  });
}

test('Post now clears the throttle and runs the flush in the same request', () => {
  const body = fnBody('postSocialPostNow');
  const clear = body.search(/last_flush_at:\s*null/);
  const flush = body.indexOf('await runSocialFlush()');
  assert.ok(clear > 0 && flush > clear, 'Post now must clear the throttle, then flush');
});

test('the flush re-slots before it hands over, in one run', () => {
  const body = FLUSH.slice(FLUSH.indexOf('export async function runSocialFlush'));
  const reslot = body.indexOf('await reslotQueue(');
  const assign = body.indexOf('await assignSchedules(');
  const handOff = body.indexOf('await handOffToFacebook(');
  assert.ok(reslot > 0 && assign > reslot && handOff > assign, 'reslot → assign → hand-off, in that order');
});

test('the deploy job that applies migrations visits the front page right after db push', () => {
  const push = DEPLOY.indexOf('supabase db push --include-all');
  const visit = DEPLOY.search(/curl[^\n]*https:\/\/www\.setnayan\.com\/ /);
  assert.ok(push > 0, 'db push step not found');
  assert.ok(visit > push, 'no front-page visit after db push: a migration that moves posts waits for a visitor');
  const step = DEPLOY.slice(DEPLOY.lastIndexOf('- name:', visit), visit);
  assert.match(step, /continue-on-error: true/, 'the visit must never fail a deploy');
});

/** Every migration up to this one was written before the rule; each one after must follow it. */
const LAST_BEFORE_THE_RULE = '20271369889751';

test('a migration that moves social posts clears the flush throttle', () => {
  const dir = join(REPO, 'supabase', 'migrations');
  const moving = readdirSync(dir)
    .filter((f) => f.endsWith('.sql') && f.slice(0, 14) > LAST_BEFORE_THE_RULE)
    .filter((f) => /UPDATE\s+(public\.)?social_posts[^;]*?SET[^;]*?scheduled_for\s*=/is.test(readFileSync(join(dir, f), 'utf8')));
  const missing = moving.filter((f) => !/last_flush_at\s*=\s*NULL/i.test(readFileSync(join(dir, f), 'utf8')));
  assert.deepEqual(missing, [], 'these move posts onto slots but leave the flush throttled: add `UPDATE public.social_publish_settings SET last_flush_at = NULL WHERE id;`');
});
