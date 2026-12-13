import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { tapTargetsProbe } from '../../lib/walk-feel-probes';
import { stripComments } from '../../lib/strip-comments';

/**
 * 👆 AN ICON-ONLY BUTTON PRESSES AT 44 × 44 (cloud brief 5, 10 Dec 2026). The house rule: every press is ≥ 44 × 44, and
 * an ActionButton paints 40 inside a 44 press. A live walk at 375 measured the icon-only ActionButtons (the settings
 * cog, Select, Minimize, Close) pressing 40 wide: the shared `.ab::after` press grew them TALL only, so a 40-px circle
 * was a 40-px-wide target.
 *
 * Proven on the SHIPPED stylesheet: every top-level ActionButton rule is read from `app/globals.css` (no copy of the
 * values here), drawn at 375 with `page.setContent` — no server, no database — and measured two ways: the walk's own
 * `tapTargetsProbe()` and a real `elementFromPoint` where a finger lands. Also held: the paint stays 40, a `useFitRow`
 * row is not widened by the halo (its measure is `scrollWidth`), and a group whose buttons touch keeps its halo vertical
 * so no press reaches into a neighbour's.
 *
 * SABOTAGE: drop the `.ab.icon-only:not([data-fit-seen])::after` rule → test 1 RED ("presses at 40×46"); drop the
 * `:not([data-fit-seen])` → test 3 RED (the fitted row overflows); drop the tight-group rule → test 4 RED.
 */

const GLOBALS = stripComments(readFileSync(join(__dirname, '..', '..', 'app', 'globals.css'), 'utf8'));

/** Every TOP-LEVEL rule of globals.css whose selector names an ActionButton (`.ab`), as written. */
function actionButtonRules(css: string): string {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === '{') {
      if (depth === 0) {
        const selector = css.slice(start, i).trim();
        let d = 1;
        let j = i + 1;
        for (; j < css.length && d > 0; j++) {
          if (css[j] === '{') d++;
          else if (css[j] === '}') d--;
        }
        if (!selector.startsWith('@') && /\.ab(?![\w-])/.test(selector)) out.push(css.slice(start, j).trim());
        i = j - 1;
        start = j;
        continue;
      }
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) start = i + 1;
    } else if (ch === ';' && depth === 0) {
      start = i + 1;
    }
  }
  return out.join('\n');
}

const AB_CSS = actionButtonRules(GLOBALS);
/* The base layer's touch floor (`@layer base`, "Touch targets ≥ 44pt"): a <button> is 44 tall, which is why a
   `<button class="ab">` presses at 44 down its height. Asserted present, then drawn as written. */
const FLOOR = "button,\n  [role='button'],\n  a.button,\n  input[type='submit'] {\n    min-height: 44px;\n  }";

async function draw(page: Page, body: string) {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.setContent(
    `<!doctype html><html><head><style>body{margin:0;padding:24px;font:16px/20px system-ui}${FLOOR}\n${AB_CSS}</style></head><body>${body}</body></html>`,
  );
}

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6"/></svg>';
const iconButton = (label: string, extra = '') =>
  `<button type="button" class="ab ab-neutral icon-only" aria-label="${label}" ${extra}>${ICON}<span class="lbl">${label}</span></button>`;

test('the stylesheet carries what this spec draws', () => {
  expect(GLOBALS).toContain(FLOOR);
  expect(AB_CSS).toMatch(/(?:^|\n)\.ab \{/);
  expect(AB_CSS).toMatch(/\.ab\.icon-only \{ width: 40px;/);
});

test('an icon-only ActionButton — a button or a link — presses at 44 × 44 or more; its paint stays 40', async ({ page }) => {
  await draw(
    page,
    `<header style="display:flex;justify-content:space-between;gap:10px">
       ${iconButton('Close')}
       <a href="#s" class="ab ab-neutral icon-only" aria-label="Settings">${ICON}<span class="lbl">Settings</span></a>
     </header>`,
  );
  expect(await page.evaluate(tapTargetsProbe)).toEqual([]);

  const close = page.getByRole('button', { name: 'Close' });
  const box = (await close.boundingBox())!;
  expect(Math.round(box.width)).toBe(40); // the drawing does not change
  // A finger 2 px outside the painted circle, on either side, still lands on the button.
  for (const x of [box.x - 2, box.x + box.width + 2]) {
    const hit = await page.evaluate(([px, py]) => document.elementFromPoint(px!, py!)?.closest('button')?.getAttribute('aria-label') ?? null, [
      x,
      box.y + box.height / 2,
    ]);
    expect(hit, `a press at x=${x} missed Close`).toBe('Close');
  }
});

test('a worded ActionButton is unchanged: the halo is the icon-only form only', async ({ page }) => {
  await draw(page, `<button type="button" class="ab ab-neutral">${ICON}<span class="lbl">Select</span></button>`);
  const after = await page.evaluate(() => {
    const s = getComputedStyle(document.querySelector('.ab')!, '::after');
    return [s.left, s.right];
  });
  expect(after).toEqual(['0px', '0px']);
});

test('a useFitRow row is not widened: a button the fit pass has seen keeps its halo vertical', async ({ page }) => {
  // A row exactly as wide as its two icon buttons and their gap: it fits, edge to edge.
  const row = (seen: boolean) =>
    `<div class="row" style="display:flex;gap:8px;width:88px;min-width:0">${iconButton('Edit', seen ? 'data-fit-seen=""' : '')}${iconButton('Remove', seen ? 'data-fit-seen=""' : '')}</div>`;
  await draw(page, row(true));
  expect(await page.evaluate(() => { const r = document.querySelector('.row')!; return r.scrollWidth - r.clientWidth; })).toBe(0);
  // Before the pass has seen them (the server's first paint) the halo is there — which is why the pass marks a button
  // seen BEFORE it measures (`fitRow`, components/action-button.tsx).
  await draw(page, row(false));
  expect(await page.evaluate(() => { const r = document.querySelector('.row')!; return r.scrollWidth - r.clientWidth; })).toBeGreaterThan(1);
});

test('buttons that touch (a group marked tight) keep the halo vertical: no press reaches into a neighbour', async ({ page }) => {
  await draw(page, `<span data-press-tight="" style="display:inline-flex">${iconButton('Zoom out')}${iconButton('Zoom in')}</span>`);
  const out = (await page.getByRole('button', { name: 'Zoom out' }).boundingBox())!;
  // 1 px inside Zoom out's right edge is still Zoom out — the next button's halo does not reach over it.
  const hit = await page.evaluate(([px, py]) => document.elementFromPoint(px!, py!)?.closest('button')?.getAttribute('aria-label') ?? null, [
    out.x + out.width - 1,
    out.y + out.height / 2,
  ]);
  expect(hit).toBe('Zoom out');
});
