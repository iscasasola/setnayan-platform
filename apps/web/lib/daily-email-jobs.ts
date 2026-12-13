import 'server-only';
import { maybeRunAccountSuspensionLift } from '@/lib/account-suspension.server';
import { sweepOldDownloadZips } from '@/lib/papic-download-all.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendEmail } from '@/lib/email';
import { runConnectionRequestExpiry } from '@/lib/connection-request-expiry';
import {
  buildAnniversaryEmail,
  buildAnniversaryHeadsupEmail,
  anniversaryUnsubscribeHeaders,
} from '@/lib/anniversary-emails';
import {
  buildRenewalReminderEmail,
  renewalUnsubscribeHeaders,
} from '@/lib/subscription-renewal-emails';
import {
  buildGodchildReminderEmail,
  godchildReminderUnsubscribeHeaders,
} from '@/lib/godchild-reminder-emails';
import {
  DEFAULT_FULL_RES_RETENTION_DAYS,
  FULL_RES_POST_EVENT_GRACE_DAYS,
} from '@/lib/papic-fullres-drop-core';
import { dependentPeopleEnabled } from '@/lib/dependent-people-flag';
import { isDataPrivacyControlActiveWith } from '@/lib/data-privacy-controls';
import { eventSkuActive } from '@/lib/entitlements';
import { runPapicOriginalsReminders } from '@/lib/papic-originals-reminder';
import { runClaimedJob, DAILY_GAP_MS } from '@/lib/periodic-jobs';
import { maybeRunPushSchedule } from '@/lib/push-schedule.server';
import { GUEST_REMINDER_GAP_MS } from '@/lib/periodic-job-registry';
import { addDaysToIso } from '@/lib/anniversary-dates';
import { runSupplierNightBeforeEmailReminders } from '@/lib/supplier-night-before-email';
import { runGuestReminderEmails } from '@/lib/guest-reminder-emails';
import { runMakerTrialEmails } from '@/lib/maker-trial-emails.server';
import { runMakerPriceNoticeEmails } from '@/lib/maker-price-notice-emails.server';
import { runVerifiedBadgeDeadlineSweep } from '@/lib/verified-badge-sweep';
import { eventWordsFor, type EventWords } from '@/app/[slug]/_lib/event-words';
import { logQueryError } from '@/lib/supabase/error-detect';
import { isMakerStoreTool, toolOfSku } from '@/lib/supplier-store';
import { MAKERS } from '@/lib/makers';
import { routes } from '@/lib/routes';

/**
 * CRON-FREE daily email jobs — the anniversary digest, subscription-renewal
 * reminders, and the Papic full-res drop warning, extracted VERBATIM from the
 * retired /api/cron/{anniversary-digest,renewal-reminders,papic-fullres-drop-
 * warning} routes (their post-auth bodies were `req`-free). Each keeps its own
 * atomic idempotency lock (email_log unique / warned_at stamp), so a double-fire
 * can never double-send. Driven by PUBLIC-surface `after()` traffic (app/page +
 * explore) so they run daily even when no admin/vendor is online — same reason
 * digest-flush picks public traffic.
 */
const APP_URL = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com').replace(/\/+$/, '');

// ── Anniversary "on this day" digest ─────────────────────────────────────────
const ANNIVERSARY_MAX_BATCH = 200;

/** Today's date as YYYY-MM-DD in Asia/Manila (UTC+8, no DST). */
function manilaTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

type AnniversaryCandidate = {
  event_id: string;
  display_name: string | null;
  slug: string | null;
  event_date: string;
  years_ago: number;
  couple_user_id: string;
  couple_email: string;
  couple_name: string | null;
  /**
   * The event's own type, added to the selector by migration 20271174085072.
   *
   * ⚠ OPTIONAL ON PURPOSE, AND THAT IS A DEPLOY-WINDOW GUARD, NOT LOOSENESS.
   * If this code ships before its migration applies, the older function returns
   * no such column and every candidate arrives with `undefined` — see
   * `anniversaryWordsFor`, which refuses to send rather than guessing.
   */
  event_type?: string | null;
};

/**
 * The event's own words for the anniversary mail, or `null` if we must not send.
 *
 * 🔒 FAILS TOWARD SILENCE, IN BOTH DIRECTIONS. An unknown type (the deploy
 * window above) and a solemn one both return `null`. The selector already
 * refuses solemn types — this is the second gate, and it exists because the
 * first one lives in SQL a future caller may not go through.
 *
 * `resolveProfile` reads `event_type_profiles`, which is anon-readable
 * (`event_type_profiles_read_all`), so it answers correctly in this job's
 * session-less `after()` context and degrades to the code profile on any error
 * — and the code profile for a funeral is FUNERAL_PROFILE, which is solemn.
 */
async function anniversaryWordsFor(
  eventType: string | null | undefined,
): Promise<{ eventType: string; words: EventWords } | null> {
  const key = (eventType ?? '').trim();
  if (!key) return null;
  const words = await eventWordsFor(key);
  if (words.solemn) return null;
  return { eventType: key, words };
}

export async function runAnniversaryDigest(): Promise<{ scanned: number; sent: number }> {
  const pToday = manilaTodayIso();
  const anniversaryYear = Number(pToday.slice(0, 4));
  const admin = createAdminClient();

  const { data, error } = await admin.rpc('couples_with_anniversary_today', { p_today: pToday });
  if (error) {
    console.error('[anniversary-digest] rpc failed:', error.message);
    return { scanned: 0, sent: 0 };
  }
  const candidates = ((data ?? []) as AnniversaryCandidate[]).slice(0, ANNIVERSARY_MAX_BATCH);

  let sent = 0;
  for (const c of candidates) {
    try {
      // 🔒 THE OCCASION IS RESOLVED BEFORE THE LOCK IS CLAIMED, DELIBERATELY.
      // The lock is once a YEAR: claiming it and then declining to send burns
      // this event's whole anniversary. Skipping first means a deploy-window
      // miss is simply retried tomorrow.
      const occasion = await anniversaryWordsFor(c.event_type);
      if (!occasion) {
        console.warn('[anniversary-digest] no send for', c.event_id, '— type:', c.event_type ?? '(absent)');
        continue;
      }

      // Claim the per-anniversary lock. A unique-violation (23505) means
      // it's already been sent this year — skip without sending.
      const { error: lockErr } = await admin
        .from('anniversary_email_log')
        .insert({ event_id: c.event_id, anniversary_year: anniversaryYear });
      if (lockErr) {
        // 23505 = already sent this year (expected, the lock working as
        // designed) — anything else is a genuinely dropped send and this
        // log IS the audit trail for it, so it must not stay silent.
        if (lockErr.code !== '23505') {
          logQueryError('daily-email-jobs: anniversary_email_log lock insert', lockErr, {
            event_id: c.event_id,
          });
        }
        continue;
      }

      const to = (c.couple_email ?? '').trim();
      if (!to) continue; // no reachable address; lock already claimed → no retry

      const built = buildAnniversaryEmail({
        coupleName: (c.couple_name ?? '').trim() || (c.display_name ?? '').trim(),
        eventName: (c.display_name ?? '').trim(),
        yearsAgo: c.years_ago,
        ctaHref: `${APP_URL}${routes.dashboard.index()}?seg=memories&tab=photos`,
        eventType: occasion.eventType,
        words: occasion.words,
      });
      // The builder's own refusal (solemn register). Unreachable behind the two
      // gates above — kept because "unreachable" is a claim, not a mechanism.
      if (!built) continue;
      const { subject, text, html } = built;

      const result = await sendEmail({ to, subject, text, html, headers: anniversaryUnsubscribeHeaders() });
      if (result.ok) {
        sent += 1;
        await admin
          .from('anniversary_email_log')
          .update({ resend_id: result.id })
          .eq('event_id', c.event_id)
          .eq('anniversary_year', anniversaryYear);
      } else {
        // Send failed / Resend unconfigured — release the lock so a later run
        // retries. A possible duplicate beats a silently-dropped anniversary.
        await admin
          .from('anniversary_email_log')
          .delete()
          .eq('event_id', c.event_id)
          .eq('anniversary_year', anniversaryYear);
      }
    } catch (e) {
      console.error('[anniversary-digest] candidate failed:', c.event_id, e);
    }
  }
  return { scanned: candidates.length, sent };
}

// ── First-anniversary HEADS-UP (planning-timing, ~6 weeks before) ────────────
// Reuses couples_with_anniversary_today with a FUTURE target date: the couples
// whose anniversary falls on (today + 6 weeks) with years_ago === 1 are exactly
// those whose FIRST anniversary is 6 weeks out. Own-data only (the event's own
// date) — zero PII beyond what the day-of digest already reads.
const HEADSUP_WEEKS = 6;
const HEADSUP_DAYS = HEADSUP_WEEKS * 7;

export async function runAnniversaryHeadsup(): Promise<{ scanned: number; sent: number }> {
  const pTarget = addDaysToIso(manilaTodayIso(), HEADSUP_DAYS);
  const anniversaryYear = Number(pTarget.slice(0, 4));
  const admin = createAdminClient();

  const { data, error } = await admin.rpc('couples_with_anniversary_today', { p_today: pTarget });
  if (error) {
    console.error('[anniversary-headsup] rpc failed:', error.message);
    return { scanned: 0, sent: 0 };
  }
  // years_ago === 1 at the target date === the FIRST anniversary is HEADSUP_DAYS out.
  const candidates = ((data ?? []) as AnniversaryCandidate[])
    .filter((c) => c.years_ago === 1)
    .slice(0, ANNIVERSARY_MAX_BATCH);

  let sent = 0;
  for (const c of candidates) {
    try {
      // Same order as the digest, and for the same reason — the lock is
      // once a year, so it is claimed only once we know we will send.
      const occasion = await anniversaryWordsFor(c.event_type);
      if (!occasion) {
        console.warn('[anniversary-headsup] no send for', c.event_id, '— type:', c.event_type ?? '(absent)');
        continue;
      }

      const { error: lockErr } = await admin
        .from('anniversary_headsup_log')
        .insert({ event_id: c.event_id, anniversary_year: anniversaryYear });
      if (lockErr) {
        if (lockErr.code !== '23505') {
          // 23505 → already sent this year's heads-up (expected); anything
          // else is a genuinely dropped send and must not stay silent.
          logQueryError('daily-email-jobs: anniversary_headsup_log lock insert', lockErr, {
            event_id: c.event_id,
          });
        }
        continue;
      }

      const to = (c.couple_email ?? '').trim();
      if (!to) continue;

      const built = buildAnniversaryHeadsupEmail({
        coupleName: (c.couple_name ?? '').trim() || (c.display_name ?? '').trim(),
        eventName: (c.display_name ?? '').trim(),
        // The year page is retired into the board's "Worth planning" shelf
        // (owner 2026-08-21). Pointing at the shelf directly rather than at the
        // redirect: an email lives for years, and a link that survives one hop
        // today is a link that 404s the day somebody deletes the redirect.
        ctaHref: `${APP_URL}${routes.dashboard.index()}?seg=events#worth-planning`, // Unihome v5: the shelf is on the full Events board
        weeksAway: HEADSUP_WEEKS,
        eventType: occasion.eventType,
        words: occasion.words,
      });
      if (!built) continue;
      const { subject, text, html } = built;

      const result = await sendEmail({ to, subject, text, html, headers: anniversaryUnsubscribeHeaders() });
      if (result.ok) {
        sent += 1;
        await admin
          .from('anniversary_headsup_log')
          .update({ resend_id: result.id })
          .eq('event_id', c.event_id)
          .eq('anniversary_year', anniversaryYear);
      } else {
        await admin
          .from('anniversary_headsup_log')
          .delete()
          .eq('event_id', c.event_id)
          .eq('anniversary_year', anniversaryYear);
      }
    } catch (e) {
      console.error('[anniversary-headsup] candidate failed:', c.event_id, e);
    }
  }
  return { scanned: candidates.length, sent };
}

// ── Godchild birthday reminders (family graph, counsel-gated, flag-off) ──────
// A ninong/ninang with reminders on gets a heads-up ~2 weeks before their
// godchild's birthday. Reads a THIRD PARTY email + a MINOR's birthday — so the
// whole job is gated behind dependentPeopleEnabled() (the godparents/dependents
// tables are empty in prod until the DPO clears counsel + flips the flag). The
// RPC does the next-birthday math (Feb-29 safe); this pairs the email + locks.
const GODCHILD_WITHIN_DAYS = 14;
const GODCHILD_MAX_BATCH = 200;

const GODCHILD_BD_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Manila',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});

type GodchildReminderCandidate = {
  godparent_id: string;
  godparent_name: string;
  godparent_email: string;
  role: string | null;
  godchild_name: string;
  next_birthday: string; // YYYY-MM-DD
  turning_age: number;
};

/** Whole days from `fromIso` to `toIso` (both YYYY-MM-DD, UTC-anchored — TZ-safe). */
function daysBetweenIso(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.round((to - from) / 86400000);
}

export async function runGodchildBirthdayReminders(): Promise<{ scanned: number; sent: number }> {
  // Flag-off in prod: the underlying tables are empty, but short-circuit anyway
  // so we never even issue the RPC until the deliberate DPO flag flip.
  if (!dependentPeopleEnabled()) return { scanned: 0, sent: 0 };

  const admin = createAdminClient();
  // Godparent/godchild edges are faith-rite (sensitive PI) processing — fenced
  // behind the faith_religion_graph data-privacy control, ANDed with the flag.
  // Fail-closed: no religion-derived reminders unless the control is Active.
  if (!(await isDataPrivacyControlActiveWith(admin, 'faith_religion_graph'))) {
    return { scanned: 0, sent: 0 };
  }

  const today = manilaTodayIso();

  const { data, error } = await admin.rpc('godchildren_with_birthday_soon', {
    p_today: today,
    p_within: GODCHILD_WITHIN_DAYS,
  });
  if (error) {
    console.error('[godchild-birthday] rpc failed:', error.message);
    return { scanned: 0, sent: 0 };
  }
  const candidates = ((data ?? []) as GodchildReminderCandidate[]).slice(0, GODCHILD_MAX_BATCH);

  let sent = 0;
  for (const c of candidates) {
    try {
      const reminderYear = Number(c.next_birthday.slice(0, 4));
      const { error: lockErr } = await admin
        .from('godchild_reminder_log')
        .insert({ godparent_id: c.godparent_id, reminder_year: reminderYear });
      if (lockErr) {
        if (lockErr.code !== '23505') {
          // 23505 → already reminded for this birthday (expected); anything
          // else is a genuinely dropped reminder and must not stay silent.
          logQueryError('daily-email-jobs: godchild_reminder_log lock insert', lockErr, {
            godparent_id: c.godparent_id,
          });
        }
        continue;
      }

      const to = (c.godparent_email ?? '').trim();
      if (!to) continue;

      const { subject, text, html } = buildGodchildReminderEmail({
        godparentName: (c.godparent_name ?? '').trim(),
        role: c.role,
        godchildName: (c.godchild_name ?? '').trim(),
        turningAge: c.turning_age,
        birthdayLabel: GODCHILD_BD_FMT.format(new Date(`${c.next_birthday}T12:00:00+08:00`)),
        daysAway: daysBetweenIso(today, c.next_birthday),
        ctaHref: APP_URL,
      });

      const result = await sendEmail({ to, subject, text, html, headers: godchildReminderUnsubscribeHeaders() });
      if (result.ok) {
        sent += 1;
        await admin
          .from('godchild_reminder_log')
          .update({ resend_id: result.id })
          .eq('godparent_id', c.godparent_id)
          .eq('reminder_year', reminderYear);
      } else {
        await admin
          .from('godchild_reminder_log')
          .delete()
          .eq('godparent_id', c.godparent_id)
          .eq('reminder_year', reminderYear);
      }
    } catch (e) {
      console.error('[godchild-birthday] candidate failed:', c.godparent_id, e);
    }
  }
  return { scanned: candidates.length, sent };
}

// ── Subscription renewal reminders ───────────────────────────────────────────
const REMINDER_DAYS = 7;

/**
 * 🛠 A maker's paid term (owner 2026-12-01, e3d4af51: a month or a year, re-paid by hand — no auto-renew): the maker the
 * shop knows ("Cake Maker", "Attire Maker"), or null for any other SKU.
 */
function makerTitleFor(serviceKey: string): string | null {
  const tool = toolOfSku(serviceKey);
  if (!tool || !isMakerStoreTool(tool)) return null;
  const m = MAKERS.find((x) => x.tool === tool);
  return m ? (m.toolkitTitle ?? m.title) : null;
}

/** Where the reminder's Renew goes: a maker → its Toolkit page (Add a month · Add a year); anything else → pricing. */
function renewUrlFor(serviceKey: string): string {
  const tool = toolOfSku(serviceKey);
  return tool && isMakerStoreTool(tool) ? `${APP_URL}${routes.vendorDashboard.shop.store.item('tools', tool)}` : `${APP_URL}/pricing`;
}

function productTitleFor(serviceKey: string): string {
  const maker = makerTitleFor(serviceKey);
  if (maker) return maker;
  if (serviceKey === 'EVENT_SUBDOMAIN' || serviceKey === 'vendor_subdomain') return 'Custom Subdomain';
  if (serviceKey === 'vendor_ai_addon') return 'Vendor AI';
  if (serviceKey === 'vendor_3d_booth') return '3D Booth';
  if (serviceKey === 'vendor_specialized_tools' || serviceKey === 'vendor_specialized_tools_annual') {
    return 'Specialized tools';
  }
  return 'Setnayan subscription';
}

type RenewalCandidate = {
  order_id: string;
  service_key: string;
  expires_at: string;
  buyer_email: string;
  buyer_name: string | null;
};

export async function runRenewalReminders(): Promise<{ scanned: number; sent: number }> {
  const admin = createAdminClient();
  const window = `${REMINDER_DAYS}d`;

  const { data, error } = await admin.rpc('subscriptions_due_for_renewal_reminder', {
    p_days: REMINDER_DAYS,
  });
  if (error) {
    console.error('[renewal-reminders] rpc failed:', error.message);
    return { scanned: 0, sent: 0 };
  }
  const candidates = (data ?? []) as RenewalCandidate[];
  let sent = 0;

  for (const c of candidates) {
    try {
      // Atomic idempotency lock — insert first; a duplicate (already reminded
      // this window) trips UNIQUE (order_id, reminder_window) → skip.
      const { error: lockErr } = await admin
        .from('renewal_reminder_log')
        .insert({ order_id: c.order_id, reminder_window: window });
      if (lockErr) {
        // 23505 = already reminded this window (expected); anything else is
        // a genuinely dropped reminder and must not stay silent.
        if (lockErr.code !== '23505') {
          logQueryError('daily-email-jobs: renewal_reminder_log lock insert', lockErr, {
            order_id: c.order_id,
          });
        }
        continue;
      }

      const email = buildRenewalReminderEmail({
        name: c.buyer_name,
        productTitle: productTitleFor(c.service_key),
        expiresAt: new Date(c.expires_at),
        renewUrl: renewUrlFor(c.service_key),
      });
      const result = await sendEmail({
        to: c.buyer_email,
        subject: email.subject,
        text: email.text,
        html: email.html,
        headers: renewalUnsubscribeHeaders(),
      });
      if (result.ok) {
        sent += 1;
      } else {
        // sendEmail RETURNS {ok:false} (Resend unconfigured / 429 / 5xx) rather
        // than throwing, so the catch below never sees it. Release the
        // idempotency lock so a later daily claim retries this candidate —
        // otherwise the reminder is permanently suppressed. (Anniversary pattern.)
        await admin
          .from('renewal_reminder_log')
          .delete()
          .eq('order_id', c.order_id)
          .eq('reminder_window', window);
      }
    } catch {
      // Release the lock so a later run can retry this candidate.
      await admin
        .from('renewal_reminder_log')
        .delete()
        .eq('order_id', c.order_id)
        .eq('reminder_window', window);
    }
  }
  return { scanned: candidates.length, sent };
}

// ── Papic full-res drop warning ──────────────────────────────────────────────
const WARN_LEAD_DAYS = 14;
// Bound events processed per run. The retired route had its own maxDuration=60
// budget; inside after() the work is bounded by the host page's timeout instead,
// so cap the per-run batch and let the 14-day lead window absorb the spread —
// each event stamps full_res_drop_warned_at on its own send, so the remainder is
// picked up on the next run with no double-send.
const PAPIC_WARN_MAX_BATCH = 300;

/**
 * ⚠ THIS RETURNED A HAND-TYPED 90 WHILE THE DROP USED 183.
 * `papic-fullres-drop.ts` falls back to DEFAULT_FULL_RES_RETENTION_DAYS; this
 * copy was typed separately and the two drifted on 2026-08-02. The result: the
 * one warning a couple ever gets — "download them soon" — fired at day 76 while
 * the originals actually went at day 183. **107 days early**, so the warning
 * arrived, nothing happened for three and a half months, and by the time it
 * mattered they had every reason to ignore it.
 *
 * DERIVED NOW, NOT RE-TYPED. Same env var, same constant, one source.
 */
function retentionDays(): number {
  const n = Number(process.env.PAPIC_FULLRES_RETENTION_DAYS);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_FULL_RES_RETENTION_DAYS;
}

// Papic storage PR-4 — warn about aging CLIPS too, but ONLY when the clip drop is
// actually armed (PAPIC_CLIP_DROP_ENABLED='true'). Clips only become droppable
// once they have a web copy (clip_web_r2_key), and the drop's no-Drive hold-and-
// warn gate keeps an unwarned clip's raw HELD until this nudge lands — so the warn
// audience must include clip-aging events when clips are droppable, and must NOT
// warn prematurely when the clip drop is still off.
function clipDropEnabled(): boolean {
  // DELIBERATELY NOT converted to the lenient reader (lib/env-flag.ts) — it must
  // read PAPIC_CLIP_DROP_ENABLED exactly as lib/papic-fullres-drop.ts does, and
  // that one is held strict because it arms an irreversible drop. Change both or
  // neither, or the warning audience stops matching the sweep.
  return process.env.PAPIC_CLIP_DROP_ENABLED === 'true';
}

/**
 * Events whose full-res clock runs out within WARN_LEAD_DAYS.
 *
 * The SAME `papic_events_past_fullres_clock` the sweep uses
 * (`papic-fullres-drop.ts`), with BOTH offsets pulled back by the lead time — so
 * "will expire in 14 days" is computed by the identical rule that decides "has
 * expired". Pulling back only ONE offset would give zero lead time on any event
 * where the post-event term binds.
 *
 * 🔑 CALLING THE SAME FUNCTION IS WHAT KEEPS THIS HONEST. When the floor moved
 * from the event's start day to the day it ENDS (owner 2026-08-10), this job
 * followed with no edit — because it does not compute the rule, it asks for it.
 * A hand-typed copy of the arithmetic here would have started warning couples
 * about a compression date the sweep no longer used, and warning LATER than the
 * sweep runs is the one direction that costs someone their originals.
 * `tests/db/papic-fullres-clock-event-end.db.test.ts` proves the pulled-back
 * call stays a superset of the sweep's.
 *
 * Returns `null` on any error — the caller then warns nobody this pass. A missed
 * nudge is recoverable next run; telling a couple their originals go in two
 * weeks when they do not is not.
 */
async function eventsApproachingTheirClock(
  admin: ReturnType<typeof createAdminClient>,
  retentionDaysMinusLead: number,
): Promise<string[] | null> {
  try {
    const { data, error } = await admin.rpc('papic_events_past_fullres_clock', {
      p_retention_days: Math.max(0, retentionDaysMinusLead),
      p_post_event_days: Math.max(0, FULL_RES_POST_EVENT_GRACE_DAYS - WARN_LEAD_DAYS),
    });
    if (error) console.error('[supabase-error] lib/daily-email-jobs.ts · rpc:papic_events_past_fullres_clock', error);
    if (error || !Array.isArray(data)) return null;
    return data
      .map((r) => String((r as { event_id?: unknown }).event_id ?? ''))
      .filter((id) => id.length > 0);
  } catch {
    return null;
  }
}

export async function runPapicDropWarning(): Promise<{ candidates: number; sent: number }> {
  const admin = createAdminClient();
  const days = retentionDays();
  const cutoff = new Date(Date.now() - (days - WARN_LEAD_DAYS) * 86_400_000).toISOString();
  const clipsArmed = clipDropEnabled();

  const [seat, guest, seatClips, guestClips] = await Promise.all([
    admin
      .from('papic_photos')
      .select('event_id')
      .eq('photo_type', 'photo')
      .is('full_res_dropped_at', null)
      .not('display_r2_key', 'is', null)
      .lt('captured_at', cutoff)
      .limit(4000),
    admin
      .from('papic_guest_captures')
      .select('event_id')
      .or('media_type.is.null,media_type.eq.photo')
      .is('full_res_dropped_at', null)
      .not('display_r2_key', 'is', null)
      .lt('captured_at', cutoff)
      .limit(4000),
    // Clip branches mirror the drop sweep's clip candidate filter (a web copy must
    // exist) so we only nudge couples whose clip originals are actually droppable.
    clipsArmed
      ? admin
          .from('papic_photos')
          .select('event_id')
          .eq('photo_type', 'clip')
          .is('full_res_dropped_at', null)
          .not('clip_web_r2_key', 'is', null)
          .lt('captured_at', cutoff)
          .limit(4000)
      : Promise.resolve({ data: [] as { event_id: string }[] }),
    clipsArmed
      ? admin
          .from('papic_guest_captures')
          .select('event_id')
          .eq('media_type', 'clip')
          .is('full_res_dropped_at', null)
          .not('clip_web_r2_key', 'is', null)
          .lt('captured_at', cutoff)
          .limit(4000)
      : Promise.resolve({ data: [] as { event_id: string }[] }),
  ]);
  const agingEventIds = [
    ...new Set(
      [
        ...(seat.data ?? []),
        ...(guest.data ?? []),
        ...(seatClips.data ?? []),
        ...(guestClips.data ?? []),
      ].map((r) => r.event_id as string),
    ),
  ];
  if (agingEventIds.length === 0) return { candidates: 0, sent: 0 };

  // ⚠ THE QUERIES ABOVE ONLY KNOW captured_at. The DROP's clock is
  // `max(first_capture + retention, event_LAST_day + FULL_RES_POST_EVENT_GRACE_DAYS)`
  // — the last day being the event's end date when it spans several days, else
  // its start date (owner 2026-08-10, "3 months after the event ends")
  // — so for an engagement shoot months before the wedding, the post-event term
  // binds and the photo is NOT droppable when its own age says it is. Warning on
  // age alone would still be early for exactly the case the owner asked about.
  //
  // Intersect with the SAME rpc the sweep uses, both offsets pulled back by the
  // lead time. Fail-CLOSED on error: warning nobody this pass is recoverable
  // next run; a false "your full-resolution originals go in two weeks" is not.
  // (The PHOTOS never go — only the originals are replaced by the compressed
  // copies that the gallery keeps for good. Say compressed, not deleted.)
  const dueSoon = await eventsApproachingTheirClock(admin, days - WARN_LEAD_DAYS);
  if (dueSoon === null) return { candidates: 0, sent: 0 };
  const dueSet = new Set(dueSoon);
  const eventIds = agingEventIds.filter((id) => dueSet.has(id));
  if (eventIds.length === 0) return { candidates: 0, sent: 0 };

  const { data: events } = await admin
    .from('events')
    .select('event_id, display_name, event_type, full_res_drop_warned_at')
    .in('event_id', eventIds)
    .is('full_res_drop_warned_at', null)
    .limit(PAPIC_WARN_MAX_BATCH);

  let sent = 0;
  for (const ev of events ?? []) {
    const eventId = ev.event_id as string;
    // Keep-Full-Res owners keep their originals — no drop, no warning.
    if (await eventSkuActive(admin, eventId, 'HIGH_RES_ARCHIVE').catch(() => false)) continue;

    const { data: member } = await admin
      .from('event_members')
      .select('user_id')
      .eq('event_id', eventId)
      .eq('member_type', 'couple')
      .limit(1)
      .maybeSingle();
    if (!member?.user_id) continue;

    const { data: user } = await admin
      .from('users')
      .select('email')
      // users.id is BIGSERIAL; the auth UUID is users.user_id — join on the
      // UUID or this always matches 0 rows and the full-res drop warning never sends.
      .eq('user_id', member.user_id as string)
      .maybeSingle();
    const email = (user?.email as string | null) ?? null;
    if (!email) continue;

    // No name → the event's own word ("Your birthday gallery"), never "your
    // wedding" (which also read "Your your wedding …" in the subject).
    const name =
      (ev.display_name as string | null) ??
      (await eventWordsFor((ev.event_type as string | null) ?? 'wedding')).eventWord;
    const res = await sendEmail({
      to: email,
      subject: `Your ${name} full-resolution photos — a quick heads-up`,
      // ⚠ The third bullet used to offer "a full account export" as a way to
      // save the originals. NO SUCH EXPORT EXISTS for a couple — there is no
      // settings route, no action, nothing. It was the safest-SOUNDING of the
      // three options, so a worried couple would pick it and end up with
      // nothing. Only the two things that actually move pixels are listed now,
      // and Drive is named first because it is the one that keeps working
      // after the three months are up (the photo rule, owner 2026-11-03).
      text: `Hi! Your ${name} Memories on Setnayan are kept online for life.\n\nIn about two weeks, we'll switch the full-resolution copies we host to a lighter, compressed version — that compressed copy is kept in your Memories for life. Your Memories keep every photo; we just won't be holding the full-resolution originals after that. Here are the two ways to keep the originals before then:\n\n• Connect Google Drive and every original saves to your own account automatically, at full resolution, free — and after the three months are up, your Download still gives you the original from your Drive.\n• Or download them from your Memories — a single photo, or the whole event as a ZIP.\n\nThis is just a heads-up so you can grab the full-res originals if you'd like — your Memories are safe either way.\n\n— Setnayan`,
    });
    // Only mark warned when the email actually went (or the address is dead) —
    // if Resend isn't configured yet, leave it unwarned so it retries later.
    if (res.ok || res.reason === 'placeholder_recipient') {
      await admin
        .from('events')
        .update({ full_res_drop_warned_at: new Date().toISOString() })
        .eq('event_id', eventId);
      if (res.ok) sent += 1;
    }
  }
  return { candidates: events?.length ?? 0, sent };
}

// ── Grouped public runner ────────────────────────────────────────────────────
/**
 * Fire the daily email jobs off PUBLIC-surface traffic. Each is claim-gated to
 * ~once/day (so exactly one visitor's request per day does the work) and keeps
 * its own send-idempotency lock. Best-effort, never throws.
 */
export async function runDailyEmailJobs(): Promise<void> {
  // 📱 Rides the same public traffic: the 7 am phone release and the evening summary (no email in it).
  await maybeRunPushSchedule();
  await runClaimedJob('anniversary-digest', DAILY_GAP_MS, async () => {
    const { sent } = await runAnniversaryDigest();
    return sent;
  });
  await runClaimedJob('anniversary-headsup', DAILY_GAP_MS, async () => {
    const { sent } = await runAnniversaryHeadsup();
    return sent;
  });
  await runClaimedJob('godchild-birthday-reminder', DAILY_GAP_MS, async () => {
    const { sent } = await runGodchildBirthdayReminders();
    return sent;
  });
  await runClaimedJob('renewal-reminders', DAILY_GAP_MS, async () => {
    const { sent } = await runRenewalReminders();
    return sent;
  });
  // 🆓 The maker trial's day-4 and last-day emails (owner 2026-12-01, 723109bc). Every ~6 h like the guest reminders,
  // so the 24 h last-day window is never skipped; the per order × kind lock keeps the extra runs from double-sending.
  await runClaimedJob('maker-trial-emails', GUEST_REMINDER_GAP_MS, async () => {
    const { sent } = await runMakerTrialEmails();
    return sent;
  });
  // 💳 A maker price rise: 30 days' notice to every shop renewing it by card (owner 2026-12-01, f22db349). Once per notice.
  await runClaimedJob('maker-price-notice-emails', DAILY_GAP_MS, async () => {
    const { sent } = await runMakerPriceNoticeEmails();
    return sent;
  });
  await runClaimedJob('papic-fullres-drop-warning', DAILY_GAP_MS, async () => {
    const { sent } = await runPapicDropWarning();
    return sent;
  });
  // 📸 Not an email — the photo rule's IN-APP reminders at day 60 · 80 · 89 after the event's last day (owner
  // 2026-11-03, "no new emails"), riding the same daily traffic-driven runner.
  await runClaimedJob('papic-originals-reminders', DAILY_GAP_MS, async () => {
    const { sent } = await runPapicOriginalsReminders();
    return sent;
  });
  // 📦 Not an email — the Download all zips (built into storage on demand, owner 2026-11-03) are deleted 48 h later.
  await runClaimedJob('download-all-zip-sweep', DAILY_GAP_MS, async () => {
    const deleted = await sweepOldDownloadZips();
    if (deleted === null) throw new Error('download-all zip sweep could not list storage — see [download-all] in the logs');
    return deleted;
  });
  // Not an email job — a RETENTION job, riding the same traffic-driven runner
  // because this codebase has no cron. It keeps the sentence `/privacy` prints
  // about unanswered and declined connection requests; before it existed,
  // nothing deleted them and the promise was live and unbacked.
  await runClaimedJob('connection-request-expiry', DAILY_GAP_MS, async () => {
    const { deleted } = await runConnectionRequestExpiry();
    // The sweep already distinguishes "deleted nothing" (0) from "the delete
    // never happened" (null). Turn the null into a RECORDED failure rather than
    // letting it reach the ledger as an absent count — for a retention promise
    // with a date on it, "we do not know" must not look like "nothing was due".
    if (deleted === null) {
      throw new Error('expire_stale_connection_requests failed — see [connection-expiry] in the logs');
    }
    return deleted;
  });
  // ⏸ Not an email — account holds that reached their Until date are lifted (owner 2026-11-13, ACCOUNT SUSPEND),
  // hourly, on the same traffic-driven runner (lib/account-suspension.server.ts).
  await maybeRunAccountSuspensionLift();
  // S5 — ships OFF (WHATS_NEXT_Suppliers_Room_SESSIONS_2026-08-27.md). The
  // claim always fires; runSupplierNightBeforeEmailReminders() itself no-ops
  // until isSupplierNightBeforeEmailEnabled() is flipped, so this mount stays
  // permanently present rather than being a second thing to remember to wire.
  await runClaimedJob('supplier-night-before-email', DAILY_GAP_MS, async () => {
    const { sent } = await runSupplierNightBeforeEmailReminders();
    return sent;
  });
  // The Verified badge's deadline (owner 2026-09-11 · Q4 + Q5): the 60-day
  // reminder and the "badge is off" note. The badge itself expires on read,
  // so a missed day here delays a NOTE, never the badge; and nothing in it
  // hides or unpublishes a shop.
  await runClaimedJob('verified-badge-deadlines', DAILY_GAP_MS, async () => {
    const { reminded, lapsed } = await runVerifiedBadgeDeadlineSweep();
    return reminded + lapsed;
  });
  // 📮 Guest reminder emails at 30 · 7 · 1 days (owner 2026-09-26). Every ~6h,
  // not daily — a skipped calendar day is the whole day-before reminder; the
  // per guest × milestone lock keeps the extra windows from ever double-sending.
  // The couple's switch is read inside, per event, from the live config.
  await runClaimedJob('guest-reminder-emails', GUEST_REMINDER_GAP_MS, async () => {
    const { sent } = await runGuestReminderEmails();
    return sent;
  });
}
