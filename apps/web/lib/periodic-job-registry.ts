/**
 * THE CRON-FREE JOB CATALOG, AND HOW TO READ A RUN — pure, no server-only.
 *
 * This repo has no scheduler. Every periodic job rides on request traffic
 * through Next `after()` and a DB compare-and-swap (`claim_periodic_job`) picks
 * one winner per window. That design is DELIBERATE and is not what this module
 * changes (see app/admin/admin-carries-the-cron-free-jobs.test.ts).
 *
 * What it changes is what the record SAYS. Until 2026-09-15 `cron_job_runs` held
 * two columns — job_key and last_run_at — and last_run_at was stamped at the
 * instant of the CLAIM, before the body ran, inside a catch that swallowed every
 * failure. 🔑 A retention sweep that threw left a FRESH timestamp and did not
 * retry for a full week; a silently failing deletion job and a working one were
 * byte-identical from every record we keep. `/privacy` promises deletions with
 * dates on them under RA 10173, and the only evidence any of them had happened
 * was a timestamp meaning "somebody was about to try".
 *
 * ⚠ THIS FILE IS PURE ON PURPOSE. `lib/periodic-jobs.ts` imports 'server-only',
 * so a `tsx --test` file cannot import it — and a guard that can only grep is a
 * guard that cannot execute the decision. Everything here that can be got wrong
 * (which key belongs to which promise, what counts as "never closed", what
 * counts as overdue) lives here, where a test RUNS it.
 */

/** ~once per day (the first eligible request after this gap wins the day). */
export const DAILY_GAP_MS = 20 * 60 * 60 * 1000;

/**
 * ⏳ The Event Ultra countdown video's sweep (owner, planning session 7 Dec 2026): at most once an hour, so a file is gone
 * within about an hour of its event day ending (Manila), and the "download your copy" notice goes the day before.
 * Every door to the file also checks the day itself, so a link never outlives the day even between runs.
 */
export const COUNTDOWN_VIDEO_GAP_MS = 60 * 60 * 1000;

/** 🔁 Maker card renewals: at most one run per 50 minutes (the workflow fires hourly at :05; traffic fills a gap). */
export const MAKER_RENEWALS_GAP_MS = 50 * 60 * 1000;

/** ~once per week (slightly under 7d so it reliably fires each week). */
export const WEEKLY_GAP_MS = 6 * 24 * 60 * 60 * 1000;

/**
 * How often the unbilled booking-fee repair may run.
 *
 * Money, so not the daily tier — a fee that opened and was never billed is
 * revenue nobody is being asked for, and the supplier is shown nothing owed in
 * the meantime. Not the 10-minute tier either: the repair is a heal, the
 * condition is rare, and its body runs a collector per row inside an `after()`
 * budget. Half an hour bounds the exposure to one window while keeping a quiet
 * estate (0 charges in this state in production on 2026-09-21) almost free.
 */
export const UNBILLED_FEE_REPAIR_GAP_MS = 30 * 60 * 1000;

/**
 * Phase 2 of the admin BDO batch match (owner 2026-11-17, "Hold 30 min, then
 * pay"): an exact match is recorded, waits 30 minutes for an Undo, and this
 * job then runs the normal approve. Five minutes, so a hold pays within about
 * 35 minutes of the drop while admin traffic lasts; a quiet window does
 * nothing when no hold is due (one indexed read).
 */
export const RECEIVED_AUTO_RELEASE_GAP_MS = 5 * 60 * 1000;

/**
 * CTRL-B3 build 5. Twice a day: peer bands move with the catalogue, not the hour.
 *
 * 🔑 DECLARED HERE, NOT IMPORTED FROM `price-band-refill.server.ts`. That module
 * is `server-only`, and pulling it in here would drag the import into every
 * consumer of this registry. The server module imports THIS constant instead —
 * one number, and the direction of the dependency is what keeps it usable.
 */
export const PRICE_BAND_REFILL_GAP_MS = 12 * 60 * 60 * 1000;

/**
 * Guest reminder emails at 30 · 7 · 1 days before the event (owner 2026-09-26).
 *
 * Every six hours, not daily: the daily gap (~20h) drifts four hours earlier
 * each day and a quiet site can skip a calendar day, which for the DAY-BEFORE
 * reminder is the whole reminder. Six hours gives four chances per day at a
 * query that is one indexed `event_date IN (…)` lookup when nothing is due.
 * Sends are idempotent per guest × milestone (`guest_reminder_email_log`), so
 * the extra claims can never double-send.
 *
 * 🔑 DECLARED HERE, IMPORTED BY `guest-reminder-emails.ts` — same direction as
 * `PRICE_BAND_REFILL_GAP_MS`, so this registry never drags `server-only` in.
 */
export const GUEST_REMINDER_GAP_MS = 6 * 60 * 60 * 1000;

/**
 * An account hold "lifts itself on the Until date" (owner 2026-11-13, ACCOUNT SUSPEND). Hourly: the sign-in ban ends
 * on the exact instant by itself (GoTrue `banned_until`); this job clears the database half (the person's row and
 * their shops) and tells them, so a 7-day hold never keeps a shop hidden for a day longer. When nothing is due the
 * body is one indexed read.
 *
 * 🔑 DECLARED HERE, IMPORTED BY `account-suspension.server.ts` — same direction as `PRICE_BAND_REFILL_GAP_MS`.
 */
export const ACCOUNT_SUSPENSION_LIFT_GAP_MS = 60 * 60 * 1000;

/**
 * The face-tagging selfie is erased when the event's Papic closes — twelve hours
 * after the event ends (owner 2026-09-30, DECISION_LOG "FACE DATA: THREE OWNER
 * ANSWERS"). Half an hour: the close is an instant a guest was promised, so the
 * erase must not trail it by a day, and when nothing is due the body is two
 * indexed reads.
 *
 * 🔑 DECLARED HERE, IMPORTED BY `face-selfie-erase.ts` — same direction as
 * `PRICE_BAND_REFILL_GAP_MS`, so this registry never drags `server-only` in.
 */
export const FACE_SELFIE_PAPIC_CLOSE_GAP_MS = 30 * 60 * 1000;

/**
 * The one end-of-event face rescan (owner 2026-09-30, "2. a") runs in slices —
 * a photo cap and a time budget per run (lib/face-rescan.ts) — and must finish
 * inside the 12 hours between the event ending and Papic closing. Five minutes
 * between slices: ~120 photos a slice is ~1,400 an hour at full traffic, and
 * when nothing is due the body is one indexed read.
 */
export const FACE_RESCAN_GAP_MS = 5 * 60 * 1000;

/**
 * Papic save-first upload sweep (lib/papic-upload-sweep.ts). HOURLY, not daily:
 * review 2026-10-23 (major 6) — settled intent rows are forgotten ~15 minutes
 * after their shot is recorded, so the table must be drained often or it grows
 * by every piece every phone sends. Fired from admin traffic AND the capture
 * routes, so a quiet admin console does not stall it.
 */
export const PAPIC_UPLOAD_SWEEP_GAP_MS = 60 * 60 * 1000;

/** Files of a photo its own guest deleted, tried again (`lib/guest-deletes-own-shot.server.ts`). */
export const GUEST_DELETED_SHOT_SWEEP_GAP_MS = 60 * 60 * 1000;

/**
 * Live Watch venue-check test uploads (lib/venue-check-sweep.ts). A finished or cancelled check deletes its
 * own upload at once; this hourly sweep removes the ones whose phone left mid-run. Fired from admin traffic
 * AND from every check that starts, so it does not wait on the admin console.
 */
export const VENUE_PROBE_SWEEP_GAP_MS = 60 * 60 * 1000;

/**
 * A supplier's event photo goes on its page once its 7-day guest notice has passed (owner 2026-10-03, DECISION_LOG "A
 * SUPPLIER'S OWN PAPIC PHOTOS GO ON ITS PORTFOLIO AUTOMATICALLY AFTER A 7-DAY GUEST NOTICE"). Hourly: going up late is
 * the safe direction (the photo is more private for longer, never less), and when nothing is due the body is one
 * indexed read. Declared here, imported by `supplier-page-notice.server.ts` — same direction as the others.
 */
export const SUPPLIER_PAGE_PUBLISH_GAP_MS = 60 * 60 * 1000;

/**
 * 🏅 The badge-reward backstop (owner 2026-11-15, DECISION_LOG "SUPPLIER BADGES, SEALS AND REWARDS": *"plus a
 * claim_periodic_job backstop sweep"*). A reward is paid from `after()` the moment a count moves; this daily sweep
 * pays any whose after() was lost (shops whose counts moved in the last four days, `lib/badge-earned.server.ts`).
 * Paying late is the safe direction — each reward still pays exactly once (the database's key).
 */
export const BADGE_REWARD_SWEEP_GAP_MS = DAILY_GAP_MS;

/**
 * How long after a claim a run may still legitimately be in flight.
 *
 * A job body runs inside a Vercel `after()` budget, measured in seconds to a
 * couple of minutes. Fifteen minutes is generous by an order of magnitude and
 * still far below the SHORTEST configured gap (10 minutes for the delivery
 * drain — so a drain that is genuinely stuck is caught on the following claim).
 * Past this, an open row is not "still working", it is dead.
 */
export const RUN_STALL_GRACE_MS = 15 * 60 * 1000;

/*
 * ⛔ THERE IS DELIBERATELY NO FRESHNESS RULE HERE, AND NONE MAY BE ADDED.
 *
 * "Every job has run within its configured gap" is the check this file exists
 * to NOT have. Several of these jobs are CORRECTLY idle for long stretches
 * because their trigger is a page nobody has opened — that is the cron-free
 * design working, not a defect.
 *
 * 🔑 THE WORKED EXAMPLE, MEASURED 2026-09-15. `samahan-story-sweep` is an
 * HOURLY job that had been silent for ten days and twenty-one hours. That reads
 * as a five-alarm fire. It was perfectly healthy: its only caller is a single
 * Samahan community page, nobody had opened one in eleven days, and the table
 * held zero rows and zero expired rows. A correct job, on an unvisited page,
 * with nothing to do.
 *
 * 🔑 AND THAT IS PRECISELY WHY OUTCOMES ARE WORTH RECORDING: a job that HAS NOT
 * RUN and a job with NOTHING TO DO produce the same silence. What separates
 * them is `rows_affected`, not the clock. Answering "is this job broken?" took
 * six queries; with an outcome on the row it takes one.
 *
 * The property this module classifies is CLAIMED ⇒ CLOSED. Never claimed-on-time.
 * A check that cries wolf on correct behaviour teaches everyone to ignore it,
 * which is worse than having no check.
 */

export type JobKind =
  /** Deletes or degrades personal data on a clock `/privacy` prints. */
  | 'retention'
  /** Everything else — sends, probes, heals, drains. */
  | 'operational';

export type PeriodicJob = {
  key: string;
  kind: JobKind;
  gapMs: number;
  /** Plain English, for the owner. He does not read code. */
  what: string;
  /**
   * TRUE when the body returns a number the run must record. Every retention
   * job does: "deleted 0" is the answer a filing asks for, and it has to be
   * distinguishable from "we never found out".
   */
  reportsCount: boolean;
};

/**
 * Every key passed to claimPeriodicJob anywhere in the tree.
 *
 * ➕ ADDING A JOB? Add it here in the same commit. `runClaimedJob` is the only
 * way to claim one, and `lib/jobs-close-what-they-claim.test.ts` counts the call
 * sites against this list — a job added without a row here fails that guard,
 * in front of a reviewer, rather than becoming a twenty-third thing whose
 * outcome nobody records.
 */
export const PERIODIC_JOBS: readonly PeriodicJob[] = [
  // ── Retention: the promises on /privacy with dates attached ──────────────
  {
    key: 'retention-sweep',
    kind: 'retention',
    gapMs: WEEKLY_GAP_MS,
    what: 'Chat threads deleted 5 years after the event (orders held 10 years for BIR), and team invites 30 days after they end',
    reportsCount: true,
  },
  {
    key: 'face-data-retention',
    kind: 'retention',
    gapMs: WEEKLY_GAP_MS,
    what: 'Face-recognition data deleted 3 months after the event ends',
    reportsCount: true,
  },
  {
    key: 'face-selfie-papic-close',
    kind: 'retention',
    gapMs: FACE_SELFIE_PAPIC_CLOSE_GAP_MS,
    what: "A guest's face-tagging selfie erased when the event's Papic closes, 12 hours after the event ends (tags stay)",
    reportsCount: true,
  },
  {
    key: 'face-rescan-after-event',
    kind: 'operational',
    gapMs: FACE_RESCAN_GAP_MS,
    what: "The one face rescan after an event ends: every photo checked against the guests who registered a selfie, before Papic closes",
    reportsCount: true,
  },
  {
    key: 'vendor-identity-retention',
    kind: 'retention',
    gapMs: WEEKLY_GAP_MS,
    what: "A supplier's raw identity uploads deleted 90 days after the decision",
    reportsCount: true,
  },
  {
    key: 'vendor-dossier-retention',
    kind: 'retention',
    gapMs: WEEKLY_GAP_MS,
    what: 'Deep Search supplier dossiers deleted after 180 days',
    reportsCount: true,
  },
  {
    key: 'papic-fullres-drop',
    kind: 'retention',
    gapMs: WEEKLY_GAP_MS,
    what: 'Full-resolution originals replaced by the 720p copy 3 months after the event’s last day',
    reportsCount: true,
  },
  {
    key: 'download-all-zip-sweep',
    kind: 'retention',
    gapMs: DAILY_GAP_MS,
    what: 'Download all zips deleted from storage 48 hours after they were made',
    reportsCount: true,
  },
  {
    key: 'account-suspension-lift',
    kind: 'operational',
    gapMs: ACCOUNT_SUSPENSION_LIFT_GAP_MS,
    what: 'Account holds lifted on their Until date — the person and their shops, and the person told',
    reportsCount: true,
  },
  {
    key: 'connection-request-expiry',
    kind: 'retention',
    gapMs: DAILY_GAP_MS,
    what: 'Unanswered and declined connection requests deleted',
    reportsCount: true,
  },
  {
    key: 'anon-draft-sweep',
    kind: 'retention',
    gapMs: DAILY_GAP_MS,
    what: 'Abandoned anonymous drafts cleaned up',
    reportsCount: true,
  },
  {
    // 🗂 CHAT FILES (owner 2026-10-28). SHIPS OFF — `CHAT_FILE_EXPIRY_ENABLED`
    // (server-side, opt-in) — and runs as a dry run until he switches it on.
    // rows_affected = objects R2 confirmed gone (HEAD 404), never "attempted".
    key: 'chat-file-expiry',
    kind: 'retention',
    gapMs: DAILY_GAP_MS,
    what: 'Chat files deleted 90 days after the event (contracts, payment proofs and anything pinned to Decisions are kept) — off until switched on',
    reportsCount: true,
  },
  {
    // ⏳ THE COUNTDOWN VIDEO (owner, planning session 7 Dec 2026): the Event Ultra countdown MP4 is kept only until the
    // event day ends, then deleted through the pinned executor; the couple is told in the app the day before.
    // rows_affected = files R2 confirmed gone (HEAD 404), never "attempted".
    key: 'countdown-video-sweep',
    kind: 'retention',
    gapMs: COUNTDOWN_VIDEO_GAP_MS,
    what: 'Countdown videos deleted once the event day ends (the couple is reminded the day before to download a copy)',
    reportsCount: true,
  },
  {
    // 🧹 FORM MEDIA (THE ONE BUILD · Forms, §4): uploads in a shop's forms folder that no item references (live or
    // retired) and that are over a day old — never a file a form still holds. rows_affected = objects deleted.
    key: 'form-media-sweep',
    kind: 'retention',
    gapMs: DAILY_GAP_MS,
    what: 'Form Maker uploads that were never saved into a form (or were removed before saving) deleted after a day',
    reportsCount: true,
  },
  {
    key: 'samahan-story-sweep',
    kind: 'retention',
    gapMs: 60 * 60 * 1000,
    what: 'Expired group stories and their files reclaimed',
    reportsCount: true,
  },
  // ── Operational ──────────────────────────────────────────────────────────
  {
    key: 'supplier-page-photo-publish',
    kind: 'operational',
    gapMs: SUPPLIER_PAGE_PUBLISH_GAP_MS,
    what: "A supplier's event photo goes on its page once the guests' 7-day notice has passed and nobody removed it",
    reportsCount: true,
  },
  {
    key: 'anniversary-digest',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'The anniversary digest email',
    reportsCount: true,
  },
  {
    key: 'anniversary-headsup',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'The anniversary heads-up email',
    reportsCount: true,
  },
  {
    key: 'godchild-birthday-reminder',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'Godchild birthday reminders',
    reportsCount: true,
  },
  {
    key: 'renewal-reminders',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'Subscription renewal reminders',
    reportsCount: true,
  },
  {
    // 🆓 ADDED 2026-12-01 (owner, DECISION_LOG 723109bc). A maker's free week gets two emails — day 4 and the last
    // day — saying when it pauses and how to keep it. Every ~6 h so the last-day window is never skipped.
    key: 'maker-trial-emails',
    kind: 'operational',
    gapMs: GUEST_REMINDER_GAP_MS,
    what: "A maker's free-trial emails on day 4 and the last day",
    reportsCount: true,
  },
  {
    // 💳 ADDED 2026-12-01 (owner, DECISION_LOG f22db349). A maker price rise gets 30 days' notice, emailed once to every
    // shop renewing that maker by card. Nothing to send until a maker price goes up.
    key: 'maker-price-notice-emails',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: "A maker price rise's 30-day notice to the shops renewing it by card",
    reportsCount: true,
  },
  {
    // 🔁 ADDED 2026-12-01 (owner, DECISION_LOG f22db349). Charges the saved card of every maker whose term ended
    // (00:05 Manila via .github/workflows/maker-renewals.yml, hourly, and public traffic as the backstop). Grace and
    // retries on the next two days. Inert while the Maya Vault switch is off.
    key: 'maker-renewals',
    kind: 'operational',
    gapMs: MAKER_RENEWALS_GAP_MS,
    what: 'Maker card renewals: charge the saved card when a term ends, retry a decline on the next two days',
    reportsCount: true,
  },
  {
    key: 'papic-fullres-drop-warning',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'The two-week warning before full-resolution originals are compressed',
    reportsCount: true,
  },
  {
    key: 'papic-originals-reminders',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: "The in-app reminders at day 60 · 80 · 89 to keep a host's original photos (no email)",
    reportsCount: true,
  },
  {
    key: 'supplier-night-before-email',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: "The supplier's night-before reminder (ships off until flipped on)",
    reportsCount: true,
  },
  {
    key: 'verified-badge-deadlines',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'Verified-badge 60-day reminder and expiry note',
    reportsCount: true,
  },
  {
    // 📮 ADDED 2026-09-28 (owner 2026-09-26, "THE LAST 30 DAYS"). Each
    // identified guest with an email gets three short reminders listing only
    // what they have not ticked on their checklist; the couple can switch them
    // off on the Maker's RSVP page. Rides `runDailyEmailJobs` like every other
    // guest-facing mail — no scheduler, no SMS.
    key: 'guest-reminder-emails',
    kind: 'operational',
    gapMs: GUEST_REMINDER_GAP_MS,
    what: 'Guest reminder emails at 30 · 7 · 1 days before the event (the couple can switch them off)',
    reportsCount: true,
  },
  {
    key: 'lock-request-expiry',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'The lock-request nudge at day 5 and expiry at day 7',
    reportsCount: true,
  },
  {
    // S40 — the deletion-handshake quartet's own comment described this
    // notice ("informational... audit trail") for a month before anything
    // emitted it. No expiry: unlike the lock handshake, a deletion ask stays
    // pending until answered or cancelled, so this is a reminder only.
    key: 'deletion-request-nudge',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'The day-3 reminder to a supplier sitting on a deletion request',
    reportsCount: true,
  },
  {
    key: 'booking-end-asks',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'An ask to end a paid booking that nobody answered in 3 days goes to Setnayan',
    reportsCount: true,
  },
  {
    key: 'badge-reward-sweep',
    kind: 'operational',
    gapMs: BADGE_REWARD_SWEEP_GAP_MS,
    what: 'Badge rewards paid to suppliers whose counts moved but whose reward was not paid at that moment',
    reportsCount: true,
  },
  {
    key: 'seo-health',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'The SEO health audit',
    reportsCount: false,
  },
  {
    key: 'seo-gsc',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'The Search Console metrics pull',
    reportsCount: false,
  },
  {
    key: 'papic-drive-copy-retry',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'Retry of stuck Google Drive copies',
    reportsCount: true,
  },
  {
    key: 'interconnection-probes',
    kind: 'operational',
    gapMs: 6 * 60 * 60 * 1000,
    what: 'The integration health probes',
    reportsCount: true,
  },
  {
    key: 'papic-nsfw-rescreen',
    kind: 'operational',
    gapMs: 20 * 60 * 1000,
    what: 'Re-screen of captures whose NSFW screen was dropped',
    reportsCount: true,
  },
  {
    // 2026-10-23 — Papic save-first: a phone PUTs pieces straight to R2; one
    // that was never recorded is an object nothing points at
    // (lib/papic-upload-sweep.ts). Staging keys after the phone's 7-day TTL
    // plus a day; an attempt's final copy only when no row points at it.
    key: 'papic-upload-sweep',
    kind: 'operational',
    gapMs: PAPIC_UPLOAD_SWEEP_GAP_MS,
    what: 'Removal of Papic uploads that were never recorded',
    reportsCount: true,
  },
  {
    // 2026-12-25 — owner: a guest may delete a photo they sent. The files go as they press; this deletes any that
    // would not go then, or that arrived after (lib/guest-deletes-own-shot.server.ts).
    key: 'guest-deleted-shot-sweep',
    kind: 'retention',
    gapMs: GUEST_DELETED_SHOT_SWEEP_GAP_MS,
    what: 'Files of photos and videos a guest deleted themselves, when one was left behind',
    reportsCount: true,
  },
  {
    // 2026-11-05 — the Live Watch venue connection check PUTs a test upload to
    // storage; a check whose phone left mid-run never deletes its own. Storage is
    // read, not a table, so nothing can be missed (lib/venue-check-sweep.ts).
    key: 'venue-probe-sweep',
    kind: 'operational',
    gapMs: VENUE_PROBE_SWEEP_GAP_MS,
    what: 'Removal of venue-check test uploads left behind by a check that never finished',
    reportsCount: true,
  },
  {
    // 🔴 ADDED 2026-09-18. The worker has existed since iteration 0011 as a
    // cron route with `TODO(0011): wire the actual cron schedule` on it — a
    // schedule that was never coming, because this repo has no scheduler by
    // design. Measured that day: five live Google grants (a couple's YouTube
    // and Drive, all three Live Studio pool channels) with every access token
    // expired, two of them since July, and every refresh token still plaintext
    // because this sweep is the only writer that seals one.
    key: 'oauth-refresh',
    kind: 'operational',
    gapMs: 60 * 60 * 1000,
    what: 'Renewal of the Google connections (YouTube, Drive, Live Watch)',
    reportsCount: true,
  },
  {
    /*
      🔴 ADDED 2026-09-21. THE ONLY REVENUE PATH, FINISHED.

      `collectBookingFeeAtLock` opens the charge through the RPC FIRST and can
      then fail at five later points — the existing-order check, the charge
      read, the payer read, the order insert, or the payments insert (which
      DELETES the order it just made). Each one leaves a `booking_fee_charges`
      row `pending` with no `orders` row: the supplier is shown nothing owed,
      the money is never collected, and no screen anywhere said so.

      The per-visitor catch-up could not heal it — it counts a `pending` charge
      as already-charged and skips exactly the rows that need repair — and a
      per-visitor sweep is the wrong shape anyway: a supplier who was never
      billed has no reason to open their dashboard. Fleet-wide, dual-mounted.
    */
    key: 'booking-fee-unbilled-repair',
    kind: 'operational',
    gapMs: UNBILLED_FEE_REPAIR_GAP_MS,
    what: 'Raising the booking-fee bill for a fee that opened but was never billed',
    reportsCount: true,
  },
  {
    /*
      💸 THE DAY A HELD TOP-UP BECOMES OVERDUE (owner 2026-11-12). From the day after an event, an unsettled
      booking-fee top-up unlists that event's review from the public stars — but the stars are a materialized
      snapshot and nothing in the database marks "the day after". This re-reads them once a day. Settling is
      instant (a trigger on the charge's status), so only the unlisting waits for this run.
    */
    key: 'booking-fee-top-up-unlist',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'Re-reading the public star ratings so a review from an event with an overdue booking-fee top-up stops counting',
    reportsCount: false,
  },
  {
    /*
      `market_price_bands` was 0 rows in production because the only caller of
      `recompute_market_price_bands()` was a human pressing Recompute on
      /admin/pricing. Every supplier's Price-Position Meter was therefore empty
      since it shipped — and an empty benchmark does not look broken, it looks
      like "not enough peer data yet", which is a sentence a supplier believes.
    */
    key: 'market-price-band-refill',
    kind: 'operational',
    gapMs: PRICE_BAND_REFILL_GAP_MS,
    what: 'Refilling the peer price bands behind every supplier’s Price-Position Meter',
    reportsCount: true,
  },
  {
    // 2026-11-17 — admin BDO batch match, phase 2. An exact match waits 30
    // minutes (Undo), then this runs approvePaymentCore. Without it a held
    // match never pays and the buyer waits for ever, with nothing red anywhere.
    key: 'received-auto-match-release',
    kind: 'operational',
    gapMs: RECEIVED_AUTO_RELEASE_GAP_MS,
    what: 'Confirming the BDO payments that matched by themselves once their 30-minute Undo window is over',
    reportsCount: true,
  },
  {
    key: 'photo-delivery-drain',
    kind: 'operational',
    gapMs: 10 * 60 * 1000,
    what: 'The stalled "Release to Drive" drainer',
    reportsCount: true,
  },
  {
    key: 'email-delivery-check',
    kind: 'operational',
    gapMs: 10 * 60 * 1000,
    what: 'Asking Resend whether each email we sent was delivered or bounced',
    reportsCount: true,
  },
  {
    key: 'push-morning-release',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'Sending the phone notices that waited through quiet hours (10 pm to 7 am), collapsed per kind',
    reportsCount: true,
  },
  {
    // 2026-11-23 — the supplier storage meter's Records (PR #8191). Its window is one Manila night from 03:00
    // (lib/supplier-storage.ts `recordsMeasureClaimGapMs`): a DAILY row here, but the claim's gap is "since 03:00
    // Manila", so the first request after 03:00 runs it and it never runs twice in one night. No pg_cron.
    key: 'supplier-storage-records',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'Measuring what every supplier’s records weigh for the storage meter, once a night',
    reportsCount: true,
  },
  {
    key: 'push-evening-summary',
    kind: 'operational',
    gapMs: DAILY_GAP_MS,
    what: 'The one evening phone summary of the day\'s small updates ("Today on your event: 3 updates")',
    reportsCount: true,
  },
] as const;

export const PERIODIC_JOB_KEYS: readonly string[] = PERIODIC_JOBS.map((j) => j.key);

export const RETENTION_JOB_KEYS: readonly string[] = PERIODIC_JOBS.filter(
  (j) => j.kind === 'retention',
).map((j) => j.key);

/**
 * Turn whatever a job body returned into the `rows_affected` that gets written.
 *
 * 🔑 0 AND NULL ARE DIFFERENT ANSWERS AND THIS IS WHERE THAT IS DECIDED.
 *   · 0    — "it ran and nothing was due". A complete, healthy, successful run,
 *            and for a retention promise it is the usual answer for months.
 *   · null — "this job reports no count at all". Absence of information.
 * Collapsing 0 into null would make a working deletion job indistinguishable
 * from one nobody measured, which is the whole defect being removed here.
 *
 * Lives in this pure module, and not inline in the server-only runner, so a
 * test can EXECUTE the decision rather than grep for it.
 */
export function normalizeRowsAffected(result: unknown): number | null {
  return typeof result === 'number' && Number.isFinite(result) ? Math.trunc(result) : null;
}

// ── How often one instance ASKS whether a job is due ──────────────────────

/**
 * The fastest any one instance asks the database whether a job is due — the
 * single fixed cadence every job had until 2026-10-20.
 */
export const PERIODIC_CHECK_FLOOR_MS = 5 * 60 * 1000;

/** The slowest: a daily or weekly job is asked about at least once an hour per instance. */
export const PERIODIC_CHECK_CEILING_MS = 60 * 60 * 1000;

/** A job whose gap is under this keeps the floor cadence, untouched. */
export const PERIODIC_CHECK_KEEP_BELOW_MS = 30 * 60 * 1000;

/**
 * How long one instance waits between asking `claim_periodic_job` about one key.
 *
 * 🧮 WHY IT FOLLOWS THE GAP (2026-10-20, fewer-reads). Every key was asked every
 * five minutes on every warm instance — a weekly retention sweep as often as the
 * ten-minute email check — and prod's gateway logged `rpc/claim_periodic_job`
 * ~5,500 times a day, nearly all of them answering "not yet". The ask now
 * scales with what is being asked about: a sixth of the gap, between the old
 * five minutes and an hour.
 *
 *   gap < 30 min            → 5 min (unchanged: the 10- and 20-minute jobs)
 *   gap ≥ 30 min            → gap / 6, at least 5 min, at most 60 min
 *   (1 h → 10 min · 6 h, 12 h, daily, weekly → 60 min)
 *
 * 🔒 IT NEVER CHANGES A JOB'S GAP OR WHAT IT DOES. The claim is still the
 * database's compare-and-swap on `last_run_at` against the job's own gap; this
 * only decides how often one instance asks. The cost is lateness: a job may
 * start up to one interval after its window opens (≤ 60 min for a job whose gap
 * is ≥ 6 h — at most a sixth of the gap for anything shorter). Held over every
 * key in `PERIODIC_JOBS` by `lib/periodic-check-interval.test.ts`.
 */
export function periodicCheckIntervalMs(gapMs: number): number {
  if (!(gapMs >= PERIODIC_CHECK_KEEP_BELOW_MS)) return PERIODIC_CHECK_FLOOR_MS;
  return Math.max(PERIODIC_CHECK_FLOOR_MS, Math.min(gapMs / 6, PERIODIC_CHECK_CEILING_MS));
}

export function findPeriodicJob(key: string): PeriodicJob | undefined {
  return PERIODIC_JOBS.find((j) => j.key === key);
}

// ── Reading one row ─────────────────────────────────────────────────────────

/** One `cron_job_runs` row, as the columns actually are. */
export type JobRunRow = {
  job_key: string;
  last_run_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  ok: boolean | null;
  rows_affected: number | null;
  error: string | null;
};

export type JobState =
  /** No row at all — this job has never won a window. */
  | 'never-claimed'
  /**
   * The row predates outcome recording (migration 20271229157398). We know when
   * it was claimed and NOTHING about what it did. Not a failure. Not a success.
   */
  | 'no-outcome-recorded'
  /** Claimed, still inside the stall grace — plausibly in flight right now. */
  | 'running'
  /**
   * 🔑 THE ONE THIS WHOLE CHANGE EXISTS FOR. Claimed, never closed, past the
   * grace: the process died, the after() budget ran out, or the body hung —
   * and under the old two-column table this was INDISTINGUISHABLE from success.
   */
  | 'never-finished'
  /** Closed with ok = false. The catch that used to swallow it now writes it. */
  | 'failed'
  /**
   * Closed with ok = true. INCLUDING a run that touched nothing: `rows_affected`
   * 0 is a first-class healthy outcome — "it ran, nothing was due" — and is
   * reported as a result, never as a miss. There is no 'stale' or 'overdue'
   * state and there must not be one; see the note above the constants.
   */
  | 'ok';

export type JobVerdict = {
  key: string;
  state: JobState;
  /** TRUE when a person should look at this row. */
  needsAttention: boolean;
  /** One sentence, written for the owner, never naming a symbol. */
  summary: string;
};

function msSince(iso: string | null, nowMs: number): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? nowMs - t : null;
}

function humanGap(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 90) return `${min} minute${min === 1 ? '' : 's'}`;
  const hrs = Math.round(ms / 3600000);
  if (hrs < 48) return `${hrs} hours`;
  return `${Math.round(ms / 86400000)} days`;
}

/**
 * Classify one job's last run.
 *
 * `row` is undefined when the key has no row at all.
 *
 * ⚠ THE CADENCE IS NOT A PARAMETER HERE, ON PURPOSE. The catalog carries each
 * job's gap because it documents intent, but this function must never see it —
 * a gap in scope is an invitation to compare it against the clock, which is the
 * one rule this file refuses to have.
 */
export function classifyJobRun(
  key: string,
  row: JobRunRow | undefined,
  nowMs: number,
): JobVerdict {
  if (!row) {
    return {
      key,
      state: 'never-claimed',
      // NOT an alarm. A job whose trigger page nobody has opened yet has never
      // claimed, and that is the cron-free design behaving correctly.
      needsAttention: false,
      summary:
        'No run recorded yet. Nothing has triggered this job — which is normal until someone opens the page it rides on.',
    };
  }

  const sinceClaim = msSince(row.last_run_at, nowMs);
  const claimedAgo = sinceClaim == null ? 'an unknown time ago' : `${humanGap(sinceClaim)} ago`;

  // Legacy row: claimed before this table recorded outcomes. Say exactly that.
  if (!row.started_at && !row.finished_at && row.ok == null) {
    return {
      key,
      state: 'no-outcome-recorded',
      needsAttention: false,
      summary: `Last started ${claimedAgo}. This run predates outcome recording, so what it did was never written down — unknown, not failed. The next run will say.`,
    };
  }

  if (!row.finished_at) {
    const sinceStart = msSince(row.started_at, nowMs);
    if (sinceStart != null && sinceStart <= RUN_STALL_GRACE_MS) {
      return {
        key,
        state: 'running',
        needsAttention: false,
        summary: `Started ${humanGap(sinceStart)} ago and has not reported back yet. Still within the normal window.`,
      };
    }
    return {
      key,
      state: 'never-finished',
      needsAttention: true,
      summary: `Started ${claimedAgo} and NEVER FINISHED. It claimed the window — so nothing else ran it — and then stopped without saying whether it did anything.`,
    };
  }

  if (row.ok === false) {
    return {
      key,
      state: 'failed',
      needsAttention: true,
      summary: `Last run FAILED (${claimedAgo}): ${row.error ?? 'no message was recorded'}`,
    };
  }

  // 🔑 ZERO IS AN ANSWER. It is what "checked, nothing had come due" looks like,
  // and it must never read as a shrug or a failure — that is the defect this
  // whole change removes, reproduced one level up.
  const count =
    row.rows_affected == null
      ? 'This job does not report a count.'
      : row.rows_affected === 0
        ? 'It checked and nothing was due, so it changed nothing. That is a complete, successful run.'
        : `It handled ${row.rows_affected} record${row.rows_affected === 1 ? '' : 's'}.`;

  return {
    key,
    state: 'ok',
    needsAttention: false,
    summary: `Ran and finished ${claimedAgo}. ${count}`,
  };
}

/** Classify the whole catalog against whatever rows came back. */
export function classifyAllJobs(rows: readonly JobRunRow[], nowMs: number): JobVerdict[] {
  const byKey = new Map(rows.map((r) => [r.job_key, r]));
  return PERIODIC_JOBS.map((j) => classifyJobRun(j.key, byKey.get(j.key), nowMs));
}
