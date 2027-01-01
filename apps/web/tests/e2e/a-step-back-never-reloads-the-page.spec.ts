import { test, expect } from '@playwright/test';

/**
 * A STEP BACK ONTO A LAYER'S ENTRY NEVER LOADS THE PAGE AGAIN, in a browser against a build (1 Jan 2027).
 *
 * After a jump to a part of the page the browser's entry has no state. A sheet's entry pushed over it had none of Next's
 * mark (`__NA`), and Next reloads the page on a step onto such an entry: a photo picked under two sheets was lost. The
 * supplier page is signed out and draws the shipped `Sheet`. Two sheets are not on any signed-out page, so the second
 * step onto the sheet's entry is made the other way: Back closes it, Forward stands on it again.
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
    window.location.hash = 'tools';
  });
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
