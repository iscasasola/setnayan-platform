// Board 5 · Photo gallery. The layout is the SHIPPED Memories grid (app/_components/memories/memories-grid.tsx);
// five of the nine kept screens do not use it yet.
import { hubShell, frame, strip, section, btn, ib, sel, st, row, rows, sk, slot, count, ic, empty, errorState, readFailed, rise, sheet, toast } from './ht.mjs';
import { board8, shell, bare, phoneStates, wideStates, pair, one, nowFig, nowView, routes, li, code } from './lib8.mjs';
import { PIECES_CSS, tile, grid, album, kb, noteLine } from './pieces8.mjs';

const CSS = `${PIECES_CSS}
.pg{flex:1;min-height:0;overflow:hidden;display:flex;flex-direction:column}
.pg-top{flex:none;display:flex;flex-direction:column;gap:12px;padding:0 16px 12px}
.pg-row{flex:none;display:flex;align-items:center;gap:8px;min-height:48px;padding:0 16px}
.pg-row .cnt{flex:1;text-align:center;font-size:13px;color:var(--ink3)}
.pg-grid{flex:1;min-height:0;overflow:hidden}
.pg-pad{padding:0 16px;display:flex;flex-direction:column;gap:12px}
.pg-head{display:flex;align-items:baseline;gap:8px;padding:10px 16px 6px;font-size:13px;font-weight:700}
.pg-head span{font-weight:400;color:var(--ink3)}
.pg .keep{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:8px}
.pg .keep .btn{padding:0 6px;gap:5px}
.papic .rowf .h2{flex:1}
.papic{gap:10px}
.mark{position:absolute;left:6px;top:6px;font-size:10px;font-weight:600;padding:2px 6px;border-radius:var(--r-xs);background:var(--card);color:var(--ink2)}
.vw{position:absolute;inset:0;z-index:55;background:#0d0c0b;color:#f3efe8;display:flex;flex-direction:column}
.vw .vh{display:flex;align-items:center;gap:8px;min-height:56px;padding:0 8px;flex:none;font-size:14px}
.vw .vh .ib{color:#f3efe8}
.vw .vp{flex:1;min-height:0;margin:0 0 8px;background:linear-gradient(160deg,#4a443c,#2a2622);position:relative}
.vw .vp span{position:absolute;left:12px;bottom:10px;font:10px var(--f-mono);letter-spacing:.06em;text-transform:uppercase;opacity:.7}
.vw .vl{padding:0 16px 8px;font-size:13px;opacity:.85}
.vw .vb{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px;padding:8px 12px 16px;flex:none}
.vw .vb div{display:flex;flex-direction:column;align-items:center;gap:4px;min-height:52px;justify-content:center;border-radius:var(--r-md);background:rgb(255 255 255/.08);font-size:11px;font-weight:600}
.vw .vb .dg{color:#f2817a}
.selbar{flex:none;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px;padding:8px 12px 10px;background:var(--glass);border-top:1px solid var(--line)}
.selbar div{display:flex;flex-direction:column;align-items:center;gap:3px;min-height:48px;justify-content:center;font-size:11px;font-weight:600;color:var(--ink)}
.selbar .dg{color:var(--danger)}
.strip4{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:0 14px 12px}
.strip4 .tile{border-radius:var(--r-xs)}
.strip4 .more{display:grid;place-items:center;font-size:13px;font-weight:700;color:var(--ink)}
.chipb{position:absolute;left:4px;right:4px;bottom:4px;height:24px;border-radius:99px;background:var(--card);color:var(--ink);font-size:10.5px;font-weight:600;display:grid;place-items:center}
.chipb.in{background:var(--acc);color:var(--on-acc)}
.hub .grid{gap:8px}.hub .tile{border-radius:var(--r-sm)}
@container (min-width:600px){.hub .grid{grid-template-columns:repeat(6,1fr)}}
@container (min-width:1000px){
  .pg-top{flex-direction:row;align-items:flex-start;padding:0 32px 12px}
  .pg-top .papic{flex:0 0 420px}
  .pg-top .side{flex:1;min-width:0;display:flex;flex-direction:column;gap:12px}
  .pg-row{padding:0 32px}.pg-grid{padding:0}.pg-pad{padding:0 32px}.pg-head{padding:10px 32px 6px}
  .pg .grid{grid-template-columns:repeat(6,1fr)}
  .pg .keep{max-width:520px}
  .pg-desk{display:inline-flex!important}
}
.pg-desk{display:none!important}
@container (min-width:1000px){.thumb{justify-content:flex-end}.thumb .pillin{max-width:520px}}
`;

function photoGallery() {
  // ───── host · Memories (as shipped: no visible masthead, Papic on top) ─────
  const papic = (o = {}) => `<div class="card pad col-g papic"><div class="rowf">${ic('camera')}<b class="h2">Papic</b>${o.ghost ? sk(120, 34, 'border-radius:99px') : sel('On — everyone, now')}</div>
<div class="q">${o.ghost ? sk(150, 11) : slot('state line', 'papicGuestCamerasLines')}</div>
<div class="rowf"><span class="hero-n num">${o.ghost ? sk(44, 28) : o.unread ? readFailed("Couldn't check") : slot('n', 'lib/papic-event-pool.ts · fetchEventPoolStatus', true)}</span><span class="q">credits left</span>${ic('info', 16)}</div>
<div class="eq">${btn('Add photos', { icon: 'plus', rank: 'main' })}${btn('Get more credits', { icon: 'plus' })}</div>
<div class="rowf" style="min-height:44px;border-top:1px solid var(--line);margin:0 -18px -18px;padding:0 18px"><b style="flex:1;font-weight:600;font-size:14px">All Papic settings</b>${ic('chevron-right', 18)}</div></div>`;
  const keep = `<div class="keep">${[['book-open', 'Magazine'], ['sparkles', 'Recap'], ['zap', 'Flash'], ['clapperboard', 'Thank You']].map(([i, w]) => btn(w, { icon: i })).join('')}</div>`;
  const topRow = (o = {}) => `<div class="pg-row">${sel('All')}<span class="cnt">${o.ghost ? sk(70, 11, 'display:inline-block') : o.failed ? readFailed("couldn't load") : `${count('n', 'countGalleryFrames less withheldCount')} photos`}</span>${o.look ? `<span class="door on"><u>${count('n', 'needs a look')} need a look</u></span>` : ''}<span class="pg-desk rowf">${btn('Select', { icon: 'square-check' })}${ib('minus')}${ib('plus')}</span>${ib('settings')}</div>`;
  const mem = ({ gridHtml, o = {}, thumb = true, overlay = '', toastHtml = '', top = true, selecting = false }) => bare(shell({
    fam: 'ev', on: 'Memories', title: 'Memories',
    body: `<div class="pg">${top ? `<div class="pg-top">${papic(o)}<div class="side">${o.ghost ? `<div class="keep">${[1, 2, 3, 4].map(() => sk('100%', 40, 'border-radius:99px')).join('')}</div>` : keep}</div></div>` : ''}${selecting ? `<div class="pg-row"><b style="flex:1">${count('n', 'usePhotoSelect')} selected</b>${btn('Cancel', { rank: 'link' })}</div>` : topRow(o)}<div class="pg-grid">${gridHtml}</div></div>`,
    thumb: thumb ? `<span class="pillin">${ic('search', 18)}<span>Search memories</span></span>` : '',
    overlay, toast: toastHtml,
  }), 'Memories');
  const gFull = `${grid(12, { video: [4], who: ['Fred', '', 'Tita Lu', '', '', 'Fred'] })}`;
  const full = mem({ gridHtml: gFull, o: { look: true } });
  const emptyS = mem({ gridHtml: `<div class="pg-pad"><div class="card">${empty({ fact: 'No photos yet', line: 'Your photos land here as your guests and suppliers shoot.' })}</div></div>` });
  const failed = mem({ o: { unread: true, failed: true }, gridHtml: `<div class="pg-pad">${errorState({ broke: "Couldn't load your photos", kept: 'Nothing has changed. Every photo is kept.' })}</div>` });
  const loading = mem({ o: { ghost: true }, gridHtml: grid(12, { ghost: true }) });

  // lightbox, select, groups
  const viewer = (buttons, line = 'Fred’s camera · guest') => `<div class="vw"><div class="vh">${ib('x')}<span style="flex:1">${count('n of n', 'the list the grid shows')}</span>${ib('ellipsis')}</div><div class="vp"><span>photo · as large as fits</span></div><div class="vl">${line}</div><div class="vb">${buttons.map(([i, w, d]) => `<div${d ? ' class="dg"' : ''}>${ic(i, 20)}<span>${w}</span></div>`).join('')}</div></div>`;
  const hostViewer = mem({ gridHtml: gFull, overlay: viewer([['share', 'Share'], ['tag', 'Tag'], ['folder-plus', 'Chapter'], ['eye-off', 'Hide'], ['trash-2', 'Delete', 1]]) });
  const selectBar = `<div class="selbar">${[['download', 'Save'], ['tag', 'Tag'], ['folder-plus', 'Chapter'], ['eye-off', 'Hide'], ['trash-2', 'Delete', 1]].map(([i, w, d]) => `<div${d ? ' class="dg"' : ''}>${ic(i, 20)}<span>${w}</span></div>`).join('')}</div>`;
  const selecting = mem({ top: false, selecting: true, thumb: false, gridHtml: grid(15, { sel: [1, 2, 6] }) }).replace('<nav class="botnav">', `${selectBar}<nav class="botnav" style="display:none">`);
  const grouped = mem({ top: false, gridHtml: `<div class="pg-head">Ceremony <span>${slot('time', 'event schedule')}</span></div>${grid(6)}<div class="pg-head">First dance <span>${slot('time', 'event schedule')}</span></div>${grid(6, { video: [1] })}` });
  const hidden = mem({ top: false, gridHtml: gFull, toastHtml: toast(`${count('n', 'rows the action changed')} hidden`, { undo: true }) });
  const delConfirm = mem({ top: false, gridHtml: gFull, overlay: sheet({ title: 'Delete these photos?', auto: true, close: false, place: 'cw', body: `<p>${count('n', 'the selection')} photos leave Memories for everyone. This cannot be undone.</p>`, footer: `${btn('Delete', { icon: 'trash-2', rank: 'main', cls: 'cta dngr' })}${btn('Keep them', { cls: 'cta' })}` }) });

  // ───── supplier · Portfolio, an opened album ─────
  const sup = ({ gridHtml, head = true, o = {}, thumb = true, overlay = '' }) => bare(shell({
    fam: 'sup', on: 'Portfolio', title: 'Portfolio', back: true,
    body: `<div class="pg">${head ? `<div class="pg-row" style="min-height:56px"><div style="flex:1;min-width:0"><b class="h2">${o.ghost ? sk(180, 16) : 'Garden wedding · Tagaytay'}</b><div class="q">${o.ghost ? sk(70, 10, 'margin-top:6px') : `${count('n', 'album photos')} photos`}</div></div><span class="pg-desk rowf">${ib('minus')}${ib('plus')}</span>${ib('settings')}</div>` : ''}<div class="pg-grid">${gridHtml}</div></div>`,
    thumb: thumb ? `<span class="pillin">${ic('search', 18)}<span>Search or add</span></span>${ib('sliders-horizontal')}` : '', overlay,
  }), 'Portfolio');
  const supFull = sup({ gridHtml: grid(15, { video: [7] }) });
  const supEmpty = sup({ gridHtml: `<div class="pg-pad"><div class="card">${empty({ fact: 'Nothing yet', line: 'Your photos show here and on your page.', action: 'Add photos' })}</div></div>` });
  const supFailed = sup({ gridHtml: `<div class="pg-pad">${errorState({ broke: "Couldn't load this album", kept: 'Your photos and your page are unchanged.' })}</div>` });
  const supLoading = sup({ o: { ghost: true }, gridHtml: grid(15, { ghost: true }) });
  const supViewer = sup({ gridHtml: grid(15), overlay: viewer([['send', 'Send to a chat']], 'Garden wedding · Tagaytay') });

  // ───── supplier · Albums by event (the one albums list, plan question 9) ─────
  const albRow = (t, s, n = 4, o = {}) => `<div><div class="fold"><div class="t"><b>${t}</b><span>${s}</span></div>${ic('chevron-down', 18)}</div>${n ? `<div class="strip4">${Array.from({ length: 4 }, (_, i) => i === 3 ? `<div class="tile more">+${count('n', 'album photos')}</div>` : tile()).join('')}</div>` : ''}${o.extra || ''}</div>`;
  const albums = shell({
    fam: 'sup', on: 'Portfolio', title: 'Albums by event', back: true, sub: 'Only you see these. Open one and tap Put on my page on a photo.',
    body: `<div class="scroll narrow"><div class="lab">Past ${count('n', 'albumEventRows')}</div><div class="card rows">${albRow('Wedding · Tagaytay · Dec 2026', `${count('n', 'vendor_papic_portfolio_photos')} photos · Papic · on the day`, 4, { extra: `<div class="row"><div class="t"><b>Booked on</b><span>Full-day catering</span></div>${ic('chevron-right', 18)}</div>` })}${albRow('Debut · Quezon City · Jan 2027', 'delivered · no photos', 0)}</div><div class="lab">Coming up ${count('n', 'albumEventRows')}</div><div class="card rows">${albRow('Christening · Pasig · Mar 2027', 'no photos yet', 0)}</div></div>`,
  });

  // ───── supplier · Challenge photos (a client's shared shots) ─────
  const chal = shell({
    fam: 'sup', on: 'Clients', title: 'Challenge photos', back: true, actions: `<span class="q">${count('n', 'papic_vendor_challenge_photos')} shared</span>`, sub: 'Guest photos and videos from the challenges you sponsored. Only the ones a guest chose to share with you.',
    body: `<div class="pg"><div class="pg-head">Snap the dessert table <span>${count('n', 'shared shots')} shared</span></div><div class="pg-grid">${grid(6, { video: [1, 5] })}</div><div class="pg-head">Toast with the couple <span>${count('n', 'shared shots')} shared</span></div><div class="pg-grid">${grid(3)}</div></div>`,
  });

  // ───── guest · everyone's photos (the Event Hub look, never the app look) ─────
  const poolTile = (inn) => `<div class="tile"><span class="chipb${inn ? ' in' : ''}">${inn ? '✓ In your Memories' : '+ I’m in this'}</span></div>`;
  const pool = hubShell({ title: 'Everyone’s photos', on: 'Memories', body: `<p class="q">Spot yourself? Tap I’m in this and the photo joins your Memories.</p><div class="lab">${slot('chapter', 'groupIntoChapters')}</div><div class="grid">${[0, 1, 0, 0, 0, 1].map(poolTile).join('')}</div><div class="lab">${slot('chapter', 'groupIntoChapters')}</div><div class="grid">${[0, 0, 0].map(poolTile).join('')}</div>${btn('Load more', { icon: 'chevron-down', cls: 'cta' })}` });
  const poolDoor = hubShell({ title: 'Everyone’s photos', on: 'Memories', body: `<div class="card">${empty({ fact: 'Open your invitation first', line: 'Scan your personal QR or open your invite link, then come back here.', action: 'Open my invitation', icon: 'mail-open' })}</div>` });

  // ───── account · Life-Flash (story cards, 4:3) ─────
  const life = bare(shell({ fam: 'ev', on: 'Memories', title: 'Life-Flash',
    body: `<div class="scroll"><div class="rowf">${sel('Whole life')}<span class="sp"></span><span class="seg"><span class="on">By significance</span><span>By time</span></span></div><div class="card pad rowf">${ic('play', 20)}<div style="flex:1"><b>Play your Life-Flash</b><div class="q">Your whole story in under a minute.</div></div></div><div class="lab">Your moments ${count('n', 'the reel read')}</div><div class="alb-c"><div class="tile" style="aspect-ratio:4/3;border-radius:var(--r-md)"></div><b>Ana &amp; Miguel · ${slot('year', 'event date')}</b><span>Fred’s camera · guest</span></div><div class="alb-c"><div class="tile" style="aspect-ratio:4/3;border-radius:var(--r-md)"></div></div></div>`,
  }), 'Life-Flash').replace('<div class="band">', '<div class="band"><!--account-->');

  const note = {
    full: 'Papic block on top, as shipped. Keepsake doors: neutral, equal. Top row: one PickMenu, the count, the “need a look” door, ⚙. Grid: 3 across, square, edge to edge. Search at the thumb.',
    empty: 'Every block still draws. EmptyState states the fact. The one main button stays “Add photos” in the Papic block.',
    failed: 'ErrorState, three beats. Credits say “Couldn’t check”, never 0. The count says “couldn’t load”.',
    loading: 'Ghost: “Papic”, “credits left” and the button words show at once. The grid is grey tiles, 3 across. Today the skeleton draws list rows.',
  };
  return board8({
    file: 'layout-photo-gallery.html', n: 5, title: 'Photo gallery', css: CSS,
    carries: '9 kept screens: host Memories and Life-Flash, five supplier galleries, the guest pool',
    planLine: 'Photo gallery (9 kept screens)',
    lede: 'One grid for every place that shows photos. It is the Memories grid that already ships: square tiles, three across on a phone, a top row with one selector and a count, search at the thumb, one viewer, one select bar. Four of the nine screens use it today; five draw their own.',
    r0: {
      exists: `The grid and its parts ship: ${code('app/_components/memories/memories-grid.tsx')} (${code('MemoriesGridFrame')}, ${code('GridTile')}), ${code('lib/gallery-zoom.ts')}, ${code('PhotoViewer')}, ${code('usePhotoSelect')} + ${code('SelectBar')}, ${code('ThumbRow')}. Drawings: corpus ${code('prototypes/memories_redesign_2026-11-20/')}, ${code('prototypes/long_press_select_2026-12-03/')}, ${code('prototypes/supplier_shop_portfolio_2026-11-09/')}. A guard holds Memories and Portfolio to one grid.`,
      missing: 'No board says which grid the other galleries use, so five screens hand-draw theirs: 4:3 cards, a 3-grid with rounded tiles, a strip of four, a list with no pictures, a grid whose tiles open in a new browser tab. Three loading files draw a form or a list where a grid loads.',
      delta: 'Nothing re-drawn. The shipped Memories grid is stamped as THE gallery layout, with its four states at 375 and 1440, and the other screens are shown on it. No new piece.',
    },
    proposed:
      section('Host · Memories · four states at 375', `${code('/dashboard/[eventId]/memories')}. Drawn as it ships: no visible page title (the tab names it), the Papic block on top, the keepsake doors, then the grid. In dark the top bar carries the glow and the page is flat.`, phoneStates('ev', { full, empty: emptyS, failed, loading }, note)) +
      section('Host · Memories · four states at 1440', 'The rail replaces the bottom nav. The Papic block keeps a fixed width on the left and the keepsake doors sit beside it. The grid runs the full width, six across. Select and the − / + zoom join the top row.', wideStates('ev', { full, empty: emptyS, failed, loading })) +
      section('Tap a photo · hold to select · groups', 'One viewer and one select bar, both shipped. The viewer shows one row of equal buttons at the thumb; each screen passes its own buttons. Hold a tile for half a second to select: the top row becomes the count and the thumb row becomes the bar. Hide gives Undo in a toast; Delete cannot be undone, so it asks once.',
        strip(
          ...pair('ev', 'Viewer · PhotoViewer', hostViewer, 'RiseScreen. ✕, the place in the list, ⋯ for Report. Delete is a danger word, never filled.'),
          ...pair('ev', 'Select · SelectBar', selecting, 'The bar takes the bottom nav’s place while selecting.'),
          one('ev', 'Groups · MomentHead', grouped, 'By schedule moment when the switch is on. Heads stick.'),
          one('ev', 'Hidden · toast with Undo', hidden, 'No confirm: hiding can be undone.'),
          one('ev', 'Delete · confirm Sheet', delConfirm, 'The one confirm on this layout. Filled danger is its single action.'),
        )) +
      section('Supplier · Portfolio album · four states at 375', `${code('/vendor-dashboard/collections')}, an opened album. The same grid in the supplier colours. The head is the album’s name and its count. Search and the one sort round sit at the thumb. The viewer’s one button is “Send to a chat”.`, phoneStates('sup', { full: supFull, empty: supEmpty, failed: supFailed, loading: supLoading }, {
        full: 'Back returns to Portfolio. ⚙ never drops.', empty: 'One line, one action.', failed: 'Never “Nothing yet”.', loading: 'Ghost grid. Today the skeleton draws a form.',
      })) +
      section('Supplier · Portfolio album · four states at 1440', 'Rail, the head row with the − / + zoom, the grid six across.', wideStates('sup', { full: supFull, empty: supEmpty, failed: supFailed, loading: supLoading })) +
      section('The other screens on this layout', 'Each keeps its own words, gates and readers. What changes is the grid, the viewer and the loading state.',
        strip(
          ...pair('sup', 'Viewer · one button', supViewer, 'Portfolio: “Send to a chat”. Challenge photos would pass “Save” (question 3).'),
          ...pair('sup', 'Albums by event', albums, `${code('/vendor-dashboard/collections/albums')} with ${code('services/their-work')} merged in (plan question 9): one fold per event, a strip of four, the card it was booked on.`),
          ...pair('sup', 'Challenge photos', chal, `${code('/vendor-dashboard/clients/[eventId]/challenge-photos')}. Grouped by challenge. A tile opens the viewer, not a new browser tab.`),
          one('ev', 'Life-Flash', life, `${code('/dashboard/life-flash')}. Story cards stay 4:3: they are captions with a photo, not a wall. One PickMenu replaces the chip row.`),
          one('hub', 'Guest · everyone’s photos', pool, `${code('/papic/pool')}. The couple’s theme, never the app look. Each tile keeps its “I’m in this” chip.`),
          one('hub2', 'Guest · everyone’s photos', pool),
          one('hub', 'Guest · no invitation yet', poolDoor, 'Ruling E8: a dead end gets one button.'),
        )),
    now: nowView(
      [nowFig('c-E_memories__m375l', 'Host · Memories today'), nowFig('s-collections', 'Supplier · Portfolio today (albums could not load in this shot)'), nowFig('s-challenge', 'Supplier · Challenge photos today'), nowFig('c-dashboard_life_flash__m375l', 'Account · Life-Flash today'), nowFig('g-pool', 'Guest · /papic/pool with no invitation')],
      [
        `Memories and an opened Portfolio album share one grid (${code('MemoriesGridFrame')}), one viewer and one select bar. The other screens each draw their own.`,
        'Challenge photos: a tile opens the raw file in a new browser tab. No viewer, no Save.',
        'Their work: a strip of four tiles that cannot be pressed. Albums by event: a list with a count and no pictures.',
        'Moodboard library: its own 3-across grid with rounded tiles and a state pill on each.',
        'Guest pool: its own grid; a tile does nothing but carry the “I’m in this” chip.',
        `Loading does not match on three: Memories draws list rows (${code('ListPageSkeleton')}), Portfolio and Albums draw a form (${code('FormPageSkeleton')}). Papic crew’s neighbour draws four cards for one.`,
        'Failed reads are honest on all but one: Albums by event silently drops the “· N photos” part when the count fails.',
        'The Papic block puts its camera icon in a tinted square (HOUSE Part I: no icon tiles).',
      ]),
    notes: `<h3>Routes this layout carries</h3>${routes([
      ['Host', '/dashboard/[eventId]/memories', 'dashboard/[eventId]/memories/page.tsx', 'Host 2', 'Already on the grid. Gets the matching Ghost loading.'],
      ['Host', '/dashboard/life-flash', 'dashboard/(account)/life-flash/page.tsx', 'Host 2', 'Behind the life-story switch. Story-card variant.'],
      ['Supplier', '/vendor-dashboard/collections', 'vendor-dashboard/collections/page.tsx', 'Supplier 2', 'Already on the grid for an opened album.'],
      ['Supplier', '/vendor-dashboard/collections/albums', 'vendor-dashboard/collections/albums/page.tsx', 'Supplier 2', 'Plan question 9: becomes the one albums list.'],
      ['Supplier', '/vendor-dashboard/services/their-work', 'vendor-dashboard/services/their-work/page.tsx', 'Supplier 2', 'Plan question 9: merges into the list above, then forwards.'],
      ['Supplier', '/vendor-dashboard/moodboard-library', 'vendor-dashboard/moodboard-library/page.tsx', 'Supplier 2', 'Grid and loading only. Its tag editor stays its own sheet.'],
      ['Supplier', '/vendor-dashboard/clients/[eventId]/challenge-photos', 'vendor-dashboard/clients/[eventId]/challenge-photos/page.tsx', 'Supplier 2', 'Gains the viewer.'],
      ['Guest', '/papic/pool', 'papic/pool/page.tsx', 'Guest', 'Hub theme. Waits for the guest batch.'],
      ['Guest', '/papic/(.)pool', 'papic/@rise/(.)pool/page.tsx', 'Guest', 'The same page, risen. Moves with its twin.'],
    ])}
      <h3>Rules this board follows</h3>${li([
        'Law 1: the grid, the viewer, the select bar and the thumb row are the shipped pieces. Nothing new is drawn.',
        'C4: photo grid three across on a phone, square, edge to edge. Pinch or − / + changes the columns and is remembered.',
        'K1: one main button per scope. On Memories it is “Add photos” in the Papic block; the viewer has none filled.',
        'K2: dark frames carry the glow on the top block only. K3: the viewer and every sheet sit on the one backdrop.',
        'F1: the loading state mirrors the loaded page: a grid of grey tiles where a grid loads.',
        'Honest states: a failed photo read never draws “No photos yet”; unread credits never draw 0.',
        'The guest page wears the couple’s theme and has no account button.',
      ])}
      <h3>What it removes</h3>${li([
        'Five hand-drawn grids (4:3 cards as a wall, rounded 3-grids, the strip that cannot be pressed).',
        'The new-browser-tab photo on Challenge photos.',
        'Three loading files that draw a list or a form where a grid loads.',
        'The tinted icon square in the Papic block.',
        'One of the two supplier album lists (plan question 9, already a yes).',
      ])}`,
    fq: [
      { q: 'One albums list for a supplier: show the event’s name, or only “type · venue · month”?', from: 'Plan question 9', ships: '“Albums by event” shows the couple’s event name and says “Only you see these”. “Their work” hides names on purpose and shows “type · venue · month”.', rec: 'Show the event name on this private list, with “type · venue · month” under it.', why: 'A supplier finds an album by the client. Anything that reaches the public page keeps no names, as today.' },
      { q: 'Before the old Galleries page forwards into Memories, where do its three extra doors go: the Live Watch recording, Photo delivery and Guest Stories?', from: 'Plan question 3', ships: 'Memories has no door to any of the three. /galleries is the only place that lists them.', rec: 'Add them as rows in the Memories ⚙ sheet, each shown only when it has something to open.', why: 'No door is lost, and the first screen stays the photos.' },
      { q: 'Challenge photos: open a photo in the house viewer with a Save button?', ships: 'A tap opens the raw file in a new browser tab. There is no Save.', rec: 'Yes.', why: 'The page says the photos are “Yours to use”, so saving one is the job.' },
      { q: 'Guest “everyone’s photos”: let a tap open the photo large, with “I’m in this” as the one button?', ships: 'A tile cannot be opened. The chip on the tile is the only control.', rec: 'Yes, in the guest batch.', why: 'A guest cannot tell if they are in a 119 px tile.' },
      { q: 'Memories says “3 months after the event we keep the 720p copy”. The rule is 3, 6 or 12 months by plan. Read the months from the plan?', ships: 'A typed “3 months” in the ⚙ sheet and in Download all.', rec: 'Yes, read it from the event’s plan.', why: 'A typed number is a promise that is wrong for two of the three paid plans.' },
      { q: 'Life-Flash shows the first 48 moments and stops. Add “Show more”?', ships: 'No way to see moment 49.', rec: 'Yes, one “Show more” button under the cards.', why: 'It is behind a switch today, so this can wait for the switch.' },
      { q: 'Moodboard library: keep delete as one photo at a time?', ships: 'One photo, with a confirm: “This cannot be undone.”', rec: 'Yes, keep it single. No bulk delete there.', why: 'A deleted asset leaves couples’ mood boards for good.' },
    ],
    looks: [
      ['Which grid the five hand-drawn screens use', `The shipped ${code('MemoriesGridFrame')}: square, edge to edge, pinch and − / + zoom.`],
      ['The Papic block’s camera icon', 'Plain, no tinted square (Part I).'],
      ['Life-Flash scope chips', 'One PickMenu (“Whole life”), since they are 3+ choices.'],
      ['Loading on Memories, Portfolio and Albums', 'A Ghost that mirrors the page: known words at once, grey tiles in the grid.'],
      ['Keepsake doors', 'Four equal neutral buttons in one row. None is filled.'],
      ['Count that fails on Albums by event', 'Says “couldn’t count”, never drops the part silently.'],
      ['1440', 'Rail, Papic block at a fixed 420 px beside the keepsake doors, grid six across.'],
    ],
  });
}
export const GALLERY = [photoGallery];
