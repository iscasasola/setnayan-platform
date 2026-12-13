// Board 3 · The one start flow. Hosts: /start, /dashboard/create-event, /onboarding/[type], /onboarding/wedding and
// /onboarding/simple become one creator on the shipped step frame (on top of PR #8863's run). Suppliers: /open-shop.
// The shipped steps are not restyled: this board draws what one flow asks, in what order, and its four states.
import { strip, section, btn, ib, sel, sk, slot, ic, rise } from './ht.mjs';
import { board8, phoneStates, wideStates, pair, one, nowFig, nowView, routes, li, code } from './lib8.mjs';

const CSS = `
.ss-panes{flex:1;min-height:0;display:flex;margin:0 -16px}
.ss-side{flex:0 0 50%;min-width:0;padding:20px 24px;border-left:1px solid var(--line);display:flex;flex-direction:column;gap:8px;order:2}
.ss-col{flex:1;min-width:0;display:flex;flex-direction:column;padding:0 16px}
.ss-col>.prog{flex:none;margin-top:12px}
.ss-step{padding:12px 4px 0;overflow:hidden}
.ss-step p{font-size:15px;color:var(--ink2)}
.ss-cta{padding:8px 4px 12px;align-items:stretch}
.ss-cta .two{display:flex;gap:8px}.ss-cta .two .btn:last-child{flex:1}
.ss-err{display:flex;gap:8px;align-items:flex-start;font-size:14px;color:var(--danger);font-weight:600;line-height:1.35}
.fl{display:flex;flex-direction:column;gap:6px}.fl>b{font-size:13px;font-weight:600;color:var(--ink2)}
.fl small{font-size:12px;color:var(--ink3)}
.tg{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.tg .ty{aspect-ratio:4/3;border-radius:var(--r-md);position:relative;overflow:hidden;background:linear-gradient(160deg,color-mix(in srgb,var(--acc) 26%,var(--wash)),var(--wash))}
.tg .ty b{position:absolute;left:10px;bottom:8px;font-size:15px;font-weight:700}
.tg .ty.gh{background:var(--wash)}
.cal{border-radius:var(--r-md);border:1px solid var(--line);background:var(--card);padding:12px;display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.cal i{aspect-ratio:1;border-radius:999px;background:var(--tile);display:block}
.cal i.on{background:var(--acc)}
.oa{display:flex;flex-direction:column;gap:8px}
.kvs{display:flex;justify-content:space-between;gap:12px;font-size:14px;padding:8px 0;border-top:1px solid var(--line)}
.kvs:first-of-type{border-top:0}.kvs span{color:var(--ink3)}
.bnr{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:var(--r-md);background:var(--card);border:1px solid var(--line)}
.bnr .t{flex:1;min-width:0}.bnr .t b{display:block;font-weight:700}.bnr .t span{font-size:13px;color:var(--ink3)}
@container (min-width:600px){.ss-col{padding:0 24px}.ss-step,.ss-cta{max-width:520px;width:100%}.ss-col.mid{align-items:center}.tg{grid-template-columns:repeat(4,1fr)}}
@container (min-width:1000px){.ss-side{flex:0 0 400px;padding:24px 32px}.ss-col{padding:0 40px}.ss-cta .btn.cta{width:auto;min-width:260px;align-self:flex-start}.ss-col.mid .ss-cta .btn.cta{align-self:stretch}}
`;

const step = ({ head = 'SETNAYAN', c = '', pct = 0, back = true, q = '', sub = '', a = '', main = '', under = '', side = '', err = '', mid = true }) =>
  rise({ title: head, back, body: `<div class="ss-panes">${side ? `<aside class="ss-side only-wide">${side}</aside>` : ''}<div class="ss-col${mid && !side ? ' mid' : ''}"><div class="prog"><i style="width:${pct}%"></i></div><div class="step ss-step">${c ? `<div class="of num">${c}</div>` : ''}${q ? `<h2>${q}</h2>` : ''}${sub ? `<p>${sub}</p>` : ''}${a}</div><div class="cta-bar ss-cta">${err ? `<div class="ss-err">${ic('circle-alert', 16)}<span>${err}</span></div>` : ''}${main}${under}</div></div></div>` });
const inp = (v, o = {}) => `<div class="inp${o.focus ? ' focus' : ''}${o.bad ? ' bad' : ''}">${o.ph ? `<span style="color:var(--ink3)">${v}</span>` : v}${o.focus ? '<span class="caret"></span>' : ''}</div>`;
const fl = (label, control, small = '') => `<div class="fl"><b>${label}</b>${control}${small ? `<small>${small}</small>` : ''}</div>`;
const cont = (word = 'Continue', o = {}) => btn(word, { rank: 'main', cls: `cta${o.off ? ' off' : ''}`, after: o.after === undefined ? 'arrow-right' : o.after, icon: o.icon });
const opt = (w, on = false, s = '') => `<div class="opt${on ? ' on' : ''}"><span>${w}${s ? `<small style="display:block;font-weight:400;font-size:12px;color:var(--ink3)">${s}</small>` : ''}</span><span class="sp"></span>${on ? ic('check', 18) : ''}</div>`;
const cal = (on = 17) => `<div class="cal">${Array.from({ length: 28 }, (_, i) => `<i${i === on ? ' class="on"' : ''}></i>`).join('')}</div>`;

function startFlow() {
  // ───── host: the one creator ─────
  const TYPES = ['Wedding', 'Debut', 'Birthday', 'Christening', 'Anniversary', 'Get-together', 'Reunion', 'Graduation'];
  const grid = (list = TYPES, o = {}) => `<div class="tg">${list.map((t) => `<div class="ty${o.ghost ? ' gh' : ''}">${o.ghost ? '' : `<b>${t}</b>`}</div>`).join('')}</div>`;
  const pick = step({ back: false, c: '', pct: 0, q: 'What kind of event are you planning?', a: grid() });
  const pickIn = step({ head: 'New event', c: 'Step 2 of 5', pct: 30, q: 'What kind of event are you planning?', a: `${fl('Who is it for?', sel('You'))}${grid(TYPES.slice(0, 6))}<span class="q"><u>Not here? Show all event types</u></span>` });
  const whoFull = step({ c: 'Step 3 of 5', pct: 55, q: 'Who are we celebrating?', a: inp('Lola Remy', { focus: true }), main: cont() });
  const whoEmpty = step({ c: 'Step 3 of 5', pct: 55, q: 'Who are we celebrating?', a: inp('Their name', { ph: true }), main: cont('Continue', { off: true }) });
  const createFailed = step({ c: 'Step 5 of 5', pct: 100, q: 'Where will it be?', sub: 'The area is enough — it finds you nearby suppliers.', a: fl('Area', sel('Pasig')), err: 'Something went wrong saving your plan. Please try again.', main: cont('Create my event', { after: null, icon: 'check' }) });
  const stepLoading = step({ c: sk(80, 12), pct: 0, q: sk(230, 22), a: `<div class="inp">${sk(140, 14)}</div>`, main: cont('Continue', { off: true }) });
  const whoWed = step({ c: 'Step 3 of 9', pct: 33, q: 'Who’s getting married?', sub: 'Your names, the way you want them written.', a: `<div class="g2">${inp('Maria')}${inp('Jose')}</div>${fl('Which one is you?', `<div class="oa">${opt('Bride', true, 'Walking down the aisle.')}${opt('Groom', false, 'Waiting at the front.')}</div>`)}`, main: cont() });
  const whoName = step({ c: 'Step 3 of 5', pct: 55, q: 'New get-together', a: fl('Event name', inp('Movie night sa bahay', { ph: true })), main: cont('Continue', { off: true }) });
  const when = step({ c: 'Step 4 of 5', pct: 78, q: 'When is it?', a: cal(), main: cont() });
  const whenOpt = step({ c: 'Step 4 of 5', pct: 78, q: 'When is it?', sub: 'When (optional)', a: cal(-1), main: cont(), under: btn('Skip', { rank: 'link', after: 'chevrons-right' }) });
  const where = step({ c: 'Step 5 of 5', pct: 100, q: 'Where will it be?', sub: 'The area is enough — it finds you nearby suppliers.', a: fl('Area', sel('Pasig')), main: cont('Create my event', { after: null, icon: 'check' }) });
  const creating = step({ c: 'Step 5 of 5', pct: 100, q: 'Where will it be?', sub: 'The area is enough — it finds you nearby suppliers.', a: fl('Area', sel('Pasig')), main: cont('Creating event…', { off: true, after: null }) });
  const secure = step({ head: 'Remy’s Birthday', back: false, pct: 100, mid: true, a: `<div class="bnr">${ic('shield', 20)}<div class="t"><b>Your plan isn’t saved to an account yet</b><span>Add an email so you can sign in on any device and never lose it.</span></div></div>${sk('100%', 120)}${sk('100%', 64)}`, main: btn('Secure my plan', { rank: 'main', cls: 'cta' }) });
  const already = step({ head: 'New event', c: 'Step 2 of 5', pct: 30, q: 'You’re already planning a wedding', sub: 'You can only plan one wedding at a time.', a: `<div class="oa">${opt('The church (or civil) ceremony of the same marriage')}${opt('A vow renewal or anniversary event')}${opt('A different, new marriage')}</div>`, under: btn('Pick a different type', { rank: 'neutral', cls: 'cta' }) });
  const signIn = step({ c: 'Step 5 of 5', pct: 100, q: 'Where will it be?', a: fl('Area', sel('Pasig')), err: 'Please sign in to save your plan — we’ll bring you right back.', main: cont('Sign in', { after: null, icon: 'log-in' }) });

  // ───── supplier: /open-shop ─────
  const glance = (n, o = {}) => `<span class="lab">Your shop at a glance</span><div>${[['Shop name', o.fresh ? '—' : 'Lira Catering'], ['Web address', o.fresh ? '—' : slot('host/slug', 'AddressPreview')], ['Main service', o.fresh ? '—' : 'Catering']].map(([k, v]) => `<div class="kvs"><span>${k}</span><b>${v}</b></div>`).join('')}</div><span class="q">Step ${n} of 2</span>`;
  const shop1 = (o = {}) => step({
    head: 'Open your shop', c: 'Step 1 of 2 · Your shop', pct: 50, back: false, mid: false, side: glance(1, o),
    a: o.ghost
      ? [1, 2, 3, 4].map(() => `<div class="fl">${sk(110, 12)}<div class="inp">${sk(150, 14)}</div></div>`).join('')
      : `${fl('Shop name', inp(o.fresh ? 'Your shop’s name' : 'Lira Catering', { ph: o.fresh, bad: o.held }), o.held ? slot('the name-hold line', 'NameHold') : o.fresh ? '' : slot('host/slug', 'AddressPreview'))}${fl('What do you do?', o.fresh ? inp('Search a service', { ph: true }) : sel('Catering'))}${fl('Where are you located?', o.fresh ? inp('City', { ph: true }) : sel('Pasig'))}${fl('Mobile number', inp(o.fresh ? '09…' : slot('number', 'typed'), { ph: o.fresh }))}${fl('In business since', o.fresh ? inp('Year', { ph: true }) : sel(slot('year', 'typed')))}`,
    err: o.err || '', main: cont('Continue', { off: o.fresh || o.ghost }),
  });
  const shop2 = (o = {}) => step({
    head: 'Open your shop', c: 'Step 2 of 2 · Your account', pct: 100, mid: false, side: glance(2),
    a: `<div class="oa">${btn('Continue with Google', { rank: 'neutral', cls: 'web' })}${btn('Continue with Apple', { rank: 'neutral', cls: 'web' })}${btn('Use email', { rank: 'neutral', cls: 'web', icon: 'mail' })}</div>${fl('Your role in the shop', sel('Owner'))}<span class="q">${slot('Terms line', 'open-shop-wizard')}</span>`,
    err: o.err || '', main: cont('Open my shop', { after: null, icon: 'store' }), under: btn('I have an account', { rank: 'link', icon: 'log-in' }),
  });
  const logo = step({ head: 'Lira Catering', back: false, pct: 100, q: 'Add your logo and cover photo', a: `<div class="g2"><div class="ph" style="aspect-ratio:1;border:1px dashed var(--ink3);background:none"></div><div class="ph" style="aspect-ratio:1;border:1px dashed var(--ink3);background:none"></div></div>`, main: cont(), under: btn('Skip for now', { rank: 'link', icon: 'clock' }) });
  // alternative B · one question per step, nothing dropped
  const b = (n, q, a, o = {}) => step({ head: 'Open your shop', c: `Step ${n} of 5`, pct: n * 20, back: n > 1, q, a, main: cont(o.word || 'Continue', o.word ? { after: null, icon: 'store' } : {}) });
  const b1 = b(1, 'What is your shop called?', `${inp('Lira Catering', { focus: true })}<span class="q">${slot('host/slug', 'AddressPreview')}</span>`);
  const b2 = b(2, 'What do you do?', `${inp('Search a service', { ph: true })}<div class="oa">${opt('Catering', true)}${opt('Mobile bar')}${opt('Coordination')}</div>`);
  const b3 = b(3, 'Where are you located?', `${fl('City', sel('Pasig'))}${fl('Mobile number', inp(slot('number', 'typed')))}`);
  const b4 = b(4, 'About your shop', `${fl('In business since', sel(slot('year', 'typed')))}<span class="q">A venue is also asked its room size here.</span>`);
  const b5 = b(5, 'Create your account', `<div class="oa">${btn('Continue with Google', { rank: 'neutral', cls: 'web' })}${btn('Continue with Apple', { rank: 'neutral', cls: 'web' })}${btn('Use email', { rank: 'neutral', cls: 'web', icon: 'mail' })}</div>${fl('Your role in the shop', sel('Owner'))}`, { word: 'Open my shop' });

  const note = {
    full: 'The shipped step frame: back, the thin bar, the count, one question, one filled button at the thumb.',
    empty: 'Nothing typed: the same step, the button resting. No error is shown before a try.',
    failed: 'Shipped words. The answers stay; the button works again. Nothing is left half-made (see the build notes).',
    loading: 'Ghost of the step: the bar, a grey question, one field.',
  };
  return board8({
    file: 'layout-start-flow.html', n: 3, title: 'The one start flow', css: CSS,
    carries: 'A new host makes an event from any door through one creator; a new supplier opens a shop',
    planLine: 'One start flow',
    planNote: 'Plan question 29: “drawing first, after the guided first login (#8863) lands”.',
    lede: 'A host can start an event five ways today, through three different sets of questions and four different pieces of code that create it. This is one creator on the shipped step frame: pick a type, then who, when and where, then “Create my event”. The steps themselves are the ones you approved on 7 Dec; they are not restyled. The supplier’s two-step sign-up is drawn as it ships, with its missing states, beside the one-question-per-step alternative.',
    r0: {
      exists: `${code('/start')} and ${code('/dashboard/create-event')} (one type picker, two shells), ${code('/onboarding/[type]')}, ${code('/onboarding/wedding')}, ${code('/onboarding/simple')}, and an inline form inside a samahan. Four creators: ${code('commitOnboardingEvent')}, ${code('commitOnboardingWedding')}, ${code('commitSimpleEvent')}, ${code('createWeddingEvent')}. PR #8863 (open) shortens the first run to who · when · where. ${code('/open-shop')} ships as two steps, approved 2 Dec.`,
      missing: 'One list of questions for every type. One creator behind them. A Get-together without an account. Failed and loading states drawn for the step frame.',
      delta: 'No new screen. The Get-together and the wedding join the same run #8863 builds; the type picker is asked once. /open-shop keeps its two steps unless you choose otherwise (question 5).',
    },
    proposed:
      section('The step · four states at 375', 'One step stands for all of them: they share the frame. The count is #8863’s (“Step N of 5”, or of 9 for a wedding).', phoneStates('ev', { full: whoFull, empty: whoEmpty, failed: createFailed, loading: stepLoading }, note)) +
      section('The step · four states at 1440', 'A centred column, as the shipped onboarding shell. No rail: the host has no event yet.', wideStates('ev', { full: whoFull, empty: whoEmpty, failed: createFailed, loading: stepLoading })) +
      section('The host’s run, screen by screen', 'Every door lands on the type picker or, when the type is already known, on “who”. All words are shipped or in #8863.',
        strip(
          ...pair('ev', '1 · Pick a type (signed out, /start)', pick, 'Photo tiles from the types table. If that read fails, the built-in nine show; the picker is never empty.'),
          one('ev', '1 · Pick a type (signed in)', pickIn, '“Who is it for?” is asked here, once (question 4).'),
          one('ev', '2 · Who · a wedding', whoWed, 'Question 2: the wedding is a type in this creator, with its own “who” card.'),
          one('ev', '2 · Who · a celebrant', whoFull, 'Debut, birthday, christening, graduation, gender reveal.'),
          one('ev', '2 · What · every other type', whoName, 'The event’s name. A Get-together starts here with no account (question 1).'),
          one('ev', '3 · When', when, 'The shipped calendar.'),
          one('ev', '3 · When · may be skipped', whenOpt, 'Question 3: asked for every type; only the simple shape may skip it, as today.'),
          ...pair('ev', '4 · Where, then create', where, 'The last step carries the one button that makes the event.'),
          one('ev', 'Creating', creating, 'Shipped pending word. The button rests so a second press cannot make a second event.'),
          one('ev', 'After · no account yet', secure, 'Shipped banner on Today. The account is asked for at save, never before.'),
        )) +
      section('Stops along the way', 'Shipped words.',
        strip(
          one('ev', 'Already planning a wedding', already, 'Three real choices and a way out. No filled button: none of them is the default.'),
          one('ev', 'Sign-in needed to save', signIn, 'Shipped line. The answers come back after sign-in.'),
        )) +
      section('Supplier · /open-shop as shipped · four states at 375', 'Recommended (question 5): keep the two steps you approved on 2 Dec. This adds only the states it lacks.', phoneStates('sup', { full: shop1(), empty: shop1({ fresh: true }), failed: shop1({ err: slot('the refusal line', 'becomeVendor ?error='), held: true }), loading: shop1({ ghost: true }) }, { full: 'Step 1 · Your shop. Five asks on one screen, as approved.', empty: 'A new visit. “Continue” rests until the asks are in.', failed: 'A refused submit returns to the step that owns the field, with the form as it was typed.', loading: 'Ghost of this form. Today it loads as a generic five-field form.' })) +
      section('Supplier · /open-shop · four states at 1440', '“Your shop at a glance” sits beside the form from 768, as shipped.', wideStates('sup', { full: shop1(), empty: shop1({ fresh: true }), failed: shop1({ err: slot('the refusal line', 'becomeVendor ?error='), held: true }), loading: shop1({ ghost: true }) })) +
      section('Supplier · step 2 and after', '',
        strip(
          ...pair('sup', 'Step 2 · Your account', shop2(), 'One filled button: “Open my shop”. The three sign-in ways are equal and neutral.'),
          one('sup', 'After · logo and cover', logo, 'Shipped. Then Today.'),
        )) +
      section('Alternative · one question per step (five steps)', 'If you want one question per step here too, it takes five steps, not four: the 6 Dec board reached four by moving the mobile number, the start year and the role to after the shop opens.',
        strip(one('sup', 'B · 1 of 5', b1, ''), one('sup', 'B · 2 of 5', b2, ''), one('sup', 'B · 3 of 5', b3, ''), one('sup', 'B · 4 of 5', b4, ''), one('sup', 'B · 5 of 5', b5, ''))),
    now: nowView(
      [nowFig('p-start__light', '/start today'), nowFig('c-dashboard_create_event__m375l', 'Create event (signed in) today'), nowFig('p-onboarding-type__light', '/onboarding/[type] today'), nowFig('c-onboarding_wedding__m375l', '/onboarding/wedding today'), nowFig('c-onboarding_simple__m375l', '/onboarding/simple today'), nowFig('s-open-shop', '/open-shop step 1 today'), nowFig('s-open-shop-claim', '/open-shop step 2 today'), nowFig('s-open-shop-logo', 'Logo and cover today')],
      [
        'Five ways in, three sets of questions. The wedding asks up to twelve screens, another type up to eleven, a Get-together one form.',
        'Four pieces of code create an event. Two of them leave an event with no owner if the second write fails; the other two clean up.',
        'A Get-together is the only start that asks for sign-in first. Every other type starts with no account.',
        'A Get-together on most presets is never asked its date.',
        '“Who is it for?” is asked on the type picker and can be asked again inside the flow.',
        'PR #8863 (open, not merged) already shortens the first run to who · when · where and adds the step count.',
        '/open-shop ships as two steps, approved 2 Dec. The 6 Dec board drew four by moving three required asks to after opening.',
        '/open-shop loads as a generic form.',
      ]),
    notes: `<h3>Routes this layout carries</h3>${routes([
      ['Public', '/start', '(shell)/start/page.tsx', 'Host 1', 'The type picker, signed out. Stays.'],
      ['Host', '/dashboard/create-event', 'dashboard/(account)/create-event/page.tsx', 'Host 1', 'The same picker, signed in. Its inline form (inside a samahan) joins the creator.'],
      ['Host', '/onboarding/[type]', 'onboarding/[type]/page.tsx', 'Host 1', 'The one creator. Waits for #8863.'],
      ['Host', '/onboarding/wedding', 'onboarding/wedding/page.tsx', 'Host 1', 'Question 2: forwards into the creator.'],
      ['Host', '/onboarding/simple', 'onboarding/simple/page.tsx', 'Host 1', 'Question 1: forwards into the creator; the sign-in gate goes.'],
      ['Supplier', '/open-shop', 'open-shop/page.tsx', 'Supplier 1', 'Question 5. Only the states are new.'],
      ['Supplier', '/open-shop/logo', 'open-shop/logo/page.tsx', 'Supplier 1', 'Unchanged.'],
    ])}
      <h3>What each type is asked (the one list)</h3><div class="tw"><table class="map"><thead><tr><th>Step</th><th>Wedding</th><th>A celebrant type</th><th>Every other type</th></tr></thead><tbody>${[
        ['Type', 'Picked on the picker, or known from the door', 'Same', 'Same'],
        ['Who or what', '“Who’s getting married?” + which one is you', '“Who are we celebrating?”', 'Event name'],
        ['When', 'The shipped calendar', 'Same', 'Same; the simple shape may skip'],
        ['Where', '“Where will it be?” (area)', 'Same', 'Same'],
        ['Create', '“Create my event”', 'Same', 'Same'],
        ['After, on Today', 'Cover, look, guests, colours, Papic and Setnayan AI as setup rows (#8863 steps 6–9)', 'Same', 'Same'],
      ].map((r) => `<tr>${r.map((c) => `<td style="white-space:normal">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <h3>Rules this board follows</h3>${li([
        'North Star: a host starts with no account. The account is asked for at save.',
        'The steps you approved on 7 Dec (#8863) and the two-step sign-up of 2 Dec are not redrawn.',
        'K1: one filled button per step, at the thumb.',
        'Honest states: a failed create says so and keeps the answers. The type picker falls back to the built-in types rather than showing nothing.',
        'Law 9: every door keeps working: Home’s “Create an event”, My Home’s first row, the samahan’s “New event”, /start, “plan next year’s”, and the links in emails.',
      ])}
      <h3>What it removes</h3>${li([
        'Two of three sets of questions.',
        'Three of four pieces of code that create an event.',
        'The only start flow that asks for sign-in first.',
        'A second “Who is it for?”.',
        'A generic loading form on /open-shop.',
      ])}
      <h3>Found while reading the code (for the build, not for the owner)</h3>${li([
        `One creator must clean up after itself: today ${code('commitOnboardingEvent')} and ${code('commitOnboardingWedding')} leave an event with no member row if the second write fails.`,
        `A samahan’s ${code('community_id')} must pass through the creator; today only the inline form carries it.`,
        `${code('planNextYearEvent')} and ${code('startTheNextCelebration')} create events too. They stay; the build must not break them.`,
        'Blocked on PR #8863 merging. It touches the same files.',
        'The step-2 line on /open-shop says “a couple books you”. The word rules say host. Fix the word in the supplier batch.',
      ])}`,
    fq: [
      { q: 'Let a Get-together start with no account, like every other type?', ships: '/onboarding/simple sends a signed-out visitor to sign in first.', rec: 'Yes. It joins the one creator.', why: 'The North Star says a host starts with no account. This is the only start that breaks it.' },
      { q: 'Make the wedding a type inside the one creator, and forward /onboarding/wedding into it?', from: 'Plan question 29', ships: 'Its own wizard, with its own code that creates the event.', rec: 'Yes, after #8863 merges.', why: 'After #8863 both runs are who · when · where. Two copies of the same three steps will drift.' },
      { q: 'Ask “When is it?” for every type?', ships: 'A Get-together on most presets is never asked its date.', rec: 'Yes. Only the simple shape may skip it, as today.', why: 'An event with no date shows nothing on Today, the countdown or the calendar.' },
      { q: 'Ask “Who is it for?” once, on the type picker only?', ships: 'Asked on the picker and again by some flows.', rec: 'Yes.', why: 'The picker already carries the answer into the flow.' },
      { q: '/open-shop: four steps, as the 6 Dec board drew it?', from: 'The plan raises this', ships: 'Two steps, approved 2 Dec: your shop (name, service, city, mobile, start year), then your account (sign-in, role).', rec: 'Keep the two steps. If you want one question per step, make it five (drawn as B), never four.', why: 'Four steps only works by moving the mobile number, start year and role to after the shop opens. You put the start year into sign-up on 1 Dec because shops were being held out of features without it.' },
      { q: 'Use the short run (who · when · where) for every new event, not only a host’s first?', ships: 'After #8863 the short run is for a first event. A later event still gets the long wizard, which offers Papic and Setnayan AI before creating.', rec: 'Yes. The rest is already the setup rows on Today.', why: 'One flow for every event. Note it moves the Papic and Setnayan AI offer from before creating to Today.' },
    ],
    looks: [
      ['The step frame', 'As shipped and as #8863 draws it. Not restyled.'],
      ['Empty state', 'The unanswered step with the button resting.'],
      ['Failed state', 'The shipped red line above the button; the answers stay.'],
      ['Loading', 'A Ghost of the step, and of the /open-shop form, in place of the generic form.'],
      ['Type picker', 'The shipped photo tiles: two across on a phone, four on a desktop.'],
      ['Sign-in ways on step 2', 'Three equal neutral buttons; “Open my shop” is the one filled button.'],
    ],
  });
}
export const START = [startFlow];
