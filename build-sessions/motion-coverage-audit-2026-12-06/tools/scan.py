#!/usr/bin/env python3
"""Read-only motion-coverage scanner for apps/web (run from apps/web). Writes findings JSON to argv[1]."""
import os, re, json, sys, collections

ROOT = '.'
OUT = sys.argv[1]
SKIP_DIRS = {'node_modules', '.next', 'dev'}

def area_of(p):
    p = p.replace('\\', '/')
    if p.startswith(('app/dev/', 'app/demo-capture/', 'app/api/')): return None
    if p.startswith('app/admin/'): return 'admin'
    if re.match(r'app/vendor-dashboard/(on-the-day|team|clients)/', p) or p.startswith(('app/join/', 'app/vendor-invite/')) \
       or 'studio/papic/crew' in p or '/day-of-mode/' in p: return 'coordinator/team'
    if p.startswith(('app/vendor-dashboard/', 'app/open-shop/', 'app/vendor/')): return 'supplier'
    if p.startswith(('app/[slug]/', 'app/i/', 'app/u/', 'app/wall/', 'app/live/', 'app/papic/', 'app/panood/')): return 'guest'
    if p.startswith(('app/dashboard/', 'app/onboarding/', 'app/(hub)/dashboard/', 'app/host/', 'app/pay/', 'app/receipts/',
                     'app/site-editor/', 'app/proposals/', 'app/login/', 'app/signup/', 'app/forgot-password/', 'app/reset-password/', 'app/auth/')):
        return 'couple'
    if p.startswith('app/'):
        rest = p[4:]
        if '/' not in rest: return 'shared'  # app/globals.css, app/layout.tsx …
        if rest.startswith('_components/') or rest.startswith('_actions/'): return 'shared'
        return 'public'
    if p.startswith(('components/', 'lib/')): return 'shared'
    return 'shared'

files = []
for d in ['app', 'components', 'lib']:
    for dp, dns, fns in os.walk(d):
        rel = dp.replace('\\', '/')
        if rel.startswith('app/dev') or rel.startswith('app/api') or '/node_modules' in rel: dns[:] = []; continue
        dns[:] = [x for x in dns if x not in ('node_modules', '.next')]
        for f in fns:
            if re.search(r'\.(tsx|ts|css)$', f) and not re.search(r'\.(test|spec)\.tsx?$|\.d\.ts$|\.lab\.tsx$', f):
                files.append(os.path.join(dp, f).replace('\\', '/'))

def strip_comments(s, css=False):
    # rough: remove /* */ and // line comments (not inside strings – approximate)
    s = re.sub(r'/\*.*?\*/', lambda m: '\n' * m.group(0).count('\n'), s, flags=re.S)
    if not css:
        s = re.sub(r'(?<![:"\'`\\])//[^\n]*', '', s)
    return s

src = {}
for f in files:
    try:
        src[f] = strip_comments(open(f, encoding='utf-8').read(), f.endswith('.css'))
    except Exception:
        pass

def line_of(text, idx): return text.count('\n', 0, idx) + 1

# ---------- JSX tag extractor ----------
TAG_START = re.compile(r'<([A-Za-z][\w.]*)(?=[\s/>])')
def jsx_tags(text):
    for m in TAG_START.finditer(text):
        i = m.end(); depth = 0; q = None; n = len(text)
        while i < n:
            c = text[i]
            if q:
                if c == '\\': i += 2; continue
                if c == q: q = None
            elif c in '"\'`' and depth > 0: q = c
            elif c == '"' and depth == 0: q = c
            elif c == '{': depth += 1
            elif c == '}': depth -= 1
            elif c == '>' and depth == 0:
                break
            i += 1
            if i - m.start() > 4000: break
        yield m.group(1), text[m.start():i + 1], m.start()

F = collections.defaultdict(list)   # findings by check
C = collections.defaultdict(lambda: collections.Counter())  # coverage counters [metric][area]

def add(check, f, line, element, what, rule, fix, extra=None):
    F[check].append(dict(area=area_of(f), file=f, line=line, element=element, what=what, rule=rule, fix=fix, **(extra or {})))

PRESS_RULE = 'House D1 / Motion §0: "press-in on touch-down 100 ms ease-out to 0.97 … spring back on lift in 280 ms"'
NONBTN = {'div', 'span', 'li', 'tr', 'td', 'img', 'label', 'p', 'section', 'article', 'svg', 'g', 'circle', 'rect', 'path', 'figure', 'header', 'footer', 'ul', 'h1', 'h2', 'h3', 'h4', 'main', 'aside', 'nav', 'canvas', 'video', 'foreignObject', 'text', 'polygon', 'image', 'picture', 'dd', 'dt', 'em', 'strong', 'small'}
ROLE_NOPRESS = re.compile(r'role=["\'{`]*(tab|option|menuitem|menuitemradio|menuitemcheckbox|radio|checkbox|switch|link|gridcell|treeitem)["\'`}]')

retired_names = ['nav-press-flash', 'sn-pill-press', 'sn-pick-bounce', 'sn-chip-pop', 'home-catpop', 'gl-sheetup', 'sn-canvas-sheet-up',
                 'sn-addman-sheet', 'sn-sheet-rise', 'sn-pop-in', 'sn-addman-veil', 'sn-rise-soft', 'home-up', 'os-in-r', 'os-in-l',
                 'perf-fade-rise', 'sn-reveal', 'sn-blur-in', 'sn-bloom', 'sn-lens-in', 'peek-toast', 'sk-shimmer', 'sn-sheen', 'sn-indet',
                 'sn-spin', 'sd-spin', 'sn-grow', 'sn-row-shake', 'sn-slider-shake', 'sn-explain-in', 'gl-adding', 'nav-pill-travel',
                 'aurora-drift-1', 'aurora-drift-2', 'aurora-drift-3', 'poster-drift', 'sn-marquee', 'heroSettle', 'lineUp', 'drawX', 'sn-sheet-in']

LAYOUT_PROPS = r'(?:width|height|max-height|min-height|top|left|right|bottom|inset|margin[\w-]*|padding[\w-]*|grid-template-rows|grid-template-columns|background-position|filter|backdrop-filter|font-size|letter-spacing|border-width|flex-basis)'
RAW_TIME = re.compile(r'(?<![\w.$-])(\d+(?:\.\d+)?|\.\d+)(ms|s)(?![\w-])')
DECL = re.compile(r'(?<![\w-])(?:transition|animation)(?:-?(?:[Dd]uration|[Tt]iming-?[Ff]unction|[Dd]elay))?\s*(?::|=(?!=))\s*([^;{}\n]*)')
TW_DUR = re.compile(r'(?<![\w-])duration-(\d+|\[[^\]\s]*\])(?![\w-])')
WAAPI_DUR = re.compile(r'(?<![\w$.-])duration\s*:\s*(\d+)')

EXCEPT_LONG = ('lib/seat-plan-glide.ts', 'wayfinding-map.tsx', 'guest-venue-3d.tsx')

def ms(v, u): return float(v) * (1000 if u == 's' else 1)

for f, t in src.items():
    a = area_of(f)
    if a is None: continue
    css = f.endswith('.css')
    # ---------------- CHECK 1: press coverage ----------------
    if not css and f.endswith('.tsx'):
        for tag, body, idx in jsx_tags(t):
            low = tag.lower()
            cm = re.search(r'\bonClick\s*=\s*\{([^\n]{0,160})', body)
            has_click = cm is not None and not re.match(r'\s*\(?\w*\)?\s*=>\s*\{?\s*\w+\.(stopPropagation|preventDefault)\(\)\s*;?\s*\}?\s*\}?\s*$', cm.group(1)) and 'aria-hidden' not in body and not re.search(r'\bonClick=\{\s*(stop|swallow|noop)\w*\s*\}', body)
            is_btn = tag in ('button', 'ActionButton', 'Link', 'a', 'SubmitButton', 'IconButton') and (tag != 'a' or 'href' in body)
            rb = re.search(r'role=["\'{`]*button', body) is not None
            if is_btn or rb or (has_click and tag in NONBTN) or (tag == 'label' and re.search(r'cursor-pointer', body)):
                C['pressables'][a] += 1
                if 'data-press-none' in body:
                    C['press_optout'][a] += 1
                    add('1', f, line_of(t, idx), f'<{tag} data-press-none>', 'opted out of the press (data-press-none): no dip, no dimming', PRESS_RULE, 'Keep only for true canvases/SVG nodes; otherwise drop data-press-none', {'kind': 'optout'})
                elif is_btn or rb:
                    C['press_ok'][a] += 1
                else:
                    rm = ROLE_NOPRESS.search(body)
                    el = f'<{tag}{" role=" + rm.group(1) if rm else ""} onClick>' if has_click else f'<{tag}> (chip/label)'
                    add('1', f, line_of(t, idx), el, 'pressable that PressFeel never reaches (not button / [role=button] / a[href]) — no Tap-down, no Release spring, no :active dim', PRESS_RULE,
                        'Make it a <button> (or ActionButton); or add `.sn-press` / role="button"; or widen PRESS_TARGETS to [role=tab],[role=option],[role=menuitem],label[for]', {'kind': 'nopress'})
            # role=tab/option/menuitem on non-button elements without onClick (keyboard lists) also miss press
            if tag in NONBTN and not has_click:
                rm = ROLE_NOPRESS.search(body)
                if rm and 'onKeyDown' in body:
                    C['pressables'][a] += 1
                    add('1', f, line_of(t, idx), f'<{tag} role={rm.group(1)}>', 'role-only control outside PRESS_TARGETS — no press', PRESS_RULE, 'Use <button role=…> or add the role to PRESS_TARGETS', {'kind': 'nopress'})
        # Tailwind own press: active:scale-*
        for m in re.finditer(r'active:(?:scale|translate)-[\w\[\].-]+', t):
            C['own_press'][a] += 1
            add('1', f, line_of(t, m.start()), m.group(0), 'hand-rolled Tailwind press competes with the one PressFeel (double dip / wrong depth)', PRESS_RULE, 'Delete the active:scale class; PressFeel already presses it', {'kind': 'ownpress'})
    # CSS :active transform / own press keyframes
    if css:
        for m in re.finditer(r':active[^{]*\{[^}]*(transform\s*:\s*scale|scale\s*:)[^}]*\}', t):
            C['own_press'][a] += 1
            add('1', f, line_of(t, m.start()), m.group(0).split('{')[0].strip()[:80], 'stylesheet :active scale — its own press depth/timing, not the standard 0.97 / Tap 100 / Release 280', PRESS_RULE, 'Remove; let PressFeel press it', {'kind': 'ownpress'})

    # ---------------- retired values (check 1 & general) ----------------
    for m in re.finditer(r'cubic-bezier\(\s*0?\.2\s*,\s*0?\.7\s*,\s*0?\.2\s*,\s*1\s*\)', t):
        C['retired_ease'][a] += 1
        add('R', f, line_of(t, m.start()), 'cubic-bezier(.2,.7,.2,1)', 'retired press easing (old --sn-ease), not Settle (.2,.8,.2,1) or Spring', 'Motion §2: "Settle cubic-bezier(.2,.8,.2,1) replaces --sn-ease, --sn-ease-out, --sn-ease-rise"', 'var(--sn-m-settle)')
    for m in re.finditer(r'var\(--sn-ease\)', t):
        C['var_sn_ease'][a] += 1
    for m in re.finditer(r'var\(--sn-ease-out\)', t):
        C['var_sn_ease_out'][a] += 1
    for m in re.finditer(r'var\(--sn-dur-enter\)', t):
        C['var_dur_enter'][a] += 1
    for nm in retired_names:
        for m in re.finditer(r'(?<![\w-])' + re.escape(nm) + r'(?![\w-])', t):
            C['retired_names'][a] += 1
            C['retired_name:' + nm]['all'] += 1
            break

    # ---------------- raw timings & long durations (check 7) ----------------
    for m in DECL.finditer(t):
        val = m.group(1)
        for tm in RAW_TIME.finditer(val):
            v = ms(tm.group(1), tm.group(2))
            C['raw_time'][a] += 1
            if v > 700 and not any(e in f for e in EXCEPT_LONG) and 'infinite' not in val and v != 1400:
                add('7', f, line_of(t, m.start()), val.strip()[:90], f'{int(v)} ms — longer than Rise 700, the slowest standard speed', 'Motion §2 / House E1: "5 speeds + 1 loop" (Tap 100 · Quick 200 · Release 280 · Move 320 · Rise 700 · Sheen 1.4 s loop)', 'Retime to Rise 700 (or Move 320) or name it as an exception in the standard', {'kind': 'long', 'ms': v})
        if 'cubic-bezier' in val: C['raw_bezier'][a] += val.count('cubic-bezier')
        if re.search(r'\binfinite\b', val):
            C['infinite'][a] += 1
            desk = bool(re.search(r'min-width|hover:\s*hover|pointer:\s*fine', t[max(0, m.start() - 600):m.start()]))
            add('7', f, line_of(t, m.start()), val.strip()[:90], 'infinite loop' + (' (inside a desktop media query)' if desk else ' — runs on phones too'),
                'Motion §2: "Sheen loop 1.4 s linear — the ONE allowed loop"; #43 Drift "desktop only … off on phones"', 'Use the Sheen (skeleton/busy) or limit to one desktop Drift; stop the loop when off-screen', {'kind': 'loop', 'desktop': desk})
        # layout-prop transitions
        lm = re.search(r'(?<![\w-])' + LAYOUT_PROPS + r'(?![\w-])\s+[\d.]', val)
        if lm or re.match(r'\s*all\b', val):
            C['layout_transition'][a] += 1
            add('7', f, line_of(t, m.start()), val.strip()[:90], 'transition on a layout / paint property (or `all`)', 'Motion §3.2: "Transform and opacity only. Never animate width, height, top/left, max-height, grid rows, background-position or filter blur."', 'Move it with transform/opacity (FLIP) or list only transform, opacity', {'kind': 'layout'})
    if not css:
        for m in re.finditer(r'(?<![\w-])(transition-all|transition-\[(?:width|height|max-height|left|top|grid-template-rows|[^\]]*(?:width|height|padding|margin))[^\]]*\])', t):
            C['layout_transition'][a] += 1
            add('7', f, line_of(t, m.start()), m.group(1), 'Tailwind transition on layout properties', 'Motion §3.2: "Transform and opacity only."', 'transition-transform / transition-opacity / transition-colors', {'kind': 'layout'})
        for m in TW_DUR.finditer(t):
            C['raw_time'][a] += 1
            g = m.group(1)
            if g.isdigit() and int(g) > 700:
                add('7', f, line_of(t, m.start()), m.group(0), f'{g} ms Tailwind duration — longer than Rise 700', 'House E1: 5 speeds', 'duration-[var(--sn-m-rise)] or shorter', {'kind': 'long', 'ms': int(g)})
            elif g.isdigit() and int(g) not in (100, 200, 300, 700):
                pass
        for m in re.finditer(r'\banimate-(spin|pulse|bounce|ping)\b', t):
            C['tw_loop'][a] += 1
            C['tw_loop:' + m.group(1)][a] += 1
            add('7', f, line_of(t, m.start()), m.group(0), f'Tailwind infinite loop ({m.group(1)})', 'Motion §4 #7: "spinners sn-spin/sd-spin become one" (Sheen 1.4 s); CLAUDE.md §3 "No animate-pulse, no spinners"', 'Ghost skeleton (Sk) or the Busy pattern in submit-button', {'kind': 'loop', 'desktop': False})
    # keyframes animating layout props
    for m in re.finditer(r'@keyframes\s+([\w-]+)\s*\{', t):
        # capture block by braces
        i = m.end(); depth = 1
        while i < len(t) and depth:
            depth += {'{': 1, '}': -1}.get(t[i], 0); i += 1
        block = t[m.end():i]
        C['keyframes'][a] += 1
        props = set(re.findall(r'(?<![\w-])' + LAYOUT_PROPS + r'\s*:', block))
        props = {p.split(':')[0].strip() for p in re.findall(r'(?<![\w-])(' + LAYOUT_PROPS + r')\s*:', block)}
        if props:
            C['layout_keyframes'][a] += 1
            add('7', f, line_of(t, m.start()), '@keyframes ' + m.group(1), 'keyframe animates ' + ', '.join(sorted(props)), 'Motion §3.2: "Transform and opacity only."', 'Rewrite with transform (scale/translate) + opacity', {'kind': 'layoutkf'})
        if re.search(r'animation-timing-function\s*:\s*var\(', block):
            add('7', f, line_of(t, m.start()), '@keyframes ' + m.group(1), 'var() inside a keyframe timing function → Chrome runs it LINEAR', 'Motion §3.7: "Never put var() inside a keyframe\'s animation-timing-function"', 'Move the token onto the element\'s animation shorthand', {'kind': 'varkf'})

    # ---------------- CHECK 6: reduced motion in JS ----------------
    if not css:
        rm_guard = re.search(r'prefers-reduced-motion|reducedNow|useReducedMotion|reduceMotion|reducedMotion|isReduced|REDUCED|prefersReduced|still\.matches|matchMedia\([^)]*reduce', t)
        n_anim = len(re.findall(r'\.animate\(\s*\[', t)) + len(re.findall(r'\.animate\(\s*(?:frames|kf|keyframes|\w+Frames)', t))
        if n_anim:
            C['waapi_files'][a] += 1
            if not rm_guard:
                C['waapi_noguard'][a] += 1
                m = re.search(r'\.animate\(', t)
                add('6', f, line_of(t, m.start()), f'{n_anim}× element.animate()', 'Web Animations call with no reduced-motion check — the global CSS freeze does NOT reach element.animate()', 'Motion §3.8: "Every motion has a reduced-motion fallback … the default is a 120 ms fade, no travel"', 'Read matchMedia(prefers-reduced-motion) (lib/motion-table / reducedNow) and play the 120 ms fade', {})
        for m in re.finditer(r"behavior\s*:\s*['\"]smooth['\"]", t):
            C['smooth_scroll'][a] += 1
            if not rm_guard:
                C['smooth_noguard'][a] += 1
        if re.search(r'requestAnimationFrame', t) and re.search(r'(progress|ease|elapsed|start\s*\))', t):
            C['raf_files'][a] += 1
            if not rm_guard:
                C['raf_noguard'][a] += 1
                m = re.search(r'requestAnimationFrame', t)
                add('6', f, line_of(t, m.start()), 'requestAnimationFrame tween', 'script-driven animation with no reduced-motion check (CSS freeze cannot stop it)', 'Motion §3.8 (reduced fallback for every motion)', 'Guard with prefers-reduced-motion and jump to the end state', {'kind': 'raf'})
        if re.search(r"from ['\"](framer-motion|motion/react|gsap)['\"]", t):
            C['motion_lib'][a] += 1
            add('6', f, 1, 'animation library import', 'third-party motion engine (House §12: "GSAP as the motion engine (now CSS tokens)" superseded)', 'House E / §12 superseded list', 'Port to CSS tokens / WAAPI', {})

json.dump({'findings': F, 'counts': {k: dict(v) for k, v in C.items()}, 'nfiles': len(src)}, open(OUT, 'w'), indent=1)
print('files', len(src))
for k in sorted(C):
    if ':' not in k: print(k, dict(C[k]))
print({k: len(v) for k, v in F.items()})
