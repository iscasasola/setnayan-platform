import { test, expect } from '@playwright/test';
import { wordsShowingProbe } from '../../lib/words-showing-probe';

/**
 * 👁 EVERY WORD IS SHOWING — in every state a person can put the screen in, not only the first one.
 *
 * Owner, 10 Dec 2026, Guests › March with every section folded: each heading but the last showed only the top half of
 * its words, because the heading below slid up over it. Every walk passed — the words were all in the page. This asks
 * the browser where each line is painted (`lib/words-showing-probe.ts`).
 *
 * LABS ONLY: production builds 404 `/dev/*`, so run against a dev server with the lab env:
 *   E2E_LABS=1 E2E_BASE_URL=http://localhost:3492 pnpm test:e2e every-word-is-showing
 */

const SCREENS: { path: string; name: string; states: { name: string; act?: (p: import('@playwright/test').Page) => Promise<void> }[] }[] = [
  {
    path: '/dev/guests-lab?part=screen&gview=march&march=owner',
    name: 'Guests › March',
    states: [
      { name: 'as it opens' },
      {
        name: 'every section folded',
        act: async (p) => {
          // ⇕ Fold all is the last line of the Show menu (details-march.tsx › MARCH_FOLD_ALL).
          await p.getByRole('button', { name: /^Show/ }).first().click();
          await p.getByText('Fold all headings', { exact: true }).first().click();
        },
      },
    ],
  },
];

for (const screen of SCREENS) {
  for (const state of screen.states) {
    test(`${screen.name}, ${state.name}: every word is showing at 375`, async ({ browser }) => {
      test.skip(process.env.E2E_LABS !== '1', 'labs need a dev server: E2E_LABS=1 against `next dev` with the lab env');
      test.setTimeout(240_000);
      const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
      await page.goto(screen.path, { timeout: 170_000 });
      await page.waitForLoadState('networkidle');
      if (state.act) {
        await state.act(page);
        await page.waitForTimeout(600);
      }
      // Check the whole page, a screen at a time.
      const faults = [];
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += 700) {
        await page.evaluate((top) => window.scrollTo(0, top), y);
        await page.waitForTimeout(150);
        faults.push(...(await page.evaluate(wordsShowingProbe)));
      }
      await page.close();
      expect(faults, faults.map((f) => `${f.kind}: “${f.text}” by ${f.by}`).join('\n')).toEqual([]);
    });
  }
}
