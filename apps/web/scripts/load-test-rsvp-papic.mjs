#!/usr/bin/env node
/**
 * load-test-rsvp-papic.mjs — MANY GUESTS SAVE AT ONCE: replies sent together, photos sent together.
 *
 * `load-test-event-day.mjs` measures guests LOOKING at the hub. This is the other half: guests WRITING.
 *
 * ⛔ NEVER POINT THIS AT PRODUCTION (DECISION_LOG 2026-10-28 "NO EVENT HUB MAY CRASH"). It refuses any address that is not
 * this computer, and the server under test runs behind `lab-only-network.cjs`, which cannot reach anything else either.
 *
 * WHAT ONE SIMULATED GUEST DOES
 *   reply  — opens /<slug>/invite/reply with their own pass, reads the form the page drew, and sends it (Yes);
 *   photo  — `--shots` times, as the camera's queue does: sign → PUT → record the thumbnail, then sign → PUT → attach the
 *            tile and the display copy. `--resend` of the shots send their record TWICE at the same moment (bad signal).
 * Everyone starts within `--over` seconds. A refusal the phone would retry (503 · 504 · 429) is retried up to 3 times and
 * counted.
 *
 * THE PASS BAR — nothing lost: every reply the server accepted is stored, every shot is stored ONCE, no refusal is left
 * after the retries, and the connection pool never refused anyone. Times are reported, never judged: this is one server
 * process on one computer, where the live site runs many.
 *
 * RUN (three terminals, from apps/web; the build must be made with the SAME values):
 *   export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=lab SUPABASE_SERVICE_ROLE_KEY=lab \
 *     NEXT_PUBLIC_APP_URL=http://localhost:3000 GUEST_SESSION_SECRET=<32+ made-up characters> \
 *     R2_ACCOUNT_ID=lab R2_ACCESS_KEY_ID=lab R2_SECRET_ACCESS_KEY=lab
 *   1  node scripts/event-day-lab-stub.mjs --rush 1 --guests 300 --pool 9
 *   2  pnpm build && LAB_STUB=http://127.0.0.1:54321 NODE_OPTIONS="--require \"$PWD/scripts/lab-only-network.cjs\"" pnpm start
 *   3  node scripts/load-test-rsvp-papic.mjs --what rsvp --guests 300 --over 30     (or --what photos)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith('--') ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const BASE = (args.base ?? 'http://localhost:3000').replace(/\/$/, '');
const STUB = (args.stub ?? 'http://127.0.0.1:54321').replace(/\/$/, '');
const WHAT = args.what ?? 'rsvp';
const GUESTS = Number(args.guests ?? 300);
const OVER = Number(args.over ?? 30);
const SHOTS = Number(args.shots ?? 2);
const RESEND = Number(args.resend ?? 0.1);
const SECRET = process.env.GUEST_SESSION_SECRET ?? '';

for (const u of [BASE, STUB]) {
  if (!['localhost', '127.0.0.1'].includes(new URL(u).hostname)) {
    console.error(`refusing ${u}: this load test only runs against a local build and the lab stand-in`);
    process.exit(2);
  }
}
if (!['rsvp', 'photos'].includes(WHAT)) {
  console.error('--what is rsvp or photos');
  process.exit(2);
}
if (SECRET.length < 32) {
  console.error('GUEST_SESSION_SECRET (the lab value the server was started with) is required');
  process.exit(2);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64u = (x) => Buffer.from(x).toString('base64url');
function passCookie(g) {
  const head = b64u(JSON.stringify({ alg: 'HS256' }));
  const iat = Math.floor(Date.now() / 1000);
  const body = b64u(JSON.stringify({ guest_id: g.guest_id, event_id: g.event_id, qr_token: g.qr_token, iat, exp: iat + 86400 }));
  return `setnayan_guest_session=${head}.${body}.${crypto.createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url')}`;
}

const samples = {};
const left = []; // what a guest was still refused after every retry
let retries = 0;
async function once(step, url, init) {
  const t0 = performance.now();
  let out;
  try {
    const res = await fetch(url, { redirect: 'manual', ...init, signal: AbortSignal.timeout(60_000) });
    out = { status: res.status, body: await res.text(), location: res.headers.get('location') ?? '' };
  } catch (err) {
    out = { status: 0, body: String(err), location: '' };
  }
  (samples[step] ??= []).push({ ms: performance.now() - t0, status: out.status });
  return out;
}
/** `good` says whether the answer means "saved"; a refusal a phone retries is retried. */
async function send(step, url, init, good) {
  for (let n = 0; ; n += 1) {
    const r = await once(step, url, init);
    if (good(r)) return r;
    if (n >= 3 || ![0, 429, 500, 503, 504].includes(r.status)) {
      left.push({ step, status: r.status, location: r.location, head: r.body.replace(/\s+/g, ' ').slice(0, 140) });
      return null;
    }
    retries += 1;
    await sleep(500 * 2 ** n * (0.8 + 0.4 * Math.random()));
  }
}

const unescape = (t) => t.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** The reply form as the page drew it: the framework's own fields plus the page's, answered Yes. */
function readForm(html) {
  const form = (html.match(/<form[\s\S]*?<\/form>/g) ?? []).find((f) => /name="rsvp_status"/.test(f) && /\$ACTION_/.test(f));
  if (!form) return null;
  const fd = new FormData();
  for (const [tag] of form.matchAll(/<input\b[^>]*>/g)) {
    const at = (k) => unescape(new RegExp(`\\s${k}="([^"]*)"`).exec(tag)?.[1] ?? '');
    const name = at('name');
    const type = at('type');
    if (!name || name === 'rsvp_status' || type === 'file') continue;
    if (type === 'checkbox') {
      if (/terms/i.test(name)) fd.append(name, at('value') || 'on');
      continue;
    }
    if (type === 'radio' && !/\schecked/.test(tag)) continue;
    fd.append(name, at('value'));
  }
  fd.append('rsvp_status', 'attending');
  if (!fd.get('contact_mobile')) fd.set('contact_mobile', '09170000000');
  return fd;
}

async function reply(g) {
  const cookie = passCookie(g);
  const url = `${BASE}/${slug}/invite/reply`;
  const page = await send('open reply page', url, { headers: { cookie } }, (r) => r.status === 200 && readForm(r.body) !== null);
  if (!page) return 0;
  const saved = await send('send reply', url, { method: 'POST', headers: { cookie, origin: BASE }, body: readForm(page.body) }, (r) => r.status === 303 && /[?&]rsvp=ok\b/.test(r.location));
  return saved ? 1 : 0;
}

let pictures;
async function shoot(g, n) {
  const cookie = passCookie(g);
  const id = crypto.randomUUID();
  const api = (step, op, more, good = (r) => r.status === 200 && /"status":"ok"/.test(r.body)) =>
    send(step, `${BASE}/api/papic/guest-capture`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ op, client_capture_id: id, media_type: 'photo', event_id: g.event_id, captured_at_ms: Date.now(), copies_marked: true, ...more }) }, good);
  const put = async (tier) => {
    const signed = await api('sign', 'sign', { tier, content_type: 'image/jpeg', size_bytes: pictures[tier].length });
    if (!signed) return false;
    // The phone PUTs straight to R2; here the same address, at the stand-in's store.
    const u = new URL(JSON.parse(signed.body).uploadUrl);
    const labels = u.hostname.split('.');
    const to = `${STUB}/__r2${labels.length > 4 ? `/${labels[0]}` : ''}${u.pathname}`;
    return Boolean(await send('upload', to, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: pictures[tier] }, (r) => r.status === 200));
  };
  if (!(await put('thumb'))) return 0;
  const twice = (n % Math.max(1, Math.round(1 / Math.max(RESEND, 0.0001)))) === 0 && RESEND > 0;
  const records = await Promise.all(Array.from({ length: twice ? 2 : 1 }, () => api('record', 'record', {})));
  if (!records.some(Boolean)) return 0;
  if (!(await put('tile')) || !(await put('display'))) return 1;
  await api('attach', 'attach', { tiers: ['tile', 'display'] });
  return 1;
}

const slug = WHAT === 'rsvp' ? 'lab-invite' : 'lab-public';
const fixture = await (await fetch(`${STUB}/__fixture`)).json();
const event = fixture.events.find((e) => e.slug === slug);
if (!event) throw new Error(`no event ${slug} at the stand-in — start it with --rush 1`);
const guests = fixture.guests.filter((g) => g.event_id === event.event_id).slice(0, GUESTS);
if (guests.length < GUESTS) throw new Error(`the stand-in has ${guests.length} guests, asked for ${GUESTS}`);
if (WHAT === 'photos') {
  const { default: sharp } = await import('sharp');
  const picture = (w, h) => sharp({ create: { width: w, height: h, channels: 3, background: '#8a6', noise: { type: 'gaussian', mean: 128, sigma: 20 } } }).jpeg({ quality: 70 }).toBuffer();
  pictures = { thumb: await picture(320, 240), tile: await picture(640, 480), display: await picture(1280, 960) };
}

// Warm the server first (one page opened, or one shot sent): a cold start is a different question from a rush.
if (WHAT === 'photos') await shoot(guests[0], 1);
else await once('warm', `${BASE}/${slug}/invite/reply`, { headers: { cookie: passCookie(guests[0]) } });
for (const k of Object.keys(samples)) delete samples[k];
left.length = 0;
retries = 0;

const before = await (await fetch(`${STUB}/__rush?fresh=1`)).json();
await fetch(`${STUB}/__reset`);
const started = Date.now();
const jobs = guests.flatMap((g) => Array.from({ length: WHAT === 'photos' ? SHOTS : 1 }, () => g));
let saved = 0;
await Promise.all(
  jobs.map(async (g, n) => {
    await sleep((OVER * 1000 * n) / jobs.length);
    const kept = WHAT === 'photos' ? await shoot(g, n) : await reply(g);
    saved += kept; // after the await: `saved += await …` reads the old total first and loses count
  }),
);
const seconds = (Date.now() - started) / 1000;
const db = await (await fetch(`${STUB}/__stats`)).json();
const after = await (await fetch(`${STUB}/__rush`)).json();

const pct = (xs, p) => Math.round(xs[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))] ?? 0);
const steps = {};
for (const [step, xs] of Object.entries(samples)) {
  const ms = xs.map((x) => x.ms).sort((a, b) => a - b);
  const codes = {};
  for (const x of xs) codes[x.status] = (codes[x.status] ?? 0) + 1;
  steps[step] = { n: xs.length, p50: pct(ms, 50), p95: pct(ms, 95), max: Math.round(ms[ms.length - 1]), codes };
}
const stored = WHAT === 'photos' ? after.shots - before.shots : after.replied - before.replied;
const report = {
  what: WHAT, guests: guests.length, asked: jobs.length, saved, stored, overSeconds: OVER, tookSeconds: +seconds.toFixed(1), retries,
  steps,
  database: {
    requests: db.total, perSave: +(db.total / jobs.length).toFixed(1), perSecondPeak: db.perSecondPeak, maxOpenAtOnce: db.maxInFlight,
    pool: after.pool, holdMs: after.dbMs, longestWaitMs: after.poolWaitMax, mostWaiting: after.queuedMax, refused: after.poolRefused - before.poolRefused,
    top: Object.entries(db.byName).sort((a, b) => b[1] - a[1]).slice(0, 12),
  },
  rush: { ...(WHAT === 'photos' ? { repeatsCaught: after.repeatShots - before.repeatShots, spent: after.spent - before.spent } : { seats: after.seats, chairsShared: after.chairsShared, seatClashes: after.seatClashes - before.seatClashes }) },
  refusedAfterRetries: left.length, sampleRefusals: left.slice(0, 6),
};
report.passBar = {
  everyoneSaved: saved === jobs.length,
  storedExactlyOnce: stored === jobs.length && (WHAT !== 'photos' || after.shots === after.shotIds),
  nothingRefusedAfterRetries: left.length === 0,
  poolNeverRefused: after.poolRefused === before.poolRefused,
};
report.pass = Object.values(report.passBar).every(Boolean);
if (args.out) fs.writeFileSync(args.out, JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1));
process.exit(report.pass ? 0 : 1);
