#!/usr/bin/env python3
"""Build report.md from scan1.json, scan2.json, live*.json. Run from apps/web."""
import json, os, re, collections, sys
SP = '/tmp/claude-0/s/537469277976/scratchpad'
s1 = json.load(open(f'{SP}/scan1.json')); s2 = json.load(open(f'{SP}/scan2.json'))
live = json.load(open(f'{SP}/live.json')); live2 = json.load(open(f'{SP}/live2.json'))
C = collections.defaultdict(dict); C.update(s1['counts']); C.update(s2['counts'])
F = collections.defaultdict(list)
for k, v in s1['findings'].items(): F[k] += v
for k, v in s2['findings'].items(): F[k] += v
AREAS = ['public', 'couple', 'guest', 'supplier', 'coordinator/team', 'admin', 'shared']
def g(k, a): return C.get(k, {}).get(a, 0)
def tot(k): return sum(C.get(k, {}).values())

def route_of(f):
    if area_of_shared(f): return 'shared · ' + f.split('/')[-1].rsplit('.', 1)[0]
    p = f[4:] if f.startswith('app/') else f
    parts = []
    for seg in p.split('/')[:-1]:
        if seg.startswith('_') or seg in ('components',): break
        if re.match(r'^\(.*\)$', seg) or seg.startswith('@') or seg.startswith('(.') : continue
        parts.append(seg)
    r = '/' + '/'.join(parts)
    return r.replace('/dashboard/[eventId]', '/dashboard/[eventId]')
def area_of_shared(f):
    return f.startswith(('components/', 'lib/', 'app/_components/')) or (f.startswith('app/') and f.count('/') == 1)

LIVE_FILES = {
    'app/globals.css', 'app/_components/press-feel.tsx', 'app/dashboard/[eventId]/website/editor/_components/pick-menu.tsx',
    'app/_components/link-pick-menu.tsx', 'app/_components/spotlight-tour.tsx', 'app/(shell)/papic/_papic-scan.tsx',
    'app/(shell)/papic/_papic-sections.tsx', 'app/features/_sections/_Story.tsx', 'app/_components/frontdoor/front-door.css',
}
def liveflag(x):
    return 'live' if x['file'] in LIVE_FILES else 'code only'

# ---------------- de-noise ----------------
rows = []
def row(area, page, element, check, what, rule, fix, lv):
    rows.append((area, page, element, check, what, rule, fix, lv))

drop_toast = lambda x: 'PeekToast' in x['element']  # peek-toast now rises from the bottom (verified in peek-toast.tsx) — not a gap
for x in F['1']:
    row(x['area'], route_of(x['file']), f"`{x['file']}:{x['line']}` {x['element']}", '1', x['what'], x['rule'], x['fix'], liveflag(x))
for x in F['2']:
    row(x['area'], route_of(x['file']), f"`{x['file']}:{x['line']}` {x['element']}", '2', x['what'], x['rule'], x['fix'], liveflag(x))
NULL_OK = 'public static page: loading.tsx returns null on purpose (its comment: "the shared shell is what a person is looking at"); live: the old page holds under the top line, no Ghost'
for x in F['3']:
    w = x['what']
    if x['file'].endswith('loading.tsx') and 'export { default }' in open(x['file']).read(): continue
    if x['area'] == 'public' and 'returns null' in w:
        w = 'returns null (blank) — ' + NULL_OK; lv = 'live' if any(k in x['file'] for k in ('pricing', 'explore', 'articles')) else 'code only'
    else:
        lv = 'code only'
    row(x['area'], route_of(x['file']), f"`{x['file']}:{x['line']}` {x['element']}", '3', w, x['rule'], x['fix'], lv)
AWARD_NATIVE = ('app/_components/award/',)
for x in F['4']:
    miss = list(x.get('missing', []))
    if x['file'].startswith(AWARD_NATIVE) and 'native <dialog>' in x['element']:
        miss = [m for m in miss if m not in ('scroll lock', 'inert behind', 'Escape')]  # opened by award/shared.ts showModal(): native top layer
        if not miss: continue
        what = 'missing: ' + ', '.join(miss) + ' (a Celebrate moment on a native <dialog>, ::backdrop transparent — its own full-bleed paint; opinion: K3 backdrop may not apply to Celebrate)'
    else:
        what = x['what'] if not miss else 'missing: ' + ', '.join(miss)
    row(x['area'], route_of(x['file']), f"`{x['file']}:{x['line']}` {x['element']}", '4', what, x['rule'], x['fix'], liveflag(x))
for x in F['5']:
    if drop_toast(x): continue
    row(x['area'], route_of(x['file']), f"`{x['file']}:{x['line']}` {x['element']}", '5', x['what'], x['rule'], x['fix'], liveflag(x))
for x in F['6']:
    row(x['area'], route_of(x['file']), f"`{x['file']}:{x['line']}` {x['element']}", '6', x['what'], x['rule'], x['fix'], liveflag(x))
for x in F['7']:
    row(x['area'], route_of(x['file']), f"`{x['file']}:{x['line']}` `{x['element']}`".replace('``', '`'), '7', x['what'], x['rule'], x['fix'], liveflag(x))
for x in F['R']:
    row(x['area'], route_of(x['file']), f"`{x['file']}:{x['line']}` {x['element']}", '1', x['what'], x['rule'], x['fix'], liveflag(x))

# PickMenu users without dim — one row per file (K3)
pm_files = os.popen("git grep -l -E '<PickMenu\\b' -- '*.tsx' | grep -v -E '\\.test\\.|/dev/'").read().split()
pm_nodim = [f for f in pm_files if not re.search(r'\bdim(=\{true\}|\s|/>)', open(f).read()) and 'pick-menu.tsx' not in f]
from_scan = __import__('importlib').import_module
def area_of(p):
    exec_ns = {}
    return AREA(p)
AREA = None
src_scan = open(f'{SP}/scan.py').read()
ns = {}
exec(src_scan.split('files = []')[0].replace("OUT = sys.argv[1]", "OUT=None"), ns)
AREA = ns['area_of']
pm_area = collections.Counter(AREA(f) for f in pm_nodim)
for f in pm_nodim:
    row(AREA(f), route_of(f), f'`{f}` <PickMenu> (no `dim`)', '4',
        'dropdown opens with no dim, no blur; page behind stays live and scrolls (PickMenu `dim = false` by default and never locks/inerts even with `dim`)',
        'House K3.1: "Every layer on top (sheet, popup, modal, dropdown/PickMenu list, menu, ⓘ sheet) draws ONE shared backdrop"; K3.2 "page behind is inert … does not scroll"',
        'Fix once in PickMenu: default `dim` on + lockPageScroll/isolateOverlay while open', 'live' if 'features' in f else 'code only')
lpm = os.popen("git grep -l '<LinkPickMenu' -- '*.tsx' | grep -v test").read().split()
for f in lpm:
    row(AREA(f), route_of(f), f'`{f}` <LinkPickMenu>', '4', 'link dropdown: no dim, no blur, no lock, page scrolls under it', 'House K3.1–K3.2', 'Fix once in link-pick-menu.tsx (shared backdrop + lock)', 'live' if 'articles' in f else 'code only')

# ---------------- scores ----------------
def frac(a, b): return f'{a} / {b}' + (f' ({round(100*a/b)} %)' if b else '')
pages_ghost = collections.Counter()
loadsrc = {}
for d, l in [(os.path.dirname(f), f) for f in os.popen("find app -name loading.tsx").read().split()]:
    t = open(l).read()
    m = re.search(r"export \{ default \} from '([^']+)'", t)
    if m:
        tgt = os.path.normpath(os.path.join(d, m.group(1))) + '.tsx'
        t = open(tgt).read() if os.path.exists(tgt) else t
    loadsrc[d] = bool(re.search(r'\bGhost\b|\bSk\b|SkSection|skeletons', t))
pages = [p for p in os.popen("find app -name page.tsx").read().split() if AREA(p)]
pg_tot = collections.Counter(); pg_true_ghost = collections.Counter()
for p in pages:
    a = AREA(p); pg_tot[a] += 1
    cur = os.path.dirname(p)
    while cur.startswith('app'):
        if cur in loadsrc:
            if loadsrc[cur]: pages_ghost[a] += 1
            break
        cur = os.path.dirname(cur)

pm_users_area = collections.Counter(AREA(f) for f in pm_files)
score_rows = []
for a in AREAS:
    pr = g('pressables', a) - g('press_optout', a)
    score_rows.append([a,
        frac(g('press_ok', a), pr) if pr else '—',
        str(g('own_press', a)),
        frac(pages_ghost[a], pg_tot[a]) if pg_tot[a] else '—',
        frac(g('overlays', a) - g('overlay_gap', a), g('overlays', a)) if g('overlays', a) else '—',
        frac(pm_users_area[a] - pm_area[a], pm_users_area[a]) if pm_users_area[a] else '—',
        frac(g('details', a) - g('details_snap', a), g('details', a)) if g('details', a) else '—',
        frac(g('expanders', a) - g('expander_snap', a), g('expanders', a)) if g('expanders', a) else '—',
        frac(g('waapi_files', a) - g('waapi_noguard', a) + g('raf_files', a) - g('raf_noguard', a), g('waapi_files', a) + g('raf_files', a)) if (g('waapi_files', a) + g('raf_files', a)) else '—',
        str(g('tw_loop', a) + g('infinite', a)),
        str(g('layout_transition', a) + g('layout_keyframes', a)),
        str(g('raw_time', a) + g('raw_bezier', a)),
    ])
hdr = ['Area', '1 · Controls the press reaches', '1 · Own competing press', '3 · Pages with a Sk/Ghost loading', '4 · Hand-made pop-ups that meet K3 + motion', '4 · PickMenu files that dim', '5 · `<details>` that animate', '5 · Expand toggles that animate', '6 · Script motion that respects reduced', '7 · Infinite loops (sites)', '7 · Layout-property animations', 'Raw timings / curves off-token']
def table(h, rs):
    out = '| ' + ' | '.join(h) + ' |\n|' + '---|' * len(h) + '\n'
    for r in rs: out += '| ' + ' | '.join(str(c).replace('|', '\\|').replace('\n', ' ') for c in r) + ' |\n'
    return out

home = live['/|light']
press_live = home['press']
live_trans = home['transitions']
by_check = collections.Counter(r[3] for r in rows)
by_area = collections.Counter(r[0] for r in rows)

md = []
md.append('# Motion coverage audit — is the whole app fully animated? (6 Dec 2026)\n')
md.append('> **READ-ONLY CHECKER. PLAN ONLY.** Owner, 6 Dec: *"we only plan now… we do not change them instantly."* Nothing in the app was changed. '
          'Measured against `setnayan-platform` `origin/main` @ `6a3d5073a`, which `/api/health` reported live (`"version":"6a3d507"`) during the live pass on 5–6 Dec 2026.\n')
md.append('**Rules used (quoted, never invented):** specs `MOTION_STANDARD_2026-11-18.md` (§0 combined press, §2 tokens, §3 house rules, §4–§6 the named motions) · '
          '`HOUSE_DESIGN_STANDARD_2026-11-20.md` (D1 presses, E motion, F1 Ghost skeletons, **K3** layers dim · blur · lock · tap-outside) · '
          '`DARK_MODE_STANDARD_2026-11-20.md`. Where a row is my judgement and not a rule, it says **opinion**.\n')
md.append('**How:** Pass 1 = a scanner over every `.tsx` / `.ts` / `.css` under `apps/web/{app,components,lib}` (tests, `app/dev/**`, `app/api/**` and `*.lab.tsx` excluded; '
          f"{s1['nfiles']} files), with every hit class spot-checked by hand and the false-positive classes removed (see *Method and limits*). "
          'Pass 2 = Playwright on https://setnayan.com, **signed out**, 375 × 812 touch, light, dark (`sn-theme=dark` cookie) and `prefers-reduced-motion: reduce`, on 14 public pages; '
          'computed styles, `document.getAnimations()`, a real `pointerdown` on a control, and opening every menu/ⓘ/dropdown found (never a submit, save, pay, send or delete). '
          '**No test-account password was given, so every signed-in row (couple, supplier, coordinator/team, admin, and guest pages behind a code) is "code only".**\n')

md.append('## 1 · Coverage score per area\n')
md.append(table(hdr, score_rows))
md.append('\n*Reading it:* "Controls the press reaches" counts JSX `<button>`, `<a href>`, `<Link>`, `ActionButton`, `[role=button]` (all reached by the ONE delegated `PressFeel` listener) against everything a person can press — including `<div onClick>`, `<span onClick>`, `role=tab/option/menuitem` divs and `<label class="cursor-pointer">` rows, which `PRESS_TARGETS` never matches. '
          '"Shared" = `app/_components`, `components/`, `lib/`, `app/globals.css` — those parts appear on screens in every area. '
          f"Live, signed out: the press is **on every boxed control** on the 14 public pages (a `pointerdown` plays `scale 1 → 0.97` in **{press_live['down'][0]['dur']} ms {press_live['down'][0]['ease']}**, release `0.97 → 1` in **{press_live['up'][0]['dur']} ms {press_live['up'][0]['ease']}**) — but the CSS half of the same press still runs the retired value (see gap #1).\n")
md.append(f"\nTotals: **{len(rows)} gap rows** (check 1: {by_check['1']} · 2: {by_check['2']} · 3: {by_check['3']} · 4: {by_check['4']} · 5: {by_check['5']} · 6: {by_check['6']} · 7: {by_check['7']}). "
          f"By area: " + ' · '.join(f'{a} {by_area[a]}' for a in AREAS) + '.\n')

open(f'{SP}/report_head.md', 'w').write('\n'.join(md))
json.dump({'rows': rows, 'pm_nodim': len(pm_nodim), 'pm_files': len(pm_files), 'pm_area': pm_area, 'live_trans': live_trans}, open(f'{SP}/rows.json', 'w'))
print(len(rows), by_check, by_area, len(pm_nodim), len(pm_files))
print('\n'.join(md)[:3000])

# ================= part 2 =================
HUB = re.compile(r'@keyframes (el-|hub-|love-|std|rsvp-|sn-fx-)|app/\[slug\]/_components/(save-the-date|our-love)|lib/(rsvp-look|ambient-effects)')
rows2 = []
for r in rows:
    area, page, el, chk, what, rule, fix, lv = r
    if chk == '7' and re.search(r'step-end|give-up', el): continue  # waits, not motions (F1 "Gives up gracefully after 12 s")
    if HUB.search(el):
        what += ' — **guest Event Hub / couple-picked effect: §1 "Out of scope: the couple\'s own Event Hub motion"; listed for cost only**'
    rows2.append((area, page, el, chk, what, rule, fix, lv))
rows = rows2
by_check = collections.Counter(r[3] for r in rows); by_area = collections.Counter(r[0] for r in rows)

def ov(f):
    for x in F['4']:
        if x['file'] == f: return ', '.join(x.get('missing', []))
    return ''

top20 = [
 ('shared (every screen)', '`app/globals.css` universal press rule (`button, [role=button], a[href] … { transition: scale 0.13s cubic-bezier(0.2, 0.7, 0.2, 1), filter 0.13s ease }`)', '1',
  f"The CSS half of EVERY press — and the `:active` dim it plays — still runs the retired 130 ms `cubic-bezier(.2,.7,.2,1)`. Live on `/`: {live_trans.get('scale 0.13s cubic-bezier(0.2, 0.7, 0.2, 1), filter 0.13s', 0)} of {home['boxPress']} boxed controls report it; under reduced motion it is the ONLY press (the JS dip stands down).", 'live'),
 ('shared (every screen)', '`--sn-ease` token in `app/globals.css` `:root` = `cubic-bezier(.2,.7,.2,1)`', '1 · 7',
  f"The old house curve is still a live token; {tot('var_sn_ease')} `var(--sn-ease)` reads (+{tot('var_sn_ease_out')} `--sn-ease-out`, +{tot('var_dur_enter')} `--sn-dur-enter` 640 ms) inherit a curve and a speed the standard retired. Live: `getComputedStyle(html).--sn-ease` = `cubic-bezier(.2,.7,.2,1)`.", 'live'),
 ('couple · supplier · admin · coordinator · public · guest', '`PickMenu` (`app/dashboard/[eventId]/website/editor/_components/pick-menu.tsx`) — `dim = false` default; no lock / inert even with `dim`', '4',
  f"{len(pm_nodim)} of {len(pm_files)} files that draw a PickMenu open a list with NO dim, NO blur, the page behind live and scrolling. Live on `/features` (\"Who are you\"): list opens (Pop: opacity 200 Settle + scale on the Spring — the motion is right), `scrim=none`, `main` not inert, the page scrolled 400 px under the open list.", 'live'),
 ('public · couple · supplier', '`LinkPickMenu` (`app/_components/link-pick-menu.tsx`)', '4',
  f"Same as PickMenu, {len(lpm)} files. Live on `/articles` (Tag, Sort): no scrim, no blur, page scrolls under it; tap-outside and Esc do close it.", 'live'),
 ('shared (every press)', '`app/_components/press-feel.tsx` `SPRING = \'cubic-bezier(.34,1.56,.64,1)\'`', '1',
  'The release plays the cubic FALLBACK, never the house Spring `--sn-m-spring` (`linear()`, 27 stops). Live: release easing `cubic-bezier(0.34, 1.56, 0.64, 1)` on every page. Rule: §2 "Spring: a real spring as `linear()` … fallback … under `@supports not`".', 'live'),
 ('guest', 'Guest pages with no `loading.tsx` anywhere up the tree', '3',
  f"{g('pages_no_loading','guest')} of {pg_tot['guest']} guest routes (`/[slug]/*`, `/papic/*`, `/i/*`, `/wall`, `/live`…) have no loading state at all — the guest taps, the old screen freezes, then the new one pops. The guest moment is the growth engine (North Star).", 'code only'),
 ('public', '40 public `loading.tsx` that `return null`', '3',
  'Deliberate (each says a skeleton would "flash a second set of furniture"), and right for static pages (House H5). But `/explore`, `/suppliers`, `/articles` and `/marketplace` are dynamic: House H5 "Any dynamic part … uses the Ghost skeleton". Live: a slowed nav from `/` to `/pricing` holds the old page under the top line, no Ghost.', 'live'),
 ('all signed-in', 'Ghost style (F1) — only 9 `loading.tsx` use `Ghost`', '3',
  f"{sum(pages_ghost.values())} pages have an `Sk` skeleton, but F1 decided **Ghost** (\"what is already known … shows as itself at once\"). Almost every skeleton is plain blocks; page titles and section names are drawn as grey bars instead of words.", 'code only'),
 ('couple · supplier · admin · guest', f"{tot('details_snap')} native `<details>` disclosures", '5',
  'Open and close with a snap (no Fold). Rule: §4 #9 Open "open Move 320 · panel out Quick 200 · Settle". Admin is the worst: 32 of 33.', 'code only'),
 ('couple · admin · shared', f"{tot('tw_loop:spin')} `animate-spin` + {tot('tw_loop:pulse')} `animate-pulse` sites", '3 · 7',
  'CLAUDE.md §3 "No `animate-pulse`, no spinners"; §4 #7 "spinners `sn-spin`/`sd-spin` become one" (Sheen). Each is an infinite loop on a phone. Live: `/papic` runs 4 `pulse` loops (2 s, infinite) on a 375 px phone.', 'live'),
 ('shared', '`app/_components/spotlight-tour.tsx` `.sn-spot-ring::after` / `.sn-spot-finger.tap`', '7',
  'Two infinite loops (`sn-spot-pulse` 1.4 s, `sn-spot-tap` 700 ms) while any tour shows — live on `/pricing` at 375 px. Rule: §2 "Sheen loop — the ONE allowed loop"; §4 #27 Coach marks "Move 320 · ring jumps, tip fades". **Opinion:** a pulsing ring is a second loop.', 'live'),
 ('couple', '`app/dashboard/[eventId]/guests/_components/guest-popup.tsx` (the guest card pop-up)', '4',
  'Own `aria-modal` dialog: ' + ov('app/dashboard/[eventId]/guests/_components/guest-popup.tsx') + '. Guests is the couple\'s busiest page. Rule K3.2 + §5 #31 Side peek (a person\'s card).', 'code only'),
 ('couple', '`app/dashboard/[eventId]/launch/_components/add-part-sheet.tsx` · `details-march-tray.tsx` · `studio/mood-board/_components/colour-picker-sheet.tsx`', '4',
  'Three Studio sheets hand-rolled: no scroll lock, page not inert, no Escape (colour picker: no enter motion either). Rule K3.2–K3.3, §4 #2 Stack.', 'code only'),
 ('couple · guest', '`app/dashboard/(account)/life-flash/_components/flash.tsx` · `app/dashboard/[eventId]/website/_components/hub-draft-bar.tsx` · `app/[slug]/_components/save-the-date-film.tsx`', '4',
  'Own modal layers with no shared backdrop and no lock/inert (save-the-date film: also no Esc, no tap-outside). Rule K3.1–K3.3.', 'code only'),
 ('shared (chat: couple + supplier)', '`app/_components/chat-send-form.tsx` · `chat/chat-blocker.tsx` · `chat/decision-panel.tsx`', '4',
  'Chat layers: own dark without blur; send-form layer has no lock and no tap-outside. Rule K3.1, K3.3.', 'code only'),
 ('public · couple · supplier', f"{sum(1 for x in F['6'] if 'requestAnimationFrame' in x['element'])} script tweens + {tot('smooth_noguard')} `behavior:'smooth'` scrolls with no reduced-motion check", '6',
  'The global `@media (prefers-reduced-motion: reduce)` freeze only reaches CSS. `requestAnimationFrame` tweens and `scrollTo({behavior:\'smooth\'})` keep moving. Rule §3.8 "Every motion has a reduced-motion fallback".', 'code only'),
 ('shared', '`app/_components/search-grows.ts` (3 × `element.animate()`, no reduced check) + `lib/monogram-studio/choreography.ts`', '6',
  'The ONE thumb-row search grow plays its width/spring under reduced motion. Rule §9 "Reduced motion: at once."', 'code only'),
 ('couple · admin · supplier · shared', f"{tot('search_own')} own search `<input>`s", '2',
  'Always-open search boxes, not the icon that grows into the row. Rule §9 "Search grows from the icon to the full row … Every thumb-row search inherits it". (Discover keeps its full box by rule.)', 'code only'),
 ('shared · couple · guest', f"{tot('layout_keyframes')} keyframes + {tot('layout_transition')} transitions on layout/paint properties", '7',
  'e.g. `hub-prog-seg` animates `margin-inline` and `el-in-mix` animates `filter` — both loaded on every public page (live CSSOM); `ag-slide` animates `left` (supplier analytics); plus `transition-all` and `transition: width/height/max-height` sites. Rule §3.2 "Transform and opacity only".', 'live'),
 ('shared · couple · guest', f"{len([r for r in rows if r[3]=='7' and 'longer than Rise' in r[4]])} timings over Rise 700", '7',
  'e.g. `award.module.css` `.awSky2` 140 s, `wall-tile-enter` 2 s, `gs-lit` 1.8 s (guests), `sn-veil-lift` 1.5 s + 1.9 s delay. Rule §2 "5 speeds + 1 loop". (Seat glide and walk-to-seat are named exceptions and are excluded.)', 'code only'),
]

wins = [
 ('`app/globals.css` — the universal press transition', 'every control on every screen (all areas, ~6,600 JSX controls)', 'Replace `scale 0.13s cubic-bezier(0.2,0.7,0.2,1), filter 0.13s ease` with `scale var(--sn-m-tap) var(--sn-m-settle), filter var(--sn-m-tap) var(--sn-m-settle)` (and the Release on lift). One line.'),
 ('`app/globals.css` `:root` — `--sn-ease` / `--sn-ease-out` / `--sn-dur-enter`', f"{tot('var_sn_ease') + tot('var_sn_ease_out') + tot('var_dur_enter')} token reads in ~40 files", 'Alias them to `--sn-m-settle` / `--sn-m-move` (§2 says they are "Replaced"), then retire the names.'),
 ('`PickMenu` (`…/website/editor/_components/pick-menu.tsx`)', "%d files — couple %d · supplier %d · admin %d · coordinator %d · public %d · guest %d · shared %d" % (len(pm_files), pm_users_area["couple"], pm_users_area["supplier"], pm_users_area["admin"], pm_users_area["coordinator/team"], pm_users_area["public"], pm_users_area["guest"], pm_users_area["shared"]), 'Default `dim` on; while open call `lockPageScroll()` + `isolateOverlay()` (the same pair `useModalA11y` uses) — K3.1–K3.2 everywhere at once.'),
 ('`app/_components/link-pick-menu.tsx`', f'{len(lpm)} files (articles, explore filters, supplier lists)', 'Same fix as PickMenu.'),
 ('`app/_components/press-feel.tsx`', 'every press release', 'Read `--sn-m-spring` (the `linear()` Spring) instead of the hard-coded cubic fallback; keep the fallback only under `@supports not`.'),
 ('`components/skeletons/index.tsx` (`Sk`, `Ghost`)', f"{sum(pages_ghost.values())} pages already on `Sk`", 'Make the common page skeletons draw the known words (masthead title, section names) as text — Ghost per F1 — so every `loading.tsx` upgrades without being touched.'),
 ('A guest-route `loading.tsx` at `app/[slug]/loading.tsx` (+ `app/papic/`)', f"{g('pages_no_loading','guest')} guest pages", 'One Ghost boundary per guest root covers every child route.'),
 ('`app/_components/fold.tsx` → used for `<details>`', f"{tot('details_snap')} `<details>` in ~107 files", 'A `.sn-fold-details` rule (transform/opacity per §4 #9) or swapping to `Fold` gives Open its motion everywhere.'),
 ('`app/_components/submit-button.tsx` + `components/sd-loader`', f"{tot('tw_loop:spin')} `animate-spin` sites", 'Route every hand-made spinner through the one Busy pattern (§5 #35); the rest become `Sk`.'),
 ('`lib/motion-table.ts` — a `reducedNow()`-aware `smoothScroll()` + `tween()` helper', f"{tot('smooth_noguard')} smooth scrolls + {sum(1 for x in F['6'] if 'requestAnimationFrame' in x['element'])} rAF tweens", 'One helper that jumps when reduced; adopt per file.'),
]

md = [open(f'{SP}/report_head.md').read()]
md.append('\n## 2 · The 20 worst gaps\n')
md.append(table(['#', 'Area', 'Where', 'Check', 'What is missing or wrong', 'Live?'], [[i + 1, a, w, c, t, l] for i, (a, w, c, t, l) in enumerate(top20)]))
md.append('\n## 3 · Biggest wins — one shared fix covers the most screens\n')
md.append(table(['#', 'Shared part', 'Reach', 'The one change'], [[i + 1, a, b, c] for i, (a, b, c) in enumerate(wins)]))

md.append('''
## 4 · What already works (verified, so nobody re-does it)

- **The press reaches almost everything.** One delegated `PressFeel` listener (`app/_components/press-feel.tsx`, `PRESS_TARGETS`) presses every `button`, `[role=button]`, `a[href]` drawn as a box, `summary` and input button. Live: Tap 100 ms ease-out to 0.97, back in Release 280 ms, on every public page; nothing presses under reduced motion except the dim.
- **`Sheet`** (`app/_components/sheet.tsx`) meets K3 and Stack in full: grows from the pressed control (Move 320, three steps 40 ms apart, close = mirror at 80 %), slides in from its edge otherwise (Spring for a foot sheet, Settle for a drawer), scrim Quick 200 on Settle, `useModalA11y` → `lockPageScroll` + `isolateOverlay` (inert) + Esc + focus return, `useBackCloses`, 120 ms cross-fade under reduced motion. `RiseScreen`, `InspectorSheet`, `Explain`/ⓘ, `ConfirmDialog` share the same lock.
- **The one scrim** (`OverlayBackdrop`, `.sn-popup-dark`, `lib/scrim.ts`): `--sn-scrim` ink 42 % + `--sn-scrim-blur` 6 px (live: `rgb(44 42 41/0.42)`, `blur(6px)`), never pressed, only one blur at a time.
- **Front-door Menu drawer** (live, `/`): `.fd-scrim.sn-popup-dark` with blur, page behind `inert`, Esc closes. Gaps: no scroll lock (`body` stays `position: static`), and it opens in Quick 200 (`--sn-dur-control`) where a drawer is Stack, Move 320 — see rows.
- **Toast** comes from the bottom (`peek-toast.tsx`, held by `lib/the-toast-rises-from-the-bottom.test.ts`) — the scanner's "PeekToast" hits were dropped as false positives.
- **Reduced motion, CSS side:** the global freeze in `app/globals.css` works — live, every public page ran **0 infinite animations** under `prefers-reduced-motion: reduce` (vs 2 on `/pricing` and 4 on `/papic` without it).
- **Tokens exist and are right:** `--sn-m-tap/quick/release/move/rise/sheen`, `--sn-m-settle`, `--sn-m-spring` (`linear()`), mirrored in `lib/motion-table.ts`, fenced by `scripts/lint-motion-raw.mjs` (baseline 168 files / 1,253 raw values, may only shrink).

## 5 · Live pass notes (signed out, 375 × 812 touch)

- Pages: `/ /explore /suppliers /pricing /for-suppliers /for-coordinators /features /articles /about /login /help /papic /seat-plan /budget`.
- **Dark:** public pages stay light with the `sn-theme=dark` cookie — by design: `lib/appearance.ts` `DARK_READY` lists the screens dark has reached, and the public pages are not on it. Pop-up dark checks are therefore **code only** everywhere (the "dark-safe surface" column flags a hard-coded `bg-white` / `#fff` inside a pop-up file).
- **Cursor without a press (public):** `/features` draws 51 `<div class="door">` with `cursor: pointer` for features that have no page (`app/features/_sections/_Story.tsx`, `s.door` on a `div`) — they look pressable, do nothing and never press. **Opinion** (a wiring item more than motion).
- **Loaded keyframes that animate layout/paint (CSSOM, every public page):** `alaala-gradient-breathe:filter`, `el-fx-develop:filter`, `hub-in-mix/hub-out-mix/el-in-mix/el-in-mix-p/el-out-mix:filter`, `hub-prog-seg:margin-inline-*` (318 keyframes ship in the one stylesheet).
- Screenshots (375, scale 1) are in `shots/` beside this file: home, explore, pricing, suppliers light/dark-cookie, the home Menu drawer open, the pricing ⓘ open, and a slowed navigation at 600 ms.

## 6 · Conflicts found in the standards (listed, not resolved)

1. **Press timing:** MOTION §4 row 1 still reads "dip Tap 120 · let go Rise 700", while MOTION §0 ("these win") and HOUSE D1/E3 say **Tap 100 in, Release 280 back**. The code follows §0. §4 row 1 should be corrected in the corpus.
2. **PickMenu on a phone:** HOUSE D2 says "Phone: rises as a sheet; desktop: list under the button"; the shipped `pickOpensAsSheet` opens a sheet only inside a sheet context, so at 375 px the list drops under its button (live, `/features`). Either the rule or the component should move.
3. **Celebrate moments vs K3:** the award full-screens (`app/_components/award/*`) are native `<dialog>`s with a transparent `::backdrop` and their own full-bleed paint. K3 names "sheet, popup, modal, dropdown, menu, ⓘ sheet" — it does not say whether a Celebrate takeover counts. Rows mark them **opinion**.
4. **Loops:** §2 allows ONE loop (Sheen) and §6 #43 Drift on desktop; the spotlight-tour ring pulse and the finger tap are loops the standard never named.

## 7 · Method and limits

- The scanner is heuristic (regex + a small JSX tag reader). Every finding class was spot-checked; known false-positive classes were removed: `onClick` that only stops propagation, `aria-hidden` drag handles, `role="dialog"` on inline/sticky panes, selector strings, award dialogs opened by `award/shared.ts` `showModal()` (native lock/inert/Esc), re-exported `loading.tsx`, `PeekToast` (already bottom), skeleton "give up" waits (`step-end`, 12 s — F1 asks for them).
- "Pages with a Sk/Ghost loading" follows the nearest `loading.tsx` up the folder tree (Next.js behaviour); a page can still stream sections whose own `Suspense` fallback is blank (counted separately in check 3 rows).
- "Expand toggles that animate" only proves a shared Fold/motion is present in the file, not that this toggle uses it.
- The Pop/Stack *timings* inside each hand-made pop-up were not measured one by one; the rows say "enter/exit motion" only when the file has none at all.
- Raw timing counts here (sites in `transition`/`animation` declarations) differ slightly from `scripts/motion-raw.baseline.json` (1,253) — use the baseline as the gate.
- Signed-in areas were never opened (no test password). Nothing was clicked that submits, saves, pays, sends or deletes.
''')


K3R = 'House K3.1–K3.3 (dim + blur, inert, no scroll under the layer, tap-outside / Esc close)'
rows.append(('public', '/ (every public page, front door)', '`app/_components/frontdoor/front-door.css` `.fd-scrim` / `fd-drawer-in` (Menu drawer)', '4',
  'no scroll lock: `body` stays `position: static` while the drawer is open and the shell never calls lockPageScroll() (K3.2: the page must not scroll under a layer); opens in Quick 200 (`var(--fd-drawer-ms, var(--sn-dur-control))`) where a drawer is a sheet (Stack, Move 320)',
  K3R + '; Motion §4 #2 Stack "Move 320 open/close"', 'lockPageScroll() while railOpen; time the drawer on --sn-m-move', 'live'))
rows.append(('public', '/features', '`app/features/_sections/_Story.tsx` `<div className={s.door}>` (51 on the page)', '1',
  '`cursor: pointer` on a feature row that has no page — looks pressable, never presses, does nothing (**opinion**: wiring more than motion)',
  'House D1 "A press answers within ~100 ms"', 'Draw it as a non-control (no pointer cursor) or give it a real door', 'live'))
rows.append(('shared', 'every tour (live on /pricing)', '`app/_components/spotlight-tour.tsx` `sn-spot-pulse` / `sn-spot-tap`', '7',
  'two infinite loops while a tour shows (1.4 s ring pulse, 700 ms finger tap), running on a 375 px phone',
  'Motion §2 "Sheen loop 1.4 s linear — the ONE allowed loop"; §4 #27 Coach marks', 'One Move 320 ring settle; finger taps a fixed count (**opinion**)', 'live'))

by_check = collections.Counter(r[3] for r in rows); by_area = collections.Counter(r[0] for r in rows)
rules = {}
for r in rows:
    rules.setdefault(r[5], f'S{len(rules)+1}')
rows = [(a, p, e, c, w, rules[ru], fx, lv) for (a, p, e, c, w, ru, fx, lv) in rows]
md[0] = re.sub(r'Totals: \*\*\d+ gap rows\*\*.*?\n', 'Totals: **%d gap rows** (' % len(rows) + ' · '.join('check %s: %d' % (k, by_check[k]) for k in '1234567') + '). By area: ' + ' · '.join('%s %d' % (a, by_area[a]) for a in AREAS) + '.\n', md[0], flags=re.S)
md.append('\n## 8 · Standard rules cited in the rows (legend)\n')
md.append(table(['Code', 'Rule, quoted'], [[v, k] for k, v in rules.items()]))
md.append(f'\n## 9 · Every gap, one row each ({len(rows)} rows)\n')
md.append('Columns: area · page (route, or the shared part) · element (`file:line`) · check # · what is missing or wrong · the standard rule · suggested fix · live / code only. '
          'Sorted by check, then area. "shared" rows are components every area draws.\n')
order = {a: i for i, a in enumerate(AREAS)}
rows.sort(key=lambda r: (r[3], order.get(r[0], 9), r[1], r[2]))
for chk, title in [('1', 'Check 1 · Buttons and press'), ('2', 'Check 2 · Icons'), ('3', 'Check 3 · Loading'), ('4', 'Check 4 · Pop-ups, sheets, dialogs, menus'),
                   ('5', 'Check 5 · Page and list changes'), ('6', 'Check 6 · Reduced motion'), ('7', 'Check 7 · Cost (loops, layout properties, long timings)')]:
    rs = [r for r in rows if r[3] == chk]
    md.append(f'\n### {title} — {len(rs)} rows\n')
    md.append(table(['Area', 'Page', 'Element', '#', 'What is missing or wrong', 'Standard rule', 'Suggested fix', 'Live?'], [list(r) for r in rs]))

open(f'{SP}/report.md', 'w').write('\n'.join(md))
print('rows', len(rows), by_check, 'bytes', len('\n'.join(md)))
