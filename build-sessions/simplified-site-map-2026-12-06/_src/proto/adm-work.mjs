// Admin › Focus and Admin › Work (approved drawing admin_reorg_2026-11-16: "PROPOSED · Focus", "Focus home — N things need you",
// "Ask answers in place", "Fewest pages" › Work, and the 17 Nov "four piles" rule: a count opens its oldest card in one tap).
//   Focus  /admin       the ask box on top, the money & papers strip, then Reply · Fix · Refresh. No bottom bar.
//   Work   /admin/work  ONE page, ONE Kind dropdown: All + one choice per folded queue page, and Messages (/admin/help with
//                       the demo-shop inquiries folded in). Every row opens its case on top; the case acts and the row's status follows.
// Shipped pages read: work (+ queues, more), approvals, completions, pax-changes, corrections, force-majeure (+ [flagId]),
// user-reports, disputes, fraud, chat-flags, repost-watch, integrity-watch, reviews, editorial-review (+ [editorialId]),
// account-deletions, event-deletions, help, demo-vendors/inquiries (+ [threadId]); lib/admin/work-rows.ts for each queue's line.
// Held (switched off): /admin/work?view=music-maker (/admin/pakanta) is left out. Sample data only; no Setnayan price is typed.
import * as K from './kit.mjs';
const { a, btn, ib, st, row, rows, ic } = K;

const P = 'adm-w-';
const S = K.SAMPLE;

// ───────── small pieces ─────────
const kv = (k, v) => `<div class="kv"><span>${k}</span><b style="text-align:right">${v}</b></div>`;
const kvs = (...pairs) => `<div class="card pad">${pairs.map(([k, v]) => kv(k, v)).join('')}</div>`;
const lab = (w) => `<div class="lab">${w}</div>`;
const note = (w) => `<p class="q" style="margin:0">${w}</p>`;
const col = (...parts) => `<div class="col-g">${parts.flat().join('')}</div>`;
const say = (text, then = '') => K.toast(text, then ? { then } : {});
const aria = (word) => `aria-label="${word}"`;
const iconBox = (name) => `<span style="display:grid;place-items:center;width:40px;height:40px;border-radius:var(--r-sm);background:var(--sec);flex:none">${ic(name)}</span>`;
const ph = (h, word = '') => `<div class="ph" style="height:${h}px;border-radius:var(--r-sm);display:flex;align-items:center;justify-content:center"><span class="q">${word}</span></div>`;
const quote = (w) => `<div class="card pad"><p style="margin:0">“${w}”</p></div>`;
const sheet = (id, title, body, footer) => ({ id: P + id, kind: 'sheet', tab: 'Work', title, body, ...(footer ? { footer } : {}) });
const stId = (id) => `${P}st-${id}`;
/** A decision: the row's status word changes (and its key, so the open counts follow), a toast says so, the case closes. */
const decide = (id, word, { now, tone = 'ok', icon = 'check', rank = 'neutral', cls = '', toast } = {}) =>
  a(btn(word, { icon, rank, cls: rank === 'main' ? `cta ${cls}` : cls }), K.set(stId(id), now || word, tone, 'done'), say(toast || `${now || word}`, 'close'));
/** A question asked once (irreversible): the button opens a confirm sheet. */
const ask = (word, confirmId, { icon = 'trash-2', rank = 'neutral', cls = 'dngr' } = {}) => a(btn(word, { icon, rank, cls: rank === 'main' ? `cta ${cls}` : cls }), K.open(P + confirmId));

// ═════════ the queues (Work › Kind ▾) ═════════
// Each queue: its dropdown word, its icon, its line (lib/admin/work-rows.ts), its rows; each row opens its case (a sheet).
const Q = [];
const queue = (key, label, icon, line, items, extra = '') => Q.push({ key, label, icon, line, items, extra });
const open = (tone = 'warn', word = 'Open') => ({ word, tone });

// 1 · Approvals (/admin/approvals) — two-admin sign-off.
queue('approvals', 'Approvals', 'check-check', 'A colleague is waiting on your second sign-off. Four-eyes needs at least two admins.', [
  { id: 'ap1', t: 'Large refund · second admin needed', s: 'Ramos family · asked by another admin', age: '6 h', ...open(),
    body: (id) => col(kvs(['Action', 'Refund above the two-admin line'], ['Amount', K.peso(12000)], ['For', 'Ramos family · event cancelled'], ['Asked by', 'Another admin · 6 h ago']),
      lab('Rationale'), quote('The supplier cancelled. The couple paid the reservation fee by GCash; the slip is on the order.'),
      K.input({ id: `${P}${id}-why`, label: 'Reason (for reject)', placeholder: 'reason (for reject)' })),
    foot: (id) => decide(id, 'Approve', { rank: 'main', toast: 'Approved. The refund can be sent.' }) + decide(id, 'Reject', { now: 'Rejected', tone: 'bad', icon: 'x', toast: 'Rejected. The other admin is told why.' }) },
  { id: 'ap2', t: 'Role grant · Support', s: 'helper@example.com · proposes a privileged-role grant', age: '1 day', ...open(),
    body: (id) => col(note('Proposes a privileged-role grant.'), kvs(['Target account email', 'helper@example.com'], ['Role', 'Support · Basic'], ['Asked by', 'Another admin · 1 day ago']),
      lab('Rationale'), quote('Needs to answer help messages on weekends.'),
      K.input({ id: `${P}${id}-why`, label: 'Reason (for reject)', placeholder: 'reason (for reject)' })),
    foot: (id) => decide(id, 'Approve', { rank: 'main', toast: 'Approved. The role is granted.' }) + decide(id, 'Reject', { now: 'Rejected', tone: 'bad', icon: 'x', toast: 'Rejected.' }) },
], `${lab('Recently decided')}${rows(row({ t: 'Price change · Live Watch', s: `${K.price()} → ${K.price()} · decided Nov 30`, e: st('Approved', 'ok') }))}`);

// 2 · Completions (/admin/completions)
queue('completions', 'Completions', 'circle-check-big', 'Bookings whose completion both sides have not settled.', [
  { id: 'cp1', t: 'Kusina ni Aling · Ramos family', s: 'Couple disputed it · Non-delivery dispute', age: '2 days', ...open('bad', 'Disputed'),
    body: (id) => col(kvs(['Supplier', 'Kusina ni Aling · Catering'], ['Event', 'Ramos family · Birthday · Nov 21'], ['Supplier marked done', 'Nov 22'], ['Couple says', 'Not delivered · Nov 23']),
      note('The review gate is frozen until you decide.'),
      K.area({ id: `${P}${id}-fc`, label: 'Force-complete note', placeholder: 'Required — what was decided and why', required: true }),
      K.area({ id: `${P}${id}-up`, label: 'Uphold note', placeholder: 'Why (optional)', rows: 2 })),
    foot: (id) => a(btn('Force-complete', { icon: 'check-check', rank: 'main', cls: 'cta' }), K.submit(), K.set(stId(id), 'Force-completed', 'ok', 'done'), say('Force-completed. The review opens.', 'close')) + decide(id, 'Uphold non-delivery', { now: 'Upheld', tone: 'q', icon: 'shield', toast: 'Upheld. The review stays frozen.' }) },
  { id: 'cp2', t: 'Studio Uno · Lim family', s: 'Supplier is overdue to mark it done', age: '4 days', ...open(),
    body: (id) => col(kvs(['Supplier', 'Studio Uno · Photo &amp; Video'], ['Event', 'Lim family · Debut · Nov 28'], ['Supplier marked done', 'Not yet'], ['Couple says', 'Received · Nov 30']),
      K.area({ id: `${P}${id}-fc`, label: 'Force-complete note', placeholder: 'Required — what was decided and why', required: true })),
    foot: (id) => a(btn('Force-complete', { icon: 'check-check', rank: 'main', cls: 'cta' }), K.submit(), K.set(stId(id), 'Force-completed', 'ok', 'done'), say('Force-completed', 'close')) },
]);

// 3 · Pax changes (/admin/pax-changes) — you only watch these.
queue('pax-changes', 'Pax changes', 'trending-up', 'Guest-count cost changes this week — you only watch these.', [
  { id: 'px1', t: `${S.event} · Lira Catering`, s: '150 → 160 guests · re-quoted', age: '1 day', word: 'Watch', tone: 'q',
    body: () => col(kvs(['Event', `${S.event} · ${S.dateShort}`], ['Supplier', 'Lira Catering · Catering'], ['Guests', '150 → 160'], ['Cost change', `＋${K.peso(18000)}`], ['Agreed now', K.peso(S.suppliers[0].agreed)]),
      note('Read-only: the supplier re-quoted and the host agreed in chat.'),
      `<div class="rowf">${a(btn('Open the event', { icon: 'calendar' }), K.open('adm-event'))}${a(btn('Open the shop', { icon: 'store' }), K.open('adm-shop'))}</div>`) },
]);

// 4 · Profile corrections (/admin/corrections) — verified shops asking to fix a locked detail.
queue('corrections', 'Profile corrections', 'pencil-line', 'Verified shops asking to fix a locked detail.', [
  { id: 'co1', t: 'Liwanag Lights &amp; Sound · shop name', s: 'Name typo at signup', age: '2 days', ...open(),
    body: (id) => col(kvs(['Now', 'Liwanag Lights &amp; Sond'], ['Asks for', 'Liwanag Lights &amp; Sound'], ['Address now', 'liwanaglightssond'], ['Address asked', 'liwanaglightssound']),
      `<div class="card pad">${note('<b>Supplier note:</b> Registered as “Liwanag Lights &amp; Sond” — typo in the shop name at signup.')}</div>`,
      kvs(['Check the papers', 'DTI name matches the new name ✓'], ['Held name', 'Not held by another shop ✓']),
      note('The old address keeps forwarding to the new one.'),
      K.input({ id: `${P}${id}-why`, label: 'Reason (for decline)', placeholder: 'What the supplier will read' })),
    foot: (id) => decide(id, 'Apply correction', { now: 'Applied', rank: 'main', toast: 'Applied. The shop is told.' }) + decide(id, 'Decline', { now: 'Declined', tone: 'bad', icon: 'x', toast: 'Declined. The shop is told why.' }) },
  { id: 'co2', t: 'Hardin Florals · city', s: 'Moved from Manila to Quezon City', age: '3 days', ...open(),
    body: (id) => col(kvs(['Now', 'Manila'], ['Asks for', 'Quezon City']),
      `<div class="card pad">${note('<b>Supplier note:</b> We moved our studio in November; the new permit is uploaded.')}</div>`,
      kvs(['Check the papers', 'Permit shows Quezon City ✓'])),
    foot: (id) => decide(id, 'Apply correction', { now: 'Applied', rank: 'main', toast: 'Applied' }) + decide(id, 'Decline', { now: 'Declined', tone: 'bad', icon: 'x', toast: 'Declined' }) },
]);

// 5 · Force majeure (/admin/force-majeure + [flagId]) — the rich case lives in its own builder below.
queue('force-majeure', 'Force majeure', 'triangle-alert', 'Event-impacting flags to triage. Each one auto-resolves when its clock runs out.', [
  { id: 'fm1', t: 'Supplier cancellation · Ana &amp; Miguel', s: 'Hardin Florals · filed Dec 2', age: '4 days', ...open('bad'), rich: 'fm' },
  { id: 'fm2', t: 'Typhoon · Lim family', s: 'Whole event · filed Dec 4', age: '2 days', ...open('bad'), rich: 'fm-whole' },
]);

// 6 · User reports (/admin/user-reports) — reported guest Memories content.
queue('user-reports', 'User reports', 'flag', 'Reported guest Memories content awaiting moderation.', [
  { id: 'ur1', t: 'A photo in Lim family’s Memories', s: 'Reported by a guest · not appropriate', age: '5 h', ...open(),
    body: () => col(ph(180, 'The reported photo'), kvs(['Event', 'Lim family · Debut'], ['Posted by', 'A guest · Papic camera'], ['Reported as', 'Not appropriate'], ['Their words', '“Please take this down, it’s my cousin.”'])),
    foot: (id) => decide(id, 'Hide the photo', { now: 'Actioned', icon: 'eye-off', rank: 'main', toast: 'Hidden from the Memories' }) + decide(id, 'Dismiss', { now: 'Dismissed', tone: 'q', icon: 'x', toast: 'Dismissed' }) },
  { id: 'ur2', t: 'A comment on Reyes family’s Event Hub', s: 'Reported by the host · spam', age: '1 day', ...open(),
    body: () => col(quote('Earn money fast, message me on another app'), kvs(['Event', 'Reyes family · Baptism'], ['Reported as', 'Spam'])),
    foot: (id) => decide(id, 'Remove the comment', { now: 'Actioned', icon: 'trash-2', rank: 'main', toast: 'Removed' }) + decide(id, 'Dismiss', { now: 'Dismissed', tone: 'q', icon: 'x', toast: 'Dismissed' }) },
], note('A dismissed report can be swiped away from this list: tap the ✕ on its row.'));

// 7 · Disputes (/admin/disputes)
const OUTCOME_D = ['Resolved · couple', 'Resolved · supplier', 'Withdrawn'];
queue('disputes', 'Disputes', 'shield', 'Open customer and supplier disputes.', [
  { id: 'dp1', t: 'Ramos family vs Kusina ni Aling', s: 'Late arrival · food came 90 minutes late', age: '3 days', ...open('bad'),
    body: (id) => col(kvs(['Category', 'Late arrival'], ['Event', 'Ramos family · Birthday · Nov 21'], ['Booking', `${K.peso(64000)} agreed · ${K.peso(32000)} paid`], ['Filed by', 'The couple']),
      lab('Their words:'), quote('The food came at 8:30, the guests had started leaving.'),
      lab('The supplier’s side'), quote('The truck was stopped by a road closure; we told the host by chat at 7:10.'),
      kvs(['Delivery handovers', 'Marked handed over 8:34 PM'], ['Quote versions', '2 · the last one agreed Nov 2']),
      `<div class="rowf"><span class="lab" style="flex:1">Resolve</span>${K.select({ id: `${P}${id}-out`, options: OUTCOME_D })}</div>`,
      K.area({ id: `${P}${id}-notes`, label: 'Resolution notes', placeholder: 'Optional', rows: 2 })),
    foot: (id) => ask('Apply', `${id}-ok`, { icon: 'check', rank: 'main', cls: '' }) },
  { id: 'dp2', t: 'Bautista family vs Tunog Band', s: 'No-show · the band did not arrive', age: '1 day', ...open('bad'),
    body: (id) => col(kvs(['Category', 'No-show'], ['Event', 'Bautista family · Anniversary · Nov 29'], ['Booking', `${K.peso(25000)} agreed · ${K.peso(10000)} paid`]),
      lab('Their words:'), quote('Nobody came and nobody answered the phone.'), note('The supplier gave no reason.'),
      `<div class="rowf"><span class="lab" style="flex:1">Resolve</span>${K.select({ id: `${P}${id}-out`, options: OUTCOME_D })}</div>`,
      K.area({ id: `${P}${id}-notes`, label: 'Resolution notes', placeholder: 'Optional', rows: 2 })),
    foot: (id) => ask('Apply', `${id}-ok`, { icon: 'check', rank: 'main', cls: '' }) },
]);

// 8 · Fraud (/admin/fraud) — auto-suspended suppliers.
queue('fraud', 'Fraud', 'shield-alert', 'Auto-suspended suppliers — needs your look.', [
  { id: 'fr1', t: 'Kusina Express', s: 'Auto-suspended · summed over the bar', age: '9 h', ...open('bad', 'Suspended'),
    body: (id) => col(kvs(['Worst', 'Same payment QR as a banned shop'], ['Summed', 'Over the auto-suspend bar'], ['Signals', '3 · QR reuse · new account · many five-star reviews in a day']),
      `<div class="card pad col-g">${lab('Confirming will, once a second admin approves:')}${note('Permanently ban + tombstone the account, hide it from the marketplace.')}${note('Void every review + booking this supplier accrued (removed from all public stats).')}${note('Open a help-center appeal ticket the supplier can respond to.')}</div>`),
    foot: (id) => a(btn('Confirm fraud → wipe + ban', { icon: 'shield-alert', rank: 'main', cls: 'cta dngr' }), K.open(`${P}${id}-ok`)) + a(btn('Cancel', { icon: 'x' }), K.close()) },
], `${lab('Recent enforcement')}<p class="q" style="margin:0">Nothing has been enforced yet.</p>`);

// 9 · Chat flags (/admin/chat-flags)
queue('chat-flags', 'Chat flags', 'message-square-warning', 'Messages flagged for taking a deal off-platform. The message was blocked — it never reached the other person.', [
  { id: 'cf1', t: 'A phone number in chat', s: 'Tunog Band ↔ Bautista family', age: '3 h', ...open(),
    body: () => col(quote('Text me on 0917 ••• •••• so we can talk price outside'), kvs(['From', 'Tunog Band (supplier)'], ['To', 'Bautista family'], ['Caught', 'A phone number'])),
    foot: (id) => decide(id, 'Mark reviewed', { now: 'Reviewed', rank: 'main', toast: 'Marked reviewed' }) + decide(id, 'Dismiss', { now: 'Dismissed', tone: 'q', icon: 'x', toast: 'Dismissed' }) },
  { id: 'cf2', t: 'A bank account in chat', s: 'Kusina Express ↔ Ramos family', age: '1 day', ...open(),
    body: () => col(quote('Pay the deposit straight to this account: BDO ••••'), kvs(['From', 'Kusina Express (supplier)'], ['Caught', 'A bank account'])),
    foot: (id) => decide(id, 'Mark reviewed', { now: 'Reviewed', rank: 'main', toast: 'Marked reviewed' }) + decide(id, 'Dismiss', { now: 'Dismissed', tone: 'q', icon: 'x', toast: 'Dismissed' }) },
], note('Tap the ✕ on a row to dismiss it here; Undo brings it back.'));

// 10 · Repost watch (/admin/repost-watch)
queue('repost-watch', 'Repost watch', 'copy', 'Reposted pictures and payment QR codes found in a supplier’s media.', [
  { id: 'rw1', t: 'A portfolio photo seen before', s: 'Bituin Events · seen earlier on Studio Uno', age: '8 h', ...open(),
    body: (id) => col(`<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div>${lab('Newly uploaded')}${ph(120)}</div><div>${lab('Seen earlier on')}${ph(120)}<span class="q">Studio Uno · Oct 2</span></div></div>`,
      K.input({ id: `${P}${id}-note`, label: 'Note', placeholder: 'Optional note…' })),
    foot: (id) => decide(id, 'Confirm theft', { now: 'Confirmed', tone: 'bad', icon: 'shield-alert', rank: 'main', toast: 'Confirmed. The photo is taken down.' }) + decide(id, 'Escalate', { now: 'Escalated', tone: 'warn', icon: 'arrow-up', toast: 'Escalated to a second admin' }) + decide(id, 'Dismiss', { now: 'Dismissed', tone: 'q', icon: 'x', toast: 'Dismissed' }) },
  { id: 'rw2', t: 'A payment QR inside a photo', s: 'Kusina Express · QR-in-media guard', age: '1 day', ...open(),
    body: () => col(ph(140, 'The photo with a QR'), note('Payment QR codes in media are not allowed: hosts pay through their booking.')),
    foot: (id) => decide(id, 'Media removed', { now: 'Removed', icon: 'trash-2', rank: 'main', toast: 'Removed from the shop' }) + decide(id, 'Clear', { now: 'Cleared', tone: 'q', icon: 'check', toast: 'Cleared' }) },
]);

// 11 · Integrity watch (/admin/integrity-watch) — Listings · Inquiries · Reviews.
queue('integrity-watch', 'Integrity watch', 'shield-check', 'Review-fraud and ghost-listing flags awaiting a verdict.', [
  { id: 'iw1', t: 'Inquiries · many from one device', s: 'Aimed at Lira Catering · 14 in an hour', age: '6 h', ...open(),
    body: (id) => col(kvs(['Kind', 'Inquiries'], ['Shop', 'Lira Catering · Pro · Verified'], ['What we saw', '14 inquiries in one hour from one device']),
      K.input({ id: `${P}${id}-note`, label: 'Note', placeholder: 'Optional note…' }), a(btn('Open the shop', { icon: 'store' }), K.open('adm-shop'))),
    foot: (id) => decide(id, 'Confirm attack', { now: 'Actioned', tone: 'bad', icon: 'shield-alert', rank: 'main', toast: 'Confirmed. The inquiries are cleared from the shop.' }) + decide(id, 'Dismiss', { now: 'Dismissed', tone: 'q', icon: 'x', toast: 'Dismissed' }) },
  { id: 'iw2', t: 'Listings · a ghost card', s: 'Bituin Events · no bookings, copied photos', age: '2 days', ...open(),
    body: () => col(kvs(['Kind', 'Listings'], ['Card', 'Full wedding package'], ['What we saw', 'Photos found on two other shops'])),
    foot: (id) => decide(id, 'Hide listing', { now: 'Actioned', tone: 'bad', icon: 'eye-off', rank: 'main', toast: 'Listing hidden' }) + decide(id, 'Dismiss', { now: 'Dismissed', tone: 'q', icon: 'x', toast: 'Dismissed' }) },
]);

// 12 · Review appeals (/admin/reviews)
queue('reviews', 'Review appeals', 'star', 'Review appeals and fake-review flags awaiting a decision.', [
  { id: 'rv1', t: 'Fake-review flag · Studio Uno', s: 'Flags a one-star review as fake', age: '1 day', ...open(),
    body: (id) => col(kvs(['Supplier', 'Studio Uno'], ['Reviewer', 'A host · Nov 29'], ['Event', 'Lim family · Debut']), lab('The review'), quote('Late and the photos came out dark.'),
      K.area({ id: `${P}${id}-note`, label: 'Dismiss note', placeholder: 'Dismiss note (optional — explain why the flag is unfounded)…', rows: 2 })),
    foot: (id) => decide(id, 'Dismiss flag', { now: 'Decided', icon: 'check', rank: 'main', toast: 'Flag dismissed. The review stays.' }) + decide(id, 'Escalate', { now: 'Escalated', tone: 'warn', icon: 'arrow-up', toast: 'It stays here for a second admin' }) },
  { id: 'rv2', t: 'Self-review appeal · Hardin Florals', s: 'Blocked as a self-review', age: '3 days', ...open(),
    body: (id) => col(kvs(['Supplier', 'Hardin Florals'], ['Reviewer', 'Shares the shop’s device']), lab('Their appeal'), quote('That was my sister’s wedding, she wrote it herself.'),
      K.area({ id: `${P}${id}-why`, label: 'Reason', placeholder: 'Reason for override (logged on the review row + admin_audit_log)…', rows: 2 })),
    foot: (id) => decide(id, 'Keep the block', { now: 'Decided', tone: 'q', icon: 'lock', rank: 'main', toast: 'The block stays' }) + decide(id, 'Override-publish', { now: 'Published', icon: 'check', toast: 'Published. Logged on the review.' }) },
]);

// 13 · Editorial (/admin/editorial-review + [editorialId]) — rich case below.
queue('editorial', 'Editorial', 'file-warning', 'Flagged editorials — the couple waits until you look.', [
  { id: 'ed1', t: 'Dela Cruz family · Birthday', s: 'Sat, Nov 28, 2026 · 3 red flags', age: '1 day', ...open('bad', 'Needs review'), rich: 'ed' },
  { id: 'ed2', t: 'Santos &amp; Uy · Wedding', s: 'Sat, Nov 21, 2026 · no flags', age: '2 days', word: 'Clean', tone: 'ok', rich: 'ed-clean' },
]);

// 14 · Account deletions (/admin/account-deletions)
queue('account-deletions', 'Account deletions', 'user-x', 'Self-serve account-deletion requests to review.', [
  { id: 'ad1', t: 'Mark Dizon wants his account deleted', s: 'mark@example.com · no open events', age: '2 days', ...open(),
    body: (id) => col(kvs(['Account', 'Mark Dizon · mark@example.com'], ['Joined', 'Mar 2026'], ['Events', '1 · past'], ['Money held', 'None']),
      lab('Reason given:'), quote('I made a second account by mistake.'), a(btn('Open the account', { icon: 'user' }), K.open('adm-person'))),
    foot: (id) => ask('Approve and delete', `${id}-del`, { rank: 'main' }) + ask('Approve, delete and blacklist', `${id}-ban`, { icon: 'ban' }) },
]);

// 15 · Event removals (/admin/event-deletions)
queue('event-removals', 'Event removals', 'calendar-x', 'A couple has asked us to remove an event money is holding.', [
  { id: 'er1', t: 'Reyes family · Baptism', s: 'Asked to remove · a quote is open', age: '1 day', ...open(),
    body: (id) => col(kvs(['Event', 'Reyes family · Baptism · Sun, Jan 17, 2027'], ['Money holding it', `Lira Catering quote · ${K.peso(42000)}`], ['Asked by', 'The host']),
      lab('Why people left'), quote('We moved the baptism to the province.'),
      K.area({ id: `${P}${id}-why`, label: 'Keep it, and tell them why', placeholder: 'What the host will read', rows: 2 })),
    foot: (id) => decide(id, 'Keep it, and tell them why', { now: 'Kept', tone: 'q', icon: 'send', rank: 'main', toast: 'Kept. The host is told why.' }) + ask('Remove it for good', `${id}-del`) },
]);

// ───────── the three rich cases ─────────
const FM_OUT = ['Refund issued', 'Rescheduled', 'Partial credit', 'Mediation', 'Resolved', 'Dismissed'];
const fmCase = (r, whole) => {
  const id = r.id;
  const head = col(note(`${whole ? 'Typhoon' : 'Supplier cancellation'} · filed ${whole ? 'Dec 4' : 'Dec 2'} · auto-resolves in ${whole ? '5' : '3'} days`),
    a(btn('Take ownership', { icon: 'shield-check' }), K.set(stId(id), 'Under review', 'warn'), say('Assigned to you · Under review')),
    note('Assigns this flag to you and moves it to Under review.'));
  const details = whole
    ? kvs(['Event', 'Lim family · Debut · Sat, Jan 9, 2027'], ['Scope', 'Whole event'], ['Filed by', 'The host · lim@example.com'], ['Handler', 'Unassigned until someone takes ownership'])
    : kvs(['Event', 'Ana &amp; Miguel · Wedding · Sat, Mar 13, 2027'], ['Scope', 'Hardin Florals · Florist'], ['Filed by', 'Ana Reyes · ana@example.com'], ['Handler', 'Unassigned until someone takes ownership']);
  const deposit = whole ? '' : col(lab('Deposit'), note('Recorded · date held, awaiting supplier confirmation (Nov 20)'), ph(110, 'The deposit proof on file'));
  const changes = whole ? '' : col(lab('Change orders (2)'), rows(
    row({ t: `Add a ceiling garland ＋${K.peso(8000)}`, s: 'Raised by couple · Nov 22 · acknowledged Nov 23', e: st('Accepted', 'ok') }),
    row({ t: `Remove the aisle flowers −${K.peso(6000)}`, s: 'Raised by supplier · Nov 25 · Reason: the couple asked to keep it', e: st('Declined', 'q') })));
  const desc = col(lab('Description'), quote(whole ? 'Signal no. 3 is up over Tagaytay on our date. The venue closed the garden.' : 'The florist told us on Dec 1 they can no longer serve on our date.'));
  const evidence = whole ? col(lab('Evidence (0)'), note('No evidence attached.'))
    : col(lab('Evidence (3)'), `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">${['file 1', 'file 2', 'file 3'].map((f) => `<div>${ph(80)}<span class="q">${f}</span></div>`).join('')}</div>`);
  const resolve = col(lab('Resolve'), `<div class="rowf"><span class="lab" style="flex:1">Outcome</span>${K.select({ id: `${P}${id}-out`, options: FM_OUT })}</div>`,
    note('Apply asks once, with the resolution notes.'));
  return sheet(`c-${id}`, r.t, col(head, details, deposit, changes, desc, evidence, resolve),
    a(btn('Apply outcome', { icon: 'check', rank: 'main', cls: 'cta' }), K.open(`${P}${id}-ok`)));
};
const fmConfirm = (r) => sheet(`${r.id}-ok`, 'Apply this outcome?',
  col(note('The outcome you picked is written to the flag. The couple and the supplier are told, and the notes go in the audit trail. This cannot be undone.'),
    K.area({ id: `${P}${r.id}-notes`, label: 'Resolution notes', placeholder: 'Required for a refund or a credit: amount + channel. Otherwise a short note for the couple and the audit trail.', required: true, rows: 3 })),
  a(btn('Apply outcome', { icon: 'check', rank: 'main', cls: 'cta' }), K.submit(), K.set(stId(r.id), 'Resolved', 'ok', 'done'), say('Applied. Both sides are told.', 'close')));

const ED_FLAGS = [
  { k: 'Vulgar', where: 'Paragraph 2', o: '…and then Tito Ben said the rudest thing I ever heard at a table.', n: 'A crude phrase in a quoted line.' },
  { k: 'Vulgar', where: 'Paragraph 4', o: '…the band played until the stupid lights went out.', n: 'A rude word.' },
  { k: 'Grammar', where: 'Paragraph 5', o: '…everyone were dancing by the time the cake came.', n: '“everyone were” → “everyone was”.' },
];
const edCase = (r) => {
  const id = r.id;
  const flag = (f, i) => K.item(`<div class="card pad col-g"><div class="rowf"><b style="flex:1">${f.k} · flag ${i + 1}</b>${st(f.k === 'Vulgar' ? 'Red' : 'Grammar', f.k === 'Vulgar' ? 'bad' : 'q')}</div>
    ${lab(f.where)}${lab('Original')}<p style="margin:0">“${f.o}”</p>${note(`The scan’s note: ${f.n}`)}
    <div class="rowf">${a(btn('Mark OK — no change', { icon: 'check' }), K.remove('Marked OK'))}</div>
    ${K.area({ id: `${P}${id}-rw-${i}`, label: 'Admin rewrite', placeholder: 'Write the corrected version here, then submit…', rows: 2 })}
    <div class="rowf">${a(btn('Save rewrite', { icon: 'pencil' }), K.remove('Rewrite saved'))}</div></div>`);
  const unlockEmpty = `All red flags are resolved.</p><div class="sh-f" style="padding:0">${a(btn('Unlock for couple — all red flags resolved', { icon: 'lock-open', rank: 'main', cls: 'cta' }), K.set(stId(id), 'Unlocked', 'ok', 'done'), say('Unlocked for the couple', 'close'))}</div><p class="q" style="margin:0">`;
  return sheet(`c-${id}`, 'Dela Cruz family', col(
    note('Editorial review · Sat, Nov 28, 2026'),
    `<div class="rowf">${st('Needs review', 'bad')}<span style="flex:1"></span>${a(btn('Re-scan editorial', { icon: 'rotate-cw' }), say('Re-scan started. Flags refresh when it finishes.'))}</div>`,
    note(`<b>${K.count(`${P}${id}-flags`)}</b> red flags must be resolved before unlocking.`),
    `<div data-list="${P}${id}-flags" class="col-g">${ED_FLAGS.map(flag).join('')}<p class="q pempty" data-empty="${P}${id}-flags" hidden>${unlockEmpty}</p></div>`,
  ));
};
const edClean = (r) => sheet(`c-${r.id}`, 'Santos &amp; Uy', col(
  note('Editorial review · Sat, Nov 21, 2026'),
  `<div class="rowf">${st('Clean', 'ok')}<span style="flex:1"></span>${a(btn('Re-scan editorial', { icon: 'rotate-cw' }), say('Re-scan started'))}</div>`,
  `<div class="card pad">${note('No flags — editorial was clean.')}</div>`),
  a(btn('Unlock for couple — all red flags resolved', { icon: 'lock-open', rank: 'main', cls: 'cta' }), K.set(stId(r.id), 'Unlocked', 'ok', 'done'), say('Unlocked for the couple', 'close')));

// ───────── Messages (/admin/help, with /admin/demo-vendors/inquiries folded in) ─────────
const HELP = [
  { id: 'hm1', who: S.hosts[0], line: 'Event Plus · Guests · signed in', q: 'How do I add my sponsors?', age: '2 h', s: 'New', tone: 'warn' },
  { id: 'hm2', who: 'Liwanag Lights &amp; Sound', line: 'Pro · Shop · signed in', q: 'My QR code won’t scan at the door.', age: '5 h', s: 'In progress', tone: 'q' },
  { id: 'hm3', who: 'Ramos family', line: 'Free · Event · no account', q: 'Can I change my event date?', age: '1 day', s: 'New', tone: 'warn' },
];
const helpRow = (m) => K.item(a(row({ t: m.who, s: `“${m.q}” · ${m.age}`, e: `<span class="st ${m.tone}" id="${stId(m.id)}">${m.s}</span>`, chev: true }), K.open(`${P}c-${m.id}`)), { s: 'open' });
const bubble = (who, text, mine = false) =>
  `<div data-item style="display:flex;${mine ? 'justify-content:flex-end' : ''}"><div class="card pad" style="max-width:85%;${mine ? 'background:var(--sec)' : ''}"><div class="lab">${who}</div><p style="margin:0">${text}</p></div></div>`;
const helpCase = (m) => sheet(`c-${m.id}`, m.who, col(
  note(m.line),
  `<div data-list="${P}${m.id}-msgs" class="col-g">${bubble(m.who, m.q)}<p class="q pempty" data-empty="${P}${m.id}-msgs" hidden>No messages yet.</p></div>`,
  K.tpl(`${P}${m.id}-tpl`, bubble('You · Setnayan help', '{{v}}', true)),
  K.input({ id: `${P}${m.id}-in`, label: 'Reply', placeholder: 'Reply…', enter: `${P}${m.id}-send` }),
  `<div class="rowf">${a(btn('Close', { icon: 'check' }), K.set(stId(m.id), 'Closed', 'q', 'done'), say('Closed. The reply stays on it.', 'close'))}</div>`),
  a(btn('Send', { icon: 'send', rank: 'main', cls: 'cta' }), `id="${P}${m.id}-send"`, `data-at="end"`, K.add(`${P}${m.id}-msgs`, `${P}${m.id}-in`, `${P}${m.id}-tpl`), K.set(stId(m.id), 'In progress', 'q'), say('Sent')));

const DEMO = [
  { id: 'di1', from: `${S.hosts[0]}`, ev: `${S.event} · Wedding · ${S.dateShort}`, shop: 'Bituin Bakes', q: 'Do you deliver cakes to Seda Vertis North on Dec 12?', age: '3 h' },
  { id: 'di2', from: 'Ana Reyes', ev: 'Ana &amp; Miguel · Wedding · Mar 13', shop: 'Kislap Photo Booth', q: 'Is the booth free on March 13? About 150 guests.', age: '1 day' },
];
const demoRow = (d) => K.item(a(row({ t: `${d.from} → ${d.shop}`, s: `“${d.q}” · ${d.age}`, e: `<span class="st warn" id="${stId(d.id)}">New</span>`, chev: true }), K.open(`${P}c-${d.id}`)), { s: 'open' });
const demoCase = (d) => sheet(`c-${d.id}`, 'Demo inquiry', col(
  `<div class="rowf">${iconBox('store')}<div style="flex:1;min-width:0"><b>${d.shop}</b>${note('A demo shop · not a real supplier')}</div></div>`,
  kvs(['From', d.from], ['Event', d.ev], ['Asked', `${d.age} ago`]),
  `<div data-list="${P}${d.id}-msgs" class="col-g">${bubble(d.from, d.q)}<p class="q pempty" data-empty="${P}${d.id}-msgs" hidden>No messages yet.</p></div>`,
  K.tpl(`${P}${d.id}-tpl`, bubble(`You · as ${d.shop}`, '{{v}}', true)),
  K.step(`${P}${d.id}`, 1, col(
    `<div class="card pad">${note(`<b>New inquiry.</b> Accept to reply as ${d.shop}.`)}</div>`,
    a(btn('Accept inquiry', { icon: 'check', rank: 'main', cls: 'cta' }), K.next(`${P}${d.id}`, 2), K.set(stId(d.id), 'Accepted', 'ok'), say('Accepted. You can reply now.')),
    K.input({ id: `${P}${d.id}-dec`, label: 'Decline reason', placeholder: 'Decline reason (optional)' }),
    a(btn('Decline', { icon: 'x' }), K.set(stId(d.id), 'Declined', 'q', 'done'), say('Declined. The host is told.', 'close')))),
  K.step(`${P}${d.id}`, 2, col(
    note(`Replying as <b>${d.shop}</b> · demo supplier`),
    K.area({ id: `${P}${d.id}-in`, label: 'Reply', placeholder: `Reply as ${d.shop}…`, rows: 2 }),
    a(btn('Send', { icon: 'send', rank: 'main', cls: 'cta' }), 'data-at="end"', K.add(`${P}${d.id}-msgs`, `${P}${d.id}-in`, `${P}${d.id}-tpl`), say('Sent'))))));

// ───────── confirm sheets (irreversible: asked once) ─────────
const confirms = [
  sheet('dp1-ok', 'Apply this resolution?', col(note('The outcome you picked is written to the dispute. The couple and the supplier are told.'), note('This cannot be undone.')),
    a(btn('Apply', { icon: 'check', rank: 'main', cls: 'cta' }), K.set(stId('dp1'), 'Resolved', 'ok', 'done'), say('Resolved. Both sides are told.', 'close'))),
  sheet('dp2-ok', 'Apply this resolution?', col(note('The outcome you picked is written to the dispute. The couple and the supplier are told.'), note('This cannot be undone.')),
    a(btn('Apply', { icon: 'check', rank: 'main', cls: 'cta' }), K.set(stId('dp2'), 'Resolved', 'ok', 'done'), say('Resolved. Both sides are told.', 'close'))),
  sheet('fr1-ok', 'Send to a second admin?', col(note('Once a second admin approves, Kusina Express is banned for good, its reviews and bookings are voided, and an appeal ticket opens. This cannot be undone after the second press.'),
    K.area({ id: `${P}fr1-why`, label: 'Why (rationale — recorded in the audit trail)', placeholder: 'What the investigation found…', required: true })),
    a(btn('Confirm fraud → wipe + ban', { icon: 'shield-alert', rank: 'main', cls: 'cta dngr' }), K.submit(), K.set(stId('fr1'), 'Waiting for a second admin', 'warn', 'done'), say('Sent to a second admin', 'close'))),
  sheet('ad1-del', 'Approve and delete?', col(note('Mark Dizon’s account and what it holds are erased. He gets one email that it is done.'), note('This cannot be undone.')),
    a(btn('Approve and delete', { icon: 'trash-2', rank: 'main', cls: 'cta dngr' }), K.set(stId('ad1'), 'Deleted', 'bad', 'done'), say('Deleted', 'close'))),
  sheet('ad1-ban', 'Approve, delete and blacklist?', col(note('The account is erased and mark@example.com can never sign up again.'), note('This cannot be undone.')),
    a(btn('Approve, delete and blacklist', { icon: 'ban', rank: 'main', cls: 'cta dngr' }), K.set(stId('ad1'), 'Deleted · blacklisted', 'bad', 'done'), say('Deleted and blacklisted', 'close'))),
  sheet('er1-del', 'Remove it for good?', col(note('The Reyes family baptism, its guests and its open quote are removed. Lira Catering is told the quote is closed.'), note('This cannot be undone.')),
    a(btn('Remove it for good', { icon: 'trash-2', rank: 'main', cls: 'cta dngr' }), K.set(stId('er1'), 'Removed', 'bad', 'done'), say('Removed', 'close'))),
];

// ───────── Work: rows, views, the one dropdown ─────────
const statusEl = (r) => `<span class="st ${r.tone}" id="${stId(r.id)}">${r.word}</span>`;
const qRow = (q, r) => {
  const dismiss = ['user-reports', 'chat-flags'].includes(q.key) ? a(ib('x'), K.remove('Dismissed'), aria('Dismiss')) : '';
  return K.item(a(row({ t: r.t, s: `${r.s} · ${r.age}`, e: `<span class="rowf">${statusEl(r)}${dismiss}</span>`, chev: true }), K.open(`${P}c-${r.id}`)), { s: r.word === 'Clean' || r.word === 'Watch' ? 'watch' : 'open' });
};
const allRow = (q, r) => K.item(a(row({ t: r.t, s: `${q.label} · ${r.age}`, lead: iconBox(q.icon), chev: true }), K.open(`${P}c-${r.id}`)), { s: r.word === 'Watch' ? 'watch' : 'open' });
// Oldest first: the ages are written in hours and days.
const hours = (age) => parseFloat(age) * (/day/.test(age) ? 24 : 1);
const ALL = Q.flatMap((q) => q.items.map((r) => ({ q, r }))).concat(
  HELP.map((m) => ({ q: { label: 'Help message', icon: 'life-buoy' }, r: { id: m.id, t: m.who, age: m.age } })),
  DEMO.map((d) => ({ q: { label: 'Demo-shop inquiry', icon: 'store' }, r: { id: d.id, t: `${d.from} → ${d.shop}`, age: d.age } })),
).sort((x, y) => hours(y.r.age) - hours(x.r.age));

const KINDS = ['All', ...Q.map((q) => q.label), 'Messages'];
const qView = (q) => K.view(`${P}kind`, q.label, col(
  `<div class="rowf"><div class="h2" style="flex:1;min-width:0">${q.label}</div><span class="q">${K.count(`${P}q-${q.key}`, 'open')} open</span></div>`,
  note(q.line),
  K.list(`${P}q-${q.key}`, q.items.map((r) => qRow(q, r)), { emptyWord: 'Nothing waiting. New ones appear here, oldest first.' }),
  q.extra || ''));
const messagesView = K.view(`${P}kind`, 'Messages', col(
  `<div class="rowf"><div class="h2" style="flex:1;min-width:0">Messages</div></div>`,
  note('One inbox: help messages and demo-shop inquiries.'),
  K.pills(`${P}from`, ['Help messages', 'Demo-shop inquiries']),
  K.view(`${P}from`, 'Help messages', col(`<span class="q">${K.count(`${P}help`, 'open')} open</span>`, K.list(`${P}help`, HELP.map(helpRow), { emptyWord: 'No help messages.' })), true),
  K.view(`${P}from`, 'Demo-shop inquiries', col(note('Hosts who wrote to a demo shop. Accept to reply as that shop.'), K.list(`${P}demo`, DEMO.map(demoRow), { emptyWord: 'No demo inquiries yet.' })))));
const allView = K.view(`${P}kind`, 'All', col(
  note('Every request people sent, one list, oldest first. Each item opens its own card.'),
  K.list(`${P}all`, ALL.map(({ q, r }) => allRow(q, r)), { emptyWord: 'Nothing needs you.' })), true);

const caseOf = (q, r) => {
  if (r.rich === 'fm') return [fmCase(r, false), fmConfirm(r)];
  if (r.rich === 'fm-whole') return [fmCase(r, true), fmConfirm(r)];
  if (r.rich === 'ed') return [edCase(r)];
  if (r.rich === 'ed-clean') return [edClean(r)];
  const foot = r.foot ? r.foot(r.id) : '';
  return [sheet(`c-${r.id}`, r.t, col(note(`${q.label} · waiting ${r.age}`), r.body(r.id)), foot || undefined)];
};

// ═════════ Focus ═════════
// The money & papers piles: each list is the answer the ask box gives, and each strip count reads its list.
const PILES = {
  pay: [
    { t: `${S.event} paid for Live Watch`, s: 'GCash slip · waiting 31 h' },
    { t: 'Lim family paid for Event Plus', s: 'BDO slip · doesn’t match: amount · 4 h' },
  ],
  ref: [{ t: 'Refund to the Ramos family', s: 'Event cancelled · 1 day' }],
  pyo: [{ t: 'Send Kusina ni Aling its booking money', s: 'Booking payout · due Dec 8' }],
  pap: [{ t: 'Lira Catering · new business permit', s: 'Permit needs your eye · 1 day' }],
};
const pileDoor = (k) => (k === 'pap' ? K.open('adm-shop') : K.open('adm-payment'));
const pileList = (k) => K.list(`${P}${k}`, PILES[k].map((x) => K.item(a(row({ t: x.t, s: x.s, chev: true }), pileDoor(k)))), { emptyWord: 'Nothing waiting.' });
const closeAnswer = `<span data-pills="${P}ask">${a(ib('x'), 'data-pill="none"', aria('Close the answer'))}</span>`;
const answer = (key, q, line, body, goWord, goTo) => K.view(`${P}ask`, key, `<div class="card pad col-g">
  <div class="rowf" style="align-items:flex-start"><div style="flex:1;min-width:0">${lab('You asked')}<div class="h2">“${q}”</div>${note(`${line} · answered here`)}</div>${closeAnswer}</div>
  ${body}${a(btn(goWord, { icon: 'arrow-right', rank: 'link' }), goTo)}</div>`);
const answers = [
  answer('pay', 'payments to confirm', `${K.count(`${P}pay`)} payments, oldest first`, pileList('pay'), 'Open Money › To approve', K.go('adm:Money')),
  answer('pap', 'papers to verify', `${K.count(`${P}pap`)} shop`, pileList('pap'), 'Open People › Papers', K.go('adm:People')),
  answer('rp', 'refunds and payouts', `${K.count(`${P}ref`)} refund · ${K.count(`${P}pyo`)} payout`, `${lab('Refunds')}${pileList('ref')}${lab('Payouts')}${pileList('pyo')}`, 'Open Money › To approve', K.go('adm:Money')),
].join('');
const ASKS = [
  ['“payments to confirm”', 'Answers here: who paid, oldest first', 'pay'],
  ['“papers to verify”', 'Answers here: the shops waiting for an eye', 'pap'],
  ['“refunds and payouts”', 'Answers here: money going out', 'rp'],
];
const askList = `<div data-pills="${P}ask">${K.list(`${P}asks`, [
  ...ASKS.map(([t, s, key]) => a(K.item(a(row({ t, s, lead: iconBox('search'), chev: true }), `data-pill="${key}"`)), 'hidden')),
  a(K.item(a(row({ t: '“everything waiting in Work”', s: 'Goes to Work › All', lead: iconBox('inbox'), chev: true }), K.go('adm:Work'))), 'hidden'),
], { emptyWord: 'Type a question: try “payments”, “papers” or “refunds”.' })}</div>`;

const tile = (k, word) => a(`<div class="card pad" style="display:flex;flex-direction:column;gap:2px;min-height:76px"><b class="h2">${K.count(`${P}${k}`)}</b><span class="q">${word}</span></div>`, pileDoor(k), 'role="button"', aria(`${word}: open the oldest`));
const needRow = (t, s, icon, door, key) => K.item(a(row({ t, s, lead: iconBox(icon), chev: true }), door), { s: key });
const NEED = `<div data-list="${P}need" class="col-g">
  ${answers}
  <div>${lab('Sunday, 6 December')}<div class="h2">${K.count(`${P}need`)} things need you</div></div>
  ${lab('Money &amp; papers · approve first')}
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${tile('pay', 'Payments to confirm')}${tile('ref', 'Refunds')}${tile('pyo', 'Payouts')}${tile('pap', 'Papers to check')}</div>
  ${lab(`Reply · ${K.count(`${P}need`, 'reply')}`)}
  <div class="card rows">
    ${needRow('Liwanag Lights &amp; Sound wants its name fixed', 'Profile corrections · 2 days', 'reply', K.open(`${P}c-co1`), 'reply')}
    ${needRow('Ramos family vs Kusina ni Aling', 'Disputes · 3 days', 'reply', K.open(`${P}c-dp1`), 'reply')}
    ${needRow('Mark Dizon wants his account deleted', 'Account deletions · 2 days', 'reply', K.open(`${P}c-ad1`), 'reply')}
  </div>
  ${lab(`Fix · ${K.count(`${P}need`, 'fix')}`)}
  <div class="card rows">${needRow('2 emails did not arrive this week', 'Email delivery · in Setup', 'circle-alert', K.open('adm-photo'), 'fix')}</div>
  ${lab(`Refresh · ${K.count(`${P}need`, 'refresh')}`)}
  <div class="card rows">${needRow('The AI price list doesn’t match the catalogue', 'Nightly check · 2 products · Money › Prices', 'refresh-cw', K.go('adm:Money'), 'refresh')}</div>
</div>`;

const focus = {
  name: 'Focus',
  noNav: true,
  first: true,
  pin: `<div class="rowf" style="gap:8px">${K.search(`${P}asks`, 'Ask or go anywhere')}${a(ib('circle-help'), K.open('adm-photo'), aria('What can I ask? (Setup › Help)'))}</div>`,
  body: `${askList}${NEED}${a(btn('Open everything in Work', { icon: 'inbox', rank: 'link' }), K.go('adm:Work'))}`,
};

const work = {
  name: 'Work',
  title: 'Work',
  pin: `<div class="rowf" style="gap:8px"><span class="lab">Kind</span>${K.select({ id: `${P}kind`, options: KINDS, views: `${P}kind` })}<span style="flex:1"></span><span class="q">${K.count(`${P}all`, 'open')} waiting</span></div>`,
  body: `${allView}${Q.map(qView).join('')}${messagesView}`,
};

export const tabs = [focus, work];
export const panels = [
  ...Q.flatMap((q) => q.items.flatMap((r) => caseOf(q, r))),
  ...HELP.map(helpCase),
  ...DEMO.map(demoCase),
  ...confirms,
];
