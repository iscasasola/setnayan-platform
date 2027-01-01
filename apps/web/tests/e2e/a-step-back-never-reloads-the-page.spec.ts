import { test, expect, type Page } from '@playwright/test';

/** A jump as a person makes it: a press on a plain link to a part of the page. */
const pressJump = (page: Page) =>
  page.evaluate(() => {
    const a = document.createElement('a');
    a.href = '#tools';
    document.body.append(a);
    a.click();
    a.remove();
  });

/**
 * A STEP BACK ONTO A LAYER'S ENTRY NEVER LOADS THE PAGE AGAIN, in a browser against a build (1 Jan 2027).
 *
 * After a jump to a part of the page the browser's entry has no state. A sheet's entry pushed over it had none of Next's
 * mark (`__NA`), and Next reloads the page on a step onto such an entry: a photo picked under two sheets was lost
 * (`lib/use-back-closes.ts`). The supplier page is signed out and draws the shipped `Sheet`. Two sheets are not on any
 * signed-out page, so the second step onto the sheet's entry is made the other way: Back closes it, Forward stands on it
 * again.
 */
test('jump to a part, open a sheet, step off its entry and onto it again: the same page, with what was typed', async ({ page }) => {
  await page.goto('/for-suppliers');
  const open = page.getByRole('button', { name: 'See all', exact: true }).first();
  await open.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');

  await page.evaluate(() => {
    (window as unknown as { samePage?: boolean }).samePage = true;
    const typed = document.createElement('input');
    typed.id = 'typed-here';
    document.body.append(typed);
  });
  await pressJump(page);
  await page.locator('#typed-here').fill('kept', { force: true });

  await open.click();
  const sheet = page.getByRole('dialog').filter({ hasText: 'The Toolkit' });
  await expect(sheet).toBeVisible();

  await page.evaluate(() => window.history.back());
  await expect(sheet).toBeHidden();
  await page.evaluate(() => window.history.forward());
  await page.waitForTimeout(1500);

  expect(await page.evaluate(() => (window as unknown as { samePage?: boolean }).samePage), 'the page was loaded again').toBe(true);
  await expect(page.locator('#typed-here')).toHaveValue('kept');
});

test('jump to a part, go to another page, Back: the page of the address is on the screen', async ({ page }) => {
  await page.goto('/for-suppliers');
  const open = page.getByRole('button', { name: 'See all', exact: true }).first();
  await open.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');
  await open.click();
  await expect(page.getByRole('dialog').filter({ hasText: 'The Toolkit' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog').filter({ hasText: 'The Toolkit' })).toBeHidden();
  await pressJump(page);
  await page.waitForTimeout(300);
  await page.evaluate(() => (document.querySelector('a[href="/"]') as HTMLAnchorElement).click());
  await expect(page).toHaveURL(/\/$/);
  await page.waitForTimeout(800);
  await page.evaluate(() => window.history.back());
  await expect(page).toHaveURL(/\/for-suppliers#tools$/);
  await expect(open).toBeVisible();
});
