// Board 2 · The one shop editor. Three screens edit one public page today: /vendor-dashboard/shop (sheets, saves at
// once), /website (a draft + Apply) and /profile (folds, saves on close). The Shop tab's face is NOT redrawn.
import { frame, strip, section, btn, ib, sel, st, row, rows, sk, slot, count, ic, empty, errorState, readFailed, sheet, rise, toast } from './ht.mjs';
import { board8, shell, bare, phoneStates, wideStates, pair, one, nowFig, nowView, routes, li, code } from './lib8.mjs';

const CSS = `
.pf{display:flex;align-items:center;gap:12px;padding:12px 14px}
.pf .cv{width:64px;height:48px;border-radius:var(--r-sm);flex:none;background:linear-gradient(160deg,color-mix(in srgb,var(--ink3) 40%,var(--wash)),var(--wash))}
.pf .cv.dash{background:none;border:1px dashed var(--ink3)}
.pf .t{flex:1;min-width:0}.pf .t b{display:block;font-weight:700}.pf .t span{font-size:13px;color:var(--ink3)}
.fd{display:flex;align-items:center;gap:12px;min-height:60px;padding:8px 14px}
.fd .t{flex:1;min-width:0}.fd .t b{display:flex;align-items:center;gap:6px;font-weight:600;font-size:15px}
.fd .t>span{display:block;font-size:13px;color:var(--ink3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fd .dm{font-size:10px;color:var(--ink3)}
.fd.open{background:var(--tile)}
.bdg{font-size:11px;font-weight:600;padding:2px 6px;border-radius:var(--r-xs);border:1px solid var(--line);color:var(--ink2);white-space:nowrap}
.bdg.add{border-style:dashed;color:var(--acc-word);border-color:currentColor}
.er{display:flex;align-items:center;gap:12px;min-height:52px;padding:6px 0}
.er+.er{border-top:1px solid var(--line)}
.er .l{flex:1;min-width:0;font-size:14px;font-weight:500}.er .l small{display:block;font-size:12px;color:var(--ink3);font-weight:400}
.er .v{font-size:14px;color:var(--ink2);max-width:52%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;display:flex;align-items:center;gap:6px}
.mtr{display:flex;flex-direction:column;gap:6px}
.pvw{flex:1;min-height:0;margin:0 0 4px;border-radius:var(--r-md);border:1px solid var(--line);background:linear-gradient(180deg,var(--wash) 0 34%,var(--card) 34%);position:relative}
.pvw span{position:absolute;left:12px;top:10px;font:10px var(--f-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--ink3)}
.dft{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink2);padding:8px 12px;border-radius:var(--r-sm);background:var(--tile)}
@container (min-width:600px){.pane.list{flex:0 0 46%;max-width:460px}}
@container (min-width:1000px){.pane.list{flex:0 0 440px}}
`;

function shopEditor() {
  const D = '<span class="dm">◆</span>';
  const fd = (icon, t, s, badge = '', o = {}) => `<div class="fd${o.open ? ' open' : ''}">${ic(icon)}<div class="t"><b>${t}</b><span>${o.ghost ? sk(o.w || 160, 11, 'margin-top:5px') : s}</span></div>${badge && !o.ghost ? `<span class="bdg${badge === 'Add' ? ' add' : ''}">${badge}</span>` : ''}${ic(o.open ? 'chevron-up' : 'chevron-down', 18)}</div>${o.body ? `<div class="fold-b">${o.body}</div>` : ''}`;
  const er = (l, v, o = {}) => `<div class="er"><span class="l">${l}${o.small ? `<small>${o.small}</small>` : ''}</span><span class="v">${v}${o.lock ? '' : o.plain ? '' : ic('pencil', 15)}</span>${o.lock ? btn('Ask to change', { rank: 'link' }) : ''}</div>`;
  const swr = (l, small, on = true) => `<div class="er"><span class="l">${l}<small>${small}</small></span><span class="sw2${on ? ' on' : ''}"></span></div>`;

  const nameBody = (o = {}) => `${er('Logo', 'LC', o)}${er('Shop name', 'Lira Catering', o)}${er('Business owner', 'Lira Reyes', o)}${er('In business since', slot('year', 'in_business_since_year'), o)}${er('On Setnayan since', slot('month', 'vendor_profiles.created_at'), { plain: true, small: 'When your shop opened here' })}`;
  const reviewsBody = `${er(`Pinned at the top ${D}`, sel('None — newest first'), { plain: true })}${swr('Who trusts you', 'The shops that recommend you')}${swr('Stories', 'Weddings you worked on, as their couples told them')}${er(`Shown first ${D}`, sel(`${'<span class="slot">n of max</span>'}`), { plain: true })}${er('Reply to reviews', `${'<span class="slot">n</span>'} waiting`, { plain: true })}`;

  const onPage = (o = {}) => `<div class="card rows">${[
    fd('image', `Cover photo ${D}`, o.fresh ? 'Automatic — your first photo' : 'Your pick', o.fresh ? 'Add' : '', { ...o, open: false, body: '' }),
    fd('pencil', 'Name and logo', o.fresh ? 'Add your shop name' : 'Lira Catering', o.fresh ? 'Add' : 'Done', { ...o, open: o.open === 'name', body: o.open === 'name' ? nameBody(o.locked ? { lock: true } : {}) : '' }),
    fd('list-checks', 'What you do', o.unread ? readFailed('Couldn’t read your services') : o.fresh ? 'Add what you do' : 'Catering · Mobile bar', o.fresh ? 'Add' : 'Done', { ...o, open: false, body: '' }),
    fd('map-pin', 'Where you work', o.fresh ? 'Add your address' : `Pasig · ${'<span class="slot">reach</span>'}`, o.fresh ? 'Add' : 'Done', { ...o, open: false, body: '' }),
    fd('file-text', 'About', o.fresh ? 'Optional · one paragraph on your page' : 'Family caterers for garden and church weddings.', o.fresh ? 'Optional' : 'Done', { ...o, open: false, body: '' }),
    fd('store', `Services shown first ${D}`, o.fresh ? 'Nothing to pick yet · Add what you do first' : `${'<span class="slot">n of max</span>'} picked`, '', { ...o, open: false, body: '' }),
    fd('images', 'Photos and videos', o.fresh ? 'No photos yet · Add photos to your collections first' : `${'<span class="slot">n</span>'} photos · ${'<span class="slot">n</span>'} videos · from your collections`, o.fresh ? '' : 'Shown', { ...o, open: false, body: '' }),
    fd('star', 'Reviews and stories', o.unread ? readFailed('Could not be read just now') : o.fresh ? 'No reviews yet' : slot('rating line', 'the reviews read'), '', { ...o, open: o.open === 'reviews', body: o.open === 'reviews' ? reviewsBody : '' }),
    fd('palette', `Look ${D}`, slot('accent name', 'MICROSITE_ACCENTS'), '', { ...o, open: false, body: '' }),
  ].join('')}</div>`;
  const notOnPage = (o = {}) => `<div class="card rows">${[
    fd('phone', 'Contact', o.fresh ? 'Add a contact number · Add your email' : 'Mobile · email', o.fresh ? 'Add' : 'Done', o),
    fd('wallet', 'How clients pay you', o.unread ? readFailed('Could not be read just now') : o.fresh ? 'Add GCash or a bank' : slot('methods', 'payment options read'), o.fresh ? 'Add' : '', o),
    fd('globe', `Your web address ${D}`, o.fresh ? 'Name your shop first' : slot('host/slug', 'shopPath(slug)'), '', o),
    fd('message-square-warning', 'Something wrong?', 'Ask us to correct it', '', o),
  ].join('')}</div>`;
  const face = (o = {}) => `<div class="card pf"><span class="cv${o.fresh ? ' dash' : ''}"></span><div class="t"><b>${o.ghost ? sk(140, 15) : o.fresh ? 'Your page' : 'Lira Catering'}</b><span>${o.ghost ? sk(110, 11, 'margin-top:6px') : o.fresh ? 'Not in Find yet. Fill the dashed parts below first.' : `${'<span class="slot">rating · count</span>'} · Catering`}</span></div>${o.ghost ? '' : `<span class="bdg">${o.fresh ? 'Not shown yet' : 'Couples can see it'}</span>`}</div>`;
  const meter = (o = {}) => `<div class="mtr"><span class="q">${o.ghost ? sk(180, 11) : o.unread ? readFailed('Your steps could not be counted just now') : o.fresh ? `${'<span class="slot">n of 6</span>'} done` : o.verified ? 'Verified · everything is in' : `${'<span class="slot">n of 6</span>'} done · left: address, contact number`}</span><div class="prog"><i style="width:${o.fresh ? 8 : o.ghost || o.unread ? 0 : 68}%"></i></div></div>`;
  const list = (o = {}) => `${meter(o)}${face(o)}<span class="lab">On your page</span>${onPage(o)}<span class="lab">Not on your page · only you, Setnayan and booked clients</span>${notOnPage(o)}`;
  const thumbOf = (o = {}) => o.draft ? `${btn('View my page', { icon: 'eye' })}<span class="sp"></span>${btn('Apply', { icon: 'check', rank: 'main' })}` : o.done ? `<span class="sp"></span>${btn('View my page', { icon: 'eye', rank: 'main' })}` : `${btn('View my page', { icon: 'eye' })}<span class="sp"></span>${btn('Add what is left', { icon: 'plus', rank: 'main' })}`;
  const ed = (o = {}) => shell({
    fam: 'sup', on: 'Shop', title: 'Your shop', back: true,
    list: o.listHtml || list(o), detail: o.detail === undefined ? detailOf(o) : o.detail,
    thumb: o.noThumb ? '' : thumbOf(o), overlay: o.overlay || '', toast: o.toastHtml || '',
  });
  // the wide pane: the part that is open
  function detailOf(o = {}) {
    if (o.failed) return '';
    if (o.fresh) return `<span class="h2">Name and logo</span><div class="card pad">${er('Logo', 'Add', {})}${er('Shop name', 'Add your shop name', {})}${er('Business owner', 'Add the business owner', {})}${er('In business since', 'Add the year you started', {})}</div><div class="pvw"><span>your page · as couples see it</span></div>`;
    if (o.ghost) return `<span class="h2">${sk(150, 17)}</span><div class="card pad">${[1, 2, 3, 4].map(() => `<div class="er"><span class="l">${sk(120, 13)}</span>${sk(90, 13)}</div>`).join('')}</div>`;
    return `<span class="h2">Name and logo</span><div class="card pad">${nameBody()}</div><div class="pvw"><span>your page · as couples see it</span></div>`;
  }
  const full = ed();
  const emptyS = ed({ fresh: true });
  const failed = ed({ failed: true, noThumb: true, listHtml: errorState({ broke: 'Couldn’t load your shop', kept: 'Your page and everything on it are unchanged.' }) });
  const loading = ed({ ghost: true });

  const openName = ed({ open: 'name' });
  const openLocked = ed({ open: 'name', locked: true, verified: true, done: true });
  const openReviews = ed({ open: 'reviews' });
  const saved = ed({ toastHtml: toast('About saved.') });
  const partial = ed({ unread: true });
  const planAsk = ed({ overlay: rise({ title: 'Look', body: `<p class="q">Comes with ${'<span class="slot">plan</span>'}</p><span class="lab">The problem</span><p>${slot('line', 'lib/locks.ts · LOCKS')}</p><span class="lab">The solution</span><p>${slot('line', 'lib/locks.ts · LOCKS')}</p><span class="lab">What it looks like</span><div class="pvw" style="min-height:120px"><span>your page in your colour</span></div><div class="rowf">${ic('lock', 16)}<span class="q">${slot('₱ amount', 'vendor_billing_catalog')} · ${'<span class="slot">plan</span>'}</span></div>`, footer: btn(`Upgrade to ${'<span class="slot">plan</span>'}`, { icon: 'crown', rank: 'main', cls: 'cta' }) }) });
  const viewPage = ed({ overlay: rise({ title: `Your page<small>${'<span class="slot">address</span>'} · as couples see it</small>`, body: `<div class="pvw" style="min-height:420px"><span>/{slug}, live</span></div>`, action: btn('Open in browser', { after: 'arrow-up-right' }) }) });
  const unverified = ed({ listHtml: `${meter()}${face()}<div class="card pad">${swr('Show my page now', 'Couples can open it at your address before you are verified. Bookings open later.', false)}</div><span class="lab">On your page</span>${onPage()}` });
  const draftAlt = ed({ draft: true, listHtml: `${meter()}${face()}<div class="dft">${ic('pencil', 16)}<span>${'<span class="slot">n</span>'} changes · Cover photo, Look — not on your page until you Apply</span></div><span class="lab">On your page</span>${onPage()}` });

  const note = {
    full: 'One list. The progress line and the page face on top; the parts couples see; then the parts they never see. One fold open at a time. Each part saves when it closes.',
    empty: 'A new shop: every open part says “Add”. The face says why the shop is not in Find yet. “Add what is left” opens the first open part.',
    failed: 'Shipped words for a shop that cannot load. No fold is drawn from a guess.',
    loading: 'Ghost: every part’s name shows at once; its line is grey. Today this shows a five-field form.',
  };
  return board8({
    file: 'layout-shop-editor.html', n: 2, title: 'The one shop editor', css: CSS,
    carries: 'Shop › Your page and Shop › Your details become one editor behind the Shop tab',
    planLine: 'The one shop editor',
    lede: 'A supplier edits one public page from three places today, with three ways of saving. This is one editor: one list of parts, each a fold, opened from the Shop tab. The Shop tab itself is not redrawn. Every pencil on it opens this editor at the right part.',
    r0: {
      exists: `Three screens: ${code('/vendor-dashboard/shop')} (the face; sheets; saves at once), ${code('/vendor-dashboard/website')} (“Your page”; folds; a draft and one Apply) and ${code('/vendor-dashboard/profile')} (“Your details”; folds; each row saves when it closes). The shared ${code('Fold')}, ${code('ProfileChecklistEditor')} and ${code('ShopSegments')} ship. Nine fields are edited in two places by the same component.`,
      missing: 'No drawing of a merged editor (plan question 8: “Yes, drawing first”). No rule for which way of saving wins, or where the plan is asked.',
      delta: 'One fold list, built from the shipped folds of the two pages. Nothing is added to the public page and no field is invented. The two old addresses forward into it and every #anchor keeps landing.',
    },
    proposed:
      section('The editor · four states at 375', `Opens over the Shop tab at ${code('/vendor-dashboard/shop')}. A ◆ marks a part that belongs to a paid plan; it is information, never a lock on the row.`, phoneStates('sup', { full, empty: emptyS, failed, loading }, note)) +
      section('The editor · four states at 1440', 'Two panes from 600: the list on the left, the open part on the right with your page under it, so a change is seen as it is made.', wideStates('sup', { full, empty: emptyS, failed, loading })) +
      section('A part, opened', 'The part’s rows are the shipped ones. On a phone the fold opens in place and the others close. A verified shop’s identity rows turn into “Ask to change”, as today.',
        strip(
          ...pair('sup', 'Name and logo · open', openName, 'Four rows that are edited, one that is only read.'),
          one('sup', 'Verified · identity is locked', openLocked, 'Shipped rule: name, owner, logo and since become requests. When nothing is left, “View my page” is the main button.'),
          ...pair('sup', 'Reviews and stories · open', openReviews, 'From “Your page”: the pinned review, two switches, stories shown first, replies.'),
          one('sup', 'Saved', saved, 'A small toast. Shipped word.'),
          one('sup', 'Part of it could not be read', partial, 'The parts that read still show. The others say so; none says “none”.'),
        )) +
      section('Plan, preview, and before you are verified', '',
        strip(
          ...pair('sup', 'A ◆ part without the plan', planAsk, 'Question 2. The house lock, as shipped: problem, solution, preview, price, one button. Shown only while the plan gate is on.'),
          one('sup', 'View my page', viewPage, 'One behaviour: the page in a frame, with “Open in browser”. Today one screen does this and the other opens a new tab.'),
          one('sup', 'Not verified yet', unverified, 'Shipped switch and words: “Show my page now”.'),
          one('sup', 'Alternative · keep Apply', draftAlt, 'Question 1, the other answer: changes to the curated parts wait as a draft and one Apply publishes them.'),
        )),
    now: nowView(
      [nowFig('s-hub', 'Shop tab today (stays as it is)'), nowFig('s-page', 'Shop › Your page today (/website)'), nowFig('s-business', 'Shop › Business today'), nowFig('s-shop-preview', 'View my page today'), nowFig('s-live-shop', 'The public page they all edit')],
      [
        'Three screens edit one page. Name, owner, logo, services, address, since year, room size, phone and email can be changed on the Shop tab AND in Your details, through the same editor component.',
        'Three ways of saving: the Shop tab saves at once; Your page keeps a draft until Apply; Your details saves each row when it closes.',
        '“View my page” opens an in-app frame on the Shop tab and a new browser tab on Your page.',
        'About is written only on the Shop tab. Your details links to it. Your page no longer shows it.',
        'Phone, email and the supplier’s own website link are edited but never shown on the public page. The tagline shows only in search results.',
        'Hours, FAQs, policies and social links do not exist anywhere in the code.',
        'Plan gates are all off today (the gate switch is off), so every shop’s picks show. A ◆ only informs.',
        'Your page and Your details load as a generic five-field form.',
      ]),
    notes: `<h3>Routes this layout carries</h3>${routes([
      ['Supplier', '/vendor-dashboard/shop', 'vendor-dashboard/shop/page.tsx', 'Supplier 2', 'The address that stays. The tab’s face is unchanged; its pencils open the editor at a part.'],
      ['Supplier', '/vendor-dashboard/website', 'vendor-dashboard/website/page.tsx', 'Supplier 2', 'Forwards into the editor. #cover, #services, #photos, #reviews, #reply_<id>, #look and #domain keep landing.'],
      ['Supplier', '/vendor-dashboard/profile', 'vendor-dashboard/profile/page.tsx', 'Supplier 2', 'Forwards into the editor. #name, #what, #where, #contact, #pay, #fix and #docs keep landing.'],
      ['Supplier', '(.)website · (.)profile', 'vendor-dashboard/@rise/…', 'Supplier 2', 'The two risen copies go away with their pages.'],
    ])}
      <h3>Where each shipped part goes</h3><div class="tw"><table class="map"><thead><tr><th>Part</th><th>Today</th><th>In the one editor</th></tr></thead><tbody>${[
        ['Cover photo', 'Shop tab sheet + Your page #cover', 'One fold'],
        ['Name, owner, logo, since year', 'Shop tab sheets + Your details #name', 'Name and logo'],
        ['Services, room size, venue type and match', 'Shop tab sheet + Your details #what', 'What you do'],
        ['Address, city, pin, travel rings, branches', 'Shop tab sheet + Your details #where', 'Where you work'],
        ['About', 'Shop tab sheet only', 'About'],
        ['Services shown first', 'Your page #services', 'Its own fold'],
        ['Photos and videos (show or hide)', 'Your page #photos', 'Its own fold; picking stays in Portfolio'],
        ['Pinned review, Who trusts you, Stories, replies', 'Your page #reviews', 'Reviews and stories'],
        ['Colour', 'Your page #look', 'Look'],
        ['Phone, email', 'Shop tab sheet + Your details #contact', 'Contact'],
        ['How clients pay you', 'Your details #pay', 'Its own fold'],
        ['Own web address', 'Your page #domain', 'Your web address'],
        ['Something wrong?', 'Your details #fix', 'Its own fold'],
        ['Search line, own website link', 'Your details #contact', 'Question 5'],
        ['Deep Search, same-day and social switches, What each plan adds', 'Your details, Your page', 'Question 4: Settings'],
        ['Show my page now', 'Your page face', 'Under the face, until verified'],
        ['Papers', 'The ⚙ sheet', 'Unchanged: Settings › Verification and documents'],
      ].map(([a, b, c]) => `<tr><td style="white-space:normal">${a}</td><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody></table></div>
      <h3>Rules this board follows</h3>${li([
        'Law 1: the folds, rows and switches are the shipped ones. No field is new.',
        'One of each: one place to change a fact, one way to save it.',
        'K1: one filled button. “Add what is left” while parts are open; “View my page” once they are all in.',
        'Law 9: every way in moves with it: the Shop tab’s pencils, Today’s setup rows, Settings › Your page, review rows on Today, the verify link.',
        'Honest states: a part that could not be read says so. A count is never guessed.',
        'Plan names and prices are read, never typed.',
      ])}
      <h3>What it removes</h3>${li([
        'Two of three screens that edit the same page, and their two risen copies.',
        'Two of three ways of saving.',
        'Nine fields that can be changed in two places.',
        'A “View my page” that behaves two ways.',
        'A loading state that draws a form the page does not have.',
      ])}
      <h3>Found while reading the code (for the build, not for the owner)</h3>${li([
        `A server refusal in the page actions says “Supplier Plus”. The plan is called Plus. It shows only while the plan gate is on. Fix the word in this batch.`,
        'PR #8843 (supplier panels) and PR #8866 (Branches) touch these files. Build after both merge.',
      ])}`,
    fq: [
      { q: 'One way of saving for the whole shop. Which?', from: 'Plan question 8', ships: 'Three: the Shop tab saves at once, Your page waits for Apply, Your details saves when a row closes.', rec: 'Every part saves when it closes, with a small “Saved” toast. No Apply button.', why: 'It is what two of the three already do, and a supplier never loses a change by leaving. The other answer (keep Apply for cover, colour, pinned review and stories) is drawn as the Alternative frame.' },
      { q: 'If saving is instant, the plan is asked at the part, not at Apply. OK?', ships: 'A ◆ part can be tried freely; Apply asks for the plan. Nothing asks today, because the plan gate is off.', rec: 'Yes. Saving a ◆ part without the plan opens the house lock for that part.', why: 'The lock already ships and already reads the plan and price. Nothing changes while the gate is off.' },
      { q: 'One address: /vendor-dashboard/shop stays; Your page and Your details forward into it?', from: 'Plan question 8', ships: 'Three addresses, plus two risen copies.', rec: 'Yes.', why: 'Every old link and #anchor keeps landing on its part, so no email, row or notification breaks.' },
      { q: 'Move the parts that are not the shop page out of the editor and into Settings: Deep Search, the same-day and social switches, and “What each plan adds”?', ships: 'They sit in Your details and Your page beside the page’s own parts.', rec: 'Yes. Keep “How clients pay you” and “Something wrong?” in the editor.', why: 'A supplier looks for those two while setting up the shop. The rest are account choices.' },
      { q: 'The supplier’s own website link and the search line are edited but never shown on the shop page. Keep the fields?', ships: 'The link is stored and shown nowhere (your ruling: never show links). The line is used only in search results.', rec: 'Drop the website link field from the editor. Keep the search line, named for what it does.', why: 'Asking for something we never show wastes a step and suggests a promise.' },
      { q: 'Opening hours, FAQs, policies and social links do not exist. Add any of them now?', ships: 'No field, no section on the public page.', rec: 'No, not in this merge.', why: 'Each is new data and a new public section. The merge should not grow the page.' },
    ],
    looks: [
      ['The editor’s shape', 'The shipped Fold list: one open at a time; on wide, the open part sits in a right pane with the page under it.'],
      ['Two groups', '“On your page” and “Not on your page · only you, Setnayan and booked clients”.'],
      ['The ◆ mark', 'A small mark beside the part’s name. Never a lock on the row.'],
      ['“View my page”', 'One behaviour: the in-app frame with “Open in browser”.'],
      ['Main button', '“Add what is left” while parts are open; “View my page” when all are in.'],
      ['Loading', 'A Ghost of the fold list, in place of the generic form.'],
      ['The Shop tab', 'Unchanged. Its pencils open the editor at the right part.'],
    ],
  });
}
export const SHOP = [shopEditor];
