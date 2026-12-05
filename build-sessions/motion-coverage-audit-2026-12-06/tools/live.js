// Read-only live motion probe on https://setnayan.com (signed out). Never submits anything.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.argv[2];
const SHOTS = process.argv[3];
const BASE = 'https://setnayan.com';
const PAGES = ['/', '/explore', '/suppliers', '/pricing', '/for-suppliers', '/for-coordinators', '/features', '/articles', '/about', '/login', '/help', '/papic', '/seat-plan', '/budget'];

const probe = () => {
  const PRESS = "button, [role='button'], a.button, a[href], .sn-press, input[type='submit'], input[type='button'], summary";
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const desc = (el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.getAttribute('role') ? '[role=' + el.getAttribute('role') + ']' : ''} "${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
  const all = Array.from(document.querySelectorAll('*')).filter(vis);
  const pressables = all.filter((el) => el.matches(PRESS));
  const boxPress = pressables.filter((el) => !(el.tagName === 'A' && getComputedStyle(el).display === 'inline'));
  const trans = {};
  for (const el of boxPress) { const t = getComputedStyle(el).transition; trans[t] = (trans[t] || 0) + 1; }
  // cursor:pointer elements outside the press set (and not inside one)
  const orphan = all.filter((el) => getComputedStyle(el).cursor === 'pointer' && !el.matches(PRESS) && !el.closest(PRESS) && !el.closest('label') && el.tagName !== 'INPUT' && el.tagName !== 'SELECT' && el.tagName !== 'LABEL' && !(el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer'));
  const labels = all.filter((el) => el.tagName === 'LABEL' && getComputedStyle(el).cursor === 'pointer');
  const roleNoPress = all.filter((el) => el.matches("[role=tab],[role=option],[role=menuitem],[role=radio],[role=checkbox],[role=switch]") && !el.matches(PRESS));
  // running animations
  const anims = document.getAnimations().map((a) => { const t = a.effect && a.effect.getTiming ? a.effect.getTiming() : {}; const tgt = a.effect && a.effect.target; return { name: a.animationName || a.transitionProperty || a.id || 'waapi', iter: t.iterations, dur: t.duration, target: tgt ? desc(tgt) : '', state: a.playState }; });
  const loops = anims.filter((a) => a.iter === Infinity && a.state === 'running');
  // keyframes in loaded CSS that animate layout properties
  const LAYOUT = /^(width|height|max-height|min-height|top|left|right|bottom|inset|margin.*|padding.*|grid-template-rows|background-position|filter|backdrop-filter)$/;
  const badKf = new Set(); let kfCount = 0;
  const walk = (rules) => { for (const r of rules) { if (r.type === 7) { kfCount++; for (const k of r.cssRules) for (let i = 0; i < k.style.length; i++) if (LAYOUT.test(k.style[i])) badKf.add(r.name + ':' + k.style[i]); } else if (r.cssRules) walk(r.cssRules); } };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) {} }
  const root = getComputedStyle(document.documentElement);
  return {
    pressables: pressables.length, boxPress: boxPress.length, transitions: trans,
    orphan: orphan.slice(0, 15).map(desc), orphanCount: orphan.length, labelCount: labels.length, labels: labels.slice(0, 6).map(desc),
    roleNoPress: roleNoPress.slice(0, 10).map(desc), roleNoPressCount: roleNoPress.length,
    loops: loops.slice(0, 20), loopCount: loops.length, animCount: anims.length,
    badKf: Array.from(badKf), kfCount,
    tokens: { snEase: root.getPropertyValue('--sn-ease').trim(), settle: root.getPropertyValue('--sn-m-settle').trim(), tap: root.getPropertyValue('--sn-m-tap').trim(), release: root.getPropertyValue('--sn-m-release').trim(), scrim: root.getPropertyValue('--sn-scrim').trim(), scrimBlur: root.getPropertyValue('--sn-scrim-blur').trim() },
    dark: document.documentElement.classList.contains('dark'),
  };
};

(async () => {
  const browser = await chromium.launch();
  const res = {};
  for (const scheme of ['light', 'dark']) {
    for (const reduced of [false, true]) {
      if (reduced && scheme === 'dark') continue;
      const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, colorScheme: scheme, reducedMotion: reduced ? 'reduce' : 'no-preference' });
      const page = await ctx.newPage();
      for (const p of PAGES) {
        const key = `${p}|${scheme}${reduced ? '|reduced' : ''}`;
        try {
          await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 45000 });
          await page.waitForTimeout(1500);
          const r = await page.evaluate(probe);
          // press probe: pointerdown on the first visible box button, read the animations it starts
          r.press = await page.evaluate(async () => {
            const el = Array.from(document.querySelectorAll('button, a[href]')).find((e) => { const b = e.getBoundingClientRect(); return b.width > 30 && b.height > 20 && b.top > 60 && b.top < 700 && getComputedStyle(e).display !== 'inline' && e.type !== 'submit'; });
            if (!el) return null;
            const before = el.getAnimations().length;
            const b = el.getBoundingClientRect();
            el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: b.left + 5, clientY: b.top + 5, pointerType: 'touch' }));
            const down = el.getAnimations().slice(before).map((a) => ({ dur: a.effect.getTiming().duration, ease: a.effect.getTiming().easing, kf: JSON.stringify(a.effect.getKeyframes().map((k) => k.scale || k.transform)) }));
            document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }));
            const up = el.getAnimations().map((a) => ({ dur: a.effect.getTiming().duration, ease: a.effect.getTiming().easing, kf: JSON.stringify(a.effect.getKeyframes().map((k) => k.scale || k.transform)) }));
            return { el: el.tagName + ' ' + (el.textContent || '').trim().slice(0, 30), down, up, cssTransition: getComputedStyle(el).transition };
          });
          if (!reduced && (p === '/' || p === '/explore' || p === '/pricing' || p === '/suppliers')) {
            await page.screenshot({ path: `${SHOTS}/${(p.replace(/\//g, '_') || '_home')}-${scheme}.png` });
          }
          res[key] = r;
          console.log(key, 'press', r.pressables, 'orphan', r.orphanCount, 'loops', r.loopCount, 'badKf', r.badKf.length);
        } catch (e) { res[key] = { error: String(e).slice(0, 200) }; console.log(key, 'ERR', String(e).slice(0, 120)); }
      }
      await ctx.close();
    }
  }
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  await browser.close();
})();
