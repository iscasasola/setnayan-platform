#!/usr/bin/env node
/**
 * event-day-lab-stub.mjs — A LOCAL STAND-IN FOR SUPABASE (PostgREST + Auth) FOR THE EVENT-DAY LOAD TEST AND WALKS.
 *
 * ⛔ NOTHING HERE CAN REACH PRODUCTION. The app under test is pointed at THIS process with
 * `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:<port>`; every database and auth answer comes from fixtures held in
 * memory, generated on start. Owner rule (DECISION_LOG 2026-10-28 "NO EVENT HUB MAY CRASH"): the load test runs
 * against a LOCAL production build, never against production.
 *
 * WHAT IT MODELS (enough for the guest Event Hub to render every visibility mode, not a database):
 *   · four live events (on the day, Manila) — `lab-public` · `lab-unlisted` · `lab-private` · `lab-invited`
 *     (`landing_page_visibility` public · unlisted · private · invited_accounts), each pinned to The Day;
 *   · `--guests N` guests on `lab-public` (3 on the others), seated 10 to a table, a run of show, a published floor plan;
 *   · two signed-in accounts — the couple (`host`) and a guest who bound their account to a seat (`seat`);
 *   · the stamp RPC `event_public_stamp` (bumped by `/__bump?slug=`), so the guest page's shared reads behave.
 * Writes to `coordinator_broadcasts` and `guest_checkins` are KEPT (an announcement or a scan is seen by the next
 * read); every other write is accepted and dropped.
 *
 * WHAT IT MEASURES — every request it answers is a database (or auth) round trip the app made:
 *   GET /__stats   → { total, byKind, byName, maxInFlight, inFlight, perSecondPeak } since the last reset
 *   GET /__reset   → zero the counters
 *   GET /__keys?as=host|seat → { cookieName, cookieValue } — a Supabase session cookie for that account
 *   GET /__fixture → { events, guests: [{ guest_id, event_id, qr_token }] } — what the load test signs passes for
 *   GET /__fail?name=<table|rpc>&seconds=N → that table or rpc answers 504 for N seconds (a stalled database)
 * WHO'S HERE (2026-10-29): `record_hub_view` is modelled as the migration writes it — a guest row moved at most once per
 * 30 minutes, a stranger +1 on the event's quarter-hour counter — and `/__stats` carries `hubViews` (guest · debounced
 * · visitor · refused, and `rowWrites` = the writes the database would really make). `event_hub_viewers` answers from it.
 * `maxInFlight` is the most requests the app had open at this stand-in at once: the stand-in for "database
 * connections in use" (the pass bar's "< 40 of 60").
 *
 * Run:  node scripts/event-day-lab-stub.mjs --port 54321 --guests 500 [--delay 8]
 *   --as <file>  wear another event type (see `--as` below); without it every event is a wedding.
 *   --delay  every answer waits this many ms (a stand-in for the network + query time; default 8).
 *
 * THE RUSH (2026-12-29, for `scripts/load-test-rsvp-papic.mjs`) — `--rush 1` adds, and without it NOTHING here changes:
 *   · a fifth event, `lab-invite`: 60 days away, its Invitation open, `--guests N` guests who have not replied;
 *   · a sixth event, `lab-after`: yesterday, its story out, so a walk can end where a real event does;
 *   · the writes a reply and a photo make are KEPT (`RUSH_KEPT`), a chair refuses a second guest (23505, as
 *     `event_seat_assignments_chair_uniq` does), and `papic_record_guest_capture_and_spend` writes one row per shot id;
 *   · an object store at `/__r2/<bucket>/<key>` (PUT · GET · HEAD · COPY · DELETE), reached through `lab-only-network.cjs`;
 *   · `--pool N` — only N requests are answered at once and the rest QUEUE, as they do for a pooled connection; one that
 *     waits longer than `--pool-wait` ms (default 10000, PostgREST's own default) is refused 504 PGRST003;
 *   · `--db-ms N` — how long each answer HOLDS its connection (default 2). Shots at one event also take turns on that
 *     event's one credit row while holding a connection, as the real function does.
 *   GET /__rush → what the rush really wrote: { replies, seats, seatClashes, shots, repeatShots, spent, objects, pool }
 *   (`?fresh=1` first forgets every reply, seat and shot, so a run never counts the one before it)
 * ⚠ `--pool` and `--db-ms` are SETTINGS, not measurements: a run says what happens AT those settings.
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const PORT = Number(args.port ?? 54321);
const GUESTS = Number(args.guests ?? 500);
const DELAY = Number(args.delay ?? 8);
const RUSH = args.rush === '1';
const POOL = RUSH ? Number(args.pool ?? 0) : 0;
const POOL_WAIT = Number(args['pool-wait'] ?? 10_000);
const DB_MS = RUSH ? Number(args['db-ms'] ?? 2) : 0;

// ── Fixtures ───────────────────────────────────────────────────────────────────────────────────────────────────
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
// The program stores the event's own wall clock, parked in UTC (see `formatBlockTimeRange`), as the database returns it.
const iso = (h) => `${today}T${String(h).padStart(2, '0')}:00:00+00:00`;
const uuid = (prefix, n) => `${prefix}-${String(n).padStart(4, '0')}-4000-8000-${String(n).padStart(12, '0')}`;
const HOST = '11111111-1111-4111-8111-111111111111';
const SEAT_USER = '11111111-1111-4111-8111-222222222222';
const VIS = { 'lab-public': 'public', 'lab-unlisted': 'unlisted', 'lab-private': 'private', 'lab-invited': 'invited_accounts', ...(RUSH ? { 'lab-invite': 'public', 'lab-after': 'public' } : {}) };

const db = {
  events: [],
  guests: [],
  event_members: [],
  event_moderators: [],
  event_tables: [],
  event_seat_assignments: [],
  event_schedule_blocks: [],
  event_floor_plan: [],
  coordinator_broadcasts: [],
  invitation_widgets: [],
  guest_checkins: [],
  orders: [],
  users: [
    { user_id: HOST, email: 'couple@example.test', display_name: 'Lab Couple', account_type: 'couple', is_internal: false, is_team_member: false },
    { user_id: SEAT_USER, email: 'seat@example.test', display_name: 'Lab Seat', account_type: 'couple', is_internal: false, is_team_member: false },
  ],
};
// The 16 rows the database trigger `populate_default_invitation_widgets` gives every new event ([type, always on]).
// Without them a guest's ticket and most of the invitation are not drawn, which no real event can show.
const WIDGETS = [
  ['hero', true], ['greeting', true], ['qr_card', true], ['event_details', false], ['countdown', false], ['schedule', false],
  ['rsvp', true], ['venue_map', false], ['dress_code', false], ['photo_moments', false], ['your_photos', false],
  ['tier_comparison', false], ['special_message', false], ['what_to_bring', false], ['our_photos', false], ['our_love_story', false],
];
const revs = {};
let e = 0;
for (const [slug, vis] of Object.entries(VIS)) {
  e += 1;
  const EV = uuid('22222222', e);
  revs[EV] = 1;
  db.events.push({
    event_id: EV, public_id: `S89E-LAB0000${e}`, slug, display_name: `Lab ${vis} & Co`, event_type: 'wedding',
    event_date: today, event_end_date: null, status: 'active', is_public: vis === 'public', visibility: vis,
    landing_page_visibility: vis, scheduled_launch_at: null, launch_mode: 'manual', manual_phase: 'event',
    std_invitation_launch_date: null, created_by: HOST, created_at: '2026-01-01T00:00:00Z', timezone: 'Asia/Manila',
    venue_name: 'Manila Hotel', venue_address: 'Roxas Blvd', venue_latitude: 14.58, venue_longitude: 120.97,
    panood_watch_url: null, panood_watch_url_facebook: null, live_photo_wall_visibility: 'all_with_consent',
    archived: false, live_mode_override: null, love_story: {}, invite_theme: null, is_sample: false, cleared_at: null,
    monogram_text: 'L&C', reveal_stages: null, style_preferences: null,
  });
  db.event_members.push({ event_id: EV, user_id: HOST, member_type: 'couple', guest_id: null, hidden_at: null, can_edit_site: true });
  WIDGETS.forEach(([widget_type, is_always_on], i) => db.invitation_widgets.push({
    widget_id: uuid(`5555${String(e).padStart(4, '0')}`, i + 1), event_id: EV, widget_type, display_order: i + 1, is_visible: true,
    is_always_on, tier: 'basic', config_json: {}, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', mode: 'auto', audience: 'public',
  }));
  const n = slug === 'lab-public' || slug === 'lab-invite' || slug === 'lab-after' ? GUESTS : 3;
  for (let g = 1; g <= n; g++) {
    const G = uuid(`3333${String(e).padStart(4, '0')}`, g);
    const T = uuid(`4444${String(e).padStart(4, '0')}`, Math.ceil(g / 10));
    db.guests.push({
      guest_id: G, event_id: EV, first_name: `Guest${g}`, last_name: 'Lab', display_name: `Guest${g} Lab`, name_prefix: null,
      middle_name: null, name_suffix: null, rsvp_status: 'attending', qr_token: `qr${e}x${String(g).padStart(6, '0')}`,
      plus_one_of_guest_id: null, plus_one_name_confirmed_at: null, couple_with_guest_id: null, represented_by_guest_id: null,
      deleted_at: null, faceblock_enabled: false, role: null, extra_roles: [], entry_source: 'host', custom_tags: [],
      attire: null, gender: null, email: null, mobile: null, avatar_url: null, invitation_sent_at: null,
    });
    if (g % 10 === 1) {
      db.event_tables.push({ table_id: T, event_id: EV, table_label: `Table ${Math.ceil(g / 10)}`, link_group_label: null, table_type: 'round', capacity: 10, sort_order: Math.ceil(g / 10),
        // Four across the hall, rows down it: a room a couple could have drawn (the 3D room and the seat map read these).
        public_id: `S89T-LAB${e}${String(Math.ceil(g / 10)).padStart(6, '0')}`, x_pos: 20 + ((Math.ceil(g / 10) - 1) % 4) * 20, y_pos: Math.min(88, 38 + Math.floor((Math.ceil(g / 10) - 1) / 4) * 14), rotation_deg: 0, removed_seats: [], link_group_id: null });
    }
    db.event_seat_assignments.push({ event_id: EV, guest_id: G, table_id: T, seat_number: (g - 1) % 10 });
  }
  // The seat-holder account is bound to the first guest of every event.
  db.event_members.push({ event_id: EV, user_id: SEAT_USER, member_type: 'guest', guest_id: uuid(`3333${String(e).padStart(4, '0')}`, 1), hidden_at: null });
  const block = (id, label, h, state) => ({
    block_id: `${EV.slice(0, 8)}-b${id}`, event_id: EV, label, start_at: iso(h), end_at: iso(h + 1), location: 'Hall', run_state: state,
    // A real instant (the moment the host pressed Start), unlike the program's own parked wall clock.
    actual_start_at: state === 'upcoming' ? null : new Date(Date.parse(iso(h)) - 8 * 3_600_000).toISOString(), is_public: true, audience: null, visibility: 'couple', parent_block_id: null,
    sort_order: h, block_type: 'ceremony', description: null, released_at: null,
  });
  db.event_schedule_blocks.push(block(1, 'Ceremony', 15, 'done'), block(2, 'Cocktails', 17, 'live'), block(3, 'Dinner', 19, 'upcoming'));
  db.event_floor_plan.push({
    event_id: EV, published_at: '2026-10-01T00:00:00Z', venue_width_m: 24, venue_length_m: 30, stage_x: 50, stage_y: 8, stage_w: 36, stage_h: 10,
    entrance_enabled: true, entrance_x: 50, entrance_y: 98, entrance_kind: 'door', entrance_depth_m: 2, dance_enabled: true, dance_x: 50, dance_y: 23, dance_w: 26, dance_h: 12,
  });
  db.coordinator_broadcasts.push({ broadcast_id: `cb-${e}`, event_id: EV, body: 'Dinner is served in the main hall.', created_at: new Date(Date.now() - 3600_000).toISOString(), created_by: HOST });
}

// ── `--as <file>`: every event worn as another type ─────────────────────────────────────────────────────────────────
// { event: columns laid over each event, blocks: columns over the three program rows, in order, tables: { name: rows } }. The type's
// words live in `event_type_profiles` / `event_type_vocab`; without those rows a page speaks its fallback, not the type's.
if (args.as) {
  const { event = {}, blocks = [], tables = {} } = JSON.parse(readFileSync(args.as, 'utf8'));
  for (const row of db.events) Object.assign(row, event);
  db.event_schedule_blocks.forEach((b, i) => Object.assign(b, blocks[i % 3] ?? {}));
  Object.assign(db, tables);
}

// ── The rush: an event still taking replies, and guests who may shoot ──────────────────────────────────────────────
const RUSH_KEPT = new Set(['guests', 'papic_upload_intents', 'papic_guest_captures', 'event_seat_assignments']);
const rush = { replies: 0, seatClashes: 0, repeatShots: 0, spent: 0, poolRefused: 0, poolWaitMax: 0, queuedMax: 0 };
const objects = new Map(); // `<bucket>/<key>` → { body, type }
if (RUSH) {
  db.papic_upload_intents = [];
  db.papic_guest_captures = [];
  const invite = db.events.find((r) => r.slug === 'lab-invite');
  const inSixtyDays = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  Object.assign(invite, { event_date: inSixtyDays, manual_phase: 'rsvp', event_date_precision: 'day', rsvp_ask_config: null, guest_count_locked_at: null });
  Object.assign(db.events.find((r) => r.slug === 'lab-public'), { papic_on: true, papic_guest_capture_early: true, event_date_precision: 'day' });
  // The day after: yesterday's event, its story out (`editorial`), its program all done.
  const after = db.events.find((r) => r.slug === 'lab-after');
  const yesterday = new Date(Date.parse(today) - 86_400_000).toISOString().slice(0, 10);
  Object.assign(after, { event_date: yesterday, manual_phase: 'editorial', event_date_precision: 'day', papic_on: true });
  for (const b of db.event_schedule_blocks) {
    if (b.event_id === after.event_id) Object.assign(b, { run_state: 'done', start_at: b.start_at.replace(today, yesterday), end_at: b.end_at.replace(today, yesterday), actual_start_at: b.start_at.replace(today, yesterday) });
  }
  for (const g of db.guests) {
    Object.assign(g, { passed_away: false, ugc_terms_accepted_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z', mobile: '09170000000' });
  }
  freshRush();
}
/** Before every run: nobody at the invitation stage has replied or has a chair (every yes looks for one), and no shots. */
function freshRush() {
  const invite = db.events.find((r) => r.slug === 'lab-invite').event_id;
  for (const g of db.guests) if (g.event_id === invite) Object.assign(g, { rsvp_status: 'pending', rsvp_responded_at: null });
  db.event_seat_assignments = db.event_seat_assignments.filter((r) => r.event_id !== invite);
  db.papic_upload_intents = [];
  db.papic_guest_captures = [];
  objects.clear();
  for (const k of Object.keys(rush)) rush[k] = 0;
}

// ── The connection pool (`--pool`), and the one credit row an event's shots take turns on ───────────────────────────
let poolBusy = 0;
const poolQueue = [];
const releasePool = () => {
  poolBusy -= 1;
  while (poolQueue.length) {
    const next = poolQueue.shift();
    if (next.gone) continue;
    clearTimeout(next.timer);
    rush.poolWaitMax = Math.max(rush.poolWaitMax, Date.now() - next.at);
    poolBusy += 1;
    next.go(true);
    return;
  }
};
/** Resolves true with a connection held, or false after `--pool-wait` ms without one. */
const takePool = () =>
  new Promise((go) => {
    if (POOL <= 0) return go(true);
    if (poolBusy < POOL) {
      poolBusy += 1;
      return go(true);
    }
    const w = { at: Date.now(), go, gone: false };
    w.timer = setTimeout(() => {
      w.gone = true;
      rush.poolRefused += 1;
      go(false);
    }, POOL_WAIT);
    poolQueue.push(w);
    rush.queuedMax = Math.max(rush.queuedMax, poolQueue.filter((x) => !x.gone).length);
  });
const creditRow = new Map(); // event_id → the promise of the last holder
const wait = (ms) => new Promise((go) => setTimeout(go, ms));

/** One kept write, with the two rules that matter here: `on_conflict` replaces, and a chair holds one guest. */
function keepWrite(method, table, url, raw) {
  const rows = (db[table] ??= []);
  const filters = [...url.searchParams].filter(([k]) => !RESERVED.has(k));
  const hits = (row) => filters.every(([k, x]) => matches(row, k, x));
  if (method === 'DELETE') {
    const gone = rows.filter(hits);
    db[table] = rows.filter((row) => !hits(row));
    return { code: 200, rows: gone };
  }
  const body = JSON.parse(raw || '{}');
  if (method === 'PATCH') {
    const touched = rows.filter(hits);
    for (const row of touched) {
      if (table === 'guests' && body.rsvp_status && row.rsvp_status !== body.rsvp_status) rush.replies += 1;
      Object.assign(row, body);
    }
    return { code: 200, rows: touched };
  }
  const incoming = Array.isArray(body) ? body : [body];
  const keys = (url.searchParams.get('on_conflict') ?? '').split(',').filter(Boolean);
  if (table === 'event_seat_assignments') {
    const clash = incoming.some((n) => n.seat_number != null && rows.some((o) => o.table_id === n.table_id && o.seat_number === n.seat_number && o.guest_id !== n.guest_id));
    if (clash) {
      rush.seatClashes += 1;
      return { code: 409, error: { code: '23505', message: 'duplicate key value violates unique constraint "event_seat_assignments_chair_uniq"' } };
    }
  }
  for (const n of incoming) {
    const old = keys.length ? rows.find((o) => keys.every((k) => o[k] === n[k])) : undefined;
    if (old) Object.assign(old, n);
    else rows.push({ final_ref: null, settled_at: null, ...n });
  }
  return { code: 201, rows: incoming };
}

/** `public_venue_scene`: the posted room, who sits where (no names), and the pass holder's own table — the function's own shape. */
function venueScene(a) {
  const ev = db.events.find((r) => r.slug === a.p_slug);
  const fp = ev && db.event_floor_plan.find((r) => r.event_id === ev.event_id);
  if (!fp) return { published: false };
  const tables = db.event_tables.filter((t) => t.event_id === ev.event_id);
  const seats = db.event_seat_assignments.filter((r) => r.event_id === ev.event_id);
  const at = (id) => tables.find((t) => t.table_id === id)?.public_id;
  const me = a.p_token && db.guests.find((g) => g.event_id === ev.event_id && g.qr_token === a.p_token);
  const mine = me && seats.find((r) => r.guest_id === me.guest_id);
  return {
    published: true,
    floor: {
      venueWidthM: fp.venue_width_m, venueLengthM: fp.venue_length_m,
      stage: { xPct: fp.stage_x, yPct: fp.stage_y, wPct: fp.stage_w, hPct: fp.stage_h },
      entrance: { enabled: fp.entrance_enabled, xPct: fp.entrance_x, yPct: fp.entrance_y, kind: fp.entrance_kind, depthM: fp.entrance_depth_m },
      dance: { enabled: fp.dance_enabled, xPct: fp.dance_x, yPct: fp.dance_y, wPct: fp.dance_w, hPct: fp.dance_h },
    },
    tables: tables.map((t) => ({ id: t.public_id, type: t.table_type, capacity: t.capacity, xPct: t.x_pos, yPct: t.y_pos, rotationDeg: t.rotation_deg, removedSeats: [], linkGroupId: null })),
    objects: [], booths: [], signs: [], cocktail: null,
    occupancy: tables.map((t) => ({ table: t.public_id, seats: seats.filter((r) => r.table_id === t.table_id).map((r) => r.seat_number).sort((x, y) => x - y) })).filter((o) => o.seats.length),
    receptionDesign: {}, venueSetting: 'banquet_hall', photoVisibility: 'table', photos: [], avatars: [],
    you: mine
      ? {
          table: at(mine.table_id), seatNumber: mine.seat_number, avatarConfig: null,
          tablemates: seats.filter((r) => r.table_id === mine.table_id).map((r) => ({ name: db.guests.find((g) => g.guest_id === r.guest_id)?.display_name, seatNumber: r.seat_number })),
        }
      : null,
  };
}

/** `papic_record_guest_capture_and_spend`: one row per shot id, and the event's credits spent once. */
async function recordShot(a) {
  const g = db.guests.find((x) => x.guest_id === a.p_guest_id);
  if (!g) return { status: 'not_found' };
  const before = creditRow.get(g.event_id) ?? Promise.resolve();
  let done;
  creditRow.set(g.event_id, new Promise((go) => (done = go)));
  await before;
  await wait(DB_MS);
  const old = db.papic_guest_captures.find((c) => c.guest_id === a.p_guest_id && c.client_capture_id === a.p_client_capture_id);
  const mine = db.papic_guest_captures.filter((c) => c.guest_id === a.p_guest_id).length;
  let out;
  if (old) {
    rush.repeatShots += 1;
    out = { status: 'ok', duplicate: true, capture_id: old.capture_id, used: mine, total: 150, remaining: 150 - mine };
  } else {
    const row = {
      capture_id: crypto.randomUUID(), event_id: g.event_id, guest_id: g.guest_id, client_capture_id: a.p_client_capture_id, media_type: a.p_media_type,
      r2_object_key: a.p_r2_object_key, poster_r2_key: a.p_poster_r2_key ?? null, display_r2_key: null, tile_r2_key: null, thumb_r2_key: null,
      clip_web_r2_key: null, moderation_state: 'unscreened', phone_upload: null, hidden_at: null,
    };
    db.papic_guest_captures.push(row);
    rush.spent += Number(a.p_points_cost ?? 0);
    out = { status: 'ok', capture_id: row.capture_id, used: mine + 1, total: 150, remaining: 149 - mine };
  }
  done();
  return out;
}

/** The object store. Never a database connection, so it is not counted as one. */
function objectStore(req, res, path, body) {
  const key = decodeURIComponent(path.slice('/__r2/'.length));
  const end = (code, out = '', headers = {}) => {
    res.writeHead(code, headers);
    res.end(req.method === 'HEAD' ? undefined : out);
  };
  const etagOf = (o) => `"${crypto.createHash('md5').update(o.body).digest('hex')}"`;
  if (req.method === 'PUT') {
    const from = req.headers['x-amz-copy-source'];
    const o = from ? objects.get(decodeURIComponent(String(from)).replace(/^\//, '')) : { body, type: req.headers['content-type'] ?? '' };
    if (!o) return end(404, '<Error><Code>NoSuchKey</Code></Error>', { 'content-type': 'application/xml' });
    objects.set(key, o);
    return end(200, from ? `<CopyObjectResult><ETag>${etagOf(o)}</ETag></CopyObjectResult>` : '', { etag: etagOf(o), 'content-type': 'application/xml' });
  }
  if (req.method === 'DELETE') {
    objects.delete(key);
    return end(204);
  }
  const o = objects.get(key);
  if (!o) return end(404, '<Error><Code>NoSuchKey</Code></Error>', { 'content-type': 'application/xml' });
  const range = /^bytes=(\d+)-(\d+)$/.exec(String(req.headers.range ?? ''));
  const part = range ? o.body.subarray(Number(range[1]), Number(range[2]) + 1) : o.body;
  return end(range ? 206 : 200, part, { etag: etagOf(o), 'content-type': o.type, 'content-length': String(part.length) });
}

// ── Auth (an ES256 session the app verifies against this stand-in's JWKS) ──────────────────────────────────────
const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
const KID = 'lab-key-1';
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: KID, alg: 'ES256', use: 'sig', key_ops: ['verify'] };
const b64u = (b) => Buffer.from(b).toString('base64url');
const signJwt = (payload) => {
  const head = b64u(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid: KID }));
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key: privateKey, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${b64u(sig)}`;
};
const userRow = (id) => {
  const u = db.users.find((r) => r.user_id === id) ?? db.users[0];
  return {
    id: u.user_id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: '2026-01-01T00:00:00Z',
    phone: '', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [],
    created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', is_anonymous: false,
  };
};
const sessionFor = (id) => {
  const now = Math.floor(Date.now() / 1000);
  const user = userRow(id);
  const access_token = signJwt({
    iss: `http://127.0.0.1:${PORT}/auth/v1`, sub: user.id, aud: 'authenticated', role: 'authenticated', email: user.email,
    exp: now + 86400 * 30, iat: now, session_id: `lab-${user.id.slice(-4)}`, aal: 'aal1', is_anonymous: false,
    app_metadata: user.app_metadata, user_metadata: {},
  });
  return { access_token, token_type: 'bearer', expires_in: 86400 * 30, expires_at: now + 86400 * 30, refresh_token: 'lab-refresh', user };
};
const subOf = (authz) => {
  try {
    return JSON.parse(Buffer.from((authz ?? '').replace(/^Bearer /, '').split('.')[1], 'base64url').toString());
  } catch {
    return {};
  }
};

// ── PostgREST filter subset ─────────────────────────────────────────────────────────────────────────────────────
function matches(row, key, expr) {
  const v = row[key];
  const s = v === null || v === undefined ? null : String(v);
  const list = (x) => x.replace(/^\(|\)$/g, '').split(',').map((t) => t.replace(/^"|"$/g, ''));
  if (expr.startsWith('eq.')) return s === expr.slice(3);
  if (expr.startsWith('neq.')) return s !== expr.slice(4);
  if (expr.startsWith('in.')) return s !== null && list(expr.slice(3)).includes(s);
  if (expr.startsWith('not.in.')) return s === null || !list(expr.slice(7)).includes(s);
  if (expr.startsWith('ilike.')) {
    const re = new RegExp(`^${expr.slice(6).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')}$`, 'i');
    return s !== null && re.test(s);
  }
  if (expr === 'is.null') return s === null;
  if (expr === 'not.is.null') return s !== null;
  if (expr === 'is.true') return v === true;
  if (expr === 'is.false') return v === false;
  if (expr.startsWith('gte.')) return s !== null && s >= expr.slice(4);
  if (expr.startsWith('lte.')) return s !== null && s <= expr.slice(4);
  if (expr.startsWith('gt.')) return s !== null && s > expr.slice(3);
  if (expr.startsWith('lt.')) return s !== null && s < expr.slice(3);
  return true; // or / cs / ov / fts … — not modelled; the row passes
}
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'or', 'and', 'on_conflict', 'columns']);

// ── Counters ───────────────────────────────────────────────────────────────────────────────────────────────────
const failing = new Map(); // name → until (ms)
const failsNow = (name) => (failing.get(name) ?? 0) > Date.now();
let stats;
const reset = () => {
  stats = { since: new Date().toISOString(), total: 0, byKind: {}, byName: {}, maxInFlight: 0, inFlight: 0, perSecond: {}, writes: 0, hubViews: { guest: 0, debounced: 0, visitor: 0, refused: 0, rowWrites: 0 } };
};
// Who's here — the two tables `record_hub_view` writes, in memory (guest_id → last seen ms; event|quarter → opens).
const hubGuestSeen = new Map();
const hubBuckets = new Map();
reset();
const count = (kind, name) => {
  stats.total += 1;
  stats.byKind[kind] = (stats.byKind[kind] ?? 0) + 1;
  const k = `${kind} ${name}`;
  stats.byName[k] = (stats.byName[k] ?? 0) + 1;
  const sec = Math.floor(Date.now() / 1000);
  stats.perSecond[sec] = (stats.perSecond[sec] ?? 0) + 1;
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const path = url.pathname;
  const control = path.startsWith('/__');
  if (RUSH && path.startsWith('/__r2/')) {
    const parts = [];
    req.on('data', (c) => parts.push(c));
    req.on('end', () => objectStore(req, res, path, Buffer.concat(parts)));
    return;
  }
  if (!control) {
    stats.inFlight += 1;
    stats.maxInFlight = Math.max(stats.maxInFlight, stats.inFlight);
  }
  let held = false;
  const send = (code, body, headers = {}) => {
    const go = () => {
      if (held) {
        held = false;
        releasePool();
      }
      if (!control) stats.inFlight -= 1;
      res.writeHead(code, { 'content-type': 'application/json', ...headers });
      res.end(body === undefined ? '' : JSON.stringify(body));
    };
    if (!control && DELAY + (held ? DB_MS : 0) > 0) setTimeout(go, DELAY + (held ? DB_MS : 0));
    else go();
  };
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', async () => {
    if (path === '/__stats') {
      const peak = Math.max(0, ...Object.values(stats.perSecond));
      const { perSecond, ...rest } = stats;
      return send(200, { ...rest, perSecondPeak: peak, seconds: Object.keys(perSecond).length });
    }
    if (path === '/__reset') {
      reset();
      return send(200, { ok: true });
    }
    if (path === '/__keys') {
      const id = url.searchParams.get('as') === 'seat' ? SEAT_USER : HOST;
      return send(200, { cookieName: 'sb-127-auth-token', cookieValue: 'base64-' + Buffer.from(JSON.stringify(sessionFor(id))).toString('base64url') });
    }
    if (path === '/__fixture') {
      return send(200, {
        events: db.events.map((r) => ({ event_id: r.event_id, slug: r.slug, visibility: r.landing_page_visibility })),
        guests: db.guests.map((r) => ({ guest_id: r.guest_id, event_id: r.event_id, qr_token: r.qr_token })),
        hostUserId: HOST,
      });
    }
    if (path === '/__rush') {
      if (RUSH && url.searchParams.get('fresh') === '1') freshRush();
      const shots = db.papic_guest_captures ?? [];
      const invite = db.events.find((r) => r.slug === 'lab-invite')?.event_id;
      return send(200, {
        ...rush, shots: shots.length, shotIds: new Set(shots.map((c) => c.client_capture_id)).size, objects: objects.size,
        replied: db.guests.filter((g) => g.event_id === invite && g.rsvp_status === 'attending').length,
        seats: db.event_seat_assignments.filter((r) => r.event_id === invite).length,
        chairsShared: db.event_seat_assignments.length - new Set(db.event_seat_assignments.map((r) => `${r.table_id}#${r.seat_number ?? r.guest_id}`)).size,
        pool: POOL, dbMs: DB_MS, delayMs: DELAY,
      });
    }
    if (path === '/__fail') {
      failing.set(url.searchParams.get('name') ?? '', Date.now() + Number(url.searchParams.get('seconds') ?? 30) * 1000);
      return send(200, { ok: true });
    }
    if (path === '/__bump') {
      const ev = db.events.find((r) => r.slug === url.searchParams.get('slug'));
      if (ev) revs[ev.event_id] += 1;
      return send(200, { rev: ev ? revs[ev.event_id] : null });
    }

    if (path.startsWith('/auth/v1/')) {
      const name = path.slice('/auth/v1/'.length);
      count('auth', name);
      if (name === '.well-known/jwks.json') return send(200, { keys: [jwk] });
      if (name === 'user') {
        const sub = subOf(req.headers.authorization).sub;
        return sub ? send(200, userRow(sub)) : send(401, { code: 401, msg: 'no session' });
      }
      if (name.startsWith('token')) return send(200, sessionFor(HOST));
      return send(200, {});
    }

    if (RUSH && path.startsWith('/rest/v1/')) {
      held = await takePool();
      if (!held) {
        count('refused', path.slice('/rest/v1/'.length));
        return send(504, { code: 'PGRST003', message: 'Timed out acquiring connection from connection pool' });
      }
      if (POOL <= 0) held = false;
    }

    if (path.startsWith('/rest/v1/rpc/')) {
      const name = path.slice('/rest/v1/rpc/'.length);
      count('rpc', name);
      if (failsNow(name)) return send(504, { code: 'PGRST003', message: 'Timed out acquiring connection from connection pool' });
      let a = {};
      try {
        a = raw ? JSON.parse(raw) : Object.fromEntries(url.searchParams);
      } catch {
        /* ignore */
      }
      if (name === 'event_public_stamp') {
        const ev = db.events.find((r) => r.slug.toLowerCase() === String(a.p_slug ?? '').toLowerCase());
        return send(200, ev ? [{ event_id: ev.event_id, rev: revs[ev.event_id] }] : []);
      }
      if (name === 'record_hub_view') {
        // The migration's semantics: a guest of THIS event moved at most once per 30 minutes; anyone else +1 per quarter.
        const ev = db.events.find((r) => r.event_id === a.p_event_id);
        let out = 'refused';
        if (ev && a.p_guest_id) {
          const g = db.guests.find((r) => r.guest_id === a.p_guest_id && r.event_id === a.p_event_id);
          if (g) {
            const last = hubGuestSeen.get(g.guest_id);
            if (last !== undefined && Date.now() - last < 30 * 60_000) out = 'debounced';
            else {
              hubGuestSeen.set(g.guest_id, Date.now());
              out = 'guest';
            }
          }
        } else if (ev) {
          const q = Math.floor(Date.now() / 900_000);
          hubBuckets.set(`${ev.event_id}|${q}`, (hubBuckets.get(`${ev.event_id}|${q}`) ?? 0) + 1);
          out = 'visitor';
        }
        stats.hubViews[out] += 1;
        if (out === 'guest' || out === 'visitor') stats.hubViews.rowWrites += 1;
        return send(200, out);
      }
      if (name === 'event_hub_viewers') {
        const since = Date.now() - 30 * 60_000;
        const seen = db.guests.filter((g) => g.event_id === a.p_event_id && (hubGuestSeen.get(g.guest_id) ?? 0) > since);
        let visitors = 0;
        for (const [k, n] of hubBuckets) if (k.startsWith(`${a.p_event_id}|`) && (Number(k.split('|')[1]) + 1) * 900_000 > since) visitors += n;
        return send(200, {
          team: true, may_name: true, window_minutes: 30, guest_total: seen.length, visitors,
          guests: seen.slice(0, 24).map((g) => ({ guest_id: g.guest_id, first_name: g.first_name ?? null, last_name: g.last_name ?? null, display_name: g.display_name ?? null, photo_url: null, seen_at: new Date(hubGuestSeen.get(g.guest_id)).toISOString() })),
        });
      }
      if (RUSH && name === 'papic_record_guest_capture_and_spend') return send(200, await recordShot(a));
      if (name === 'public_venue_scene') return send(200, venueScene(a));
      if (RUSH && name === 'papic_event_pool_status') {
        return send(200, [{ applies: true, guest_count: GUESTS, base_points: 1_000_000, granted_points: 0, total_points: 1_000_000, used_points: rush.spent, remaining_points: 1_000_000 - rush.spent, soft_stop_at: 900_000 }]);
      }
      if (RUSH && name === 'papic_event_points_remaining') return send(200, 1_000_000);
      if (RUSH && name === 'check_rate_limit') return send(200, [{ allowed: true, remaining: 50, retry_after_secs: 0 }]);
      const fixed = {
        event_host_is_internal: false, event_has_comp_for_sku: false, event_host_holds_founder_seat: false,
        event_comp_active_skus: [], event_basket_orders_granting: [], claim_periodic_job: false, wall_visible_photos: [],
      };
      return send(200, name in fixed ? fixed[name] : null);
    }

    if (path.startsWith('/rest/v1/')) {
      const table = path.slice('/rest/v1/'.length);
      count(req.method === 'GET' || req.method === 'HEAD' ? 'read' : 'write', table);
      if (failsNow(table) && (req.method === 'GET' || req.method === 'HEAD')) {
        return send(504, { code: 'PGRST003', message: 'Timed out acquiring connection from connection pool' });
      }
      const filters = {};
      for (const [k, v] of url.searchParams) if (!RESERVED.has(k)) filters[k] = v;
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        stats.writes += 1;
        const wantsObject = (req.headers.accept ?? '').includes('vnd.pgrst.object');
        if (RUSH && RUSH_KEPT.has(table)) {
          const w = keepWrite(req.method, table, url, raw);
          return send(w.code, w.error ?? (wantsObject ? (w.rows[0] ?? {}) : w.rows));
        }
        if (req.method === 'POST' && (table === 'coordinator_broadcasts' || table === 'guest_checkins')) {
          try {
            const body = JSON.parse(raw || '{}');
            const rows = (Array.isArray(body) ? body : [body]).map((r) => ({ created_at: new Date().toISOString(), checked_in_at: new Date().toISOString(), ...r }));
            if (table === 'guest_checkins') {
              for (const r of rows) {
                if (!db.guest_checkins.some((x) => x.guest_id === r.guest_id && x.event_id === r.event_id)) db.guest_checkins.push(r);
              }
            } else db.coordinator_broadcasts.push(...rows);
            return send(201, wantsObject ? rows[0] : rows);
          } catch {
            /* fall through */
          }
        }
        return send(req.method === 'POST' ? 201 : 200, wantsObject ? {} : []);
      }
      let rows = (db[table] ?? []).filter((row) =>
        Object.entries(filters).every(([k, x]) => (k.includes('.') ? true : matches(row, k, x))),
      );
      const order = url.searchParams.get('order');
      if (order) {
        const [col, dir] = order.split(',')[0].split('.');
        rows = [...rows].sort((p, q) => (String(p[col] ?? '') < String(q[col] ?? '') ? -1 : 1) * (dir === 'desc' ? -1 : 1));
      }
      const limit = url.searchParams.get('limit');
      if (limit) rows = rows.slice(0, Number(limit));
      const wantsObject = (req.headers.accept ?? '').includes('vnd.pgrst.object');
      const headers = { 'content-range': `${rows.length ? `0-${rows.length - 1}` : '*'}/${rows.length}` };
      if (req.method === 'HEAD') return send(200, undefined, headers);
      if (wantsObject) {
        if (rows.length !== 1) return send(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${rows.length} rows` });
        return send(200, rows[0], headers);
      }
      return send(200, rows, headers);
    }
    count('other', path);
    send(404, { message: 'lab stub: no such path' });
  });
});
server.keepAliveTimeout = 65_000;
server.listen(PORT, '127.0.0.1', () => console.log(`event-day lab stub on ${PORT} · ${GUESTS} guests on lab-public · delay ${DELAY} ms`));
