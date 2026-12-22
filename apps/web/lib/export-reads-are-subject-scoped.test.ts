/**
 * EVERY READ IN "DOWNLOAD MY DATA" NAMES ITS SUBJECT — RLS IS NEVER THE ONLY BOUND.
 *
 * Owner 2026-10-01, "yes fix it now": the RA 10173 export read
 * `guest_face_enrollments` with no filter and trusted RLS, whose HOST arm admits
 * every guest's row at the couple's events — so a couple's own data file
 * carried every guest's face-tagging records. `godparents` had the same shape
 * behind an `is_admin()` arm. RLS answers "may this caller see the row?"; a
 * subject-access file must answer "is this row ABOUT this caller?". Those are
 * different questions, and only an explicit filter asks the second.
 *
 * So this guard isolates EVERY `.from('<table>')` chain in the export route
 * (and in lib/export-own-face-enrollments, which the route calls) and requires
 * that chain — not the file, not a 400-char window — to carry the named
 * subject anchor for that table. A file-level match cannot say WHICH read is
 * unscoped; a per-chain one can. A table with no entry in ANCHORS fails: a new
 * read must say how it is scoped before it ships.
 *
 * Anchors that are DERIVED ids (the couple's own event ids, the subject's own
 * guest ids, their claimed dependents, their own vendor profile) are pinned a
 * second time below, at the place the ids come from.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';

const HERE = path.dirname(fileURLToPath(import.meta.url)); // apps/web/lib
// ✏️ RE-POINTED 2026-10-01: the export's reads were lifted out of
// app/api/profile/export/route.ts into lib/personal-data-export.ts so an admin
// can prepare the same file (P5a §2e). Same reads, one builder, both callers.
const ROUTE = path.resolve(HERE, 'personal-data-export.ts');
const FACE = path.resolve(HERE, 'export-own-face-enrollments.ts');
const GIFT = path.resolve(HERE, 'export-own-gift-records.ts');

const UID = String.raw`user\.id`; // the route's server-verified session identity
const eqUid = (col: string) => new RegExp(String.raw`\.eq\(\s*'${col}'\s*,\s*${UID}\s*\)`);

/** table → the subject filter its chain must carry. One entry per table, reasoned. */
const ANCHORS: Record<string, RegExp> = {
  users: eqUid('user_id'),
  // three reads: memberships, the couple's own events, the subject's own guest ids
  event_members: new RegExp(String.raw`\.eq\(\s*'user_id'\s*,\s*(${UID}|userId)\s*\)`),
  events_host: /\.in\(\s*'event_id'\s*,\s*ids\s*\)/, // ids = coupleEventIds (pinned below)
  vendor_profiles: eqUid('user_id'),
  // the person's own sign-up attribution row (which shop/piece brought them) — one row, keyed on the person
  signup_attributions: eqUid('user_id'),
  signup_sources: eqUid('user_id'),
  // 👣 the first-run screens the person reached — their own rows
  first_run_steps: eqUid('user_id'),
  // two reads: the lines the subject WROTE, and (RA 10173 access right, Build 3 lane B round 3) the private
  // lines sent TO them — recipient_user_id is the person a private line is about, as much as its sender.
  // 💬 2026-11-12 (20271340374819): a private line may go to SEVERAL people, so the received read is
  // `.contains('recipient_user_ids', [user.id])` — still exactly the subject, never a wider set.
  chat_messages: new RegExp(
    String.raw`\.eq\(\s*'(sender_user_id|recipient_user_id)'\s*,\s*${UID}\s*\)` +
      String.raw`|\.contains\(\s*'recipient_user_ids'\s*,\s*\[\s*${UID}\s*\]\s*\)`,
  ),
  orders: eqUid('user_id'),
  payments: eqUid('user_id'),
  guest_face_enrollments: /\.in\(\s*'guest_id'\s*,\s*ownGuestIds\s*\)/, // pinned below
  // a guest's "I sent it" — keyed to a guest, host-only under RLS; pinned below
  event_gift_records: /\.in\(\s*'giver_guest_id'\s*,\s*ownGuestIds\s*\)/,
  // two reads: the dependents export (three own lanes) + the claimed-ids lookup
  dependents: new RegExp(
    String.raw`\.or\(\s*\x60owner_user_id\.eq\.\$\{${UID}\},claimed_user_id\.eq\.\$\{${UID}\},handed_over_by_user_id\.eq\.\$\{${UID}\}\x60` +
      String.raw`|\.eq\(\s*'claimed_user_id'\s*,\s*${UID}\s*\)`,
  ),
  godparents: new RegExp(String.raw`\.or\(\s*\x60owner_user_id\.eq\.\$\{${UID}\}\x60`), // + claimed ids, pinned below
  community_members: eqUid('user_id'),
  samahan_stories: eqUid('user_id'),
  samahan_messages: eqUid('user_id'),
  coordinator_access_consents: eqUid('consented_by_user_id'),
  marketing_share_consents: eqUid('customer_id'),
  papic_free_grant_claims: eqUid('user_id'),
  user_unfollows: eqUid('follower_user_id'),
  invite_mutes: eqUid('user_id'),
  chat_thread_mutes: eqUid('user_id'),
  event_type_requests: eqUid('user_id'),
  vendor_reuse_requests: eqUid('requested_by_user_id'),
  /* 🤝🖼 Photos the subject suggested to a couple's board as a booked supplier — the author's act (2026-10-19). */
  event_inspiration_suggestions: eqUid('suggested_by_user_id'),
  // 📸 #7089 — the subject's own photo shares, author-scoped on the uploader.
  couple_photo_shares: eqUid('shared_by_user_id'),
  // the subject's OWN crew passes (2026-10-29) — the crew member is the row's person; the deciding shop is not
  vendor_crew_passes: eqUid('crew_user_id'),
  chat_message_hearts: eqUid('user_id'),
  chat_poll_votes: eqUid('voter_user_id'),
  cake_designs: eqUid('created_by'),
  // 👗 the bride's own gown designs (gown maker B1) — author-scoped, same grain as cake_designs
  gown_designs: eqUid('created_by'),
  // 💍 the couple's own ring designs (Ring Maker R3) — author-scoped, same grain as cake_designs
  ring_designs: eqUid('created_by'),
  // 👜 the bride's own bag designs (Bag Maker, 21 Dec 2026) — author-scoped, same grain as gown_designs
  bag_designs: eqUid('created_by'),
  // 💐 the bride's own bouquet designs (Bouquet Maker B2, 22 Dec 2026) — author-scoped, same grain as bag_designs
  bouquet_designs: eqUid('created_by'),
  // 📏 the designer's tape on HER designs — scoped through the inner join to the designs she sent (service-role read)
  gown_fittings: /gown_designs!inner\(created_by\)[\s\S]*\.eq\(\s*'gown_designs\.created_by'\s*,\s*user\.id\s*\)/,
  // 👟 the client's own shoe designs (Shoe Maker S4) — author-scoped, same grain as gown_designs
  shoe_designs: eqUid('created_by'),
  // 📏 the shoemaker's fit on THEIR designs — scoped through the inner join to the designs they sent (service-role read)
  shoe_fittings: /shoe_designs!inner\(created_by\)[\s\S]*\.eq\(\s*'shoe_designs\.created_by'\s*,\s*user\.id\s*\)/,
  // 👣 their own kept feet — owner-scoped
  shoe_client_feet: eqUid('user_id'),
  admin_focus_put_offs: eqUid('user_id'),
  event_today_put_offs: eqUid('user_id'),
  event_vendor_working_notes: eqUid('author_user_id'),
  coordinator_broadcasts: eqUid('sender_user_id'),
  event_day_requests: eqUid('author_user_id'),
  event_access_requests: eqUid('requester_user_id'),
  event_change_requests: eqUid('proposer_user_id'),
  event_deletion_requests: eqUid('user_id'),
  event_costs: eqUid('created_by_user_id'),
  event_colour_grants_coordinator: eqUid('user_id'),
  event_colour_changes: eqUid('actor_user_id'),
  /* 🖼⏱ The Mood Board changes the subject made under Mood Board Edit — the author's act (2026-10-30). */
  event_mood_board_changes: eqUid('actor_user_id'),
  // 2026-11-05 — the booking fees the subject disputed: AUTHOR-scoped on the account that opened the dispute.
  booking_fee_disputes: eqUid('opened_by_user_id'),
  // couple-grain by decision (2026-09-11): the caller's OWN couple events — pinned
  // by T15 in export-coverage-guardrail.test.ts
  event_vendor_payments: /\.in\(\s*'event_id'\s*,\s*owned\.ids\s*\)/,
  event_vendors: /\.in\(\s*'event_id'\s*,\s*owned\.ids\s*\)/,
  // couple-grain too (2026-11-09): the refunds suppliers recorded giving the caller's OWN couple events money back.
  event_vendor_refunds: /\.in\(\s*'event_id'\s*,\s*owned\.ids\s*\)/,
  // the subject's OWN vendor profile (vp ← vendor_profiles .eq('user_id', user.id))
  editorial_vendor_media: /\.eq\(\s*'vendor_profile_id'\s*,\s*vp\.vendor_profile_id\s*\)/,

  // ── 2026-11-05: the 39 undecided tables, sorted (lib/export-completeness.ts) ──
  // Addressed to the subject: what we told them, what we issued them, what they asked.
  notifications: eqUid('user_id'),
  receipts: eqUid('user_id'),
  account_deletion_requests: eqUid('user_id'),
  chat_thread_reads: eqUid('user_id'),
  event_leave_notes: eqUid('user_id'),
  comp_grants: eqUid('user_id'), // the comp's recipient — never `granted_by`, the admin
  couple_event_type_notify_signups: eqUid('user_id'),
  couple_wedding_type_notify_signups: eqUid('user_id'),
  creator_chapters: eqUid('user_id'),
  // 📰 Build 2 (2026-11-17): the replies a person wrote under articles — their own words.
  creator_chapter_replies: eqUid('user_id'),
  // ⬆ Articles Stages 2–3 (2026-12-06): a person's own Helpful votes and the spaces they follow.
  article_helpful_votes: eqUid('user_id'),
  article_space_follows: eqUid('user_id'),
  article_reply_email_optins: eqUid('user_id'),
  article_poll_votes: eqUid('user_id'),

  discount_code_eligible_users: eqUid('user_id'),
  event_moderators: eqUid('user_id'), // the role holder — never the inviter
  founder_seats: eqUid('user_id'),
  guest_saved_vendors: eqUid('user_id'),
  notice_closes: eqUid('user_id'),
  help_messages: eqUid('user_id'),
  referral_codes: eqUid('owner_user_id'),
  user_face_profiles: eqUid('user_id'),
  vendor_date_waitlist: eqUid('user_id'),
  vendor_member_token_wallets: eqUid('user_id'),
  vendor_team_members: eqUid('user_id'),
  supplier_scan_claims: eqUid('scanned_by_user_id'),
  // Supplier Build 3 · lane B (2026-11-09): the subject's own host seats (with their own left_note) and blocker counts.
  chat_thread_members: eqUid('user_id'),
  chat_blocker_shows: eqUid('user_id'),
  // AUTHOR-scoped: a shared list or a shared day must not hand one person another's entries.
  event_preparation_items: eqUid('created_by'),
  budget_builds: eqUid('created_by'),
  service_slot_reservations: eqUid('created_by'),
  event_stage_notes: eqUid('author_user_id'),
  // the history of the subject's OWN orders (ownOrderIds ← orders .eq('user_id', user.id), pinned below)
  order_ledger: /\.in\(\s*'order_id'\s*,\s*ownOrderIds\s*\)/,
};

/**
 * The full `.from(…)…` chain starting at `start`: walk forward until the
 * expression ends — a `,` or `;` at depth 0, or the enclosing bracket closing.
 * Strings and template literals are skipped so a `,` inside a select list
 * does not end the chain.
 */
function chainAt(code: string, start: number): string {
  let depth = 0;
  let i = start;
  for (; i < code.length; i++) {
    const c = code[i]!;
    if (c === "'" || c === '"' || c === '`') {
      const q = c;
      i++;
      while (i < code.length && code[i] !== q) {
        if (code[i] === '\\') i++;
        i++;
      }
      continue;
    }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      depth--;
      if (depth < 0) break;
    } else if (depth === 0 && (c === ',' || c === ';')) break;
  }
  return code.slice(start, i);
}

type Read = { file: string; table: string; chain: string };

function readsIn(file: string): Read[] {
  const code = stripComments(fs.readFileSync(file, 'utf8'));
  const out: Read[] = [];
  for (const m of code.matchAll(/\.from\(/g)) {
    const chain = chainAt(code, m.index!);
    const lit = /^\.from\(\s*'([a-z0-9_]+)'\s*\)/.exec(chain);
    assert.ok(
      lit,
      `${path.basename(file)}: a .from() whose table is not a string literal — ${chain.slice(0, 80)}. ` +
        'The guard cannot say which subject a dynamic table name is scoped to.',
    );
    out.push({ file: path.basename(file), table: lit[1]!, chain });
  }
  return out;
}

test('every table read in the export names its subject, read by read', () => {
  const reads = [...readsIn(ROUTE), ...readsIn(FACE), ...readsIn(GIFT)];
  const unanchored = reads.filter((r) => !(r.table in ANCHORS) || !ANCHORS[r.table]!.test(r.chain));
  console.log(
    `export reads: ${reads.length} · subject-anchored: ${reads.length - unanchored.length} · unanchored: ${unanchored.length}`,
  );
  assert.ok(reads.length >= 33, `only ${reads.length} reads found — the chain scanner stopped seeing the route`);
  assert.deepEqual(
    unanchored.map((r) => `${r.file} · ${r.table} · ${r.chain.replace(/\s+/g, ' ').slice(0, 160)}`),
    [],
    'These export reads carry no explicit subject filter. RLS is not one: it answers "may this caller see ' +
      'the row", not "is this row about this caller" (a host may see every guest; an admin may see everyone). ' +
      'Filter the read to the subject, and give a NEW table its reasoned anchor in ANCHORS.',
  );
  // Every anchor is still used — a stale entry would let a renamed read slip by.
  const seen = new Set(reads.map((r) => r.table));
  assert.deepEqual(Object.keys(ANCHORS).filter((t) => !seen.has(t)), [], 'ANCHORS entries no read uses');
});

test('the route reads face records only through the subject-scoped helper', () => {
  const route = stripComments(fs.readFileSync(ROUTE, 'utf8'));
  assert.match(route, /readOwnFaceEnrollments\(\s*supabase\s*,\s*user\.id\s*\)/);
  assert.doesNotMatch(route, /\.from\(\s*'guest_face_enrollments'\s*\)/);
});

test('the route reads gift records only through the subject-scoped helper', () => {
  const route = stripComments(fs.readFileSync(ROUTE, 'utf8'));
  assert.match(route, /readOwnGiftRecords\(\s*supabase\s*,\s*admin\s*,\s*user\.id\s*\)/);
  assert.doesNotMatch(route, /\.from\(\s*'event_gift_records'\s*\)/);
  // own guest ids ← the subject's OWN membership rows, and nothing else
  const gift = stripComments(fs.readFileSync(GIFT, 'utf8'));
  assert.match(
    gift,
    /const mine = await client\s*\.from\('event_members'\)\s*\.select\('guest_id'\)\s*\.eq\('user_id', userId\)[\s\S]{0,300}?const ownGuestIds = distinctGuestIds\(mine\.data/,
    'ownGuestIds must come from event_members filtered to the subject (user_id = the caller)',
  );
  // the screenshot's storage key never leaves in the file
  assert.match(gift, /const \{ screenshot_r2_key: shot, \.\.\.said \} = row;/);
});

test('the derived ids are the subject’s own (where each anchor’s list comes from)', () => {
  const route = stripComments(fs.readFileSync(ROUTE, 'utf8'));
  const face = stripComments(fs.readFileSync(FACE, 'utf8'));
  // own guest ids ← the subject's OWN membership rows
  assert.match(
    face,
    /const mine = await client\s*\.from\('event_members'\)\s*\.select\('guest_id'\)\s*\.eq\('user_id', userId\)[\s\S]{0,300}?const ownGuestIds = distinctGuestIds\(mine\.data/,
    'ownGuestIds must come from event_members filtered to the subject (user_id = the caller)',
  );
  // claimed dependents ← dependents the subject claimed
  assert.match(
    route,
    /const claimed = await supabase\s*\.from\('dependents'\)\s*\.select\('dependent_id'\)\s*\.eq\('claimed_user_id', user\.id\)[\s\S]{0,900}?dependent_id\.in\.\(\$\{claimedIds\.join/,
    'the godparents claimed-profile lane must come from dependents the subject claimed',
  );
  // couple event ids → events_host
  assert.match(
    route,
    /const owned = await coupleEventIds;[\s\S]{0,1600}?const ids = owned\.ids;[\s\S]{0,400}?\.from\('events_host'\)/,
    'events_host must read only the caller’s own couple events',
  );
  // vp ← the subject's own vendor profile
  assert.match(route, /const vp = vendorProfile\.row;/);
  // own order ids → order_ledger
  assert.match(
    route,
    /const own = await supabase\.from\('orders'\)\.select\('order_id'\)\.eq\('user_id', user\.id\);[\s\S]{0,400}?const ownOrderIds = own\.data/,
    'order_ledger must read only the history of orders the subject owns',
  );
});
