import 'server-only';

import Anthropic from '@anthropic-ai/sdk';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { addPhDays, phDayKey } from '@/lib/social/governor';
import { siteUrl } from '@/lib/social/urls';
import {
  USAGE_COUNT_KEYS,
  USAGE_DRAFT_MODEL,
  USAGE_DRAFTS_PER_WEEK,
  USAGE_REVIEW_WINDOW_DAYS,
  angleFor,
  buildUsagePrompt,
  checkUsageDraft,
  factIdOfRef,
  isoWeekKey,
  parseUsageDraft,
  parseUsageFacts,
  pickUsageFact,
  USAGE_SLOT,
  pickUsageSlot,
  postableUsageFacts,
  usageAllowedPaths,
  usageSourceRef,
  usageTitle,
  weekOfRef,
  type LibraryExample,
  type PostableFact,
  type UsageCountKey,
  type UsageFacts,
} from '@/lib/social/usage-facts';

/**
 * apps/web/lib/social/usage-facts.server.ts — the I/O half of the usage-fact posts (owner, 30 Nov 2026). Runs inside
 * the social flush (`lib/social/flush.ts`), after the slot passes. Two jobs, both never throw:
 *
 *   1. `recordUsageFactSnapshot` — once a Manila day, write today's facts from `social_usage_real_facts()` into
 *      `social_usage_fact_snapshots`, so a later post can say "in the last 30 days". Runs whatever the switch says:
 *      the history is worth keeping before the first post.
 *   2. `sweepUsageFactPost` — when `usage_fact_autopost_enabled` is on, once an ISO week: pick the fact posted longest
 *      ago (rotation), ask Claude for a post in the library's voice from that fact only, check it in code
 *      (`checkUsageDraft`), and queue it `scheduled` on a 14:00 weekday at least 7 days ahead, so the owner can read and
 *      pull it on the queue page first. A failed read, a missing key or a draft that fails the check twice queues
 *      nothing and logs why.
 */

type Admin = SupabaseClient | ReturnType<typeof createAdminClient>;

/** The facts for today, or null when the read failed (never zeros). */
export async function readUsageFacts(admin: Admin): Promise<UsageFacts | null> {
  const { data, error } = await admin.rpc('social_usage_real_facts');
  if (error) {
    logQueryError('runSocialFlush (usage facts)', error);
    return null;
  }
  return parseUsageFacts(data);
}

/** Today's count facts as snapshot rows (a null fact is left out, never written as 0). */
export function snapshotRows(day: string, facts: UsageFacts): Array<{ day: string; fact_key: string; value: number }> {
  const rows: Array<{ day: string; fact_key: string; value: number }> = [];
  for (const key of USAGE_COUNT_KEYS) {
    const v = facts.counts[key];
    if (v !== null) rows.push({ day, fact_key: key, value: v });
  }
  if (facts.replyThreads !== null) rows.push({ day, fact_key: 'supplier_reply_threads', value: facts.replyThreads });
  if (facts.replyMedianMinutes !== null) {
    rows.push({ day, fact_key: 'supplier_reply_median_minutes', value: facts.replyMedianMinutes });
  }
  return rows;
}

/** The instance's last snapshot day, so the flush writes once a day, not every visit. */
let snapshotDay: string | null = null;

export async function recordUsageFactSnapshot(admin: Admin, now: Date, facts?: UsageFacts | null): Promise<void> {
  try {
    const day = phDayKey(now);
    if (snapshotDay === day) return;
    const read = facts === undefined ? await readUsageFacts(admin) : facts;
    if (!read) return;
    const rows = snapshotRows(day, read);
    if (rows.length === 0) return;
    const { error } = await admin
      .from('social_usage_fact_snapshots')
      .upsert(rows, { onConflict: 'day,fact_key', ignoreDuplicates: true });
    if (error) {
      logQueryError('runSocialFlush (usage fact snapshot)', error, { day });
      return;
    }
    snapshotDay = day;
  } catch (err) {
    logQueryError('runSocialFlush (usage fact snapshot)', err);
  }
}

/** The snapshot from 28–35 days ago (the oldest day in that window), or null. */
async function readMonthAgo(admin: Admin, today: string): Promise<Partial<Record<UsageCountKey, number>> | null> {
  const { data, error } = await admin
    .from('social_usage_fact_snapshots')
    .select('day, fact_key, value')
    .gte('day', addPhDays(today, -35))
    .lte('day', addPhDays(today, -28))
    .order('day', { ascending: true })
    .limit(200);
  if (error) {
    logQueryError('runSocialFlush (usage fact history)', error);
    return null;
  }
  const rows = (data ?? []) as Array<{ day: string; fact_key: string; value: number | string }>;
  if (rows.length === 0) return null;
  const oldest = rows[0]!.day;
  const out: Partial<Record<UsageCountKey, number>> = {};
  for (const r of rows) {
    if (r.day !== oldest) continue;
    if ((USAGE_COUNT_KEYS as readonly string[]).includes(r.fact_key)) out[r.fact_key as UsageCountKey] = Number(r.value);
  }
  return out;
}

/** Per-type switch · default OFF when unreadable (nothing is drafted until the owner says on). */
export async function isUsageFactAutopostEnabled(admin: Admin): Promise<boolean> {
  try {
    const { data } = await admin
      .from('social_publish_settings')
      .select('usage_fact_autopost_enabled')
      .eq('id', true)
      .maybeSingle();
    return (data as { usage_fact_autopost_enabled?: boolean | null } | null)?.usage_fact_autopost_enabled === true;
  } catch {
    return false;
  }
}

/** Library posts for the audience, as style examples (four, varied by week). */
async function readExamples(admin: Admin, audience: 'host' | 'supplier', seed: number): Promise<LibraryExample[] | null> {
  const prefix = audience === 'supplier' ? '%Supplier%' : 'Problems of a Person Planning an Event%';
  const { data, error } = await admin
    .from('social_posts')
    .select('title, body')
    .eq('source_type', 'library')
    .ilike('title', prefix)
    .order('created_at', { ascending: true })
    .limit(60);
  if (error) {
    logQueryError('runSocialFlush (usage examples)', error);
    return null;
  }
  const rows = ((data ?? []) as Array<{ title: string | null; body: string }>).filter((r) => r.body?.trim());
  if (rows.length === 0) return null;
  const out: LibraryExample[] = [];
  for (let i = 0; i < Math.min(4, rows.length); i += 1) {
    const r = rows[(seed + i * 7) % rows.length]!;
    out.push({ title: r.title ?? '', body: r.body });
  }
  return out;
}

async function askClaude(prompt: { system: string; user: string }, fix?: string[]): Promise<string | null> {
  const content =
    fix && fix.length > 0
      ? `${prompt.user}\n\nYour last draft was thrown away because it ${fix.join('; ')}. Write it again, keeping every rule.`
      : prompt.user;
  try {
    const message = await new Anthropic().messages.create({
      model: USAGE_DRAFT_MODEL,
      max_tokens: 1200,
      system: prompt.system,
      messages: [{ role: 'user', content }],
    });
    return message.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
  } catch (err) {
    logQueryError('runSocialFlush (usage draft: Claude)', err);
    return null;
  }
}

/**
 * Draft and check one post. Returns the checked draft, or null with the reasons logged. One retry, told why.
 * Exported for the dry-run script and tests that inject `ask`.
 */
export async function draftUsagePost(
  input: { fact: PostableFact; supporting: PostableFact[]; examples: LibraryExample[]; earlier: string[]; angle: string },
  ask: (prompt: { system: string; user: string }, fix?: string[]) => Promise<string | null> = askClaude,
): Promise<{ title: string; body: string } | null> {
  const prompt = buildUsagePrompt({ ...input, site: siteUrl() });
  const given = [input.fact, ...input.supporting];
  const allowedPaths = usageAllowedPaths();
  let reasons: string[] | undefined;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const text = await ask(prompt, reasons);
    const draft = text ? parseUsageDraft(text) : null;
    if (!draft) {
      reasons = ['was not the JSON asked for'];
      continue;
    }
    reasons = checkUsageDraft(draft, { fact: input.fact, given, allowedPaths, earlier: input.earlier });
    if (reasons.length === 0) return draft;
  }
  console.info(`[social] usage-fact draft for ${input.fact.id} dropped: ${(reasons ?? []).join('; ')}`);
  return null;
}

export async function sweepUsageFactPost(admin: Admin, now: Date): Promise<void> {
  try {
    const facts = await readUsageFacts(admin);
    await recordUsageFactSnapshot(admin, now, facts);
    if (!facts) return;
    if (!(await isUsageFactAutopostEnabled(admin))) return;
    if (!process.env.ANTHROPIC_API_KEY) return; // no key is a normal, supported state: nothing is drafted

    const today = phDayKey(now);
    const week = isoWeekKey(today);

    // Every earlier usage post, any status (a pulled one still counts as told, so it is not re-told next week).
    const { data: histData, error: histErr } = await admin
      .from('social_posts')
      .select('source_ref, body, created_at')
      .eq('source_type', 'usage_fact')
      .order('created_at', { ascending: false })
      .limit(500);
    if (histErr) {
      logQueryError('runSocialFlush (usage history)', histErr);
      return;
    }
    const history = ((histData ?? []) as Array<{ source_ref: string; body: string; created_at: string }>)
      .map((r) => ({ ...r, factId: factIdOfRef(r.source_ref), week: weekOfRef(r.source_ref) }))
      .filter((r): r is typeof r & { factId: string } => r.factId !== null);
    if (history.filter((h) => h.week === week).length >= USAGE_DRAFTS_PER_WEEK) return;

    const postable = postableUsageFacts(facts, await readMonthAgo(admin, today));
    const fact = pickUsageFact(
      postable,
      history.map((h) => ({ factId: h.factId, createdAt: h.created_at })),
    );
    if (!fact) {
      console.info(`[social] ${week}: no usage fact is ready to post yet.`);
      return;
    }
    const told = history.filter((h) => h.factId === fact.id);
    const supporting = postable.filter((f) => f.id !== fact.id && f.path === fact.path && f.path !== '/').slice(0, 2);
    const examples = await readExamples(admin, fact.audience, told.length + Number(week.slice(-2)));
    if (!examples) return;

    const draft = await draftUsagePost({
      fact,
      supporting,
      examples,
      earlier: told.slice(0, 5).map((h) => h.body),
      angle: angleFor(told.length),
    });
    if (!draft) return;

    // A free 12:00 at least 7 days out (the owner's review window), never a slot already held.
    const floor = new Date(now.getTime() + USAGE_REVIEW_WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const { data: takenData, error: takenErr } = await admin
      .from('social_posts')
      .select('scheduled_for')
      .in('status', ['scheduled', 'scheduled_on_fb', 'publishing', 'published'])
      .gte('scheduled_for', floor.toISOString())
      .lte('scheduled_for', new Date(floor.getTime() + 62 * 24 * 60 * 60 * 1000).toISOString())
      .limit(1000);
    if (takenErr) {
      logQueryError('runSocialFlush (usage slots)', takenErr);
      return; // cannot see the plan — queue nothing rather than double a slot
    }
    const taken = ((takenData ?? []) as Array<{ scheduled_for: string | null }>)
      .map((r) => (r.scheduled_for ? new Date(r.scheduled_for) : null))
      .filter((d): d is Date => d !== null && !Number.isNaN(d.getTime()));

    const refused = new Set<number>();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const slot = pickUsageSlot(taken, floor, refused);
      if (!slot) {
        console.info(`[social] ${week}: no free 12:00 slot for the usage-fact post.`);
        return;
      }
      const { error } = await admin.from('social_posts').insert({
        source_type: 'usage_fact',
        source_ref: usageSourceRef(week, fact.id),
        title: usageTitle(draft.title),
        body: draft.body,
        link_url: `${siteUrl().replace(/\/$/, '')}${fact.path === '/' ? '' : fact.path}`,
        slot: USAGE_SLOT,
        scheduled_for: slot.toISOString(),
        publish_after: floor.toISOString(),
      });
      if (!error) return;
      if (error.code !== '23505') {
        logQueryError('runSocialFlush (compose usage_fact)', error, { week, fact: fact.id });
        return;
      }
      // 23505: the slot was just taken (or this week's draft exists from a concurrent flush). Try the next slot;
      // a duplicate week ref fails again harmlessly.
      refused.add(slot.getTime());
    }
  } catch (err) {
    logQueryError('runSocialFlush (usage fact post)', err);
  }
}
