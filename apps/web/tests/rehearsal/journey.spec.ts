/**
 * RELEASE REHEARSAL — the walk.
 *
 * ONE story, in order, at 375×812, against the app built in production mode and
 * a throw-away database (`.github/workflows/release-rehearsal.yml`). It is the
 * launch-critical journey, with the Event Hub first:
 *
 *   A  the host signs in and lands on the event Home
 *   B  Event Hub Maker: Stages → Studio → a draft change → ✓ Apply → the guest
 *      page shows it (and did NOT show it before Apply)
 *   C  Guests › Setup → one guest's invitation link is copied (nothing is sent)
 *      → the guest opens it → replies yes → the host sees them coming
 *   D  the public page, signed out
 *   E  two screens left open for a minute with nothing pressed — what the app
 *      asks the database when nothing happened (owner rule: it should ask nothing)
 *
 * Every step: tells the request counter its name, asserts what a PERSON would
 * check (the name on the reply, the count on the tile — never just "it
 * loaded"), saves a screenshot, and writes its result to steps.json for the
 * summary. A failed step saves its screenshot and the page, names itself in a
 * GitHub error annotation, and the run goes red. The rest of that chapter is
 * marked "not reached"; an independent chapter still runs, so one run shows
 * every broken part of a release rather than only the first.
 *
 * ⛔ The browser refuses every address that is not this machine and records it.
 * Selectors are the app's own `data-*` hooks and accessible names — the same
 * ones its unit guards pin — so a renamed control fails here by name.
 */
import { test, expect, type Page } from '@playwright/test';
import fs from 'node:fs';
import { FIXTURE } from './fixture';
import { assertLocalUrl } from './local-only';
import { BASE, SCREENS, Walk, counted, finishWalk, phone, records, rest, settledNumber } from './walk';

const PASSWORD = process.env.REHEARSAL_HOST_PASSWORD ?? '';

test('the launch-critical journey', async ({ browser }) => {
  expect(PASSWORD, 'the workflow hands the host password in by env').not.toBe('');
  fs.mkdirSync(SCREENS, { recursive: true });

  const walk = new Walk();
  const hostCtx = await phone(browser);
  const guestCtx = await phone(browser);
  const strangerCtx = await phone(browser);
  const host = await hostCtx.newPage();
  const guest = await guestCtx.newPage();
  const stranger = await strangerCtx.newPage();

  const eventUrl = `/dashboard/${FIXTURE.eventId}`;
  const invited = FIXTURE.invitedGuest;
  // Unique to this run, so "the guest page shows it" cannot pass on old text.
  const note = `See you at the rehearsal — ${Date.now().toString(36)}.`;
  let comingBefore = -1;
  let inviteLink = '';

  // ── A · THE HOST ────────────────────────────────────────────────────────
  await walk.step('A · Host', 'Sign in as the host', () => host, async (check) => {
    await host.goto(`${BASE}/login?next=${encodeURIComponent(eventUrl)}`);
    await expect(host.getByRole('heading', { name: 'Sign in', exact: true }).first()).toBeVisible();
    await host.locator('#hr-si-email:visible').first().fill(FIXTURE.hostEmail);
    await host.locator('#hr-si-password:visible').first().fill(PASSWORD);
    await host.getByRole('button', { name: 'Continue', exact: true }).first().click();
    await host.waitForURL((u) => u.pathname === eventUrl, { timeout: 45_000 });
    check('the password is accepted and the host lands on their event');
  });

  await walk.step('A · Host', 'The event Home', () => host, async (check) => {
    // Opened again on its own, so this row of the request table is the Home's
    // cost and nothing else's (the row above also holds the sign-in).
    await host.reload();
    // The Home's first screen ("Today", home-first-screen.tsx — the v5 drawing).
    const home = host.locator('section[data-home-first-screen]:visible').first();
    await expect(home).toBeVisible();
    await expect(host.locator('[data-home-cover] h1').first()).toContainText(FIXTURE.eventName);
    check(`the event is "${FIXTURE.eventName}"`);
    await expect(host.locator('[data-home-guests-unread]')).toHaveCount(0);
    // The Guests widget's "coming" figure (owner-approved 2026-10-24: one Guests widget — the phone's tile face, the
    // md+ card's figure; whichever this width draws).
    const coming = host.locator('[data-count^="home-coming"]:visible').first();
    await expect(coming).toBeVisible();
    comingBefore = await settledNumber(coming);
    // The seed made this many say yes; the couple's own two rows may count too.
    expect(comingBefore).toBeGreaterThanOrEqual(FIXTURE.comingAtStart);
    expect(comingBefore).toBeLessThanOrEqual(FIXTURE.comingAtStart + 2);
    check(`the "coming" tile reads ${comingBefore} (the fixture has ${FIXTURE.comingAtStart} guests who said yes)`);
    await expect(host.getByRole('link', { name: /^(Event )?Hub$/ }).first()).toBeVisible();
    check('the Event Hub door is on the Home');
  });

  // ── B · THE EVENT HUB MAKER ─────────────────────────────────────────────
  /* The Maker (10 Nov 2026 onward, "the Studio half is gone"; Done since 10 Dec): one toolbar — ✕ · the stage pill ·
     Preview · ✓ Done — over the guest page itself. Its first visit lays a spotlight tour over it; Skip clears it. */
  const skipTour = async (page: Page) => {
    // The tour rises a beat after the page: give it a moment to appear before deciding there is none.
    const skip = page.getByRole('button', { name: 'Skip', exact: true }).first();
    const shown = await skip.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false);
    if (shown) {
      await skip.click();
      await expect(skip).toBeHidden({ timeout: 10_000 });
    }
  };
  /* A first visit also opens with Look's editor risen; its own "Done — back to Look on the page" lowers it, and only
     then does the toolbar show ✓ Done (the bar hides it while an editor is up). */
  const lowerEditor = async (page: Page) => {
    const close = page.locator('[data-stage-editor-close]:visible').first();
    if (await close.isVisible().catch(() => false)) await close.click();
    await expect(page.locator('[data-maker-apply] button:visible').first()).toBeVisible({ timeout: 30_000 });
  };

  await walk.step('B · Event Hub', 'Open the Event Hub Maker', () => host, async (check) => {
    await host.goto(`${BASE}${eventUrl}/launch`);
    await expect(host.locator('[data-maker-shell]:visible').first()).toBeVisible({ timeout: 45_000 });
    await expect(host.locator('[data-maker-toolbar]:visible').first()).toBeVisible();
    await skipTour(host);
    check('the Maker opens with its one toolbar');
    // It opens on Look, whose preview draws the hub's names (`data-hub-names`) above the look's tools.
    const names = host.locator('[data-hub-names]:visible').first();
    await expect(names).toBeVisible({ timeout: 45_000 });
    for (const name of FIXTURE.hostNames) await expect(names).toContainText(name);
    check(`its preview shows ${FIXTURE.hostNames.join(' & ')}`);
    await lowerEditor(host);
    await expect(host.locator('[data-maker-apply] button:visible').first()).toBeDisabled();
    check('✓ Done is off — nothing is waiting');
  }, ['A · Host']);

  await walk.step('B · Event Hub', 'Change the draft — a new note to guests', () => host, async (check) => {
    // The note is a row of the Maker's "Your event" form (`DETAILS_ITEM_GROUPS`, the Info editor `item=names` opens):
    // a typed row — tap its pill, type, and leaving the field keeps it to the draft (no Save button, `exitKeeps`).
    await host.goto(`${BASE}${eventUrl}/launch?tool=details&item=names`);
    await expect(host.locator('[data-maker-shell]:visible').first()).toBeVisible({ timeout: 45_000 });
    await skipTour(host);
    const row = host.locator('[data-form-row="special_message"][data-form-row-kind="typed"]:visible').first();
    await expect(row).toBeVisible({ timeout: 30_000 });
    await row.scrollIntoViewIfNeeded();
    await row.locator('[data-form-row-pill]').first().click();
    const box = row.locator('textarea:visible, input:not([type="hidden"]):visible').first();
    await expect(box).toBeVisible();
    await box.fill(note);
    await box.press('Tab');
    await expect(row.locator('[data-form-row-words]').first()).toContainText(note.slice(0, 24), { timeout: 20_000 });
    await expect(host.locator('[data-form-row="special_message"] [data-form-row-unsaved]')).toHaveCount(0);
    check('the note is typed in its row and kept to the draft (no Save button)');
    // A draft is the host's alone until Done.
    await stranger.goto(`${BASE}/${FIXTURE.slug}`);
    await expect(stranger.locator('h1[data-motion="arrive-names"]:visible').first()).toBeVisible();
    await expect(stranger.getByText(note)).toHaveCount(0);
    check('the guest page does NOT show the draft yet');
    await rest(stranger);
    await lowerEditor(host);
    await expect(host.locator('[data-maker-apply-count]:visible').first()).toBeVisible({ timeout: 30_000 });
    await expect(host.locator('[data-maker-apply] button:visible').first()).toBeEnabled();
    check('✓ Done now shows a change waiting');
  }, ['A · Host']);

  await walk.step('B · Event Hub', '✓ Done', () => host, async (check) => {
    await host.locator('[data-maker-apply] button:visible').first().click();
    const sheet = host.locator('[data-apply-pro-sheet]:visible').first();
    await expect(sheet).toBeVisible();
    const withoutPro = sheet.locator('[data-apply-pro-without]:visible').first();
    if (await withoutPro.count()) {
      await withoutPro.click();
      check('Done asked about the full Event Hub\'s parts; put live without them');
    } else {
      await expect(sheet).toContainText('Ready for guests');
      await sheet.locator('[data-apply-done]:visible').first().click();
      check('the sheet says "Ready for guests"');
    }
    await expect(sheet).toBeHidden({ timeout: 30_000 });
    await expect(host.locator('[data-maker-save-status="error"], [data-maker-save-status="held"]')).toHaveCount(0);
    await expect(host.locator('[data-maker-apply-count]')).toHaveCount(0, { timeout: 30_000 });
    check('nothing is left waiting — the change is live');
  }, ['A · Host']);

  await walk.step('B · Event Hub', 'The guest page shows the change', () => stranger, async (check) => {
    await stranger.goto(`${BASE}/${FIXTURE.slug}`);
    await expect(stranger.locator('h1[data-motion="arrive-names"]:visible').first()).toBeVisible({ timeout: 45_000 });
    // The note's place depends on the page's layout (the scroll, or a tab reached by `#site-*`): find it wherever it
    // is, then bring it on screen — a Details tab first, if the note sits behind one.
    await expect(stranger.getByText(note).first()).toBeAttached({ timeout: 30_000 });
    const said = stranger.getByText(note).filter({ visible: true }).first();
    if (!(await said.count())) {
      const details = stranger.getByRole('link', { name: 'Details', exact: true }).first();
      if (await details.isVisible().catch(() => false)) await details.click();
    }
    await expect(said).toBeVisible({ timeout: 30_000 });
    check('the new note is on the guest page');
  }, ['A · Host']);

  // ── C · INVITE → REPLY ──────────────────────────────────────────────────
  await walk.step('C · Guests', 'Guests › Setup', () => host, async (check) => {
    await rest(stranger);
    await host.goto(`${BASE}${eventUrl}/guests?gview=share`);
    await expect(host.locator('[data-guest-setup]:visible').first()).toBeVisible({ timeout: 45_000 });
    // The setup view is the "Guests settings" page now (no segment tabs, no "Send to N" button): it opening is the check.
    check('the guest list\'s setup (Guests settings) opens');
  }, ['A · Host']);

  await walk.step('C · Guests', 'Send to one guest — copy their invitation link', () => host, async (check) => {
    await host.goto(`${BASE}${eventUrl}/guests/${invited.id}`);
    // The card's first quick action (20 Nov card): "Send invite", inside the cell. With no share sheet on this machine it
    // opens the cell's own menu, where Copy link is.
    const cell = host.locator('[data-guest-invite-cell] button:visible').first();
    await expect(cell).toBeVisible({ timeout: 45_000 });
    await expect(cell).toHaveAttribute('aria-label', `Send invite to ${invited.fullName}`);
    check(`the card is ${invited.fullName}'s, and they have not been invited yet`);
    await cell.click();
    const panel = host.locator('[data-guest-invite-panel]:visible').first();
    await expect(panel).toBeVisible();
    await panel.locator('[data-guest-invite-copy-link]:visible').first().click();
    await expect(panel.locator('[data-guest-invite-copy-link]:visible').first()).toContainText('Copied');
    const copied = await host.evaluate(() => (window as unknown as { __rehearsalCopied?: string[] }).__rehearsalCopied ?? []);
    inviteLink = copied[copied.length - 1] ?? '';
    const link = assertLocalUrl(inviteLink, 'the copied invitation link');
    expect(link.pathname).toBe(`/${FIXTURE.slug}`);
    expect(link.searchParams.get('invite') ?? '').not.toBe('');
    check(`the link opens this event (/${FIXTURE.slug}) and carries ${invited.firstName}'s own key`);
    check('copied only — nothing was emailed, texted or shared');
  }, ['A · Host']);

  await walk.step('C · Guests', 'The guest opens the link', () => guest, async (check) => {
    await rest(host);
    await guest.goto(inviteLink);
    // Since 2026-10-19 the personal link lands on the invitation itself (`/{slug}`) whenever a reply is asked
    // (app/[slug]/invite/the-personal-link-opens-the-landing.test.ts), and its cover button is the door to the reply.
    await guest.waitForURL((u) => u.pathname === `/${FIXTURE.slug}`, { timeout: 45_000 });
    const cover = guest.locator('header[data-pahina-first-screen]:visible').first();
    await expect(cover).toBeVisible();
    for (const name of FIXTURE.hostNames) await expect(cover).toContainText(name);
    check(`the invitation names the hosts (${FIXTURE.hostNames.join(' & ')})`);
    await expect(guest.locator('a[data-cover-rsvp]:visible').first()).toBeVisible();
    check(`"${(await guest.locator('a[data-cover-rsvp]:visible').first().innerText()).trim()}" is offered`);
  }, ['A · Host']);

  await walk.step('C · Guests', 'The guest replies yes', () => guest, async (check) => {
    await guest.locator('a[data-cover-rsvp]:visible').first().click();
    await guest.waitForURL((u) => u.pathname.endsWith('/invite/reply'), { timeout: 45_000 });
    await expect(guest.locator('[data-reply-for]:visible').first()).toContainText(invited.firstName);
    check(`the reply is addressed to ${invited.fullName}`);
    await guest.locator('label[data-rsvp-answer]:visible', { hasText: 'Joyfully accepts' }).first().click();
    await guest.locator('#contact_mobile:visible').first().fill('09171234567');
    await guest.locator('#rsvp_terms:visible').first().check();
    await guest.getByRole('button', { name: 'Send my reply' }).first().click();
    await guest.waitForURL((u) => u.searchParams.get('rsvp') === 'ok', { timeout: 45_000 });
    const popup = guest.locator('[data-ticket-popup]:visible').first();
    if (await popup.isVisible().catch(() => false)) {
      await popup.getByRole('button', { name: 'Close' }).first().click();
    }
    await expect(guest.locator('[data-landing-done]:visible').first()).toBeVisible();
    // The thank-you's own words (the couple may rewrite them): today's default is "You're on the list."
    const said = guest.locator('[data-landing-heading]:visible').first();
    await expect(said).toContainText(/on the list|You replied/);
    check(`the page answers "${(await said.innerText()).trim()}"`);
    await expect(guest.getByText(/Save my ticket/).first()).toBeVisible();
    check('the ticket is handed over ("Save my ticket")');
  }, ['A · Host']);

  await walk.step('C · Guests', 'The host sees the guest is coming', () => host, async (check) => {
    await rest(guest);
    await host.goto(`${BASE}${eventUrl}/guests?q=${encodeURIComponent(invited.lastName)}`);
    const row = host.locator(`[data-guest-row][data-guest-id="${invited.id}"]:visible`).first();
    await expect(row).toBeVisible({ timeout: 45_000 });
    // The 20 Nov row draws the reply as a ✓ pill (named "Coming"), not the word.
    await expect(row.locator('[data-reply="attending"]').first()).toBeAttached();
    check(`${invited.fullName} is marked Coming (attending) in the guest list`);
    await host.goto(`${BASE}${eventUrl}`);
    await expect(host.locator('[data-count^="home-coming"]:visible').first()).toContainText(String(comingBefore + 1), { timeout: 20_000 });
    check(`the Home's "coming" count went ${comingBefore} → ${comingBefore + 1}`);
  }, ['A · Host']);

  // ── E (first half) · THE HOST'S HOME, LEFT OPEN ─────────────────────────
  const IDLE_SECONDS = 60;
  await walk.step('E · Left open', `The host's Home, left open for ${IDLE_SECONDS} seconds`, () => host, async (check) => {
    // The step above ended on the Home and waited for it to go quiet. Nothing
    // is pressed here: whatever is counted now, the app asked on its own.
    await expect(host.locator('section[data-home-first-screen]:visible').first()).toBeVisible();
    await host.waitForTimeout(IDLE_SECONDS * 1000);
    await expect(host.locator('section[data-home-first-screen]:visible').first()).toBeVisible();
    const { stepDb } = await counted();
    check(`nothing was pressed for ${IDLE_SECONDS} s — the app made ${stepDb < 0 ? 'an unread number of' : stepDb} database requests on its own`);
  }, ['A · Host', 'C · Guests']);

  // ── D · A STRANGER ──────────────────────────────────────────────────────
  await walk.step('D · Public', 'The public guest page, signed out', () => stranger, async (check) => {
    await rest(host);
    await rest(guest);
    await strangerCtx.clearCookies();
    await stranger.goto(`${BASE}/${FIXTURE.slug}`);
    const names = stranger.locator('h1[data-motion="arrive-names"]:visible').first();
    await expect(names).toBeVisible({ timeout: 45_000 });
    for (const name of FIXTURE.hostNames) await expect(names).toContainText(name);
    check(`the hosts' names are on the page (${FIXTURE.hostNames.join(' & ')})`);
    const date = stranger.locator('p[data-motion="arrive-date"]:visible').first();
    await expect(date).toBeVisible();
    await expect(date).toContainText(/\d/);
    check(`the date reads "${(await date.innerText()).trim().replace(/\s+/g, ' ')}"`);
    await expect(stranger.getByText(invited.fullName)).toHaveCount(0);
    check('no guest is named to a stranger');
  });

  await walk.step('E · Left open', `The guest page, left open for ${IDLE_SECONDS} seconds`, () => stranger, async (check) => {
    const names = stranger.locator('h1[data-motion="arrive-names"]:visible').first();
    await expect(names).toBeVisible();
    await stranger.waitForTimeout(IDLE_SECONDS * 1000);
    await expect(names).toBeVisible();
    const { stepDb } = await counted();
    check(`nothing was pressed for ${IDLE_SECONDS} s — the app made ${stepDb < 0 ? 'an unread number of' : stepDb} database requests on its own`);
  }, ['D · Public']);

  finishWalk();
  await Promise.all([hostCtx.close(), guestCtx.close(), strangerCtx.close()]);

  const failed = records.filter((r) => r.ok !== true);
  expect(
    failed.map((r) => `${r.title}: ${r.error ?? 'failed'}`),
    'every step of the rehearsal must pass',
  ).toEqual([]);
});
