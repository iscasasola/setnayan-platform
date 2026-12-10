import { test, expect, type Page } from '@playwright/test';
import { wordsShowingProbe } from '../../lib/words-showing-probe';

/**
 * 👁 THE WORDS PROBE SEES WHAT A PERSON SEES — proven on the shape that fooled every walk.
 *
 * Owner, 10 Dec 2026: *"These are the things i want detected when you conduct walkthroughs on the checkers."* Guests ›
 * March, every section folded: each sticky heading (opaque paper, 44 px tall, tucked 12 px up) slid over the heading
 * above and covered the lower half of its words. The page text was whole, so text-reading walks passed.
 *
 * No server and no database: each case is drawn with `setContent`, so this runs in CI. It proves the probe
 *   · CATCHES the March fold (tucked) and a half-clipped line, and
 *   · STAYS QUIET on the fixed March (not tucked), a sheet over the whole page, and a line-clamped paragraph.
 */

const heading = (label: string, tuck: boolean) => `
  <div style="position:sticky;top:0;display:flex;align-items:flex-end;min-height:44px;margin-top:${tuck ? '-12px' : '0'};
              padding-bottom:4px;background:#f7f5f4;font:600 12px/16px system-ui;letter-spacing:.12em">${label}</div>`;

const march = (tuck: boolean) => `
  <div style="font-family:system-ui">
    ${['PRINCIPAL SPONSORS', 'SECONDARY SPONSORS', 'BEARERS', 'BRIDAL PARTY'].map((h, i) => heading(h, tuck && i > 0)).join('')}
  </div>`;

async function probe(page: Page, body: string) {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff">${body}</body></html>`);
  return page.evaluate(wordsShowingProbe);
}

test('it catches the March fold: a tucked heading cuts the one above', async ({ page }) => {
  const faults = await probe(page, march(true));
  expect(faults.filter((f) => f.kind === 'cut').map((f) => f.text)).toEqual(
    expect.arrayContaining(['PRINCIPAL SPONSORS', 'SECONDARY SPONSORS', 'BEARERS']),
  );
});

test('it stays quiet on the fixed March: no tuck when the section above is folded', async ({ page }) => {
  expect(await probe(page, march(false))).toEqual([]);
});

test('it catches a line its box shows only half of', async ({ page }) => {
  const faults = await probe(
    page,
    `<div style="height:10px;overflow:hidden;font:16px/20px system-ui">Half of this line is hidden</div>`,
  );
  expect(faults.map((f) => f.kind)).toEqual(['clipped']);
});

test('it stays quiet on a sheet that covers the whole page on purpose', async ({ page }) => {
  const faults = await probe(
    page,
    `<p style="font:16px system-ui;margin:40px">Words under the sheet</p>
     <div style="position:absolute;inset:0;background:#fff"><p style="font:16px system-ui;margin:80px 20px">The sheet</p></div>`,
  );
  expect(faults).toEqual([]);
});

test('it stays quiet on a paragraph clamped to whole lines', async ({ page }) => {
  const faults = await probe(
    page,
    `<p style="display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font:16px/20px system-ui;width:200px">
       One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen</p>`,
  );
  expect(faults).toEqual([]);
});

test('it catches a notice pinned over a heading at rest (live: "Updated just now" over the date line on Today)', async ({ page }) => {
  const faults = await probe(
    page,
    `<p style="margin:16px;font:600 12px/16px system-ui;letter-spacing:.2em">WEDDING · MARCH 13, 2027</p>
     <div style="position:fixed;top:10px;left:120px;padding:4px 10px;border-radius:99px;background:#fff;font:13px system-ui">Updated just now</div>`,
  );
  expect(faults.map((f) => f.text)).toEqual(['WEDDING · MARCH 13, 2027']);
});

test('it stays quiet on a bottom bar over words (scrolling brings them up) and a top bar over words scrolled under it', async ({ page }) => {
  const faults = await probe(
    page,
    `<div style="height:2000px"><p style="margin:0;padding-top:760px;font:16px/20px system-ui">More plan tasks this week</p></div>
     <nav style="position:fixed;left:0;right:0;bottom:0;height:60px;background:#fff">Today</nav>`,
  );
  expect(faults).toEqual([]);
  await page.setContent(
    `<!doctype html><body style="margin:0"><header style="position:fixed;top:0;left:0;right:0;height:56px;background:#fff">Bar</header>
     <div style="padding-top:56px;height:3000px"><p style="margin:300px 0 0;font:16px/20px system-ui">Under the bar</p></div></body>`,
  );
  await page.evaluate(() => window.scrollTo(0, 310));
  expect(await page.evaluate(wordsShowingProbe)).toEqual([]);
});

test('it catches a notice over only the last letters of a heading (live: "Updated just now" over "Suppliers")', async ({ page }) => {
  await probe(page, `<h1 id="h" style="margin:16px;font:600 34px/40px system-ui;display:inline-block">Suppliers</h1>`);
  // Over the last 12 px only — past where three samples across (15 % · 50 % · 85 %) would look.
  const faults = await page.evaluate(() => {
    const r = document.getElementById('h')!.getBoundingClientRect();
    const n = document.createElement('div');
    n.textContent = 'Updated just now';
    n.style.cssText = `position:fixed;top:${r.top + 4}px;left:${r.right - 12}px;padding:4px 10px;background:#fff;font:13px system-ui`;
    document.body.appendChild(n);
    return null;
  }).then(() => page.evaluate(wordsShowingProbe));
  expect(faults.map((f) => f.text)).toEqual(['Suppliers']);
});
