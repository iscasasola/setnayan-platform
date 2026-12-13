import { test, expect } from '@playwright/test';

/**
 * Signup routing + 404 tests (Task #35).
 *
 * Verifies the two signup variants (couple-default + vendor via
 * `?as=vendor`) don't 500 + that the email field is reachable for
 * keyboard-first signups. Also verifies the 404 surface renders the
 * editorial-brand-voice copy from `apps/web/app/not-found.tsx`
 * (per `feedback_setnayan_no_dev_text_post_launch` — terse, polite,
 * no dev jargon).
 *
 * Doesn't actually submit the form (would write a real auth row);
 * a separate auth-flow test can mock Supabase + drive the full path.
 */
test.describe('Signup routing', () => {
  test('/signup renders couple form with email field', async ({ page }) => {
    await page.goto('/signup');
    // The signup page has its own heading; first H1/H2 should be visible
    await expect(page.getByRole('heading').first()).toBeVisible();
    // The property this test exists for (see the docblock) is that the email
    // field is REACHABLE BY ITS LABEL — not that the label reads any
    // particular words. Pinning /^Email$/i made the copy the contract, and it
    // broke the day the card started saying "Email address". Match the field's
    // purpose, and assert the count so a loose matcher cannot start passing
    // against two controls or silently resolve the wrong one.
    const email = page.getByLabel(/email/i);
    await expect(email).toHaveCount(1);
    await expect(email).toBeVisible();
  });

  test('/signup?as=vendor renders vendor variant', async ({ page }) => {
    const res = await page.goto('/signup?as=vendor');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading').first()).toBeVisible();
  });

  test('unknown route returns 404 with editorial copy', async ({ page }) => {
    // Use a deeply-nested path under `/dashboard/` that doesn't match
    // any segment-defined route. A top-level slug like `/anything` is
    // caught by `app/[slug]/page.tsx` (the personal-invitation handler
    // from iteration 0002), which in test/dev environments without
    // Supabase credentials throws 500 instead of `notFound()` — that's
    // an env-dependent path, not a 404 surface. Nor is a path under
    // `/dashboard/<event>/`: since #8833 the event's `@panel/[...rest]`
    // slot matches every address there, so the event layout runs and a
    // signed-out visitor is sent to sign-in, as for `/dashboard/<event>`.
    // Three top-level segments are unambiguous: no route matches, Next
    // routes to not-found.
    const res = await page.goto('/__no_such_page__/__no_such_section__/__no_such_leaf__');
    expect(res?.status()).toBe(404);
    // Copy from `apps/web/app/not-found.tsx` line 14 — the editorial
    // model that supersedes "skeleton placeholder" dev jargon.
    await expect(
      page.getByText(/doesn.+t exist on Setnayan/i),
    ).toBeVisible();
  });
});
