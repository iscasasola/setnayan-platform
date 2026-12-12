// Board 4 · The sample event (owner: "stay but update it"). /sample is built from code fixtures and is switched off;
// /tour is live on an older look and a second, different Maria & Jose. This board draws /sample inside the real
// templates: the landing, the host's five tabs under one ribbon, and a guest's Event Hub.
import { strip, section, btn, ib, st, row, rows, sk, skRow, slot, peso, count, ic, empty, readFailed, hubShell } from './ht.mjs';
import { board8, shell, phoneStates, wideStates, pair, one, nowFig, nowView, routes, li, code } from './lib8.mjs';

const CSS = `
.rib{flex:none;display:flex;align-items:center;gap:8px;min-height:40px;padding:6px 12px 6px 16px;background:var(--ink);color:var(--page);font-size:12.5px;line-height:1.3}
.rib b{font-weight:700}.rib .sp{flex:1}
.rib .btn{height:28px;font-size:12px;padding:0 10px;background:var(--page);color:var(--ink);flex:none}
.lp{flex:1;min-height:0;display:flex;flex-direction:column;gap:16px;padding:32px 20px 20px;overflow:hidden}
.lp .eb{font:11px var(--f-mono);letter-spacing:.12em;text-transform:uppercase;color:var(--ink3)}
.lp h1{font-size:30px;font-weight:700;letter-spacing:-.02em;line-height:1.08}
.lp p{font-size:15px;color:var(--ink2);line-height:1.4}
.tdy{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.tdy div{border-radius:var(--r-md);background:var(--card);border:1px solid var(--line);padding:12px;min-width:0}
.tdy b{display:block;font-size:22px;font-weight:700;letter-spacing:-.01em}.tdy span{font-size:12px;color:var(--ink3)}
.cat{font-size:12px;color:var(--ink3);font-weight:600;padding:4px 2px 0}
.pass{border-radius:var(--r-lg);border:1px solid var(--line);background:var(--card);padding:16px;display:flex;gap:12px;align-items:center}
.pass .qrb{width:72px;height:72px;border-radius:var(--r-sm);background:repeating-conic-gradient(var(--ink) 0 25%,transparent 0 50%) 0 0/12px 12px;flex:none;opacity:.8}
.pass .t b{display:block;font-family:var(--f-hub);font-size:20px}.pass .t span{font-size:13px;color:var(--ink3)}
@container (min-width:1000px){.lp{max-width:720px;margin:0 auto;width:100%;padding-top:64px}.rib{padding:6px 32px}}
`;

const ribbon = (who = 'the hosts') => `<div class="rib"><span><b>Sample event</b> · Maria and Jose, seen as ${who}. Nothing you do here is saved.</span><span class="sp"></span>${btn('Start your own event', { rank: 'neutral' })}</div>`;
const under = (html, who) => html.replace('<div class="col">', `<div class="col">${ribbon(who)}`);
const host = (on, title, body, o = {}) => under(shell({ fam: 'ev', on, title, body: `<div class="scroll">${body}</div>`, thumb: o.thumb || '' }).replaceAll('Carmina &amp; Paolo', 'Maria &amp; Jose').replaceAll('>CP<', '>MJ<'), 'the hosts');
const guestHub = (o) => under(hubShell(o).replaceAll('Ana and Miguel', 'Maria and Jose').replaceAll('A&amp;M', 'M&amp;J').replace('March 13, 2027', '<span class="slot">date · about 3 months ahead</span>'), o.who || 'the bride’s cousin');

function sampleEvent() {
  // ───── landing ─────
  const persona = (t, s, o = {}) => row({ lead: ic(o.icon || 'user'), t, s, chev: true });
  const landing = (o = {}) => `<div class="col"><div class="lp"><span class="eb">Sample event</span><h1>${o.ghost ? sk(220, 30) : 'Maria and Jose'}</h1><p>${o.ghost ? sk('90%', 14) : `A wedding in preparation. Look around as the hosts or as one of ${'<span class="slot">n</span>'} guests — nothing you do here is saved.`}</p><span class="lab">Look around as</span>${o.ghost ? rows(skRow(150, 220, 0), skRow(130, 200, 0), skRow(140, 210, 0)) : rows(persona('Maria and Jose', 'The couple planning it. Guests, suppliers, budget and the day.', { icon: 'heart' }), persona('The bride’s cousin', 'A guest with a plus-one. Her pass, her seat and the day’s schedule.'), persona('The bride’s sister', 'The maid of honor. Her role, her table and when she walks.'))}<span class="sp"></span>${btn('Start your own event', { rank: 'main', cls: 'cta', after: 'arrow-right' })}</div></div>`;
  const off = `<div class="col"><div class="lp" style="justify-content:center;align-items:center;text-align:center">${empty({ fact: 'Page not found', line: slot('the app’s 404 page', 'notFound()'), icon: 'circle-alert' })}</div></div>`;

  // ───── host view: the real five tabs ─────
  const today = host('Today', 'Today', `<div class="card pad"><span class="lab">Wedding · ${slot('date · about 3 months ahead', 'lib/sample-event/date.ts')}</span><div class="hero-n">${'<span class="slot">n</span>'} days to go</div></div><div class="tdy"><div><b>${count('n', 'countsTowardEvent')}</b><span>coming</span></div><div><b>${count('n', 'BOOKED_EVENT_VENDOR_STATUSES')}</b><span>booked</span></div><div><b>${count('n', 'tables')}</b><span>tables</span></div></div>${rows(row({ lead: ic('users'), t: 'Guests', s: `${'<span class="slot">n</span>'} invited · ${'<span class="slot">n</span>'} have not answered`, chev: true }), row({ lead: ic('store'), t: 'Suppliers', s: 'Agreed · Paid · Still owed', e: peso('still owed', 0), chev: true }), row({ lead: ic('images'), t: 'Memories', s: 'Opens on the wedding day', chev: true }), row({ lead: ic('layout-grid'), t: 'Event Hub', s: 'What each guest sees', chev: true }))}`);
  const SUPCATS = ['Photo &amp; video', 'Catering', 'Hair &amp; makeup', 'Music &amp; hosting'];
  const supRow = (cat, tone, word) => `<span class="cat">${cat}</span>${rows(row({ lead: '<span class="av">S</span>', t: slot('sample shop', 'vendor_profiles.is_demo'), s: 'Sample supplier', e: st(word, tone), chev: true }))}`;
  const money = (o = {}) => `<div class="tdy"><div><b>${o.ghost ? sk(60, 20) : o.unread ? '—' : peso('agreed', 0)}</b><span>Agreed</span></div><div><b>${o.ghost ? sk(60, 20) : o.unread ? '—' : peso('paid', 0)}</b><span>Paid</span></div><div><b>${o.ghost ? sk(60, 20) : o.unread ? '—' : peso('owed', 0)}</b><span>Still owed</span></div></div>`;
  const supFull = host('Suppliers', 'Suppliers', `${money()}${supRow(SUPCATS[0], 'ok', 'Booked')}${supRow(SUPCATS[1], 'ok', 'Booked')}${supRow(SUPCATS[2], 'q', 'Considering')}${supRow(SUPCATS[3], 'q', 'Considering')}`);
  const supEmpty = host('Suppliers', 'Suppliers', `<div class="card">${empty({ fact: 'No sample suppliers yet', line: 'This part of the sample is being set up. Everything else is ready to look around.', icon: 'store' })}</div>`);
  const supFailed = host('Suppliers', 'Suppliers', `${money({ unread: true })}<div class="card rfrow">${ic('circle-alert')}<div class="t"><b>Couldn’t read the sample suppliers.</b><span>This does not mean there are none. Reload in a moment.</span></div></div>`);
  const supLoading = host('Suppliers', 'Suppliers', `${money({ ghost: true })}${SUPCATS.slice(0, 3).map((c) => `<span class="cat">${c}</span>${rows(skRow(150, 100, 60))}`).join('')}`);
  const guests = host('Guests', 'Guests', `<div class="rowf">${'<span class="seg"><span class="on">List</span><span>Seats</span></span>'}<span class="sp"></span>${ib('search')}</div>${rows(row({ t: 'Liza Santos', s: 'Bride’s side · Table 2', e: st('Coming', 'ok') }), row({ t: 'Ramon Cruz', s: 'Groom’s side · Table 4', e: st('Coming', 'ok') }), row({ t: 'Tita Baby Reyes', s: 'Bride’s side · VIP Table', e: st('No answer yet', 'q') }), row({ t: 'Jun Dela Cruz', s: 'Groom’s side · Table 5', e: st('Not coming', 'bad') }))}<span class="q">${count('n', 'computeGuestStats')} guests · ${count('n', 'tables')} tables</span>`);
  const resetNote = host('Guests', 'Guests', `<div class="card rfrow">${ic('rotate-ccw')}<div class="t"><b>You changed the sample.</b><span>It goes back to how it was when you close this tab.</span></div></div>${rows(row({ t: 'Liza Santos', s: 'Bride’s side · Table 2', e: st('Coming', 'ok') }), row({ t: 'Tita Baby Reyes', s: 'Bride’s side · VIP Table', e: st('Coming', 'ok') }))}`);

  // ───── a guest's Event Hub ─────
  const hub = guestHub({ cover: true, on: 'Home', body: `<div class="pass"><span class="qrb"></span><div class="t"><b>Liza Santos +1</b><span>Bride’s side · Table 2 · Seat ${'<span class="slot">n</span>'}</span></div></div>${rows(row({ lead: ic('clock'), t: 'Arrive by', s: slot('time', 'fixtures'), chev: true }), row({ lead: ic('armchair'), t: 'Your seat', s: 'Table 2, with three others', chev: true }), row({ lead: ic('calendar'), t: 'The day’s schedule', s: 'Ceremony, then reception', chev: true }))}` });
  const hubDay = guestHub({ title: 'The Day', on: 'Home', body: rows(row({ lead: ic('scan-line'), t: 'Check-in', s: 'Your ticket is scanned once at the door.', e: '<span class="badge">Opens on the wedding day</span>' }), row({ lead: ic('video'), t: 'Live Watch', s: 'Follow the ceremony live if you cannot be there.', e: '<span class="badge">Opens on the wedding day</span>' }), row({ lead: ic('camera'), t: 'Papic camera', s: 'Your photos go straight into the couple’s album.', e: '<span class="badge">Opens on the wedding day</span>' })) });
  const hubSister = guestHub({ cover: true, on: 'Me', who: 'the bride’s sister', body: `<div class="pass"><span class="qrb"></span><div class="t"><b>Ana Santos</b><span>Maid of honor · VIP Table</span></div></div>${rows(row({ lead: ic('user'), t: 'Your role', s: 'Maid of honor', chev: true }), row({ lead: ic('clock'), t: 'When you walk', s: slot('order', 'fixtures'), chev: true }))}` });

  const note = {
    full: 'The real Suppliers tab under the sample ribbon. The shops are sample shops made for Maria and Jose only.',
    empty: 'Until sample shops exist: one plain line. Today the tour shows “ranked 0 suppliers” as if it were a result.',
    failed: 'Sample shops are the one part read from the database, so they can fail. The money shows “—”, never zero.',
    loading: 'Ghost of the same tab.',
  };
  return board8({
    file: 'layout-sample-event.html', n: 4, title: 'The sample event', css: CSS,
    carries: 'Maria and Jose: the landing, the hosts’ five tabs, and a guest’s Event Hub, with nothing saved',
    planLine: 'The sample event',
    planNote: 'Plan questions 14 and 15. Your word: “stay but update it”.',
    lede: 'There are two Maria and Jose samples today and they disagree: the live tour (35 guests, a fixed date four days away, an older look) and the newer /sample (50 guests, a date that is always three months ahead, switched off). This board draws one sample inside the real templates, so a visitor sees the product itself: the hosts’ five tabs under one ribbon, and a guest’s Event Hub.',
    r0: {
      exists: `${code('/sample')} (landing, two guest views, built from fixtures in ${code('lib/sample-event/')}; switch ${code('sample_event_enabled')} is off, so it is a 404) and ${code('/tour')} with five stops (live; reads a database event; hand-typed colours). Your rulings of 2 Nov: 50 guests, always three months away, see the hosts’ dashboard and any guest’s hub without signing in, changes reset when the browser closes, sample shops for Maria and Jose only.`,
      missing: 'The hosts’ view (the third persona is listed in code and not built). Sample shops (none exist, so a stop shows “ranked 0”). One sample instead of two. A drawing.',
      delta: 'The hosts’ view is the real five tabs fed by the sample, not new screens. The guest views move from a flat stack to the real Event Hub. The tour forwards in once this is on.',
    },
    proposed:
      section('The hosts’ view · Suppliers · four states at 375', `The real tab, read-only at first (question 2). It is the one part of the sample read from the database, so it is where empty and failed can happen.`, phoneStates('ev', { full: supFull, empty: supEmpty, failed: supFailed, loading: supLoading }, note)) +
      section('The hosts’ view · Suppliers · four states at 1440', '', wideStates('ev', { full: supFull, empty: supEmpty, failed: supFailed, loading: supLoading })) +
      section('The landing · /sample', 'As shipped, with the third way in added: the hosts. One filled button.',
        strip(
          ...pair('ev', 'Landing', landing(), 'Shipped words. “Maria and Jose” is the row that is new.'),
          one('ev', 'Landing · loading', landing({ ghost: true }), 'The page is built from fixtures, so it has no empty or failed state.'),
          one('ev', 'Switched off', off, 'As today: the app’s own “Page not found”. No trace that a sample exists.'),
          ...pair('ev', 'Landing · 1440', landing(), 'One 720 px column.', { size: 'd1440' }),
        )) +
      section('The hosts’ view · the other tabs', 'The shipped tabs are not redrawn here; these frames only show the ribbon and where each tour stop lands.',
        strip(
          ...pair('ev', 'Today', today, 'The first screen as the hosts. The date is always about three months ahead.'),
          one('ev', 'Guests', guests, 'The seating stop lands on Guests › Seats.'),
          one('ev', 'After a change (later)', resetNote, 'Question 2, second step: a visitor may edit; it resets when the tab closes.'),
          ...pair('ev', 'Today · 1440', today, 'The same rail as a real event.', { size: 'd1440' }),
        )) +
      section('A guest’s Event Hub', `${code('/sample/hub/[guestKey]')}. The real hub, in the couple’s look, under the same ribbon.`,
        strip(
          one('hub', 'The bride’s cousin', hub, 'Her pass, her seat, the schedule. The hub wears the couple’s look, so it has no dark frame.'),
          one('hub', 'The Day', hubDay, 'Shipped rows and words. Nothing opens before the wedding day, and the sample never reaches it.'),
          one('hub', 'The bride’s sister', hubSister, 'A guest with a role.'),
          one('hub', 'The bride’s cousin · 1440', hub, '', { size: 'd1440' }),
        )),
    now: nowView(
      [nowFig('p-sample__light', '/sample today (switched off: 404)'), nowFig('p-tour__light', '/tour today'), nowFig('p-tour-seating__light', 'Tour · seating today'), nowFig('p-tour-gallery__light', 'Tour · Memories today')],
      [
        'Two samples. The tour reads a database event: 35 guests, 10 tables, 12 December 2026. /sample is fixtures: 50 guests, 6 tables, a date always about three months ahead.',
        'The tour’s wedding date passes in four days. Its invitation and sample chat will then describe a past wedding.',
        '/sample is switched off in production, so it is a 404 and has no door.',
        'The suppliers stop shows “Setnayan AI ranked 0 suppliers by fit” and “0 found” six times. No sample shops exist.',
        'The tour has five stops that do not match the real tabs: no Today, no Hub; seating and budget are their own stops.',
        'The tour’s budget says “Committed · Paid so far · Left to pay”. The product says “Agreed · Paid · Still owed”.',
        'The tour uses its own colours, frames and ribbon. The /sample guest view is a flat stack, not the real hub.',
        'The Explore page’s door says “Walk through a real wedding”. It is a sample.',
      ]),
    notes: `<h3>Routes this layout carries</h3>${routes([
      ['Public', '/sample', 'sample/page.tsx', 'Guest', 'Landing. Gains the hosts’ row.'],
      ['Public', '/sample/hub/[guestKey]', 'sample/hub/[guestKey]/page.tsx', 'Guest', 'Moves from a flat stack to the real hub body.'],
      ['Public', '/sample/pass/[guestKey]', 'sample/pass/[guestKey]/route.ts', 'Guest', 'Unchanged.'],
      ['Public', 'the hosts’ view (new address under /sample)', 'to be built', 'Host 3', 'The real five tabs fed by the sample. The build names the address.'],
      ['Public', '/tour', 'tour/page.tsx', 'Waits', 'Forwards to /sample once it is on (plan question 14).'],
      ['Public', '/maria-and-jose', '[slug] (sample event)', 'Waits', 'Forwards to a guest’s hub.'],
      ['Public', '/tour/vendors', 'tour/vendors/page.tsx', 'Waits', 'Forwards to the hosts’ Suppliers.'],
      ['Public', '/tour/seating', 'tour/seating/page.tsx', 'Waits', 'Forwards to the hosts’ Guests › Seats.'],
      ['Public', '/tour/budget', 'tour/budget/page.tsx', 'Waits', 'Forwards to the hosts’ Suppliers (the money on top).'],
      ['Public', '/tour/gallery', 'tour/gallery/page.tsx', 'Waits', 'Forwards to the hosts’ Memories.'],
      ['Public', '/papic/try · /pa3d/try', '(shell)/papic/try · (shell)/pa3d/try', 'Waits', 'Fold in last (plan question 15).'],
    ])}
      <h3>What must be true before the tour forwards</h3>${li([
        'One Maria and Jose (question 1), with 50 guests and the rolling date.',
        'Sample shops exist, or the Suppliers tab shows its one empty line (question 3).',
        'The hosts’ view is built, at least to look at (question 2).',
        'The switch is on.',
        'Every address above lands on a real screen. None is deleted.',
      ])}
      <h3>Rules this board follows</h3>${li([
        'Law 1: the sample wears the real templates. No sample-only screens.',
        'Honest states: a part with no data says so; it never shows a zero as a result.',
        'One reader per number: the sample’s money goes through the same reader as a real event’s, and uses its words.',
        'No promise it cannot keep: the door says “sample”, never “real”.',
        'Your ruling of 5 Nov: no new buttons on marketing pages. This board adds no door.',
      ])}
      <h3>What it removes</h3>${li([
        'A second Maria and Jose with different numbers.',
        'A wedding date that is about to be in the past.',
        '“Ranked 0 suppliers” shown as a result.',
        'Five tour pages with their own colours, frames and ribbon (after they forward).',
        'Budget words that differ from the product’s.',
      ])}
      <h3>Found while reading the code (for the build, not for the owner)</h3>${li([
        `${code('/pa3d/try')} and the invitation read the database sample, not the fixtures. Point them at the one sample.`,
        'Not verified in a browser: which second tour stop shows nothing (most likely Memories, which waits for a tap).',
        'No open PR touches the sample or the tour.',
      ])}`,
    fq: [
      { q: 'Which Maria and Jose is the one sample?', ships: 'Two: the tour’s database event (35 guests, fixed date) and /sample’s fixtures (50 guests, rolling date).', rec: 'The /sample fixtures.', why: 'They already follow your rulings of 2 Nov: 50 guests, always three months away. The 3D room and the invitation then read the same sample.' },
      { q: 'The hosts’ view: look only first, then edit-and-reset later?', ships: 'Not built. You ruled visitors can view and edit, and it resets when the browser closes.', rec: 'Yes: look only first, edit-and-reset as its own later build.', why: 'Look-only lets the tour forward sooner. Edit-and-reset needs a sandbox for every save and is a much larger build.' },
      { q: 'Sample shops for Maria and Jose do not exist. Build them, and show one plain line until then?', ships: 'None in production. The tour shows “ranked 0 suppliers” and “0 found”.', rec: 'Yes to both.', why: 'You ruled sample shops for this event only. Until they exist, a zero shown as a result breaks the honest-state rule.' },
      { q: 'The live tour’s date is 12 December 2026. Fix it now, before the rest?', ships: 'A fixed date, four days away.', rec: 'Yes. Read the rolling date now, as a small fix on its own.', why: 'From next week the tour describes a wedding that has already happened.' },
      { q: 'Explore’s door says “Walk through a real wedding”. Change the word?', ships: '“Walk through a real wedding →”, leading to a sample.', rec: 'Yes: “Walk through a sample wedding”.', why: 'It states something untrue.' },
      { q: 'Where does a visitor find the sample once it is on?', ships: 'The tour is reached only from Explore. /sample has no door. You ruled “just do not add buttons” on 5 Nov.', rec: 'Keep today’s one door on Explore and point it at /sample. Decide any front-page door with the public batch.', why: 'It adds no button now, and the public layouts wait anyway.' },
    ],
    looks: [
      ['The ribbon', 'One ink bar above every sample screen: what this is, whose eyes, nothing saved, and “Start your own event”.'],
      ['The hosts’ view', 'The real five tabs with the real rail and bottom bar.'],
      ['Guest views', 'The real Event Hub body in the couple’s look, in place of the flat stack.'],
      ['Empty Suppliers', 'One plain line, in place of six “0 found” rows.'],
      ['Budget words', 'Agreed · Paid · Still owed, as the product says.'],
      ['Switched off', 'The app’s own 404, as today.'],
    ],
  });
}
export const SAMPLE = [sampleEvent];
