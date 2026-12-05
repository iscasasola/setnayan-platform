#!/usr/bin/env python3
"""Overlays (check 4), loading (3), icons (2), page/list changes (5). Run from apps/web."""
import os, re, json, sys, collections
sys.path.insert(0, os.path.dirname(__file__))
exec(open(os.path.join(os.path.dirname(__file__), 'scan.py')).read().split('F = collections.defaultdict(list)   # findings by check')[0].replace("OUT = sys.argv[1]", "OUT = None"))
OUT = sys.argv[1]
F = collections.defaultdict(list); C = collections.defaultdict(collections.Counter)
def ln(t, i): return t.count('\n', 0, i) + 1
def add(check, f, line, element, what, rule, fix, **extra):
    F[check].append(dict(area=area_of(f), file=f, line=line, element=element, what=what, rule=rule, fix=fix, **extra))

K3 = 'House K3: "Every layer on top … draws ONE shared backdrop: dim … plus a blur" · "The page behind is inert … does not scroll under the layer" · "Tapping the backdrop closes the top layer, as Esc and the back gesture do"'
STACK = 'Motion §4 #2 Stack "Move 320 open/close · open Spring · close+dim Settle"; #3 Scrim "Quick 200"'
PRIMS = ('app/_components/sheet.tsx', 'app/_components/overlay-backdrop.tsx', 'app/_components/rise/', 'app/_components/confirm-dialog.tsx',
         'app/_components/inspector/', 'pick-menu.tsx', 'pick-menu-place', 'app/_components/explain', 'app/_components/info-tip',
         'components/sd-loader/', 'app/_components/toast/')

for f, t in src.items():
    a = area_of(f)
    if a is None or not f.endswith('.tsx'): continue
    # ---------------- CHECK 4: overlays ----------------
    hit = None
    for tag, body, idx in jsx_tags(t):
        modal = re.search(r'aria-modal=(?:["\']true["\']|\{true\})', body) or (tag == 'dialog')
        isdlg = re.search(r'role=["\'](?:alert)?dialog["\']', body)
        fixed_here = re.search(r'\bfixed\b', body) and re.search(r'inset-0|inset-x-0|bottom-0|top-0', body)
        ctx = t[max(0, idx - 700):idx]
        fixed_near = re.search(r'\bfixed inset-0\b|createPortal', ctx)
        scrim = re.search(r'\bfixed inset-0\b', body) and re.search(r'\bbg-(?:black|ink|espresso|neutral|stone|gray|zinc|slate)[\w/\[\].-]*|backdrop-blur', body)
        if modal or (isdlg and (fixed_here or fixed_near)) or scrim:
            hit = (tag, idx, 'native <dialog>' if tag == 'dialog' else ('modal dialog' if (modal or isdlg) else 'fixed scrim overlay')); break
    if hit and not any(p in f for p in PRIMS):
        tt = t
        for mm in re.finditer(r"import\s+\w+\s+from\s+['\"](\.{1,2}/[^'\"]+\.module\.css)['\"]", t):
            pth = os.path.normpath(os.path.join(os.path.dirname(f), mm.group(1))).replace('\\', '/')
            tt += src.get(pth, '')
        C['overlays'][a] += 1
        native = 'showModal' in tt
        uses_shared_backdrop = bool(re.search(r'OverlayBackdrop|sn-popup-dark|--sn-scrim|<Sheet\b|useModalA11y', tt))
        dim = uses_shared_backdrop or bool(re.search(r'bg-(?:black|ink|espresso|neutral|stone|gray|zinc|slate)/|bg-\[rgba?\(|background(?:-color)?:\s*rgba?\(|::backdrop', tt))
        blur = bool(re.search(r'OverlayBackdrop|sn-popup-dark|--sn-scrim-blur|<Sheet\b|backdrop-blur|backdropFilter|backdrop-filter', tt))
        lock = bool(re.search(r'useModalA11y|lockPageScroll|isolateOverlay|inertBehind|<Sheet\b', tt)) or native
        inert = bool(re.search(r'useModalA11y|isolateOverlay|inertBehind|\binert\b|<Sheet\b', tt)) or native
        esc = bool(re.search(r"Escape|useModalA11y|useBackCloses|<Sheet\b", tt)) or native
        outside = bool(re.search(r'OverlayBackdrop|<Sheet\b|pickPressOutside|onClick=\{(?:onClose|close|onDismiss|dismiss|\(\)\s*=>\s*(?:set\w*\((?:false|null)\)|onClose\(\)|close\(\)|onDismiss\(\)))\}|e\.target\s*===\s*e\.currentTarget', tt))
        motion = bool(re.search(r'animate-\[|animation|sn-fade|\btransition\b|transition-|\.animate\(|starting:|@starting-style|sn-[\w-]*(?:in|up|rise|enter)\b|data-\[state|<Sheet\b', tt))
        darkbad = bool(re.search(r'(?<![\w:-])bg-white(?![\w/-])|#fff\b|#ffffff', tt, re.I))
        missing = [n for n, ok in [('shared backdrop', uses_shared_backdrop), ('dim', dim), ('blur', blur), ('scroll lock', lock), ('inert behind', inert),
                                    ('Escape', esc), ('tap-outside close', outside), ('enter/exit motion', motion), ('dark-safe surface', not darkbad)] if not ok]
        if not uses_shared_backdrop: C['overlay_own_scrim'][a] += 1
        for n in missing: C['overlay_miss:' + n][a] += 1
        if missing:
            C['overlay_gap'][a] += 1
            add('4', f, ln(t, hit[1]), 'hand-rolled ' + hit[2], 'missing: ' + ', '.join(missing), K3 + '; ' + STACK,
                'Rebuild on <Sheet> (or wrap with <OverlayBackdrop> + useModalA11y)', missing=missing)
    # menus / popovers that do not dim (K3 says dropdowns and menus dim too)
    for m in re.finditer(r'role=["\'](menu|listbox)["\']', t):
        if any(p in f for p in PRIMS): break
        if not re.search(r'PickScrim|OverlayBackdrop|sn-popup-dark|<Sheet\b', t):
            C['menu_nodim'][a] += 1
            add('4', f, ln(t, m.start()), f'role="{m.group(1)}" popover', 'own menu/list with no shared backdrop (no dim, no blur, page behind stays live)', K3 + '; Motion §4 #19 Pop "open Quick 200 · close Tap 120 fade"',
                'Use PickMenu / LinkPickMenu (PickScrim) or Sheet', missing=['dim', 'blur', 'inert behind'])
        break
    # toasts outside the one toast
    if re.search(r'role=["\'](?:status|alert)["\']', t) and re.search(r'fixed[^"\']{0,80}(?:bottom|top)-', t) and 'app/_components/toast/' not in f:
        if re.search(r'toast|Toast|undo|Undo|Saved|saved', t):
            C['own_toast'][a] += 1
            m = re.search(r'role=["\'](?:status|alert)["\']', t)
            add('5', f, ln(t, m.start()), 'own fixed toast', 'a toast drawn outside toast-provider (own position / own timing)', 'Motion §4 #5 Toast "from the bottom · in Move 320 · out Quick 200 · in Spring · out Settle"', 'useToast() from app/_components/toast')
    if re.search(r'from\s+[\'"][^\'"]*peek-toast[\'"]|<PeekToast', t):
        C['peek_toast'][a] += 1
        m = re.search(r'peek-toast|PeekToast', t)
        add('5', f, ln(t, m.start()), 'PeekToast', 'top peek-toast — retired direction (toasts come from the bottom)', 'Motion §4 #5: replaces "top peek-toast slide (PEEK_TOAST_SLIDE)"', 'useToast() bottom toast')

    # ---------------- CHECK 2: icons ----------------
    for m in re.finditer(r'<(ChevronDown|ChevronUp|ChevronRight)\b[^>]*>', t):
        body = m.group(0)
        C['chevrons'][a] += 1
        if 'rotate' in body or 'aria-expanded' in t[max(0, m.start() - 1500):m.start()]:
            C['chevron_expand'][a] += 1
            if 'rotate' in body and not re.search(r'transition|sn-chev|motion', body):
                C['chevron_snap'][a] += 1
                add('2', f, ln(t, m.start()), m.group(1) + ' (rotate, no transition)', 'chevron flips with a snap on expand', 'Motion §4 #9 Open "open Move 320 · panel out Quick 200 · Settle" (the chevron turns with the panel)', 'transition-transform duration-[var(--sn-m-move)] ease-[var(--sn-m-settle)]')
            elif 'rotate' not in body and re.search(r'\?\s*<Chevron(Up|Down)|<Chevron(Up|Down)[^>]*\/>\s*\)\s*:\s*\(?\s*<Chevron', t[m.start() - 200:m.end() + 200]):
                C['chevron_swap'][a] += 1
                add('2', f, ln(t, m.start()), 'ChevronUp/ChevronDown swap', 'icon swapped (no turn) on expand — a snap', 'Motion §4 #9 Open', 'One chevron that rotates on transform')
    for m in re.finditer(r'<Heart\b[^>]*>', t):
        C['hearts'][a] += 1
        if not re.search(r'sn-heart|pop|animate|transition', m.group(0)):
            C['heart_still'][a] += 1
    for m in re.finditer(r'<Bell\b', t):
        C['bells'][a] += 1
    for m in re.finditer(r'role=["\']switch["\']', t):
        C['switches'][a] += 1
        if 'switch-track' not in f and 'SwitchTrack' not in t:
            C['switch_own'][a] += 1
            add('2', f, ln(t, m.start()), 'role="switch" (own)', 'hand-made switch — not the shared SwitchTrack knob (Tick: knob Rise 700 Spring)', 'Motion §4 #21 Tick "✓ Quick 200 · knob Rise 700 · Spring · fill colour Settle"', 'Use SwitchTrack (app/_components/switch-track.tsx)')
    for m in re.finditer(r'type=["\']checkbox["\']', t):
        C['checkboxes'][a] += 1
    for m in re.finditer(r'<input\b[^>]*(?:type=["\']search["\']|placeholder=["\']Search)[^>]*>', t, re.S):
        C['search_inputs'][a] += 1
        if not re.search(r'search-grows|SearchAdd|SearchBox|ThumbRow|searchGrows|useSearchGrow', t) and 'search-box' not in f and 'search-add' not in f:
            C['search_own'][a] += 1
            add('2', f, ln(t, m.start()), 'own search <input>', 'search field that does not grow from its icon (always-open box, no Row-field motion)', 'Motion §9 "Search grows from the icon to the full row … Move 320 · Spring … fold Quick 200 · Settle" (Discover keeps its full box)', 'search-add / search-box via ThumbRow (search-grows.ts)')
    for m in re.finditer(r'<SlidersHorizontal\b|<ArrowUpDown\b|<ArrowDownUp\b', t):
        C['sort_icons'][a] += 1
        if 'SortFace' not in t and 'sort-face' not in f:
            C['sort_own'][a] += 1

    # ---------------- CHECK 5: page / list changes ----------------
    for m in re.finditer(r'role=["\']tablist["\']', t):
        C['tablists'][a] += 1
        if not re.search(r'PillSelector|PillThumb|pill-thumb|PillTrack', t) and 'pill-' not in f:
            C['tablist_own'][a] += 1
            add('5', f, ln(t, m.start()), 'own role="tablist"', 'own tab bar — no travelling thumb (Highlight) and content swaps with a snap', 'Motion §5 #36 Highlight "Rise 700 · Spring (thumb)"; §4 #16 Enter (tab content) "old out Tap 120 · new in Move 320, 8 px"', 'PillSelector (pill-thumb) — "the 15 own role=tablist bars → the one segmented control"')
    for m in re.finditer(r'<details\b', t):
        C['details'][a] += 1
        if 'sn-acc' not in t and 'Fold' not in t:
            C['details_snap'][a] += 1
            add('5', f, ln(t, m.start()), '<details>', 'native disclosure — opens/closes with a snap', 'Motion §4 #9 Open "open Move 320 · panel out Quick 200 · Settle"', 'Fold (app/_components/fold.tsx)')
    ae = len(re.findall(r'aria-expanded', t))
    if ae:
        C['expanders'][a] += 1
        if not re.search(r'<Fold\b|sn-acc|fold\.css|useFold|Sheet|PickMenu|grid-rows|rows-move|animate|transition-\[grid|data-fold', t):
            C['expander_snap'][a] += 1
            m = re.search(r'aria-expanded', t)
            add('5', f, ln(t, m.start()), 'aria-expanded toggle', 'expand/collapse with no motion found in the file (conditional render = snap)', 'Motion §4 #9 Open "open Move 320 · panel out Quick 200"', 'Fold (app/_components/fold.tsx)')
    if re.search(r'\bdelete|remove|archive|decline', t, re.I) and re.search(r'\.filter\(\s*\(?\w+\)?\s*=>\s*\w+\.id\s*!==', t):
        C['list_removers'][a] += 1
        if not re.search(r'SwipeToDelete|delete-with-undo|rows-move|useRowsMove|leave|Leave|sn-row-out|animate', t):
            C['list_remove_snap'][a] += 1
            m = re.search(r'\.filter\(\s*\(?\w+\)?\s*=>\s*\w+\.id\s*!==', t)
            add('5', f, ln(t, m.start()), 'row removed from state', 'list row disappears (filter) with no Leave motion — the gap snaps shut', 'Motion §4 #6 Leave "slide out Quick 200 · gap closes Move 320 · Settle"', 'SwipeToDelete / delete-with-undo + rows-move')

# ---------------- CHECK 3: loading ----------------
pages = [f for f in src if f.endswith('/page.tsx') and area_of(f)]
loadings = {os.path.dirname(f): f for f in src if f.endswith('/loading.tsx')}
for p in pages:
    a = area_of(p); d = os.path.dirname(p)
    C['pages'][a] += 1
    own = loadings.get(d)
    cur = d; anc = None
    while cur.startswith('app') and anc is None:
        if cur in loadings: anc = loadings[cur]
        cur = os.path.dirname(cur)
    if own: C['pages_own_loading'][a] += 1
    elif anc:
        C['pages_inherit_loading'][a] += 1
    else:
        C['pages_no_loading'][a] += 1
        add('3', p, 1, 'no loading.tsx (none up the tree)', 'route has no loading state — the old page stays frozen then pops', 'House F1: "Every loading.tsx mirrors its loaded layout"; Motion §4 #17 Load', 'Add loading.tsx with Ghost/Sk in the page\'s real shape', kind='none')
for d, l in loadings.items():
    a = area_of(l)
    if not a: continue
    t = src[l]
    C['loadings'][a] += 1
    ghost = bool(re.search(r'\bGhost\b|\bSk\b|SkSection|skeletons|Skeleton', t))
    if ghost: C['loading_ghost'][a] += 1
    if re.search(r'\bGhost\b', t): C['loading_true_ghost'][a] += 1
    bad = []
    if re.search(r'animate-spin|Loader2|Spinner|sn-spin|sd-spin', t): bad.append('spinner')
    if re.search(r'animate-pulse', t): bad.append('animate-pulse (not the Sheen)')
    if re.search(r'Loading(?:…|\.\.\.)', t) and not ghost: bad.append('"Loading…" text only')
    if re.search(r'return\s+null', t) and not ghost: bad.append('returns null (blank)')
    if not ghost and not bad: bad.append('no shared skeleton')
    if bad:
        C['loading_bad'][a] += 1
        add('3', l, 1, 'loading.tsx', ', '.join(bad), 'House F1 "Skeleton = Ghost … grey blocks crossed by the Sheen (1.4 s)"; CLAUDE.md §3 "No animate-pulse, no spinners"', 'Rebuild with Ghost/Sk from components/skeletons', kind='loading')
for f, t in src.items():
    a = area_of(f)
    if a is None or not f.endswith('.tsx') or f.endswith('loading.tsx'): continue
    for m in re.finditer(r'>\s*(?:Loading|Naglo-load|Loading [\w ]+)(?:…|\.\.\.)\s*<', t):
        C['loading_text'][a] += 1
        add('3', f, ln(t, m.start()), m.group(0).strip('<>').strip(), '"Loading…" words as the loading state (no Ghost)', 'House F1 "Skeleton = Ghost"; Motion §4 #17 Load', 'Sk / Ghost in the section\'s shape', kind='text')
    for m in re.finditer(r'fallback=\{\s*(null|<p[^>]*>[^<]*Loading|<div\s*/>|<Loader2|<Spinner)', t):
        C['suspense_bad'][a] += 1
        add('3', f, ln(t, m.start()), 'Suspense ' + m.group(0)[:40], 'Suspense fallback is blank/spinner/words, not a Ghost — layout jumps when content lands', 'House F1 "zero layout shift; reserve the bars\' space"', 'fallback={<Sk …/>} in the section\'s shape', kind='suspense')
    for m in re.finditer(r'<Loader2\b|\banimate-spin\b', t):
        C['spinners'][a] += 1
    for m in re.finditer(r'\banimate-pulse\b', t):
        C['pulses'][a] += 1

json.dump({'findings': F, 'counts': {k: dict(v) for k, v in C.items()}}, open(OUT, 'w'), indent=1)
for k in sorted(C): print(k, dict(C[k]))
print({k: len(v) for k, v in F.items()})
