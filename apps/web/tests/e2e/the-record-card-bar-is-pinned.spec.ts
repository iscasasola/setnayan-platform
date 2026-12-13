import { test, expect, type Page } from '@playwright/test';

/**
 * 📌 THE RECORD CARD'S CANCEL / SAVE BAR IS PINNED TO THE SHEET'S BOTTOM — laid out in a browser, at 375.
 *
 * Owner's iPhone, prod, 13 Dec 2026 (Suppliers › My list › a supplier you added yourself): the "Cancel / Save changes"
 * bar rendered MID-SHEET over "Supplier name", and "Contact number" scrolled visibly BELOW it. It was `sticky bottom-0`
 * inside the sheet's scrolling body, which carries the safe-area padding. It is now the house `Sheet`'s `foot`: a row
 * outside the scroll area, so the scroll ends above it and nothing renders beneath.
 *
 * A PROPERTY, measured at the half and the max snap and after scrolling the body to its middle and its end:
 *   · the bar's bottom is the panel's bottom (±1 px);
 *   · the scroll area ends at or above the bar's top (±1 px);
 *   · over the bar's whole area, what a finger hits is the bar — never a field of the scrolling body.
 * Screenshots land in build-sessions/supplier-growth/ for the hand-over.
 *
 * Labs only — production builds 404 `/dev/*`, so this runs against a dev server:
 *   E2E_LABS=1 E2E_BASE_URL=http://localhost:3000 pnpm test:e2e the-record-card-bar-is-pinned
 * CI's mechanism guards are `lib/the-record-sheet-saves-the-plan-as-typed.test.ts` § 5 and
 * `lib/the-add-sheet-is-the-approved-drawing.test.ts` § 1.
 */

const SHOTS = '../../build-sessions/supplier-growth';

async function measure(page: Page) {
  return page.evaluate(() => {
    const panel = document.querySelector('[data-sheet-panel]');
    const body = document.querySelector('[data-sheet-body]');
    const bar = document.querySelector('[data-record-sheet-footer]');
    if (!panel || !body || !bar) return null;
    const barTop = bar.getBoundingClientRect().top;
    const barBox = bar.getBoundingClientRect();
    // What a finger would hit over the bar's whole area: every sample must be the bar itself (or inside it) — a form
    // field there means content is drawn over or under the bar. (A rect test alone counts fields the scroll clips.)
    let paintedBelow = 0;
    for (let y = barBox.top + 2; y < barBox.bottom - 1; y += 6) {
      for (let x = barBox.left + 4; x < barBox.right - 2; x += 24) {
        const hit = document.elementFromPoint(x, y);
        if (hit && !bar.contains(hit) && body.contains(hit)) paintedBelow += 1;
      }
    }
    return {
      panelBottom: panel.getBoundingClientRect().bottom,
      bodyBottom: body.getBoundingClientRect().bottom,
      barTop,
      barBottom: bar.getBoundingClientRect().bottom,
      paintedBelow,
    };
  });
}

async function scrollBody(page: Page, to: 'middle' | 'end') {
  await page.evaluate((where) => {
    const body = document.querySelector('[data-sheet-body]') as HTMLElement | null;
    if (!body) return;
    body.scrollTop = where === 'end' ? body.scrollHeight : body.scrollHeight / 2 - body.clientHeight / 2;
  }, to);
  await page.waitForTimeout(250);
}

for (const scheme of ['light', 'dark'] as const) {
  test(`the record card's bar is pinned to the sheet's bottom, nothing under it — 375 ${scheme}`, async ({ page }) => {
    test.skip(process.env.E2E_LABS !== '1', 'labs need a dev server: E2E_LABS=1 against `next dev` with the lab env');
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/dev/add-your-own-lab?s=record', { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-record-sheet-footer]');
    await page.waitForTimeout(600); // the sheet's rise

    for (const snap of ['half', 'max'] as const) {
      if (snap === 'max') {
        await page.locator('[data-sheet-handle]').click();
        await page.waitForTimeout(600);
      }
      for (const at of ['top', 'middle', 'end'] as const) {
        if (at !== 'top') await scrollBody(page, at);
        const m = await measure(page);
        expect(m, 'the sheet, its body or its bar is missing').not.toBeNull();
        expect(Math.abs(m!.barBottom - m!.panelBottom), `${snap}/${at}: the bar is not at the sheet's bottom`).toBeLessThanOrEqual(1);
        expect(m!.bodyBottom, `${snap}/${at}: the scroll area runs under the bar`).toBeLessThanOrEqual(m!.barTop + 1);
        expect(m!.paintedBelow, `${snap}/${at}: form content paints below the bar`).toBe(0);
        await page.screenshot({ path: `${SHOTS}/record-card-bar-${snap}-${at}-375-${scheme}.png` });
      }
    }
  });
}
