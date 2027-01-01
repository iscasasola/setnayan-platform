import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';

/**
 * A CHAT STANDS ON ITS RISEN SCREEN, whichever comes first — measured in a real browser on the REAL risen page.
 *
 * Walk 1 Jan 2027: a host tapped a supplier's chat on a phone a few seconds after the list opened. The page had been
 * loaded ahead, so it came in the same go as the screen around it, and the empty screen stood over the chat.
 *
 * ⚠ NOT COVERED HERE: WebKit (this suite is Chromium), and the signed-in page itself.
 */
const WEB = join(__dirname, '..', '..');
const TSX_CLI = createRequire(join(WEB, '..', '..', 'package.json')).resolve('tsx/cli');
const { engine } = JSON.parse(
  execFileSync(process.execPath, [TSX_CLI, join(__dirname, 'a-chat-stands-on-its-risen-screen.render.ts')], {
    cwd: WEB,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }),
) as { engine: string };

const onTop = (page: Page) =>
  page.evaluate(() => document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2)?.closest('[role=dialog]')?.id ?? 'nothing');

async function open(page: Page, late: boolean) {
  await page.route('http://chats.test/**', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body:
        '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<style>body{margin:0}.fixed{position:fixed}.inset-0{inset:0}.z-sn-pop{z-index:40}.bg-cream,#chat{background:#fff}</style>' +
        '<div id="app"></div>',
    }),
  );
  await page.goto('http://chats.test/page');
  await page.addScriptTag({ content: engine });
  await page.locator('#row').click();
  await page.evaluate((l) => (window as unknown as { __open: (l: boolean) => void }).__open(l), late);
  await expect(page.locator('#chat')).toBeAttached();
  await page.waitForTimeout(900);
}

for (const [w, h] of [
  [390, 844],
  [1280, 800],
] as const) {
  test.describe(`${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h } });
    for (const late of [false, true]) {
      const when = late ? 'the page comes after its screen' : 'the page comes in the same go as its screen';

      test(`${when}: the chat is on top and takes the press`, async ({ page }) => {
        await open(page, late);
        expect(await onTop(page)).toBe('chat');
        await page.locator('#more').click({ timeout: 2000 });
        await expect(page.locator('[data-rise-screen]')).toHaveCount(1);
      });

      test(`${when}: Escape closes the chat first, then the screen`, async ({ page }) => {
        await open(page, late);
        await page.keyboard.press('Escape');
        await expect(page.locator('#chat')).toHaveCount(0);
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => (window as unknown as { __left?: number }).__left ?? 0)).toBe(0);
        await page.keyboard.press('Escape');
        await expect.poll(() => page.evaluate(() => (window as unknown as { __left?: number }).__left ?? 0)).toBe(1);
      });
    }
  });
}
