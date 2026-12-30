import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';

/**
 * A QUESTION IS ANSWERED WHEREVER IT IS ASKED — on a plain page, from a sheet, and from a sheet on a page that rose over
 * another — and its answer closes the question alone. Measured in a real browser on the REAL pop-ups.
 *
 * Walk 30 Dec 2026: "Record ₱15,000 refunded?" on a shop's phone took no press (the closed question stood behind the
 * sheet and was switched off with the page), and three layers deep an answer closed the sheet and the page as well, and
 * what was answered was not sent.
 *
 * ⚠ NOT COVERED HERE: WebKit (this suite is Chromium), and what the app does with the answer.
 */
const WEB = join(__dirname, '..', '..');
const TSX_CLI = createRequire(join(WEB, '..', '..', 'package.json')).resolve('tsx/cli');
const { engine } = JSON.parse(
  execFileSync(process.execPath, [TSX_CLI, join(__dirname, 'a-question-over-a-sheet-is-answered.render.ts')], {
    cwd: WEB,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }),
) as { engine: string };

type Layers = 0 | 1 | 2 | 3;
const question = (page: Page) => page.locator('dialog[data-confirm-box][open]');
const sent = (page: Page) => page.evaluate(() => (window as unknown as { __sent: number }).__sent);

/** What stands under the question, still there and still live. */
async function restStands(page: Page, layers: Layers) {
  await page.waitForTimeout(700);
  await expect(question(page)).toHaveCount(0);
  if (layers >= 2) await expect(page.locator('#sheet')).toBeVisible();
  if (layers === 3) await expect(page.locator('#risen')).toBeAttached();
  await expect(page.locator('#ask')).toBeFocused();
}

async function ask(page: Page, layers: Layers) {
  await page.route('http://questions.test/**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body:
        '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<style>body{margin:0}.fixed{position:fixed}.absolute{position:absolute}.relative{position:relative}.inset-0{inset:0}.flex{display:flex}.items-end{align-items:flex-end}.w-full{width:100%}.bg-frame{background:#fff}.sr-only{position:absolute;width:1px;height:1px;overflow:hidden}</style>' +
        '<div id="app"></div>',
    }),
  );
  await page.goto('http://questions.test/before');
  await page.goto('http://questions.test/page');
  await page.addScriptTag({ content: engine });
  await page.evaluate((n) => (window as unknown as { __ask: (n: number) => void }).__ask(n), layers);
  if (layers === 3) await page.locator('#open-page').click();
  if (layers >= 2) await page.locator('#open-sheet').click();
  await page.waitForTimeout(500);
  await page.locator('#ask').click();
  await expect(question(page)).toBeVisible();
}

for (const [w, h, touch] of [
  [360, 780, true],
  [1280, 800, false],
] as const) {
  test.describe(`${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: touch });

    for (const layers of [1, 2, 3] as const) {
      const where = ['on a plain page', 'from a sheet', 'from a sheet on a risen page'][layers - 1]!;

      test(`${where}: the answer is sent once, and the question closes alone`, async ({ page }) => {
        await ask(page, layers);
        await question(page).getByRole('button', { name: 'Yes, record' }).click();
        await restStands(page, layers);
        expect(await sent(page)).toBe(1);
        expect(page.url()).toBe('http://questions.test/page');
      });

      test(`${where}: a double press on the answer sends it once and takes nothing else away`, async ({ page }) => {
        await ask(page, layers);
        await question(page)
          .getByRole('button', { name: 'Yes, record' })
          .evaluate((b: HTMLElement) => {
            b.click();
            b.click();
          });
        await restStands(page, layers);
        expect(await sent(page)).toBe(1);
        expect(page.url()).toBe('http://questions.test/page');
      });

      test(`${where}: Escape, a press outside, "Cancel" and Back each close the question alone, and send nothing`, async ({ page }) => {
        await ask(page, layers);
        const again = async () => {
          await restStands(page, layers);
          expect(await sent(page)).toBe(0);
          await page.locator('#ask').click();
          await expect(question(page)).toBeVisible();
        };
        await page.keyboard.press('Escape');
        await again();
        await page.mouse.click(4, 4);
        await again();
        await question(page).getByRole('button', { name: 'Cancel' }).click();
        await again();
        await page.goBack();
        await restStands(page, layers);
        expect(await sent(page)).toBe(0);
        expect(page.url()).toBe('http://questions.test/page');
      });
    }

    test('a form that asks first is sent once, also when a second press lands just as the question closes', async ({ page }) => {
      await ask(page, 0);
      await question(page)
        .getByRole('button', { name: 'Yes, record' })
        .evaluate((b: HTMLElement) => {
          window.addEventListener('popstate', () => b.click(), { once: true });
          b.click();
        });
      await restStands(page, 0);
      expect(await sent(page)).toBe(1);
    });

    test('Tab walks between the two answers, never into the sheet under them', async ({ page }) => {
      await ask(page, 2);
      const seen = new Set<string>();
      for (let i = 0; i < 6; i += 1) {
        await page.keyboard.press('Tab');
        seen.add(await page.evaluate(() => (document.activeElement?.closest('dialog') ? document.activeElement.textContent?.trim() : document.activeElement?.id) || ''));
      }
      expect([...seen].filter(Boolean).sort()).toEqual(['Cancel', 'Yes, record']);
    });

    test('after the answer each Escape closes one more layer: the sheet, then the page', async ({ page }) => {
      await ask(page, 3);
      await question(page).getByRole('button', { name: 'Yes, record' }).click();
      await restStands(page, 3);
      await page.keyboard.press('Escape');
      await expect(page.locator('#sheet')).toHaveCount(0);
      await expect(page.locator('#risen')).toBeAttached();
      await page.waitForTimeout(500);
      await page.keyboard.press('Escape');
      await expect(page.locator('#risen')).toHaveCount(0);
      expect(page.url()).toBe('http://questions.test/page');
    });
  });
}
