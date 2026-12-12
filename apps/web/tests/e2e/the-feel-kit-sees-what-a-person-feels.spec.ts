import { test, expect, type Page } from '@playwright/test';
import { tapTargetsProbe, reachProbe, startFeelRecorder, readFeelRecorder } from '../../lib/walk-feel-probes';

/**
 * 🎛 THE FEEL KIT SEES WHAT A PERSON FEELS — each probe in `lib/walk-feel-probes.ts`, proven on the shape of a fault
 * the owner found by hand (10 Dec 2026), and proven quiet on the shape done right. No server, no database: CI runs it.
 */

async function draw(page: Page, body: string, style = '') {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.setContent(
    `<!doctype html><html><head><style>body{margin:0;font:16px/20px system-ui}${style}</style></head><body>${body}</body></html>`,
  );
}

async function record(page: Page, act: () => Promise<void>, ms = 1200) {
  await page.evaluate(startFeelRecorder, ms);
  await act();
  await page.waitForFunction(() => (window as unknown as { __feel?: { done: boolean } }).__feel?.done === true, null, { timeout: 5000 });
  return (await page.evaluate(readFeelRecorder)).faults;
}

test('placement: a 24 px icon button is too small; a 44 px one and a link in a sentence are fine', async ({ page }) => {
  await draw(
    page,
    `<button aria-label="Close" style="width:24px;height:24px">×</button>
     <button style="width:44px;height:44px" aria-label="Back">‹</button>
     <p>Read the <a href="#t">terms</a> before you book a supplier for your day.</p>`,
  );
  expect((await page.evaluate(tapTargetsProbe)).map((f) => f.what)).toEqual(['Close']);
});

test('placement: a Done pushed below the screen in a sheet is out of reach (the hidden group Done)', async ({ page }) => {
  await draw(
    page,
    `<div style="position:fixed;left:0;right:0;bottom:0;top:120px;background:#fff">
       <div style="height:760px">Groups</div><button style="height:44px">Done</button></div>`,
  );
  expect((await page.evaluate(reachProbe)).map((f) => f.what)).toEqual(['Done']);
});

test('placement: a Done inside a sheet that scrolls to it is in reach', async ({ page }) => {
  await draw(
    page,
    `<div style="position:fixed;left:0;right:0;bottom:0;top:120px;background:#fff;overflow-y:auto">
       <div style="height:760px">Groups</div><button style="height:44px">Done</button></div>`,
  );
  expect(await page.evaluate(reachProbe)).toEqual([]);
});

test('motion: a badge flying on its own while the page slides is caught (the Today → Guests "5")', async ({ page }) => {
  await draw(
    page,
    `<div id="pg" style="transition:transform .6s"><div><span>Guests</span></div>
       <div><span id="b" style="display:inline-block;transition:transform .6s">5</span></div></div>`,
  );
  const faults = await record(page, async () => {
    await page.evaluate(() => {
      document.getElementById('pg')!.style.transform = 'translateX(-60px)';
      document.getElementById('b')!.style.transform = 'translate(120px, 200px)';
    });
  });
  expect(faults.filter((f) => f.kind === 'moves-alone').map((f) => f.what)).toEqual([expect.stringContaining('5')]);
});

test('motion: the whole page sliding together is quiet', async ({ page }) => {
  await draw(page, `<div id="pg" style="transition:transform .6s"><div><span>Guests</span></div><div><span>5</span></div></div>`);
  const faults = await record(page, async () => {
    await page.evaluate(() => {
      document.getElementById('pg')!.style.transform = 'translateX(-60px)';
    });
  });
  expect(faults.filter((f) => f.kind === 'moves-alone')).toEqual([]);
});

test('loading: a line that shows long after the rest, and a block that pushes the page down, are caught', async ({ page }) => {
  await draw(page, `<div id="top"></div><p>Today</p><p>Your guests</p>`);
  const faults = await record(page, async () => {
    await page.evaluate(() => {
      setTimeout(() => {
        document.getElementById('top')!.innerHTML = '<div style="height:200px">Banner</div>';
      }, 600);
      setTimeout(() => {
        const p = document.createElement('p');
        p.textContent = 'Late line';
        document.body.appendChild(p);
      }, 700);
    });
  });
  const kinds = faults.map((f) => f.kind);
  expect(kinds).toContain('layout-jump');
  expect(faults.filter((f) => f.kind === 'arrives-late').map((f) => f.what).join()).toContain('Late line');
});

test('reaction: a button with no pressed look is caught; one that darkens on press is fine', async ({ page }) => {
  await draw(
    page,
    `<button id="flat" style="width:120px;height:44px;margin:20px">Flat</button>
     <button id="live" class="live" style="width:120px;height:44px;margin:20px">Live</button>`,
    `.live{background:#eee}.live:active{background:#bbb}#flat,#flat:active{background:#eee;border:0}`,
  );
  const faults = await record(page, async () => {
    for (const id of ['#flat', '#live']) {
      await page.hover(id);
      await page.mouse.down();
      await page.waitForTimeout(250);
      await page.mouse.up();
    }
  });
  expect(faults.filter((f) => f.kind === 'no-press').map((f) => f.what)).toEqual([expect.stringContaining('Flat')]);
});

test('reaction: a tap the page answers after 0.9 s is slow; one answered at once is fine', async ({ page }) => {
  await draw(
    page,
    `<button id="slow" style="width:120px;height:44px">Slow</button><button id="fast" style="width:120px;height:44px">Fast</button><div id="out"></div>`,
  );
  await page.evaluate(() => {
    const show = (t: string) => {
      const p = document.createElement('p');
      p.textContent = t;
      document.getElementById('out')!.appendChild(p);
    };
    document.getElementById('slow')!.addEventListener('click', () => setTimeout(() => show('Slow page'), 900));
    document.getElementById('fast')!.addEventListener('click', () => show('Fast page'));
  });
  const slow = await record(page, () => page.click('#slow'), 1600);
  expect(slow.filter((f) => f.kind === 'slow-answer')).toHaveLength(1);
  const fast = await record(page, () => page.click('#fast'), 600);
  expect(fast.filter((f) => f.kind === 'slow-answer')).toEqual([]);
});

test('placement: a bottom bar slid wholly off the screen is put away, not out of reach (live: the maker hides the tabs)', async ({ page }) => {
  await draw(
    page,
    `<nav style="position:fixed;left:0;right:0;bottom:0;height:64px;transform:translateY(120%)"><a href="#t">Today</a><a href="#g">Guests</a></nav>`,
  );
  expect(await page.evaluate(reachProbe)).toEqual([]);
});

test('placement: a 16 px ⓘ with the house halo presses at 46 and is fine; the same ⓘ with no halo is too small', async ({ page }) => {
  await draw(
    page,
    `<button class="halo" aria-label="About the count" style="width:16px;height:16px;min-height:0;margin:40px">i</button>
     <button aria-label="About the date" style="width:16px;height:16px;min-height:0;margin:40px">i</button>`,
    `.halo{position:relative}.halo::after{content:'';position:absolute;inset:-15px}`,
  );
  expect((await page.evaluate(tapTargetsProbe)).map((f) => f.what)).toEqual(['About the date']);
});
