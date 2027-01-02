/**
 * RELEASE REHEARSAL — ONE WHOLE EVENT, from the first question to the review.
 *
 * Owner, 28 Dec 2026: "test all different parts of an event, on how suppliers and clients interact to the dashboard
 * rather than just waiting for the date" · "exclusively for the purpose of being able to test all the features".
 *
 * Seven people on seven phones (375×812): the couple, a photographer, a caterer, a band, a coordinator, a guest and one of Setnayan's team. After each thing one of
 * them does, the OTHER side's screen is opened to see it. Between chapters `day-jump.sql` moves the event: Planning →
 * Invitation → The Day → the morning after → a month after.
 *
 * A chapter that needs an earlier one names it, so one run shows every break and not only the first.
 * ⛔ Every address passes `assertLocalUrl`; the browser refuses the rest.
 */
import { test, expect, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { FIXTURE, WHOLE_EVENT } from './fixture';
import { assertLocalUrl } from './local-only';
import { runDayJump, type DayJumpStage } from './day-jump';
import { ERROR_SCREEN_TEXT } from './sweep-rules';
import { BASE, SCREENS, Walk, finishWalk, nameWalk, phone, recordPresses, records, rest } from './walk';

const PASSWORD = process.env.REHEARSAL_WHOLE_PASSWORD ?? '';
const DB = assertLocalUrl(process.env.REHEARSAL_DB_URL ?? '', 'the rehearsal database');
const E = WHOLE_EVENT;
const SHOP = E.shops.supplier;
const LONG = { timeout: 45_000 };

/** One value from the throw-away database: an id a screen's address needs. Never used as a check. */
function lookUp(sql: string): string {
  const r = spawnSync('psql', ['-X', '-A', '-t', '-c', sql], {
    env: {
      ...process.env,
      PGHOST: DB.hostname, PGPORT: DB.port || '5432', PGUSER: decodeURIComponent(DB.username || 'postgres'),
      PGPASSWORD: decodeURIComponent(DB.password || ''), PGDATABASE: DB.pathname.replace(/^\//, '') || 'postgres',
    },
    encoding: 'utf8',
  });
  const v = (r.stdout ?? '').trim();
  if (r.status !== 0 || !v) throw new Error(`nothing found in the database for this step (${(r.stderr ?? '').trim() || 'no row'})`);
  return v;
}

/** A real picture (a plain coloured one), so the phone can open and shrink it as it would a photo. */
function picture(width: number, height: number, [r, g, b]: [number, number, number]): Buffer {
  const chunk = (kind: string, data: Buffer) => {
    const named = Buffer.concat([Buffer.from(kind, 'latin1'), data]);
    const out = Buffer.alloc(8 + named.length);
    out.writeUInt32BE(data.length, 0);
    named.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(named), 4 + named.length);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set([r, g, b], 1 + x * 3);
  const rows = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');

/** The six digits an authenticator app shows now for this key (RFC 6238: SHA-1, 30 seconds). */
function sixDigits(key: string): string {
  let bits = '';
  for (const c of key.replace(/[\s=]/g, '').toUpperCase()) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0');
  const secret = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const at = Buffer.alloc(8);
  at.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const mac = createHmac('sha1', secret).update(at).digest();
  return String((mac.readUInt32BE(mac[19]! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/**
 * Waits until the controls on screen answer: a page is drawn before React has taken its buttons over, and a press in
 * between does nothing. A control React never owns must not hold the walk, so the wait ends by itself.
 */
async function awake(page: Page): Promise<void> {
  await page.waitForLoadState('load').catch(() => {});
  await page
    .waitForFunction(
      () => {
        const shown = [...document.querySelectorAll('button, input:not([type="hidden"]), textarea, [role="switch"]')].filter((el) => el.checkVisibility());
        return shown.length > 0 && shown.every((el) => Object.keys(el).some((k) => k.startsWith('__reactProps$')));
      },
      undefined,
      { timeout: 10_000 },
    )
    .catch(() => {});
}

test('one whole event, both sides', async ({ browser }) => {
  test.setTimeout(40 * 60_000);
  expect(PASSWORD, 'the workflow hands the password in by env').not.toBe('');
  fs.mkdirSync(SCREENS, { recursive: true });
  nameWalk({ file: 'whole-steps.json', prefix: 'whole-' });

  const walk = new Walk();
  const contexts = await Promise.all(Array.from({ length: 7 }, () => phone(browser)));
  await Promise.all(contexts.map(recordPresses));
  const [couple, supplier, coordinator, guest, team, caterer, band] = (await Promise.all(contexts.map((c) => c.newPage()))) as [Page, Page, Page, Page, Page, Page, Page];

  const event = `/dashboard/${E.eventId}`;
  const client = `/vendor-dashboard/clients/${E.eventId}`;
  const run = Date.now().toString(36);
  let thread = '';
  let booking = '';

  const open = async (page: Page, path: string) => {
    await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
    await awake(page);
  };
  const again = async (page: Page) => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await awake(page);
  };
  const button = (page: Page, name: string | RegExp) =>
    page.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }).filter({ visible: true }).first();
  const moveTo = (stage: DayJumpStage) => {
    const r = runDayJump(DB, E.eventId, stage);
    return `the event now stands on "${stage.replace(/_/g, ' ')}" (${r.from} → ${r.to})`;
  };
  const signIn = async (page: Page, email: string, next: string, password = PASSWORD) => {
    await open(page, `/login?next=${encodeURIComponent(next)}`);
    await page.locator('#hr-si-email:visible').first().fill(email);
    await page.locator('#hr-si-password:visible').first().fill(password);
    await button(page, 'Continue').click();
    await page.waitForURL((u) => u.pathname !== '/login', LONG); // `/login/code` when the account owes a code
  };
  const boxes = (page: Page) => page.locator('[data-code-boxes]:visible input[name="code"]').first();
  /** Profile › Sign-in & security: turns two-step sign-in on with an authenticator, and gives back its key. */
  const turnOnTwoStep = async (page: Page): Promise<string> => {
    await page.locator('[data-two-step="off"]:visible').getByRole('button', { name: 'Turn on' }).click();
    const name = page.locator('[data-two-step-name]:visible').first();
    await expect(name).toBeVisible(LONG);
    const box = name.locator('input:visible');
    if (!(await box.count())) await name.locator('[data-form-row-pill]').first().click();
    await box.first().fill('Walk phone');
    await name.getByRole('button', { name: 'Continue', exact: true }).click();
    const shown = page.locator('[data-two-step-key]:visible').first();
    await expect(shown).toBeVisible(LONG);
    const key = (await shown.innerText()).replace(/\s/g, '');
    await boxes(page).fill(sixDigits(key));
    await expect(boxes(page)).toBeHidden(LONG);
    const codes = page.locator('[data-two-step-backup-codes]:visible').first();
    if (await codes.isVisible()) await button(page, 'I saved them').click();
    return key;
  };
  /** Says it in the chat, and waits until it is in the conversation. */
  const say = async (page: Page, words: string) => {
    const box = page.locator('[data-chat-one-box]:visible').first();
    await box.getByRole('textbox', { name: 'Message' }).fill(words);
    await box.getByRole('button', { name: /^Send/ }).first().click();
    await expect(page.getByText(words).filter({ visible: true }).first()).toBeVisible(LONG);
  };

  // ── A · EVERYONE SIGNS IN ───────────────────────────────────────────────
  const SIGN = 'A · Sign in';
  await walk.step(SIGN, 'The couple signs in', () => couple, async (check) => {
    await signIn(couple, E.accounts.couple.email, event);
    await expect(couple.locator('[data-home-cover] h1').first()).toContainText(E.eventName, LONG);
    check(`their Home is "${E.eventName}"`);
  });
  await walk.step(SIGN, 'The supplier signs in', () => supplier, async (check) => {
    await signIn(supplier, E.accounts.supplier.email, '/vendor-dashboard');
    await expect(supplier).toHaveURL(/\/vendor-dashboard/, LONG);
    await expect(supplier.getByText(SHOP.name).first()).toBeAttached(LONG);
    check(`the shop is "${SHOP.name}"`);
  });
  await walk.step(SIGN, 'The coordinator signs in and sees the event they run', () => coordinator, async (check) => {
    await signIn(coordinator, E.accounts.coordinator.email, '/vendor-dashboard');
    await open(coordinator, `${event}/guests`);
    await expect(coordinator.locator(`[data-guest-row][data-guest-id="${E.guest.id}"]:visible`).first()).toBeVisible(LONG);
    check('the couple’s guest list opens for them');
  });

  // ── B · ASK ─────────────────────────────────────────────────────────────
  const ASK = 'B · Ask';
  /** From the shop's own page to the chat it opens; answers with the chat's id. */
  const askShop = async (slug: string, service: string) => {
    await open(couple, `/v/${slug}`);
    await couple.locator('a[data-shop-main-inquire]:visible').first().click();
    const card = couple.locator(`[data-inquire-step="services"] ${service} [role="switch"]:visible`).first();
    await expect(card).toBeVisible(LONG);
    const next = couple.locator('[data-testid="inquire-next"]:visible').first();
    if (await next.isDisabled()) await card.click();
    await next.click();
    await couple.locator('[data-testid="inquire-send"]:visible').first().click();
    await expect(couple.locator('[data-inquire-sent]:visible').first()).toBeVisible(LONG);
    await couple.locator('[data-testid="inquire-open-chat"]:visible').first().click();
    await couple.waitForURL((u) => u.pathname.startsWith(`${event}/messages/`), LONG);
    return new URL(couple.url()).pathname.split('/').pop() ?? '';
  };
  await walk.step(ASK, 'The couple asks the photographer', () => couple, async (check) => {
    thread = await askShop(SHOP.slug, `[data-inquire-service="${SHOP.cardId}"]`);
    check('the shop page says it was sent');
    check('the chat with the photographer opens');
  }, [SIGN]);
  await walk.step(ASK, 'On a computer, before answering, the supplier opens every part of "About this chat"', () => supplier, async (check) => {
    const small = supplier.viewportSize();
    await supplier.setViewportSize({ width: 1280, height: 900 });
    try {
      for (const part of ['Quote & payments', 'Files & contracts', 'Schedule', 'Full customer profile']) {
        await open(supplier, '/vendor-dashboard/messages');
        // On a computer the inbox opens the newest chat beside the list by itself.
        await supplier.waitForURL((u) => u.pathname.endsWith(`/messages/${thread}`), LONG);
        await awake(supplier);
        await button(supplier, 'About this chat').click();
        await supplier.getByRole('menuitem', { name: part, exact: true }).filter({ visible: true }).first().click();
        // An unanswered ask sends some of these straight back to the chat; either way it is never the error screen.
        await supplier.waitForTimeout(5_000);
        await expect(supplier.getByText('Couldn’t open your shop console'), part).toHaveCount(0);
        await expect(supplier.getByText(/Elena|Marco/).filter({ visible: true }).first(), part).toBeVisible(LONG);
        check(`${part} → ${new URL(supplier.url()).pathname.startsWith(client) ? 'the client page' : 'the chat'}`);
      }
    } finally {
      if (small) await supplier.setViewportSize(small);
    }
  });
  await walk.step(ASK, 'The supplier sees the ask and accepts it', () => supplier, async (check) => {
    await open(supplier, `/vendor-dashboard/messages/${thread}`);
    const ask = supplier.locator('[data-chat-inquiry-card]:visible').first();
    await expect(ask).toBeVisible(LONG);
    await expect(supplier.getByText(/Elena|Marco/).filter({ visible: true }).first()).toBeVisible();
    check('the ask names the couple');
    // The chat's address leads a supplier on to the client's own page: that one has to wake too.
    await awake(supplier);
    await supplier.locator('[data-inquiry-answers]:visible').first().getByRole('button', { name: 'Accept', exact: true }).click();
    await expect(supplier.locator('[data-chat-inquiry-card]:visible')).toHaveCount(0, LONG);
    check('accepted: the ask is answered');
  });
  // 🪟 A chat drawn twice on one page (30 Dec 2026): every row of this menu took the page down for both sides.
  for (const [who, page, inbox, parts] of [
    ['supplier', () => supplier, '/vendor-dashboard/messages', ['Quote & payments', 'Files & contracts', 'Schedule', 'Full customer profile']],
    ['couple', () => couple, `${event}/messages`, ['Quote', 'Payments', 'Files', 'Schedule', 'Booking details']],
  ] as const) {
    await walk.step(ASK, `On a computer, once accepted, the ${who} opens every part of "About this chat"`, page, async (check) => {
      const wide = page();
      const small = wide.viewportSize();
      const crashes: string[] = [];
      const heard = (e: Error) => void crashes.push(e.message.slice(0, 160));
      await wide.setViewportSize({ width: 1280, height: 900 });
      wide.on('pageerror', heard);
      try {
        for (const part of parts) {
          // From the inbox, which opens the newest chat beside the list: the chat's own address leads a supplier elsewhere.
          await open(wide, inbox);
          await wide.waitForURL((u) => u.pathname.endsWith(`/messages/${thread}`), LONG);
          await awake(wide);
          await button(wide, 'About this chat').click();
          await wide.getByRole('menuitem', { name: part, exact: true }).filter({ visible: true }).first().click();
          await wide.waitForTimeout(5_000);
          await expect(wide.getByText(/Couldn’t open your shop console|Something on our end didn’t work|Application error/).filter({ visible: true }), part).toHaveCount(0);
          expect(crashes, part).toEqual([]);
          check(`${part} opens`);
        }
      } finally {
        wide.off('pageerror', heard);
        if (small) await wide.setViewportSize(small);
      }
    });
  }

  // ── B2 · ANOTHER SHOP SAYS NO ───────────────────────────────────────────
  const NO = 'B2 · Another shop says no';
  let refused = '';
  await walk.step(NO, 'The couple asks a second shop', () => couple, async (check) => {
    refused = await askShop(FIXTURE.supplier.shopSlug, '[data-inquire-service]');
    check('the second chat opens');
  }, [SIGN]);
  await walk.step(NO, 'That shop declines', () => team, async (check) => {
    try {
      await signIn(team, FIXTURE.supplier.email, '/vendor-dashboard', process.env.REHEARSAL_SUPPLIER_PASSWORD ?? '');
      await open(team, `/vendor-dashboard/messages/${refused}`);
      await team.waitForURL(/\/vendor-dashboard\/clients\//, LONG); // it forwards to the client's page; wait for that one
      await awake(team);
      await team.locator('[data-inquiry-answers]:visible').first().getByRole('button', { name: 'Decline', exact: true }).click();
      await expect(team.getByText(/You declined this inquiry/).filter({ visible: true }).first()).toBeVisible(LONG);
      check('the shop reads that it declined');
    } finally {
      await team.context().clearCookies(); // this phone is Setnayan's team later on
    }
  });
  await walk.step(NO, 'The couple is told, and is shown other shops', () => couple, async (check) => {
    await open(couple, `${event}/messages/${refused}`);
    await expect(couple.getByText(/declined this inquiry/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the chat says the shop declined');
    await expect(couple.getByRole('link', { name: /similar suppliers/i }).filter({ visible: true }).first()).toBeVisible(LONG);
    check('and offers similar suppliers');
    await open(couple, `${event}/messages/${thread}`);
    await expect(couple.getByText(/declined this inquiry/)).toHaveCount(0);
    check('the photographer’s chat says nothing of it');
  });

  // ── C · QUOTE AND BOOK ──────────────────────────────────────────────────
  const BOOK = 'C · Quote and book';
  const sendQuote = async () => {
    await open(supplier, `/vendor-dashboard/messages/${thread}?compose=quote`);
    const form = supplier.locator('form[data-quote-one-screen]:visible').first();
    await expect(form.locator('[data-quote-line-title]:visible').first()).toHaveValue(SHOP.cardTitle, LONG);
    // The quote opens filled from the card; how long it stands is the supplier's to say, and Send waits for it.
    await form.getByRole('button', { name: /^Valid until:/ }).click();
    await supplier.locator('[role="option"]:visible', { hasText: '14 days' }).first().click();
    const send = supplier.getByRole('button', { name: 'Send quote', exact: true }).filter({ visible: true }).first();
    await send.click();
    await expect(supplier.locator('form[data-quote-one-screen]:visible')).toHaveCount(0, LONG);
  };
  /** Opens the newest quote in the chat, and accepts it. */
  const acceptQuote = async () => {
    await open(couple, `${event}/messages/${thread}`);
    await couple.getByRole('link', { name: 'See the quote' }).filter({ visible: true }).last().click();
    // It rises over the chat as a sheet; the address keeps which quote it is.
    await couple.waitForURL((u) => (u.searchParams.get('panel') ?? u.pathname).startsWith('/proposals/'), LONG);
    await expect(couple.getByText('30,000').filter({ visible: true }).first()).toBeVisible(LONG);
    await button(couple, 'Accept quote').click();
    await expect(button(couple, `Ask ${SHOP.name} to confirm your booking`)).toBeVisible(LONG);
  };
  await walk.step(BOOK, 'The supplier sends a quote', () => supplier, async (check) => {
    await sendQuote();
    check('the quote left the form');
  }, [ASK]);
  await walk.step(BOOK, 'The couple reads the quote and accepts it', () => couple, async (check) => {
    await acceptQuote();
    check('the quote shows ₱30,000');
    check('accepted: the next step is to ask for the booking');
  });
  const askToBook = async () => {
    await button(couple, `Ask ${SHOP.name} to confirm your booking`).click();
    // The quote's own page and the chat's card say it in their own words.
    const sent = couple.getByText(/Booking requested|you asked them to confirm your booking/).filter({ visible: true }).first();
    // A confirm may come first (what the booking closes, the date it sets): say yes to each, a person would.
    // The quote itself is a sheet too, and stays up behind them.
    for (let i = 0; i < 4 && !(await sent.isVisible().catch(() => false)); i++) {
      const sheet = couple.locator('[role="dialog"]:visible, [data-lock-popup]:visible').filter({ hasNotText: 'Total across payments' }).last();
      const shown = await Promise.race([
        sent.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'sent', () => 'none'),
        sheet.waitFor({ state: 'visible', timeout: 15_000 }).then(() => 'sheet', () => 'none'),
      ]);
      if (shown !== 'sheet') break;
      await sheet.getByRole('button', { name: /Yes|Agree|Ask|Book|Continue|anyway/ }).last().click();
      await couple.waitForTimeout(1_500);
    }
    await expect(sent).toBeVisible(LONG);
  };
  await walk.step(BOOK, 'The couple asks for the booking', () => couple, async (check) => {
    await askToBook();
    check('the page says it is waiting for the photographer');
  });
  // The ask covers the whole screen, with its own buttons; the same ones lie under it in the page. Press the ones a
  // person sees — pressing before it had risen hit the covered copy and waited for nothing (r53).
  const theAsk = async (name: string | RegExp) => {
    const panel = supplier.locator('[data-chat-blocker="booking_ask"]');
    await expect(panel, 'the ask covers the chat').toBeVisible(LONG);
    return panel.getByRole('button', { name }).filter({ visible: true }).first();
  };
  await walk.step(BOOK, 'The supplier turns it down, and says why', () => supplier, async (check) => {
    await open(supplier, client);
    await (await theAsk(/^Turn down$/)).click();
    await supplier.locator('[data-decline-why]:visible').first().click();
    await supplier.getByRole('option', { name: 'Fully booked' }).filter({ visible: true }).first().click();
    await button(supplier, 'Turn it down').click();
    await supplier.waitForURL((u) => u.searchParams.has('lock_decline'), LONG);
    expect(new URL(supplier.url()).searchParams.get('lock_decline'), 'the answer to the supplier’s no').toMatch(/^(ok|declined)$/);
    check('turned down');
  });
  await walk.step(BOOK, 'The couple reads why, and asks once more', () => couple, async (check) => {
    await open(couple, `${event}/messages/${thread}`);
    await expect(couple.getByText(/Not available · Fully booked/).filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(couple.getByText(/^Booked/).filter({ visible: true })).toHaveCount(0);
    check('the chat gives the reason, and nothing reads Booked');
    await askToBook();
    check('they can ask the same shop again');
  });
  const agree = async () => {
    await open(supplier, client);
    await (await theAsk(/^(Agree to this booking|Agree and book)$/)).click();
    await supplier.waitForURL((u) => u.searchParams.has('lock_agree'), LONG);
    expect(new URL(supplier.url()).searchParams.get('lock_agree'), 'the answer to the supplier’s yes').toBe('ok');
    booking = lookUp(`SELECT vendor_id FROM public.event_vendors WHERE event_id = '${E.eventId}' AND marketplace_vendor_id = '${SHOP.id}' AND archived_at IS NULL LIMIT 1`);
  };
  const seesBooked = async () => {
    await open(couple, `${event}/messages/${thread}`);
    await expect(couple.getByText(/^Booked/).filter({ visible: true }).first()).toBeVisible(LONG);
  };
  await walk.step(BOOK, 'The supplier agrees', () => supplier, async (check) => {
    await agree();
    check('the booking is agreed');
  });
  await walk.step(BOOK, 'The couple sees it is booked', () => couple, async (check) => {
    await seesBooked();
    check('their quote now reads Booked');
  });

  // ── C2 · CANCELLED, AND BOOKED AGAIN ────────────────────────────────────
  // Before any money moved the couple may take a booking back; its quote is over with it (owner, 25 Dec 2026).
  const UNDO = 'C2 · Cancelled, and booked again';
  await walk.step(UNDO, 'The couple cancels the booking', () => couple, async (check) => {
    await open(couple, `${event}/vendors/${booking}/workspace?tab=details`);
    await couple.getByRole('button', { name: `Cancel booking with ${SHOP.name}` }).filter({ visible: true }).first().click();
    await button(couple, 'Yes, cancel').click();
    await expect.poll(() => lookUp(`SELECT count(*) FROM public.event_vendors WHERE event_id = '${E.eventId}' AND marketplace_vendor_id = '${SHOP.id}'`), LONG).toBe('0');
    check('the booking is gone');
    await open(couple, `${event}/messages/${thread}`);
    await expect(couple.getByText(/Booking cancelled by the hosts/).filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(button(couple, 'Ask this shop again')).toBeVisible(LONG);
    await expect(button(couple, `Ask ${SHOP.name} to confirm your booking`)).toHaveCount(0);
    check('the chat says so; the old price can’t be booked, and they may ask again');
  }, [BOOK]);
  await walk.step(UNDO, 'The supplier is told, and their day is open', () => supplier, async (check) => {
    await expect.poll(() => lookUp(`SELECT count(*) FROM public.notifications WHERE event_id = '${E.eventId}' AND type = 'booking_cancelled'`), LONG).toBe('1');
    check('one notice, not two');
    expect(lookUp(`SELECT count(*) FROM public.vendor_schedule_pool_bookings b WHERE b.vendor_profile_id = '${SHOP.id}' AND b.event_id = '${E.eventId}' AND b.released_at IS NULL`), 'days still held for this event').toBe('0');
    check('nothing is held on their calendar for it');
    await open(supplier, `/vendor-dashboard/messages/${thread}`);
    await expect(supplier.getByText(/Booking cancelled by the hosts/).filter({ visible: true }).first()).toBeVisible(LONG);
    await open(supplier, '/vendor-dashboard');
    await expect(supplier.locator('main:visible, [role="main"]:visible').first()).toBeVisible(LONG);
    check('the chat says it was cancelled, and Today still opens');
  });
  await walk.step(UNDO, 'The couple asks the same shop again', () => couple, async (check) => {
    await button(couple, 'Ask this shop again').click();
    await expect(couple.getByText(/would like to ask (you )?again/i).filter({ visible: true }).first()).toBeVisible(LONG);
    expect(new URL(couple.url()).pathname, 'the same conversation').toContain(thread);
    await expect(button(couple, 'Ask this shop again')).toHaveCount(0, LONG);
    check('it is said once, in the same chat');
  });
  await walk.step(UNDO, 'The supplier sends a new quote, and the couple accepts it', () => couple, async (check) => {
    await sendQuote();
    check('the new quote left the form');
    await acceptQuote();
    check('the couple accepted the new one');
  });
  await walk.step(UNDO, 'They book again', () => couple, async (check) => {
    await askToBook();
    await agree();
    await seesBooked();
    check('asked, agreed, and it reads Booked');
    expect(lookUp(`SELECT count(*) FROM public.event_vendors WHERE event_id = '${E.eventId}' AND marketplace_vendor_id = '${SHOP.id}' AND archived_at IS NULL`), 'bookings of this shop').toBe('1');
    check('one booking, not two');
  });

  // ── D · PAY ─────────────────────────────────────────────────────────────
  const PAY = 'D · Pay';
  await walk.step(PAY, 'The couple records a payment', () => couple, async (check) => {
    await open(couple, `${event}/vendors/${booking}/workspace?tab=payments`);
    await button(couple, 'I already paid — record it').click();
    await couple.locator('#deposit_php:visible').first().fill('10000');
    const method = couple.locator('#method:visible').first();
    if (await method.count()) await method.fill('Bank transfer').catch(() => {});
    await couple.locator('#reference:visible').first().fill(`WHOLE-${run}`);
    await couple.locator('#proof').first().setInputFiles({ name: `receipt-${run}.png`, mimeType: 'image/png', buffer: picture(400, 800, [40, 90, 160]) });
    await couple.locator('button[type="submit"]:visible', { hasText: 'Record payment' }).last().click();
    await expect(couple.getByText(/Waiting (to|for).*confirm/i).filter({ visible: true }).first()).toBeVisible(LONG);
    check('₱10,000 is recorded and waits for the photographer');
  }, [BOOK, UNDO]);
  await walk.step(PAY, 'The supplier confirms it arrived', () => supplier, async (check) => {
    await open(supplier, `${client}?tab=payments`);
    const row = supplier.locator('[data-client-payment-pending]:visible').first();
    await expect(row).toContainText('10,000', LONG);
    check('the same ₱10,000 is on the supplier’s side');
    const receipt = (await row.getByRole('link', { name: 'Their receipt' }).getAttribute('href', LONG)) ?? '';
    const brought = await supplier.evaluate(async (u) => {
      const res = await fetch(u);
      const shown = await createImageBitmap(await res.blob()).then((b) => b.width > 0, () => false);
      return `${res.status} ${shown ? 'a picture' : 'not a picture'}`;
    }, receipt);
    expect(brought, 'what opening the receipt brings').toBe('200 a picture');
    check('and the couple’s receipt opens');
    await row.getByRole('button', { name: /confirm received/i }).first().click();
    await expect(supplier.locator('[data-client-payment-pending]')).toHaveCount(0, LONG);
    check('confirmed: nothing is left waiting');
  });
  await walk.step(PAY, 'The couple sees it confirmed', () => couple, async (check) => {
    await again(couple);
    await expect(couple.getByText(/Confirmed by/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('their payment reads Confirmed');
  });

  // ── D2 · A PLAN FROM SETNAYAN ───────────────────────────────────────────
  // Order, then pay, then our team confirms the money, then the plan is on. The couple's receipt picture is not walked:
  // the real file store is out of a rehearsal's reach, so the team records the money it saw arrive.
  const PLAN = 'D2 · A plan from Setnayan';
  const services = `${event}/studio/website-pro`;
  let pack = '';
  let order = '';
  let reference = '';
  let price = '';
  const digits = (words: string | null) => (words ?? '').match(/₱\s*([\d,]+(?:\.\d+)?)/)?.[1]?.replace(/,/g, '').replace(/\.00$/, '') ?? '';
  await walk.step(PLAN, 'The couple orders a plan', () => couple, async (check) => {
    await open(couple, services);
    await expect(couple.locator('[data-event-services-plan="free"]')).toBeAttached(LONG);
    const row = couple.locator('[data-event-services-pack][data-state="buy"]:visible').first();
    pack = (await row.getAttribute('data-event-services-pack')) ?? '';
    await row.getByRole('button').first().click();
    const cart = couple.locator('[data-event-services-cart]:visible').first();
    await expect(cart).toContainText('one payment', LONG);
    price = digits(await cart.textContent());
    expect(price, 'the cart says a price').not.toBe('');
    await cart.getByRole('button', { name: 'Pay', exact: true }).click();
    await couple.waitForURL((u) => u.pathname.startsWith('/pay/'), LONG);
    reference = decodeURIComponent(new URL(couple.url()).pathname.split('/')[2] ?? '');
    const summary = couple.locator('[data-pay-summary]:visible').first();
    await expect(summary).toBeVisible(LONG);
    expect(digits(await summary.textContent()), 'the pay page asks for what the cart said').toBe(price);
    check(`${pack}: the pay page asks for the same ₱${price} the cart showed`);
  });
  await walk.step(PLAN, 'Ordered is not paid: the plan is not on yet', () => couple, async (check) => {
    order = lookUp(`SELECT order_id FROM public.orders WHERE reference_code = '${reference}'`);
    await open(couple, `${event}/orders`);
    const row = couple.locator(`a[href$="/orders/${order}"]:visible`).first();
    await expect(row).toBeVisible(LONG);
    await expect(row).not.toContainText('Paid');
    check('it is in their orders, not marked paid');
    await open(couple, services);
    await expect(couple.locator('[data-event-services-plan="free"]')).toBeAttached(LONG);
    check('the event is still on the free plan');
  }, [PLAN]);
  await walk.step(PLAN, 'Setnayan’s team turns two-step sign-in on before the admin pages open', () => team, async (check) => {
    await signIn(team, E.accounts.team.email, '/admin/payments');
    const setUp = team.locator('a[href*="tab=security"]:visible').first();
    await expect(setUp).toBeVisible(LONG);
    check('a password alone does not open the admin pages');
    await setUp.click();
    await expect(team.locator('[data-two-step="off"]:visible').first()).toBeVisible(LONG);
    await awake(team);
    await turnOnTwoStep(team);
    await team.waitForURL((u) => u.pathname.startsWith('/admin'), LONG);
    check('with a code, they do');
  });
  await walk.step(PLAN, 'Setnayan’s team records the money that arrived', () => team, async (check) => {
    await open(team, `/admin/payments?q=${encodeURIComponent(reference)}`);
    const form = team.locator('#record-payment-form:visible');
    await form.locator('input[name="amount_php"]').fill(price);
    await form.getByRole('button', { name: /Pick our account|Paid into/ }).first().click();
    await team.locator('[data-pick-option="bdo"]:visible').first().click();
    await form.locator('input[name="reference_number"]').fill(`WALK${run}`);
    await button(team, 'Record and confirm').click();
    await expect.poll(() => lookUp(`SELECT status FROM public.orders WHERE order_id = '${order}'`), LONG).toMatch(/^(paid|fulfilled)$/);
    check('recorded and confirmed');
  }, [PLAN]);
  await walk.step(PLAN, 'The couple sees it paid, and the plan is on', () => couple, async (check) => {
    await open(couple, `/pay/${encodeURIComponent(reference)}`);
    await expect(couple.getByText('This one is settled').filter({ visible: true }).first()).toBeVisible(LONG);
    check('the pay page says it is settled');
    await open(couple, `${event}/orders`);
    await expect(couple.locator(`a[href$="/orders/${order}"]:visible`).first()).toContainText(/Paid|Fulfilled/, LONG);
    check('their order reads paid');
    await open(couple, services);
    await expect(couple.locator(`[data-event-services-plan="${pack}"]`)).toBeAttached(LONG);
    check(`the event is on ${pack}`);
  }, [PLAN]);

  await walk.step(PLAN, 'The couple opens the order and its receipt', () => couple, async (check) => {
    await open(couple, `${event}/orders/${order}`);
    await expect(couple.getByText(reference).filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(couple.getByText('Payment log').filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(couple.getByRole('link', { name: 'Send your payment' })).toHaveCount(0);
    check('the order opens, and asks for no more money');
    const paid = couple.getByRole('link', { name: 'Open receipt' }).filter({ visible: true }).first();
    await expect(paid).toBeVisible(LONG);
    await open(couple, (await paid.getAttribute('href')) ?? '');
    await expect(couple.getByText(reference).filter({ visible: true }).first()).toBeVisible(LONG);
    expect((await couple.locator('body').innerText()).replace(/,/g, ''), 'the receipt says what was paid').toContain(price);
    check(`the receipt says ${reference} and ₱${price}`);
  }, [PLAN]);

  // ── D3 · THE PAGES A LINK OPENS ─────────────────────────────────────────
  // Nothing on the couple's Home walks into these; a shared link or an old message does.
  const LINKS = 'D3 · Pages a link opens';
  const stands = async (page: Page, path: string) => {
    const res = await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded' });
    await awake(page);
    expect(res?.status() ?? 0, `${path} answers`).toBeLessThan(400);
    const heading = page.locator('h1, h2').filter({ visible: true }).first();
    await expect(heading, `${path} says what it is`).toBeVisible(LONG);
    await expect(page.getByText(ERROR_SCREEN_TEXT).filter({ visible: true }), path).toHaveCount(0);
    return new URL(page.url());
  };
  await walk.step(LINKS, 'Every "About this service" page opens', () => couple, async (check) => {
    // Not 'pakanta': it lands on Home, where the shop's gift would play now — G5 is where the walk looks for it.
    for (const addon of ['papic', 'panood', 'website-pro', 'mood-board', 'seating', 'animated-monogram', 'photo-delivery', 'thank-you', 'indoor-blueprint']) {
      const at = await stands(couple, `${event}/studio/about/${addon}`);
      check(`${addon} → ${at.pathname.replace(event, '') || '/'}${at.search}`);
    }
  }, [SIGN]);
  await walk.step(LINKS, 'A link to one detail opens that detail', () => couple, async (check) => {
    for (const row of ['names', 'date', 'venues', 'papic-answer', 'colours']) {
      const at = await stands(couple, `${event}/details/field/${row}`);
      check(`${row} → ${at.pathname.replace(event, '') || '/'}${at.search}`);
      // "Switch Papic on" must land where the switch is.
      if (row === 'papic-answer') await expect(couple.locator('[data-papic-head-button]:visible').first(), 'the Papic switch').toBeVisible(LONG);
    }
  }, [SIGN]);

  // ── E · CHAT ────────────────────────────────────────────────────────────
  const CHAT = 'E · Chat';
  await walk.step(CHAT, 'The couple writes, the supplier reads and answers', () => supplier, async (check) => {
    await open(couple, `${event}/messages/${thread}`);
    await say(couple, `Can you come early? ${run}`);
    await open(supplier, `/vendor-dashboard/messages/${thread}`);
    await expect(supplier.getByText(`Can you come early? ${run}`).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the couple’s message reached the supplier');
    await say(supplier, `Yes, one hour early. ${run}`);
  }, [ASK]);
  await walk.step(CHAT, 'The couple reads the answer', () => couple, async (check) => {
    await again(couple);
    await expect(couple.getByText(`Yes, one hour early. ${run}`).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the supplier’s answer reached the couple');
  });

  // ── E2 · FILES ──────────────────────────────────────────────────────────
  // A file counts as sent once it OPENS on the other phone (the stand-in storage, file-store.mts).
  const FILES = 'E2 · Files';
  const sendFile = async (page: Page, input: string, file: { name: string; mimeType: string; buffer: Buffer }) => {
    await page.locator(`#${input}`).setInputFiles(file);
    await page.locator('[data-chat-one-box]:visible').first().getByRole('button', { name: /^Send/ }).first().click();
  };
  const pictureOpens = (page: Page, name: string) =>
    expect
      .poll(async () => {
        const img = page.locator(`img[alt*="${name}"]`).first();
        if (!(await img.count())) return 'no picture';
        await img.scrollIntoViewIfNeeded().catch(() => {});
        return img.evaluate((el) => ((el as HTMLImageElement).naturalWidth > 0 ? 'drawn' : 'not drawn'));
      }, LONG)
      .toBe('drawn');
  await walk.step(FILES, 'The couple sends a photo, and the supplier sees it', () => couple, async (check) => {
    await open(couple, `${event}/messages/${thread}`);
    await sendFile(couple, 'thread-photo-input', { name: `peg-${run}.png`, mimeType: 'image/png', buffer: picture(900, 600, [190, 90, 60]) });
    await pictureOpens(couple, `peg-${run}`);
    check('it is drawn in the couple’s chat');
    await open(supplier, `/vendor-dashboard/messages/${thread}`);
    await pictureOpens(supplier, `peg-${run}`);
    check('and on the supplier’s phone');
  });
  await walk.step(FILES, 'The supplier sends a PDF, and the couple can open it', () => supplier, async (check) => {
    await sendFile(supplier, 'thread-attach-input', { name: `shot-list-${run}.pdf`, mimeType: 'application/pdf', buffer: PDF });
    await expect(supplier.getByRole('link', { name: new RegExp(`shot-list-${run}`) }).filter({ visible: true }).first()).toBeVisible(LONG);
    await open(couple, `${event}/messages/${thread}`);
    const link = couple.getByRole('link', { name: new RegExp(`shot-list-${run}`) }).filter({ visible: true }).first();
    await expect(link).toBeVisible(LONG);
    check('it is in the couple’s chat');
    const href = (await link.getAttribute('href')) ?? '';
    const start = await couple.evaluate(async (u) => {
      const res = await fetch(u);
      return `${res.status} ${(await res.text()).slice(0, 8)}`;
    }, href);
    expect(start, 'what opening it brings').toBe('200 %PDF-1.4');
    check('and it opens');
  });

  // ── F · THE DATE MOVES ──────────────────────────────────────────────────
  const DATE = 'F · Change the date';
  await walk.step(DATE, 'Closing out the day is not offered before the day', () => couple, async (check) => {
    await open(couple, `${event}/clearance`);
    await expect(couple.locator('[data-close-out-not-yet]:visible').first()).toBeVisible(LONG);
    await expect(couple.getByRole('button', { name: 'Close out the day' })).toHaveCount(0);
    check('it says it opens on the day, and there is no button');
  });
  await walk.step(DATE, 'The couple moves the date', () => couple, async (check) => {
    await open(couple, `${event}/vendors`);
    await couple.locator('[data-fact="date"]:visible').first().click();
    const sheet = couple.locator('[data-fact-sheet="date"]:visible').first();
    await sheet.locator('[data-fact-date-row]:visible').first().click();
    await couple.locator('[data-calendar-step="1"]:visible').first().click();
    const day = couple.locator('[data-calendar-day]:visible:not([disabled]):not([aria-disabled="true"])').nth(14);
    const picked = await day.getAttribute('data-calendar-day');
    await day.click();
    await expect.poll(() => lookUp(`SELECT event_date::text FROM public.events WHERE event_id = '${E.eventId}'`), LONG).toBe(picked);
    check(`the wedding moved to ${picked}`);
  }, [BOOK]);
  await walk.step(DATE, 'Pick your date says the date is set, and where to move it', () => couple, async (check) => {
    await open(couple, `${event}/date-selection`);
    const set = couple.locator('[data-date-set]:visible').first();
    await expect(set).toBeVisible(LONG);
    await expect(set).not.toContainText(/Contact support/);
    await set.getByRole('link', { name: 'Suppliers', exact: true }).click();
    await expect(couple.locator('[data-fact="date"]:visible').first()).toBeVisible(LONG);
    check('its link opens Suppliers, where the date is');
  });
  await walk.step(DATE, 'The supplier is told', () => supplier, async (check) => {
    await open(supplier, `/vendor-dashboard/messages/${thread}`);
    await expect(supplier.getByText(/date (changed|moved)|(changed|moved) the date/i).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the new date is in their chat');
    // The balance keeps the day both sides agreed to: the plan's line and the quote card say the same one.
    const words = await supplier.evaluate(() => (document.body.textContent ?? '').replace(/\s+/g, ' '));
    // The plan leaves out the year when it is this one; the quote always says it.
    const day = '([A-Z][a-z]{2} \\d{1,2})';
    const onPlan = new RegExp(`₱20,000 · Due ${day}`).exec(words)?.[1];
    const onQuote = new RegExp(`Final balance ₱20,000 due ${day}, \\d{4}`).exec(words)?.[1];
    expect(onPlan, 'the plan says when the balance is due').toBeTruthy();
    expect(onQuote, 'the quote card and the plan name one day').toBe(onPlan);
    check(`the balance is still due ${onPlan}, on the plan and on the quote`);
  });

  // ── G · THE GUEST REPLIES ───────────────────────────────────────────────
  const REPLY = 'G · Invitation';
  let before = Number.NaN;
  const headcount = async () => {
    await open(supplier, `${client}?tab=details`);
    const tile = supplier.locator('[data-supplier-count]:visible, [data-headcount-basis]:visible').first();
    await expect(tile).toBeVisible(LONG);
    return Number(/\d[\d,]*/.exec(await tile.innerText())?.[0].replace(/,/g, '') ?? Number.NaN);
  };
  await walk.step(REPLY, 'Invitation time: the guest opens their link and says yes', () => guest, async (check) => {
    check(moveTo('invitation'));
    before = await headcount().catch(() => Number.NaN);
    await open(guest, `/${E.slug}?invite=${E.guest.qrToken}`);
    const door = guest.locator('a[data-cover-rsvp]:visible').first();
    await expect(door).toBeVisible(LONG);
    await door.click();
    await guest.waitForURL((u) => u.pathname.endsWith('/invite/reply'), LONG);
    await guest.locator('label[data-rsvp-answer]:visible', { hasText: 'Joyfully accepts' }).first().click();
    await guest.locator('#contact_mobile:visible').first().fill('09171234568');
    await guest.locator('#rsvp_terms:visible').first().check();
    await button(guest, 'Send my reply').click();
    await guest.waitForURL((u) => u.searchParams.get('rsvp') === 'ok', LONG);
    check('their yes is sent');
  });
  await walk.step(REPLY, 'The couple and the coordinator see the yes', () => coordinator, async (check) => {
    for (const [who, page] of [['couple', couple], ['coordinator', coordinator]] as const) {
      await open(page, `${event}/guests?q=${encodeURIComponent(E.guest.lastName)}`);
      const row = page.locator(`[data-guest-row][data-guest-id="${E.guest.id}"]:visible`).first();
      await expect(row.locator('[data-reply="attending"]').first()).toBeAttached(LONG);
      check(`Coming, on the ${who}’s list`);
    }
  });
  await walk.step(REPLY, 'The supplier’s headcount follows', () => supplier, async (check) => {
    const now = await headcount();
    expect(before, 'the headcount before the reply was read').not.toBeNaN();
    expect(now).toBe(before + 1);
    check(`their count went ${before} → ${now}`);
  }, [BOOK]);

  // ── G2 · THE GUEST LIST, A SEAT, A CONTRACT ─────────────────────────────
  const LIST = 'G2 · Guest list and seats';
  const tableOf = (id: string) =>
    lookUp(`SELECT coalesce((SELECT t.table_label FROM public.event_seat_assignments a JOIN public.event_tables t USING (table_id) WHERE a.event_id = '${E.eventId}' AND a.guest_id = '${id}'), 'no chair')`);
  const late = { first: 'Marisol', last: `Walk${run}` };
  let added = '';
  await walk.step(LIST, 'The couple adds one more guest', () => couple, async (check) => {
    await open(couple, `${event}/guests`);
    // The phone's one box searches and adds: Enter on a name nobody has adds it.
    const box = couple.getByLabel('Search guests or add').first();
    await box.fill(`${late.first} ${late.last}`);
    await box.press('Enter');
    await expect
      .poll(() => lookUp(`SELECT count(*) FROM public.guests WHERE event_id = '${E.eventId}' AND last_name = '${late.last}'`), LONG)
      .toBe('1');
    added = lookUp(`SELECT guest_id FROM public.guests WHERE event_id = '${E.eventId}' AND last_name = '${late.last}'`);
    check('they are saved once');
  });
  await walk.step(LIST, 'The coordinator sees them on the list', () => coordinator, async (check) => {
    await open(coordinator, `${event}/guests?q=${encodeURIComponent(late.last)}`);
    await expect(coordinator.locator(`[data-guest-row][data-guest-id="${added}"]:visible`).first()).toContainText(late.first, LONG);
    check(`${late.first} is on the coordinator’s list too`);
  }, [LIST]);
  await walk.step(LIST, 'A free chair is theirs at once, and the couple can open it', () => couple, async (check) => {
    // Seating follows the list: with room at the one table, a new guest is seated as they are added.
    await expect
      .poll(() => lookUp(`SELECT t.table_label FROM public.event_seat_assignments a JOIN public.event_tables t USING (table_id) WHERE a.event_id = '${E.eventId}' AND a.guest_id = '${added}'`), LONG)
      .toBe('Table 1');
    await open(couple, `${event}/guests?q=${encodeURIComponent(late.last)}`);
    const tag = couple.locator(`[data-guest-row][data-guest-id="${added}"]:visible [data-row-table-tag]`).first();
    await expect(tag).toHaveText('Table 1', LONG);
    check('their row says Table 1');
    await tag.click();
    await expect(couple.locator('[data-seat-bar]:visible').first()).toContainText('Table 1', LONG);
    check('a tap on it opens the seat plan at Table 1');
  }, [LIST]);
  await walk.step(LIST, 'The couple moves them to another table from their card', () => couple, async (check) => {
    await open(couple, `${event}/guests?q=${encodeURIComponent(late.last)}`);
    const row = couple.locator(`[data-guest-row][data-guest-id="${added}"]:visible`).first();
    await row.getByRole('button', { name: /^Open / }).or(row.getByRole('link', { name: /^Open / })).first().click();
    // The card keeps the seat folded in its own row; it must stay open once opened. Every change to it is written down.
    await couple.evaluate(() => {
      const t0 = performance.now();
      const log: string[] = [];
      (window as unknown as { __seat: string[] }).__seat = log;
      let last: Element | null = null;
      let was = '';
      const look = () => {
        const head = [...document.querySelectorAll('.sn-inspector-sheet [data-fold-head]')].find((h) => /^Seat/.test(h.textContent ?? '')) ?? null;
        const now = head ? String(head.getAttribute('aria-expanded')) : 'none';
        if (head !== last || now !== was) log.push(`${Math.round(performance.now() - t0)}ms ${head === last ? 'same' : 'NEW'} row, open=${now}`);
        last = head;
        was = now;
      };
      look();
      new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-expanded'] });
      document.addEventListener('click', (e) => log.push(`${Math.round(performance.now() - t0)}ms press on ${(e.target as Element).textContent?.slice(0, 20)}`), true);
    });
    const seat = couple.locator('.sn-inspector-sheet:visible [data-fold-head]').filter({ hasText: /^Seat/ }).first();
    await seat.click();
    await couple.waitForTimeout(4_000);
    const history = await couple.evaluate(() => (window as unknown as { __seat: string[] }).__seat.join(' · '));
    await expect(seat, history).toHaveAttribute('aria-expanded', 'true', { timeout: 1_000 });
    check(`the Seat row stays open (${history})`);
    await couple.getByRole('button', { name: /^Table: / }).filter({ visible: true }).first().click();
    await couple.getByRole('option', { name: /Table 2/ }).filter({ visible: true }).first().click();
    await expect.poll(() => tableOf(added), LONG).toBe('Table 2');
    check('saved: they sit at Table 2');
    await couple.waitForTimeout(3_000);
    await expect(seat, 'a save does not shut the row').toHaveAttribute('aria-expanded', 'true', { timeout: 1_000 });
    await expect(seat).toContainText('Table 2', LONG);
    check('the row is still open, and says Table 2');
    await open(coordinator, `${event}/guests?q=${encodeURIComponent(late.last)}`);
    await expect(coordinator.locator(`[data-guest-row][data-guest-id="${added}"]:visible [data-row-table-tag]`).first()).toHaveText('Table 2', LONG);
    check('the coordinator’s list says Table 2');
  }, [LIST]);

  // ── G2b · A YES BECOMES A NO, AND A YES AGAIN ────────────────────────────
  const CHANGE = 'G2b · The guest changes their mind';
  const answer = async (words: string) => {
    await open(guest, `/${E.slug}/invite/reply`);
    await guest.locator('label[data-rsvp-answer]:visible', { hasText: words }).first().click();
    const terms = guest.locator('#rsvp_terms:visible').first();
    if ((await terms.count()) && !(await terms.isChecked())) await terms.check();
    await button(guest, /^(Send|Change|Update|Save) (my )?reply$/).click();
    await guest.waitForURL((u) => u.searchParams.get('rsvp') === 'ok', LONG);
  };
  const reads = async (page: Page, reply: 'attending' | 'declined') => {
    await open(page, `${event}/guests?q=${encodeURIComponent(E.guest.lastName)}`);
    await expect(page.locator(`[data-guest-row][data-guest-id="${E.guest.id}"]:visible [data-reply="${reply}"]`).first()).toBeAttached(LONG);
  };
  let coming = Number.NaN;
  await walk.step(CHANGE, 'The guest can no longer come', () => guest, async (check) => {
    coming = await headcount();
    expect(tableOf(E.guest.id), 'they had a chair').toBe('Table 1');
    await answer('Regretfully declines');
    check('their no is sent');
    await expect.poll(() => tableOf(E.guest.id), LONG).toBe('no chair');
    check('their chair is free');
  }, [REPLY]);
  await walk.step(CHANGE, 'The couple and the supplier see the no', () => couple, async (check) => {
    await reads(couple, 'declined');
    check('not coming, on the couple’s list');
    expect(await headcount()).toBe(coming - 1);
    check(`the supplier’s count went ${coming} → ${coming - 1}`);
  }, [CHANGE, BOOK]);
  await walk.step(CHANGE, 'They can come after all, and get their chair back', () => guest, async (check) => {
    await answer('Joyfully accepts');
    check('their yes is sent');
    await expect.poll(() => tableOf(E.guest.id), LONG).toBe('Table 1');
    check('the same table is theirs again');
    await reads(couple, 'attending');
    expect(await headcount()).toBe(coming);
    check(`the couple reads Coming, and the supplier’s count is ${coming} again`);
  }, [CHANGE]);
  const PAPER = 'G3 · Contract';
  const paper = `Whole event contract ${run}`;
  let contract = '';
  await walk.step(PAPER, 'The supplier shares a contract with the couple', () => supplier, async (check) => {
    await open(supplier, `/vendor-dashboard/contracts/new?event=${E.eventId}`);
    const form = supplier.locator('[data-contract-upload]:visible').first();
    await form.locator('[data-form-row="contract-title"] [data-form-row-pill]').click();
    const title = form.locator('[data-form-row="contract-title"] input:visible').first();
    await title.fill(paper);
    await title.press('Enter');
    await form.locator('input[name="file"]').setInputFiles({ name: 'contract.pdf', mimeType: 'application/pdf', buffer: PDF });
    await button(supplier, 'Upload draft').click();
    await supplier.waitForURL(/\/vendor-dashboard\/contracts\/[0-9a-f-]{36}/, LONG);
    contract = new URL(supplier.url()).pathname.split('/').pop()!;
    check('the draft is uploaded from their phone');
    await open(couple, `${event}/contracts`);
    await expect(couple.getByText(paper)).toHaveCount(0);
    check('the couple does not see the draft');
    await open(supplier, `/vendor-dashboard/contracts/${contract}`);
    await button(supplier, 'Make visible to the hosts').click();
    await expect(supplier.getByText('The hosts can see this contract in their dashboard.').filter({ visible: true }).first()).toBeVisible(LONG);
    check('shared');
    const names = supplier.locator('main:visible, [role="main"]:visible').first();
    await expect(names).toContainText(E.eventName);
    await expect(names).not.toContainText('Unknown event');
    await open(supplier, '/vendor-dashboard/contracts');
    const card = supplier.locator(`a[href$="/vendor-dashboard/contracts/${contract}"]:visible`).first();
    await expect(card).toContainText(E.eventName, LONG);
    check(`the contract and the list both name the event: ${(await card.innerText()).replace(/\s+/g, ' ')}`);
  }, [BOOK]);
  await walk.step(PAPER, 'The couple opens the contract', () => couple, async (check) => {
    await open(couple, `${event}/contracts`);
    await couple.getByText(paper).filter({ visible: true }).first().click();
    // It rises over the list as a sheet.
    await expect(couple.getByText('This contract was uploaded by').filter({ visible: true }).first()).toContainText(SHOP.name, LONG);
    check(`it says it is from ${SHOP.name}`);
    const file = await couple.locator('a[data-open-file]:visible').first().getAttribute('href');
    const start = await couple.evaluate(async (u) => {
      const res = await fetch(u);
      return `${res.status} ${(await res.text()).slice(0, 8)}`;
    }, file ?? '');
    expect(start, 'what opening the file brings').toBe('200 %PDF-1.4');
    check('and the PDF opens');
  }, [PAPER]);
  await walk.step(PAPER, 'The supplier takes it back, and the couple is not shown it as live', () => supplier, async (check) => {
    await open(supplier, `/vendor-dashboard/contracts/${contract}`);
    await supplier.locator('[data-contract-cancel] summary:visible').first().click();
    await button(supplier, 'Cancel contract').click();
    await expect(supplier.getByText(/^Cancelled on/).filter({ visible: true }).first()).toBeVisible(LONG);
    await open(couple, `${event}/contracts/${contract}`);
    await expect(couple.getByText(/cancelled by the supplier|not found/i).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the couple is told it was cancelled');
  }, [PAPER]);

  const PARTS = 'G4 · Their event';
  await walk.step(PARTS, 'A part of the event names whose it is', () => supplier, async (check) => {
    await open(supplier, `${client}/challenge-photos`);
    await expect(supplier.locator('[data-their-event-line]:visible').first()).toContainText(E.eventName, LONG);
    check('Challenge photos opens under the event’s name');
  }, [BOOK]);
  await walk.step(PARTS, 'The supplier opens their parts of the event', () => supplier, async (check) => {
    const part = (name: string) => open(supplier, `${client}/their-event/${name}`);
    await part('schedule');
    const day = supplier.locator('[data-their-event-schedule]:visible').first();
    await expect(day).toContainText('Whole event ceremony', LONG);
    await expect(day).toContainText('3:00 PM');
    check('Schedule: the ceremony at 3:00 PM');
    await part('numbers');
    const sheet = supplier.locator('[data-their-event-numbers]:visible').first();
    await expect(sheet).toBeVisible(LONG);
    const sums = await sheet.locator('dl > div').evaluateAll((rows) => rows.map((r) => Number(r.querySelector('dd')?.textContent?.replace(/\D/g, ''))));
    expect(sums.slice(1).reduce((n, x) => n + x, 0), 'the replies add up to the invited').toBe(sums[0]);
    check(`Numbers: ${sums[0]} invited, and the replies add up`);
    await part('guests');
    await expect(supplier.locator('[data-their-event-guests]:visible').first()).toBeVisible(LONG);
    await expect(supplier.locator('[data-group-refused]')).toHaveCount(0);
    check('Guests: opens');
    await part('hub');
    await expect(supplier.locator('[data-their-event-shut]:visible').first()).toContainText('Hub is not open to you', LONG);
    check('Hub: a photographer is told it is not theirs');
  }, [BOOK]);

  await walk.step('G2 · The guest list', 'A guest’s card holds the list behind it still, and closes', () => couple, async (check) => {
    await open(couple, `${event}/guests`);
    await couple.locator(`[data-guest-row][data-guest-id="${E.guest.id}"]:visible`).getByRole('button', { name: /^Open / }).or(couple.locator(`[data-guest-row][data-guest-id="${E.guest.id}"]:visible`).getByRole('link', { name: /^Open / })).first().click();
    const card = couple.locator('.sn-inspector-sheet:visible').first();
    await expect(card).toBeVisible(LONG);
    await expect(couple.locator('html[data-overlay-locked]'), 'the list behind is held still').toHaveCount(1, LONG);
    check('the list behind is held still');
    await couple.keyboard.press('Escape');
    await expect(couple.locator('.sn-inspector-sheet:visible')).toHaveCount(0, LONG);
    await expect(couple.locator('html[data-overlay-locked]'), 'and let go').toHaveCount(0, LONG);
    check('closed, and the list moves again');
  });

  // ── G4 · THE DAY'S PLAN, FROM BOTH SIDES ────────────────────────────────
  const DAYPLAN = 'G4 · The day’s plan';
  const extra = `Cake cutting ${run}`;
  const chapters = () => lookUp(`SELECT count(*) FROM public.event_schedule_blocks WHERE event_id = '${E.eventId}' AND label = '${extra}'`);
  await walk.step(DAYPLAN, 'The coordinator adds a chapter to the day', () => coordinator, async (check) => {
    await open(coordinator, `${event}/schedule`);
    await button(coordinator, /Add a chapter/).click();
    const sheet = coordinator.locator('[data-new-chapter]:visible').first();
    await sheet.getByRole('button', { name: /What/ }).first().click();
    await coordinator.getByRole('option', { name: 'Another name…' }).filter({ visible: true }).first().click();
    const name = sheet.locator('input[type="text"]:visible, input:not([type]):visible').first();
    await name.fill(extra);
    await name.press('Enter');
    await sheet.getByTestId('chapter-create').click();
    await expect.poll(chapters, LONG).toBe('1');
    check('saved once');
  });
  await walk.step(DAYPLAN, 'The couple sees it and deletes it', () => couple, async (check) => {
    await open(couple, `${event}/schedule`);
    const row = couple.locator('[data-day-list]:visible').getByText(extra).first();
    await expect(row).toBeVisible(LONG);
    check('it is on the couple’s day too');
    await row.click();
    await couple.locator('[data-chapter-edit]:visible').first().click();
    await couple.locator('[data-testid="chapter-delete"]:visible').first().click();
    await couple.locator('[data-testid="chapter-delete-continue"]:visible').first().click();
    await expect.poll(chapters, LONG).toBe('0');
    check('deleted');
  }, [DAYPLAN]);
  await walk.step(DAYPLAN, 'It is gone from the coordinator’s day', () => coordinator, async (check) => {
    await open(coordinator, `${event}/schedule`);
    await expect(coordinator.getByText('Whole event ceremony').filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(coordinator.getByText(extra)).toHaveCount(0);
    check('the rest of the day is still there');
  }, [DAYPLAN]);

  // ── G5 · WHO MAY SEE WHAT ───────────────────────────────────────────────
  const ACCESS = 'G5 · Who may see what';
  const flip = async (to: 'true' | 'false') => {
    await open(couple, `${event}?settings=1&row=access`);
    const seat = couple.locator('[data-coordinator-switch] [role="switch"]:visible').first();
    await expect(seat).toHaveAttribute('aria-checked', to === 'true' ? 'false' : 'true', LONG);
    await seat.click();
    await expect(seat).toHaveAttribute('aria-checked', to, LONG);
    await expect(seat, 'the change is saved').toBeEnabled(LONG);
  };
  const theGuest = () => coordinator.locator(`[data-guest-row][data-guest-id="${E.guest.id}"]`);
  await walk.step(ACCESS, 'The couple turns the coordinator’s access off', () => couple, async (check) => {
    await flip('false');
    check('the switch reads Off, and is saved');
    const gift = couple.locator('[data-gift-surface]:visible');
    await expect(gift, 'the shop’s gift waits while the settings are open').toHaveCount(0);
    await couple.keyboard.press('Escape');
    await expect(gift.first(), 'and shows once they are closed').toBeVisible(LONG);
    check('the shop’s gift waited, then showed');
    await couple.keyboard.press('Escape');
    await expect(gift, 'Escape closes it').toHaveCount(0);
    await couple.waitForTimeout(3_000);
    await expect(gift, 'and it does not come back').toHaveCount(0);
    check('Escape closes it, and it stays closed');
  });
  await walk.step(ACCESS, 'The guest list closes on the coordinator’s phone', () => coordinator, async (check) => {
    await open(coordinator, `${event}/guests`);
    await expect(coordinator.locator('main:visible, [role="main"]:visible').first()).toBeVisible(LONG);
    await expect(theGuest()).toHaveCount(0);
    expect(await coordinator.content(), 'no guest’s name reaches their phone').not.toContain(E.guest.fullName);
    check('no guest is shown, and no name is sent');
  }, [ACCESS]);
  await walk.step(ACCESS, 'The couple turns it on again', () => couple, async (check) => {
    await flip('true');
    check('the switch reads On, and is saved');
  }, [ACCESS]);
  await walk.step(ACCESS, 'The guest list opens again', () => coordinator, async (check) => {
    await open(coordinator, `${event}/guests`);
    await expect(theGuest().filter({ visible: true }).first()).toBeVisible(LONG);
    check('the guest list is back');
  }, [ACCESS]);

  // ── G6a · SOMEBODY WITHOUT AN INVITATION ─────────────────────────────────
  // Two people with no key ask to join: one is let in, one is not. The couple's choice "Anyone, I approve" is set in the
  // database: the Maker's own switch is a draft-and-Done of its own, which the launch journey walks.
  const DOOR = 'G6a · Somebody without an invitation';
  const strangers = [
    { first: 'Lourdes', last: `Bautista${run}` },
    { first: 'Danilo', last: `Ferrer${run}` },
  ] as const;
  const [welcome, stranger] = (await Promise.all([phone(browser), phone(browser)]).then((c) => Promise.all(c.map((one) => one.newPage())))) as [Page, Page];
  const asks = async (page: Page, who: { first: string; last: string }) => {
    await open(page, `/join/${E.eventId}`);
    await awake(page);
    await page.locator('[data-find-me="name"] input[name="first_name"]').fill(who.first);
    await page.locator('[data-find-me="name"] input[name="last_name"]').fill(who.last);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const form = page.locator('[data-find-me="none"]').first();
    await expect(form).toBeVisible(LONG);
    await awake(page);
    await form.locator('input[name="terms"]').check();
    await form.getByRole('button', { name: 'Send request' }).click();
    await expect(page.locator('[data-request-state="sent"]').first()).toBeVisible(LONG);
  };
  const request = (who: { first: string; last: string }) => couple.locator('[data-request]:visible', { hasText: `${who.first} ${who.last}` }).first();
  await walk.step(DOOR, 'Two people without an invitation ask to join', () => welcome, async (check) => {
    lookUp(`UPDATE public.events SET rsvp_ask_config = coalesce(rsvp_ask_config, '{}'::jsonb) || '{"whoCanRsvp":"anyone"}'::jsonb WHERE event_id = '${E.eventId}' RETURNING event_id`);
    await asks(welcome, strangers[0]);
    check('the first is told the couple will check their list');
    await asks(stranger, strangers[1]);
    check('and so is the second');
    await open(welcome, `/${E.slug}/request`);
    await expect(welcome.locator('[data-request-state="waiting"]').first()).toBeVisible(LONG);
    check('opened again, it says they are still waiting');
  });
  await walk.step(DOOR, 'The couple lets one in and says no to the other', () => couple, async (check) => {
    await open(couple, `${event}/guests/claims`);
    await expect(request(strangers[0])).toBeVisible(LONG);
    await expect(request(strangers[1])).toBeVisible(LONG);
    check('both are waiting for an answer');
    await awake(couple);
    await request(strangers[1]).getByRole('button', { name: 'Decline', exact: true }).click();
    await expect(couple.locator('[data-request-decided="declined"]').first()).toBeVisible(LONG);
    check('the no is saved, with an Undo');
    await awake(couple);
    await request(strangers[0]).locator('summary', { hasText: 'Accept' }).click();
    await request(strangers[0]).getByRole('button', { name: 'Add to my list' }).click();
    await expect(couple.locator('[data-request-decided="accepted"]').first()).toBeVisible(LONG);
    check('the yes is saved');
  }, [DOOR]);
  await walk.step(DOOR, 'One is inside, the other is told kindly', () => welcome, async (check) => {
    await open(welcome, `/${E.slug}/request`);
    await welcome.waitForURL((u) => !u.pathname.endsWith('/request'), LONG);
    // The name is drawn inside the ticket's picture, so the page's own words are what is read.
    await expect(welcome.getByText('You’re on the list.').first()).toBeVisible(LONG);
    check('their link opens their own invitation');
    await open(stranger, `/${E.slug}/request`);
    await expect(stranger.locator('[data-request-state="declined"]').first()).toBeVisible(LONG);
    check('the other reads that it was not approved');
    await open(coordinator, `${event}/guests?q=${encodeURIComponent(strangers[0].last)}`);
    await expect(coordinator.getByText(new RegExp(strangers[0].last)).filter({ visible: true }).first()).toBeVisible(LONG);
    check('and the new guest is on the coordinator’s list');
  }, [DOOR]);

  // ── G6 · A PACKAGE ──────────────────────────────────────────────────────
  const PACK = 'G6 · A package';
  const KITCHEN = E.shops.caterer;
  let packPage = '';
  await walk.step(PACK, 'The couple asks to book a shop’s package', () => couple, async (check) => {
    await open(couple, `/v/${KITCHEN.slug}`);
    await button(couple, 'Book this package').click();
    const panel = couple.locator('[role="dialog"][aria-labelledby="lock-package-title"]');
    await expect(panel).toContainText(E.package.name, LONG);
    for (const line of E.package.lines) await expect(panel).toContainText(line);
    check('both lines are in it');
    await panel.getByRole('button', { name: 'Book this package' }).click();
    await couple.waitForURL(/\/vendors\/packages\//, LONG);
    packPage = new URL(couple.url()).pathname;
    await expect(couple.getByRole('heading', { name: E.package.name }).filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(couple.getByText('₱60,000').filter({ visible: true }).first()).toBeVisible(LONG);
    check('its page opens, at ₱60,000');
    await expect(button(couple, 'Release this package')).toHaveCount(0);
    check('it is asked for, not booked');
  }, [SIGN]);
  await walk.step(PACK, 'The caterer agrees to it', () => caterer, async (check) => {
    await signIn(caterer, E.accounts.caterer.email, '/vendor-dashboard');
    await open(caterer, client);
    await caterer.locator('[data-ask-without-chat] a:visible').first().click();
    check('no one has written yet, and the client’s page still says they asked');
    const yes = caterer.getByRole('button', { name: /^(Agree to this booking|Agree and book)$/ }).filter({ visible: true }).first();
    await expect(yes).toBeVisible(LONG);
    await expect(caterer.getByText(/60,000/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('they are asked to agree to ₱60,000');
    await awake(caterer);
    await yes.click();
    // A billed shop's yes lands on the fee's payment page (owner, 9 Dec 2026), with a way to pay later.
    await caterer.waitForURL(/\/pay\//, LONG);
    await expect(caterer.locator('[data-pay-yes-landed]:visible').first()).toContainText('You took the booking', LONG);
    await expect(caterer.getByText(/₱3,000/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the yes opens the payment page: "You took the booking", ₱3,000');
    await caterer.getByRole('link', { name: 'Pay later' }).filter({ visible: true }).first().click();
    await caterer.waitForURL((u) => u.searchParams.has('lock_agree'), LONG);
    expect(new URL(caterer.url()).searchParams.get('lock_agree')).toBe('ok');
    check('"Pay later" goes back to the client, agreed');
  });
  let feeBill = '';
  await walk.step(PACK, 'Their yes made a booking fee, and its page says how to pay', () => caterer, async (check) => {
    feeBill = lookUp(`SELECT o.order_id FROM public.orders o JOIN public.users u ON u.user_id = o.user_id WHERE u.email = '${E.accounts.caterer.email}' AND o.service_key LIKE 'vendor_booking_fee__%'`);
    await open(caterer, '/vendor-dashboard/booking-fees');
    await caterer.locator(`a[href*="${feeBill}"]:visible`).first().click();
    await caterer.waitForURL(new RegExp(feeBill), LONG);
    await expect(caterer.getByText('Amount to send').filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(caterer.getByText('₱3,000').filter({ visible: true }).first()).toBeVisible(LONG);
    check('the bill opens from the list, at 5% of ₱60,000');
    await caterer.getByRole('link', { name: 'Send your payment' }).filter({ visible: true }).first().click();
    await caterer.waitForURL(/\/pay\//, LONG);
    await expect(caterer.getByText(/3,000/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('"Send your payment" opens the payment page, at the same amount');
  });
  await walk.step(PACK, 'The couple sees it booked, line by line', () => couple, async (check) => {
    await open(couple, packPage);
    for (const line of E.package.lines) await expect(couple.getByText(line).filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(button(couple, 'Release this package')).toBeVisible(LONG);
    check('booked, with both lines');
    await button(couple, 'Open thread').click();
    await couple.waitForURL(/\/messages\/[0-9a-f-]{36}/, LONG);
    await expect(couple.getByText(KITCHEN.name).filter({ visible: true }).first()).toBeVisible(LONG);
    check('"Open thread" opens the chat with that shop');
  });
  await walk.step(PACK, 'The couple releases it, and the caterer is told', () => couple, async (check) => {
    await open(couple, packPage);
    await button(couple, 'Release this package').click();
    const sure = couple.getByRole('dialog').getByRole('button', { name: /^(Release|Yes)/ }).filter({ visible: true }).first();
    if (await sure.waitFor({ timeout: 3_000 }).then(() => true, () => false)) await sure.click();
    await expect(button(couple, 'Release this package')).toBeHidden(LONG);
    await again(couple);
    await expect(button(couple, 'Release this package')).toHaveCount(0);
    check('it is released, and stays so');
    await open(caterer, '/vendor-dashboard/notifications');
    await expect(caterer.getByText(`cancelled their booking of your ${E.package.name}`).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the caterer is told');
    await open(caterer, `/vendor-dashboard/booking-fees/${feeBill}`);
    await expect(caterer.getByText('Payment log').filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(caterer.getByRole('link', { name: 'Send your payment' })).toHaveCount(0);
    check('and their fee asks for nothing more');
    // Their yes came with a gift, and Home plays it once: let it, so it does not cover the day.
    await open(couple, event);
    const gift = couple.locator('[data-gift-surface]:visible');
    if (await gift.first().waitFor({ timeout: 10_000 }).then(() => true, () => false)) await couple.keyboard.press('Escape');
  });

  // ── G7 · A BAND, BOOKED BY ITS OWN CODE ─────────────────────────────────
  const BAND = 'G7 · A band booked by its code';
  const PLAYERS = E.shops.band;
  const stage = `/vendor-dashboard/on-the-day/live/${E.eventId}`;
  let code = '';
  await walk.step(BAND, 'The band adds the songs it plays', () => band, async (check) => {
    await signIn(band, E.accounts.band.email, '/vendor-dashboard');
    for (const [n, song] of ['Ikaw', 'Macarena', 'Harana'].entries()) {
      await open(band, '/vendor-dashboard/repertoire?own=1');
      const row = band.locator('[data-form-row="repertoire-own-title"]:visible').first();
      await expect(row).toBeVisible(LONG);
      if (!(await row.locator('input:visible').count())) await row.locator('button').first().click();
      await row.locator('input:visible').first().fill(song);
      await button(band, 'Add to my set list').click();
      await expect(band.locator('[data-set-list-song]')).toHaveCount(n + 1, LONG);
    }
    await again(band);
    await expect(band.locator('[data-set-list-song]')).toHaveCount(3, LONG);
    check('three songs, kept after a reload');
  }, [SIGN]);
  await walk.step(BAND, 'The band makes a one-use code for a deal already agreed', () => band, async (check) => {
    const day = lookUp(`SELECT event_date::text FROM public.events WHERE event_id = '${E.eventId}'`);
    await open(band, '/vendor-dashboard/invite?mode=locked&open=1');
    await band.locator('#event_date:visible').fill(day);
    await button(band, PLAYERS.cardTitle).click();
    await expect(band.locator('[data-locked-qr-quote-total]:visible')).toHaveText('Total ₱25,000', LONG);
    check('the picked service makes its own line, ₱25,000');
    await band.locator('#initial_paid_php:visible').fill('10000');
    await band.locator('#service_description:visible').fill('Three sets on the night');
    await expect(band.getByLabel('Payment date')).toHaveCount(2, LONG);
    await band.getByLabel('Payment date').nth(0).fill(lookUp(`SELECT (now() AT TIME ZONE 'Asia/Manila')::date::text`));
    await band.getByLabel('Payment date').nth(1).fill(day);
    await band.getByLabel('Payment amount').nth(1).fill('15000');
    await expect(band.getByText('Fully scheduled ✓').filter({ visible: true }).first()).toBeVisible(LONG);
    check('the rest is asked for until the schedule adds up');
    await band.locator('input[type="file"][accept="image/*,application/pdf"]').first().setInputFiles({ name: 'deposit-slip.png', mimeType: 'image/png', buffer: picture(600, 400, [220, 220, 200]) });
    await expect(button(band, 'Generate Locked QR')).toBeEnabled(LONG);
    await button(band, 'Generate Locked QR').click();
    await band.waitForURL((u) => u.searchParams.has('issued'), LONG);
    code = new URL(band.url()).searchParams.get('issued') ?? '';
    await expect(band.locator('[data-qr-card="booked"]:visible').first()).toContainText('₱25,000', LONG);
    check('the code is made, and says what it is for');
  });
  await walk.step(BAND, 'The couple scans it, and the band is booked', () => couple, async (check) => {
    await open(couple, `/vendor/lock/${code}`);
    await expect(couple.getByRole('heading', { name: PLAYERS.name })).toBeVisible(LONG);
    for (const words of ['₱25,000', '₱10,000', '₱15,000', 'Three sets on the night', 'Event date']) await expect(couple.getByText(words).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the deal is all there: the total, what is paid, what is left and when');
    await button(couple, 'Lock it in').click();
    await couple.waitForURL(/\/vendors\?locked=1/, LONG);
    await expect(couple.getByText(PLAYERS.name).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the band is on their Suppliers page');
    await open(couple, `/vendor/lock/${code}`);
    await expect(couple.getByRole('heading', { name: 'Already locked in' })).toBeVisible(LONG);
    check('scanned again, the code says it was used');
  });
  await walk.step(BAND, 'The band’s own list says the code was used', () => band, async (check) => {
    await open(band, '/vendor-dashboard/invite?mode=locked&ledger=1');
    await expect(band.getByText(/0 waiting · 1 used · 0 deleted/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('0 waiting, 1 used');
    await open(band, client);
    await expect(band.getByText(E.eventName).filter({ visible: true }).first()).toBeVisible(LONG);
    check('and the client opens');
  });

  // ── G10 · THE LISTS A SHOP KEEPS ────────────────────────────────────────
  const KEPT = 'G10 · The lists a shop keeps';
  const ASKS = 'How do you say your names?';
  const ANSWERED = 'Eh-LEH-nah and MAR-ko';
  /** A typed row: tap its pill when its box is not open yet, then type. */
  const typeRow = async (page: Page, name: string, words: string) => {
    const box = page.getByRole('textbox', { name }).filter({ visible: true }).first();
    if (await box.count()) return box.fill(words);
    await page.getByRole('button', { name: new RegExp(`^${name.replace(/[?]/g, '\\?')}: `) }).filter({ visible: true }).first().click();
    await page.locator('input:focus, textarea:focus').first().fill(words);
  };
  await walk.step(KEPT, 'The band writes its segments, and puts them in order', () => band, async (check) => {
    for (const [n, name] of ['Grand entrance', 'Garter game'].entries()) {
      await open(band, '/vendor-dashboard/activities');
      await button(band, 'Add a segment').click();
      await expect(band.getByRole('heading', { name: 'Add a segment' }).filter({ visible: true }).first()).toBeVisible(LONG);
      await typeRow(band, 'Segment name', name);
      await button(band, 'Add segment').click();
      await expect(band.locator('[data-fold="activity"]')).toHaveCount(n + 1, LONG);
      await expect(band.getByRole('heading', { name: 'Add a segment' })).toBeHidden(LONG);
    }
    check('two segments on the menu, and the sheet closes each time');
    const second = band.locator('[data-fold="activity"]').nth(1);
    await expect(second).toContainText('Garter game', LONG);
    await second.getByRole('button').first().click();
    await second.getByRole('button', { name: 'Move earlier' }).click();
    await expect(band.locator('[data-fold="activity"]').first()).toContainText('Garter game', LONG);
    await again(band);
    await expect(band.locator('[data-fold="activity"]').first()).toContainText('Garter game', LONG);
    check('moved earlier, and it stays there after a reload');
  }, [BAND]);
  await walk.step(KEPT, 'A line it says is tied to a segment', () => band, async (check) => {
    lookUp(`WITH l AS (INSERT INTO public.vendor_lines (vendor_profile_id, body, block_type) VALUES ('${PLAYERS.id}', 'Please welcome the two of them', 'program') RETURNING line_id) SELECT line_id::text FROM l`);
    await open(band, '/vendor-dashboard/lines');
    const line = band.locator('[data-fold="line"]').first();
    await expect(line).toContainText('Please welcome the two of them', LONG);
    await line.getByRole('button').first().click();
    await button(band, /^Attach to one of your segments/).click();
    await band.getByRole('option', { name: 'Grand entrance' }).filter({ visible: true }).first().click();
    await button(band, 'Update match').click();
    await expect(line).toContainText('Your segment · Grand entrance', LONG);
    await again(band);
    await expect(band.locator('[data-fold="line"]').first()).toContainText('Your segment · Grand entrance', LONG);
    check('tied, and still tied after a reload');
  });
  await walk.step(KEPT, 'The band writes a question, and the couple answers it', () => couple, async (check) => {
    await open(band, '/vendor-dashboard/activities');
    await band.getByLabel('Your question', { exact: true }).filter({ visible: true }).first().fill(ASKS);
    await button(band, 'Add question').click();
    await expect(band.locator('[data-fold="question"]').first()).toContainText(ASKS, LONG);
    check('the question is on the band’s list');
    const theirs = lookUp(`SELECT vendor_id::text FROM public.event_vendors WHERE event_id = '${E.eventId}' AND marketplace_vendor_id = '${PLAYERS.id}' AND archived_at IS NULL`);
    await open(couple, `${event}/vendors/${theirs}/workspace?tab=details`);
    await expect(couple.getByRole('heading', { name: `${PLAYERS.name} asks` }).filter({ visible: true }).first()).toBeVisible(LONG);
    await typeRow(couple, ASKS, ANSWERED);
    await button(couple, 'Save answers').click();
    await expect(couple.getByText(`Saved — ${PLAYERS.name} can read your answers now.`).filter({ visible: true }).first()).toBeVisible(LONG);
    await again(couple);
    await expect(couple.getByText(ANSWERED).filter({ visible: true }).first()).toBeVisible(LONG);
    check('answered, and kept after a reload');
  });
  await walk.step(KEPT, 'The band reads the answer', () => band, async (check) => {
    await open(band, `${client}?tab=forms`);
    await expect(band.getByText('1 of 1 answered').filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(band.getByText(ANSWERED).filter({ visible: true }).first()).toBeVisible(LONG);
    check('1 of 1 answered, in the couple’s words');
  });
  await walk.step(KEPT, 'The couple picks a segment, and it lands on their timeline', () => couple, async (check) => {
    // The same shop also hosts for this one step; the segment and the trade are put back after it.
    lookUp(`WITH v AS (UPDATE public.vendor_profiles SET services = array_append(services, 'host_mc') WHERE vendor_profile_id = '${PLAYERS.id}' RETURNING 1) SELECT count(*) FROM v`);
    const placed = `SELECT count(*) FROM public.event_schedule_blocks WHERE event_id = '${E.eventId}' AND label = 'Grand entrance'`;
    try {
      await open(couple, `${event}/schedule`);
      await button(couple, 'Schedule settings').click();
      await button(couple, 'Host / MC — segments, questions, a note').click();
      const menu = couple.locator('#emcee-picks:visible').first();
      await expect(menu).toContainText(`From ${PLAYERS.name}`, LONG);
      await menu.getByRole('button', { name: /^Grand entrance/ }).click();
      await expect(menu.getByRole('button', { name: /^Grand entrance/ })).toHaveAttribute('aria-pressed', 'true', LONG);
      await menu.getByRole('button', { name: 'Add 1 to my timeline' }).click();
      await expect(menu.getByRole('button', { name: /^Grand entrance/ })).toContainText('on your timeline', LONG);
      expect(lookUp(placed), 'times it was placed').toBe('1');
      check('ticked, added once, and it says so');
      await again(couple);
      await expect(couple.getByText('Grand entrance').filter({ visible: true }).first()).toBeVisible(LONG);
      check('the timeline shows it after a reload');
    } finally {
      lookUp(`WITH d AS (DELETE FROM public.event_schedule_blocks WHERE event_id = '${E.eventId}' AND label = 'Grand entrance' RETURNING 1) SELECT count(*) FROM d`);
      lookUp(`WITH v AS (UPDATE public.vendor_profiles SET services = array_remove(services, 'host_mc') WHERE vendor_profile_id = '${PLAYERS.id}' RETURNING 1) SELECT count(*) FROM v`);
    }
  });
  await walk.step(KEPT, 'The band invites somebody to its team, and they say no', () => caterer, async (check) => {
    const mail = E.accounts.caterer.email;
    await open(band, '/vendor-dashboard/team');
    await button(band, 'Invite to your team').click();
    const sheet = band.locator('[data-helpers-invite-sheet]:visible').first();
    await expect(sheet).toBeVisible(LONG);
    await typeRow(band, 'Their email', mail);
    await sheet.getByRole('button', { name: /^Role: / }).click();
    await band.getByRole('option', { name: /Helper/ }).filter({ visible: true }).first().click();
    await sheet.getByRole('button', { name: 'Send the invite' }).click();
    await expect(band.locator('[data-team-invites]:visible').first()).toContainText(mail, LONG);
    await expect(button(band, 'Take back')).toBeVisible(LONG);
    check('the invite is waiting, and can be taken back');
    const invite = lookUp(`SELECT invite_id::text FROM public.vendor_team_invites WHERE vendor_profile_id = '${PLAYERS.id}' ORDER BY created_at DESC LIMIT 1`);
    await open(caterer, `/claim/team/${invite}`);
    await expect(caterer.getByRole('heading', { name: `${PLAYERS.name} asks you to join their team` })).toBeVisible(LONG);
    await button(caterer, 'No, thank you').click();
    await expect.poll(() => lookUp(`SELECT status FROM public.vendor_team_invites WHERE invite_id = '${invite}'`), LONG).not.toBe('waiting');
    check('they read who asks, and say no');
    await again(band);
    await expect(band.locator('[data-team-invites]:visible').first()).toContainText('Said no', LONG);
    check('the band reads "Said no"');
  });

  // ── G9 · THE SHOP'S OWN CODES ───────────────────────────────────────────
  const CODES = 'G9 · The shop’s QR codes';
  for (const [which, what] of [['page', 'Your page'], ['reviews', 'Reviews'], ['shortlist', 'Shortlist'], ['dates', 'Check a date']] as const) {
    await walk.step(CODES, `The code "${what}" opens, and so does where it leads`, () => guest, async (check) => {
      await open(band, '/vendor-dashboard/shop/qrs');
      await band.locator(`a[href="/vendor-dashboard/shop/qrs/${which}"]:visible`).first().click();
      const big = band.locator(`[data-my-qr="${which}"]:visible`).first();
      await expect(big.locator('svg').first()).toBeVisible(LONG);
      const shown = (await band.locator('[data-my-qr-address]:visible').first().innerText()).trim();
      check(`the code is drawn, for ${shown.replace(/^[^/]*/, '')}`);
      const leads = shown.replace(/^[^/]*/, '');
      await open(guest, leads);
      if (which === 'reviews') {
        // The review door signs a stranger in first; a couple whose booking is not done yet lands on the reviews.
        await expect(guest).toHaveURL(/\/login\?next=/, LONG);
        check('somebody not signed in is asked to sign in');
        await open(couple, leads);
        await expect(couple.getByText(PLAYERS.name).filter({ visible: true }).first()).toBeVisible(LONG);
        check('a couple still waiting for their day sees the shop');
        return;
      }
      await expect(guest.getByText(PLAYERS.name).filter({ visible: true }).first()).toBeVisible(LONG);
      check('its address opens the shop');
    }, [BAND]);
  }

  // ── G8 · THE PLAYLIST ──────────────────────────────────────────────────
  const SONGS = 'G8 · The playlist';
  await walk.step(SONGS, 'The couple picks a first dance, its feel, and a song never to play', () => couple, async (check) => {
    await open(couple, `${event}/studio/playlist`);
    const part = (slot: string) => couple.locator(`section[aria-labelledby="playlist-slot-${slot}-heading"]`).first();
    const add = async (slot: string, opener: string, song: string) => {
      await part(slot).getByRole('button', { name: opener }).click();
      await couple.locator(`#playlist-${slot}-song`).fill(song);
      await part(slot).getByRole('button', { name: 'Add', exact: true }).click();
      await expect(part(slot).getByRole('button', { name: `Edit ${song}` })).toBeVisible(LONG);
    };
    await add('first_dance', 'Add a song', 'Ikaw');
    await add('banned_songs', 'Add a no-play', 'Macarena');
    check('both songs are on their lists');
    const feel = part('first_dance').locator('button[aria-pressed]').first();
    await feel.click();
    await expect(feel).toHaveAttribute('aria-pressed', 'true', LONG);
    await expect(feel).toBeEnabled(LONG);
    await part('first_dance').getByRole('button', { name: 'Edit Ikaw' }).click();
    await part('first_dance').getByPlaceholder('Note for the DJ (optional)').fill('The slow one');
    await expect(part('first_dance').locator('[data-pick-save="saved"]')).toBeVisible(LONG);
    await part('first_dance').getByRole('button', { name: 'Done', exact: true }).click();
    await again(couple);
    await expect(part('first_dance')).toContainText('The slow one', LONG);
    await expect(part('first_dance').locator('button[aria-pressed="true"]')).toHaveCount(1);
    await expect(part('banned_songs')).toContainText('Macarena');
    check('the note, the feel and the no-play are kept after a reload');
  });

  // ── H · THE DAY ─────────────────────────────────────────────────────────
  const DAY = 'H · The Day';
  await walk.step(DAY, 'The coordinator checks the guest in at the door', () => coordinator, async (check) => {
    check(moveTo('the_day'));
    await open(coordinator, `${event}/guests/checkin`);
    const search = coordinator.getByPlaceholder('No QR on hand? Search their name…').filter({ visible: true }).first();
    const found = coordinator.getByRole('button', { name: new RegExp(E.guest.fullName) }).filter({ visible: true }).first();
    // The page may still be waking when the first letters go in: type again until the name is found.
    await expect(async () => {
      await search.fill('');
      await search.fill(E.guest.lastName);
      await expect(found).toBeVisible({ timeout: 3_000 });
    }).toPass(LONG);
    await found.click();
    await button(coordinator, 'Mark arrived').click();
    await expect(coordinator.locator('[data-desk-arrived]:visible').first()).toHaveText('1', LONG);
    check('one guest has arrived');
  }, [REPLY]);
  await walk.step(DAY, 'The guest’s pass says they are checked in', () => guest, async (check) => {
    await open(guest, `/${E.slug}/find-seat`);
    await guest.locator('[data-door-pass-open]:visible').first().click();
    await expect(guest.getByText(/checked in/i).filter({ visible: true }).first()).toBeVisible(LONG);
    check('Checked in');
  });
  const LIVE = 'I · Supplier on the day';
  await walk.step(LIVE, 'The supplier posts "On site"', () => supplier, async (check) => {
    moveTo('the_day');
    await open(supplier, `/vendor-dashboard/on-the-day?event=${E.eventId}`);
    await supplier.locator('[data-post-an-update-open]:visible').first().click();
    await supplier.locator('[data-post-status="on_site"]:visible').first().click();
    await supplier.locator('[data-post-an-update-post]:visible').first().click();
    await expect(supplier.locator('[data-post-an-update-list]:visible').first()).toContainText(/on site/i, LONG);
    check('it is on their own list');
  }, [BOOK]);
  await walk.step(LIVE, 'The couple’s Home shows it', () => couple, async (check) => {
    await open(couple, event);
    await expect(couple.locator('[data-supplier-updates-list]').first()).toContainText(SHOP.name, LONG);
    await expect(couple.locator('[data-supplier-updates-list]').first()).toContainText(/on site/i);
    check(`"${SHOP.name}: On site" is on the couple’s day`);
  });
  await walk.step(LIVE, 'The supplier’s live Hub opens', () => supplier, async (check) => {
    await open(supplier, `/vendor-dashboard/on-the-day/live/${E.eventId}`);
    await expect(supplier.locator('[data-event-hub-view]:visible').first()).toBeVisible(LONG);
    check('the live Hub is open on the day');
  });
  // "Now" is a part somebody started: the supplier's clock and the couple's Schedule say the same thing.
  const clock = () => supplier.locator('[data-floor-clock]:visible').first();
  await walk.step(LIVE, 'Before the ceremony is started, the supplier’s clock does not say "Now"', () => supplier, async (check) => {
    // The ceremony was due at least half an hour ago, whatever the hour this runs (the schedule stores Manila's wall
    // clock) — and still the first part: after midnight its own 3 PM is already past, and "half an hour ago" is not.
    lookUp(`UPDATE public.event_schedule_blocks
               SET start_at = LEAST(start_at, date_trunc('minute', now() AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC' - interval '30 minutes'),
                   end_at = LEAST(end_at, date_trunc('minute', now() AT TIME ZONE 'Asia/Manila') AT TIME ZONE 'UTC' + interval '30 minutes')
             WHERE event_id = '${E.eventId}' AND label = 'Whole event ceremony'`);
    await open(supplier, `/vendor-dashboard/on-the-day/live/${E.eventId}`);
    await expect(clock()).toHaveText(/^\s*Due to start\s*Whole event ceremony/, LONG);
    check(`it says "${(await clock().innerText()).replace(/\s+/g, ' ').trim()}"`);
  });
  await walk.step(LIVE, 'The couple starts the ceremony', () => couple, async (check) => {
    await open(couple, `${event}/schedule`);
    await button(couple, /^Start .*Whole event ceremony/).click();
    await expect
      .poll(() => lookUp(`SELECT run_state FROM public.event_schedule_blocks WHERE event_id = '${E.eventId}' AND label = 'Whole event ceremony'`), LONG)
      .toBe('live');
    check('the ceremony is started');
  });
  await walk.step(LIVE, 'Now the supplier’s clock says "Now"', () => supplier, async (check) => {
    await open(supplier, `/vendor-dashboard/on-the-day/live/${E.eventId}`);
    await expect(clock()).toHaveText(/^\s*Now\s*Whole event ceremony/, LONG);
    check('it says "Now · Whole event ceremony"');
  });
  const LATE = 'J · Running late';
  await walk.step(LATE, 'The couple shifts the day later', () => couple, async (check) => {
    const at = () => lookUp(`SELECT start_at::text FROM public.event_schedule_blocks WHERE event_id = '${E.eventId}' AND label = 'Whole event send-off'`);
    moveTo('the_day');
    const was = at();
    await open(couple, `${event}/schedule`);
    await couple.locator('[data-schedule-settings-open]:visible').first().click();
    await couple.getByText('Running late — shift the day').filter({ visible: true }).first().click();
    await button(couple, 'Shift the day').click();
    await expect.poll(at, LONG).not.toBe(was);
    check('the send-off moved');
  });

  // ── J2 · THE SONG DESK ──────────────────────────────────────────────────
  const DESK = 'J2 · The song desk';
  const ASKED = 'Tadhana';
  await walk.step(DESK, 'The band reads the couple’s songs on the day', () => band, async (check) => {
    moveTo('the_day');
    await open(band, stage);
    const desk = band.locator('[data-event-hub-view]:visible').first();
    await expect(desk.getByText('Nothing asked yet.', { exact: false }).first()).toBeVisible(LONG);
    await expect(desk.getByText('The slow one').first()).toBeVisible(LONG);
    check('the first dance is there, with the couple’s note');
    await expect(desk.getByText('1 of these is in your repertoire', { exact: false }).first()).toBeVisible(LONG);
    check('and the song never to play is flagged, because they play it');
  }, [BAND, SONGS]);
  const askForASong = async () => {
    await open(guest, `/${E.slug}`);
    await guest.locator('[data-day-door="song"]:visible').first().click();
    return guest.locator('[data-song-request-card]:visible').first();
  };
  await walk.step(DESK, 'A guest asks the band for a song', () => guest, async (check) => {
    const card = await askForASong();
    await card.locator('#songreq-title').fill(ASKED);
    await card.locator('#songreq-name').fill('Table 1');
    await card.getByRole('button', { name: 'Send to the band' }).click();
    await expect(card.getByRole('status')).toContainText('Sent to the band', LONG);
    check('"Sent to the band"');
  });
  await walk.step(DESK, 'The band says yes to it', () => band, async (check) => {
    await open(band, stage);
    await expect(band.getByText('1 request waiting').filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(band.getByText('from Table 1').filter({ visible: true }).first()).toBeVisible(LONG);
    check('it is waiting, from Table 1');
    await button(band, `We’ll play it — ${ASKED}`).click();
    await expect(band.getByText('You said yes to 1').filter({ visible: true }).first()).toBeVisible(LONG);
    await again(band);
    await expect(band.getByText('You said yes to 1').filter({ visible: true }).first()).toBeVisible(LONG);
    check('the yes is kept after a reload');
  });
  await walk.step(DESK, 'The band makes a set and puts a song in it', () => band, async (check) => {
    await band.locator('summary:visible').filter({ hasText: 'Your sets' }).first().click();
    await button(band, 'Add your first set').click();
    await band.getByLabel('Set name').filter({ visible: true }).first().fill('Slow burn');
    await button(band, /^Which moment the new set covers/).click();
    await band.getByRole('option', { name: /first dance/i }).filter({ visible: true }).first().click();
    await button(band, 'Add set').click();
    await expect(band.getByText(/They asked for Ikaw/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the new set says which asked-for song is missing from it');
    await button(band, /^Add a song to Slow burn/).click();
    await band.getByRole('option', { name: /^Ikaw/ }).filter({ visible: true }).first().click();
    await expect(band.locator('[data-set-song]:visible')).toHaveCount(1, LONG);
    await expect(band.getByText(/They asked for Ikaw/)).toHaveCount(0);
    check('placed, and the line goes');
  });
  await walk.step(DESK, 'The band pauses requests, and the guest is told', () => guest, async (check) => {
    await button(band, 'Pause requests').click();
    await expect(button(band, 'Resume requests')).toBeEnabled(LONG);
    await again(band);
    await expect(button(band, 'Resume requests')).toBeVisible(LONG);
    check('paused, and still paused after a reload');
    const card = await askForASong();
    await expect(card).toContainText('The band has paused requests for now', LONG);
    await expect(card.getByRole('button', { name: 'Send to the band' })).toHaveCount(0);
    check('the guest reads that, and is not offered the form');
  });

  // ── K · AFTER ───────────────────────────────────────────────────────────
  const AFTER = 'K · Deliver and review';
  await walk.step(AFTER, 'The morning after: the supplier hands over a note', () => supplier, async (check) => {
    check(moveTo('morning_after'));
    await open(supplier, `${client}?tab=schedule`);
    await supplier.locator('summary:visible', { hasText: 'Leave a note' }).first().click();
    await supplier.locator('textarea[name="payload"]:visible').first().fill(`Your photos are on their way. ${run}`);
    await button(supplier, 'Send note').click();
    await expect(supplier.getByText(/Handover sent/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the handover is sent');
  }, [BOOK]);
  await walk.step(AFTER, 'The couple receives it', () => couple, async (check) => {
    await open(couple, `${event}/vendors/${booking}/workspace?tab=files`);
    await expect(couple.getByText(`Your photos are on their way. ${run}`).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the note is there');
    await button(couple, 'Confirm receipt').click();
    await expect(button(couple, 'Confirm receipt')).toBeHidden(LONG);
    check('receipt confirmed');
  });
  await walk.step(AFTER, 'The supplier marks the service complete', () => supplier, async (check) => {
    await open(supplier, `${client}?tab=details`);
    await button(supplier, 'Mark service complete').click();
    await expect(supplier.locator('[data-completion-stage="waiting"]:visible, [data-completion-stage="confirmed"]:visible').first()).toBeVisible(LONG);
    check('it waits for the couple');
  });
  await walk.step(AFTER, 'The couple says yes and leaves a review', () => couple, async (check) => {
    await open(couple, `${event}/vendors/${booking}/review`);
    await button(couple, 'Yes, I got everything').click();
    const five = couple.getByRole('button', { name: '5 stars', exact: true }).or(couple.getByRole('radio', { name: '5 stars', exact: true }));
    await expect(five.first()).toBeVisible(LONG);
    for (let i = 0, n = await five.count(); i < n; i++) await five.nth(i).click();
    await couple.getByRole('button', { name: 'Yes', exact: true }).or(couple.getByRole('radio', { name: 'Yes', exact: true })).first().click();
    await couple.locator('#body:visible').fill(`Lovely photos, start to end. ${run}`);
    await button(couple, 'Submit review').click();
    await expect(couple.locator('[data-review-state="thanks"]').first()).toBeVisible(LONG);
    check('the review is thanked');
  });
  await walk.step(AFTER, 'The review is on the shop’s public page', () => guest, async (check) => {
    await open(guest, `/v/${SHOP.slug}`);
    await expect(guest.getByText(`Lovely photos, start to end. ${run}`).first()).toBeAttached(LONG);
    check('anyone can read it');
  });
  const CLOSE = 'L · A month after';
  await walk.step(CLOSE, 'A month after: the guest’s page looks back', () => guest, async (check) => {
    check(moveTo('month_after'));
    await open(guest, `/${E.slug}`);
    await expect(guest.getByText('You were there').filter({ visible: true }).first()).toBeVisible(LONG);
    check('the page is past the day, not still inviting');
    await expect(guest.locator('a[data-cover-rsvp]:visible')).toHaveCount(0);
    check('it no longer asks for a reply');
  });
  await walk.step(CLOSE, 'A month after: both dashboards still open', () => couple, async (check) => {
    await open(couple, event);
    await expect(couple.getByText(/That.s a wrap/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the couple’s Home');
    await open(supplier, client);
    await expect(supplier.getByText(/Elena|Marco/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the supplier’s client page');
  }, [SIGN]);

  // ── L2 · A NEW SERVICE CARD ─────────────────────────────────────────────
  const CARD = 'L2 · A new service card';
  const cardName = `Same-day album ${run}`;
  let card = '';
  await walk.step(CARD, 'The supplier makes a service card', () => supplier, async (check) => {
    await open(supplier, `/vendor-dashboard/services/new/${SHOP.category}`);
    const form = supplier.locator('[data-card-form]');
    const typed = async (row: string, words: string) => {
      const line = form.locator(`[data-form-row="${row}"]:visible`).first();
      if (!(await line.locator('input:visible').count())) await line.locator('[data-form-row-pill]').first().click();
      await line.locator('input:visible').first().fill(words);
      await line.locator('input:visible').first().press('Enter');
    };
    await expect(form.locator('[data-maker-status="warn"]:visible').first()).toContainText('Hidden until', LONG);
    check('it says what is missing');
    await typed('title', cardName);
    await form.locator('[data-maker-gallery] input[type="file"]').first().setInputFiles({ name: 'album.png', mimeType: 'image/png', buffer: picture(1200, 900, [70, 110, 90]) });
    await button(supplier, 'Looks good').click();
    await expect(form.locator('input[name="primary_photo_r2_key"]')).toHaveCount(1, LONG);
    check('its photo is up');
    await typed('price', '12500');
    if (!(await form.locator('[data-inclusion-line]').count())) {
      await button(supplier, 'Add a line').click();
      const line = form.locator('[data-inclusion-line]').last();
      if (!(await line.locator('input:visible').count())) await line.locator('[data-form-row-pill]').first().click();
      await line.locator('input:visible').first().fill('A printed album');
      await line.locator('input:visible').first().press('Enter');
    }
    await expect(form.locator('[data-maker-status="ok"]:visible').first()).toContainText('Ready', LONG);
    check('"Ready · couples will see it"');
    await button(supplier, 'Create').click();
    await supplier.waitForURL((u) => !u.pathname.includes('/services/new/'), LONG);
    card = lookUp(`SELECT vendor_service_id FROM public.vendor_services WHERE vendor_profile_id = '${SHOP.id}' AND title = '${cardName}' AND is_active`);
    await expect(supplier.getByText(cardName).filter({ visible: true }).first()).toBeVisible(LONG);
    check('it is in their list, live');
  }, [SIGN]);
  await walk.step(CARD, 'Anyone can see it on the shop’s page', () => guest, async (check) => {
    await open(guest, `/v/${SHOP.slug}`);
    const shown = guest.getByText(cardName).filter({ visible: true }).first();
    await expect(shown).toBeVisible(LONG);
    await expect(guest.getByText(/12,500/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('its name and "from ₱12,500"');
  });
  await walk.step(CARD, 'The supplier opens it again, and nothing they typed is lost', () => supplier, async (check) => {
    await open(supplier, `/vendor-dashboard/services/${card}`);
    const form = supplier.locator('[data-card-form]');
    await expect(form.locator('input[name="title"]')).toHaveValue(cardName, LONG);
    await expect(form.locator('input[name="starting_price_php"]').first()).toHaveValue(/^12,?500$/);
    await expect(form.locator('input[name="primary_photo_r2_key"]')).toHaveCount(1);
    check('name, price and photo are as they left them');
  });

  await walk.step(CARD, 'The supplier makes a package of two cards, and anyone can see it', () => supplier, async (check) => {
    await open(supplier, '/vendor-dashboard/packages');
    await supplier.getByRole('link', { name: 'Build a package' }).filter({ visible: true }).first().click();
    const maker = supplier.locator('[data-bundle-maker]:visible').first();
    await expect(maker).toBeVisible(LONG);
    await awake(supplier);
    for (const name of [SHOP.cardTitle, cardName]) {
      await maker.locator('[data-bundle-add-card]:visible').first().click();
      await supplier.getByRole('option', { name: new RegExp(name) }).filter({ visible: true }).first().click();
      await expect(maker.locator('[data-bundle-line="card"]', { hasText: name }).first()).toBeVisible(LONG);
    }
    await expect(maker.locator('[data-bundle-total]').first()).toHaveText('₱42,500', LONG);
    check('two cards add up to ₱42,500');
    await maker.locator('#pkg-name').fill(`Photos and album ${run}`);
    await supplier.locator('[data-testid="bundle-save"]:visible').first().click();
    await expect
      .poll(() => Number(lookUp(`SELECT count(*) FROM public.vendor_packages WHERE vendor_profile_id = '${SHOP.id}' AND package_name = 'Photos and album ${run}' AND total_price_centavos = 4250000`)), LONG)
      .toBe(1);
    await expect(supplier.locator('[data-bundle-saved-offline]:visible').first()).toBeVisible(LONG);
    check('it is saved, and it says couples don’t see it yet');
    await supplier.getByRole('link', { name: 'Turn it online' }).filter({ visible: true }).first().click();
    const bundle = supplier.locator('[data-shop-bundle]:visible', { hasText: `Photos and album ${run}` }).first();
    await expect(bundle).toBeVisible(LONG);
    await awake(supplier);
    await bundle.getByRole('switch').click();
    await expect
      .poll(() => lookUp(`SELECT is_active FROM public.vendor_packages WHERE vendor_profile_id = '${SHOP.id}' AND package_name = 'Photos and album ${run}'`).trim(), LONG)
      .toMatch(/^t/);
    check('its switch turns it online');
    await open(guest, `/v/${SHOP.slug}`);
    await expect(guest.getByText(`Photos and album ${run}`).filter({ visible: true }).first()).toBeVisible(LONG);
    check('it is on the shop’s page');
  });

  // ── L3 · THE BUDGET ─────────────────────────────────────────────────────
  const BUDGET = 'L3 · The budget';
  await walk.step(BUDGET, 'The couple adds a cost of their own', () => couple, async (check) => {
    await open(couple, `${event}/budget`);
    await couple.getByRole('button', { name: 'Record', exact: true }).filter({ visible: true }).first().click();
    const what = couple.locator('[data-budget-expense-name]:visible').first();
    if (!(await what.waitFor({ timeout: 3_000 }).then(() => true, () => false))) {
      await couple.locator('[data-budget-for]:visible').first().click();
      await couple.getByRole('option', { name: 'Something else' }).filter({ visible: true }).first().click();
    }
    await what.fill(`Wedding rings ${run}`);
    await couple.locator('[data-budget-expense-amount]:visible').first().fill('18000');
    await couple.getByRole('textbox', { name: 'Paid so far' }).filter({ visible: true }).first().fill('5000');
    await couple.locator('[data-budget-expense-add]:visible').first().click();
    await expect(what).toBeHidden(LONG);
    await again(couple);
    const line = couple.locator('[data-budget-row]:visible', { hasText: `Wedding rings ${run}` }).first();
    await expect(line).toBeVisible(LONG);
    await expect(line).toContainText('18,000');
    check(`its line stays: "${(await line.innerText()).replace(/\s+/g, ' ').trim()}"`);
  }, [SIGN]);

  // ── L4 · A PROBLEM ──────────────────────────────────────────────────────
  const PROBLEM = 'L4 · A problem';
  const wrong = `The album came with two pages missing from the middle. ${run}`;
  await walk.step(PROBLEM, 'The couple reports a problem with a supplier', () => couple, async (check) => {
    await open(couple, `${event}/disputes?supplier=${booking}`);
    const form = couple.locator('details[open]', { hasText: 'Open a new dispute' }).first();
    await expect(form).toContainText(SHOP.name, LONG);
    check('the supplier is already chosen');
    await form.locator('#description').fill(wrong);
    await form.getByRole('button', { name: 'Send report' }).click();
    await expect(couple.getByText('Your disputes (1)')).toBeVisible(LONG);
    await again(couple);
    await expect(couple.getByText(wrong).filter({ visible: true }).first()).toBeVisible(LONG);
    check('it is on their list, and stays');
  }, [BOOK]);
  await walk.step(PROBLEM, 'The supplier is told, but not what was written', () => supplier, async (check) => {
    await open(supplier, '/vendor-dashboard/notifications');
    await expect(supplier.getByText(/reported a problem/).filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(supplier.getByText(wrong)).toHaveCount(0);
    check('told that there is a problem, and nothing more');
    await open(supplier, '/vendor-dashboard/disputes');
    await expect(supplier.getByText(/Setnayan is looking at 1 reported problem about your bookings/).filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(supplier.getByText(/nice work/)).toHaveCount(0);
    check('and their Disputes page does not say all is well');
  });

  const settled = `The studio prints the album again and brings it to you. ${run}`;
  await walk.step(PROBLEM, 'Setnayan’s team settles it with a note', () => team, async (check) => {
    await open(team, '/admin/force-majeure');
    const flag = lookUp(`SELECT flag_id FROM public.force_majeure_flags WHERE event_id = '${E.eventId}' AND description = '${wrong}'`).trim();
    await team.locator(`a[href*="/admin/force-majeure/${flag}"]:visible`).first().click();
    await expect(team.getByText(wrong).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the team reads what was written');
    await awake(team);
    const how = team.locator('details', { has: team.getByRole('button', { name: 'Apply Resolved', exact: true, includeHidden: true }) }).first();
    await how.locator('summary').click();
    await how.locator('textarea[name="resolution_notes"]').fill(settled);
    await how.getByRole('button', { name: 'Apply Resolved', exact: true }).click();
    await expect
      .poll(() => lookUp(`SELECT status FROM public.force_majeure_flags WHERE flag_id = '${flag}'`).trim(), LONG)
      .toBe('resolved');
    check('settled');
  });
  await walk.step(PROBLEM, 'The couple and the supplier read the same answer', () => couple, async (check) => {
    await open(couple, `${event}/disputes`);
    await expect(couple.getByText(settled).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the couple reads it on their list');
    await open(supplier, '/vendor-dashboard/notifications');
    await expect(supplier.getByText(new RegExp(settled.replace(/[.]/g, '\\.'))).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the supplier reads the same note');
    await open(supplier, '/vendor-dashboard');
    await expect(supplier.getByText('They reported a problem').filter({ visible: true })).toHaveCount(0);
    check('and it no longer waits on their Today page');
  });

  // ── L5 · THE SPONSORS ───────────────────────────────────────────────────
  const SPONSOR = 'L5 · The sponsors';
  const ninang = `Corazon Reyes${run}`;
  const sponsorCard = () => couple.locator('[data-principal-walk="1"]').first();
  await walk.step(SPONSOR, 'The couple adds a principal sponsor, and they are on the guest list', () => couple, async (check) => {
    await open(couple, `${event}/sponsors`);
    await sponsorCard().getByRole('button', { name: 'Add sponsor' }).last().click();
    const form = couple.locator('form:visible', { has: couple.locator('input[name="full_name"]') }).first();
    await form.locator('input[name="full_name"]').fill(ninang);
    await form.locator('button[type="submit"]').click();
    await expect(sponsorCard()).toContainText(ninang, LONG);
    check('they stand in walk 1');
    await open(couple, `${event}/guests`);
    await expect(couple.getByText(new RegExp(ninang)).filter({ visible: true }).first()).toBeVisible(LONG);
    check('and on the guest list, before they answer');
  });
  await walk.step(SPONSOR, 'The invitation is sent, and their yes is saved', () => couple, async (check) => {
    await open(couple, `${event}/sponsors`);
    await sponsorCard().getByRole('button', { name: ninang, exact: true }).click();
    const message = couple.locator('textarea:visible').first();
    await expect(message).toHaveValue(new RegExp('Corazon'), LONG);
    check('the invitation is written to them by name');
    await couple.getByRole('button', { name: 'Mark invitation sent' }).filter({ visible: true }).click();
    await sponsorCard().getByRole('button', { name: 'Marked yes' }).click(LONG);
    await expect
      .poll(() => lookUp(`SELECT rsvp_status FROM public.guests WHERE event_id = '${E.eventId}' AND last_name = 'Reyes${run}' AND deleted_at IS NULL`).trim(), LONG)
      .toBe('attending');
    await again(couple);
    await expect(sponsorCard()).toContainText(ninang, LONG);
    check('they are marked attending');
  });

  // ── L6 · THE GIFT ACCOUNTS ──────────────────────────────────────────────
  const GIFT = 'L6 · The gift accounts';
  const giftNumber = '0917 000 0123';
  await walk.step(GIFT, 'The couple adds an account for gifts', () => couple, async (check) => {
    await open(couple, `${event}/pabuya`);
    await couple.getByRole('button', { name: /^Add/ }).filter({ visible: true }).last().click();
    const form = couple.locator('section[aria-label="Add e-gift method"]:visible').first();
    await form.getByRole('button', { name: 'GCash', exact: true }).click();
    await form.getByLabel(/^Account name/).fill('Elena Villareal');
    await form.getByPlaceholder(/09/).fill(giftNumber);
    await form.getByRole('button', { name: 'Add method' }).click();
    await expect(form).toBeHidden(LONG);
    await again(couple);
    await expect(couple.locator('section[aria-label="Your e-gift methods"]').first()).toContainText(giftNumber, LONG);
    check('it is saved, and stays');
  });
  await walk.step(GIFT, 'An invited guest sees the number, and a stranger does not', () => guest, async (check) => {
    await open(guest, `/${E.slug}/pabuya`);
    await expect(guest.getByText(giftNumber).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the guest can read it');
    await open(stranger, `/${E.slug}/pabuya`);
    await stranger.waitForLoadState('load');
    expect(await stranger.content(), 'the number never reaches a stranger’s page').not.toContain(giftNumber);
    expect((await stranger.content()).replace(/\D/g, ''), 'in no other spelling either').not.toContain('09170000123');
    check('the stranger’s page does not carry it at all');
  }, [GIFT]);

  const wish = `Mabuhay kayong dalawa! ${run}`;
  await walk.step(GIFT, 'The guest tells the couple they sent one', () => guest, async (check) => {
    await open(guest, `/${E.slug}/pabuya`);
    await awake(guest);
    await guest.locator('[data-gift-tell]:visible').first().click();
    // The sheet is drawn at the end of the page, outside the card that opened it.
    const sheet = guest.getByRole('dialog').filter({ has: guest.locator('[data-gift-send], [data-gift-back]') }).first();
    await expect(sheet.locator('[data-gift-from="invitation"]')).toContainText(E.guest.lastName, LONG);
    check('it already knows who they are, from their invitation');
    await sheet.locator('[data-gift-amount]').fill('2500');
    await sheet.locator('[data-gift-message]').fill(wish);
    await sheet.locator('[data-gift-send]').click();
    await expect(sheet.locator('[data-gift-thanks]')).toBeVisible(LONG);
    check('they are thanked');
  }, [GIFT]);
  await walk.step(GIFT, 'The couple reads the gift and the words', () => couple, async (check) => {
    await open(couple, `${event}/pabuya`);
    await couple.locator('[data-gifts-sent-door]:visible').first().click();
    const row = couple.locator('[data-gift-row="counted"]:visible', { hasText: E.guest.lastName }).first();
    await expect(row).toBeVisible(LONG);
    await expect(row).toBeInViewport(LONG);
    check('the list opens, with no hunting for it');
    await expect(row).toContainText('2,500');
    await row.locator('[data-gift-open]').click();
    await expect(couple.getByText(wish).filter({ visible: true }).first()).toBeVisible(LONG);
    check('₱2,500, from the guest, with what they wrote');
  }, [GIFT]);

  // ── L7 · TWO SUPPLIERS LINK UP ──────────────────────────────────────────
  const PARTNERS = 'L7 · Two suppliers link up';
  await walk.step(PARTNERS, 'The photographer adds the coordinator', () => supplier, async (check) => {
    // The other way in, "suppliers you've served with", counts finished and paid bookings of real shops only: never these.
    await open(supplier, '/vendor-dashboard/partnerships');
    await awake(supplier);
    await supplier.locator('[data-preferred-supplier]').first().getByRole('button', { name: 'Add', exact: true }).click();
    await supplier.getByPlaceholder('Search Setnayan shops').filter({ visible: true }).fill(E.shops.coordinator.name);
    await supplier.getByRole('button', { name: 'Search', exact: true }).filter({ visible: true }).click();
    const found = supplier.locator('[data-add-results] > li', { hasText: E.shops.coordinator.name }).first();
    await expect(found).toBeVisible(LONG);
    check('found by name');
    await awake(supplier);
    await found.locator('button[type="submit"]').click();
    await expect
      .poll(() => lookUp(`SELECT count(*) FROM public.vendor_partnerships WHERE recommending_vendor_id = '${SHOP.id}' AND status = 'proposed' AND is_active`).trim(), LONG)
      .toBe('1');
    check('the request is sent');
  });
  await walk.step(PARTNERS, 'The coordinator accepts, and both see it', () => coordinator, async (check) => {
    await open(coordinator, '/vendor-dashboard/partnerships');
    await coordinator.locator('li', { hasText: SHOP.name }).getByRole('button', { name: 'Accept', exact: true }).first().click();
    await expect
      .poll(() => lookUp(`SELECT count(*) FROM public.vendor_partnerships WHERE recommending_vendor_id = '${SHOP.id}' AND status = 'accepted' AND is_active`).trim(), LONG)
      .toBe('1');
    // "Trusted" waits for the event to be done and paid; the couple still owes the coordinator here, so the tie is what is read.
    const tied = async (page: Page, other: string) => {
      await open(page, '/vendor-dashboard/partnerships');
      const list = page.locator('section', { has: page.getByRole('heading', { name: /Partners \(1\)/ }) }).first();
      await expect(list).toContainText(other, LONG);
    };
    await tied(coordinator, SHOP.name);
    check('the coordinator sees their partner');
    await tied(supplier, E.shops.coordinator.name);
    check('and so does the photographer');
  }, [PARTNERS]);

  // ── L8 · PAPERWORK ──────────────────────────────────────────────────────
  const PAPERS = 'L8 · Paperwork';
  const orderNumber = `PSA-${run}`;
  await walk.step(PAPERS, 'The couple starts the checklist and asks for a birth certificate', () => couple, async (check) => {
    await open(couple, `${event}/paperwork`);
    await button(couple, 'Build my checklist').click();
    await expect(button(couple, 'Build my checklist')).toHaveCount(0, LONG);
    const card = couple.locator('#doc-psa_birth_cert_partner_1');
    await expect(card.getByRole('button', { name: 'Mark as requested' })).toBeVisible(LONG);
    check('the documents a church wedding needs are listed');
    await card.getByRole('button', { name: 'Mark as requested' }).click();
    const tracking = card.getByLabel('Tracking reference');
    await expect(tracking).toBeVisible(LONG);
    await tracking.fill(orderNumber);
    await card.getByRole('button', { name: 'Save', exact: true }).click();
    await expect
      .poll(() => lookUp(`SELECT COALESCE(tracking_reference, 'none yet') FROM public.event_paperwork WHERE event_id = '${E.eventId}' AND document_type = 'psa_birth_cert_partner_1'`).trim(), LONG)
      .toBe(orderNumber);
    await again(couple);
    await expect(card.getByLabel('Tracking reference')).toHaveValue(orderNumber, LONG);
    check('asked for, and its order number is kept');
  });
  await walk.step(PAPERS, 'It arrives, its scan is kept, and Documents opens it', () => couple, async (check) => {
    const card = couple.locator('#doc-psa_birth_cert_partner_1');
    await card.getByRole('button', { name: 'Mark as received' }).click();
    await expect(card.getByRole('button', { name: 'Reset status' })).toBeVisible(LONG);
    check('received');
    await card.locator('input[type="file"]').first().setInputFiles({ name: 'birth.png', mimeType: 'image/png', buffer: picture(600, 800, [120, 90, 60]) });
    await expect(card.locator('input[name="document_r2_key"]').first()).toHaveValue(/paperwork/, LONG);
    await card.getByRole('button', { name: 'Save scan' }).click();
    await expect
      .poll(() => lookUp(`SELECT (document_r2_key IS NOT NULL)::text FROM public.event_paperwork WHERE event_id = '${E.eventId}' AND document_type = 'psa_birth_cert_partner_1'`).trim(), LONG)
      .toBe('true');
    check('its scan is kept');
    // From low in the list, so landing at the top of the page is caught; three of them, since the jump once missed by timing.
    for (const doc of ['canonical_interview_complete', 'banns_posted', 'canonical_interview_complete']) {
      await open(couple, `${event}/documents`);
      await couple.locator(`a[href*="${doc}"]:visible`).first().click();
      // Paperwork opens as a panel over Documents, at that document.
      await expect(couple.locator(`#doc-${doc}:visible`).first(), doc).toBeInViewport(LONG);
    }
    check('a document in Documents opens its own card, three times of three');
  }, [PAPERS]);

  // ── L9 · THE PRODUCTION SHEET ───────────────────────────────────────────
  const SHEET = 'L9 · Production sheet';
  await walk.step(SHEET, 'The coordinator adds rice per guest and reads the total', () => coordinator, async (check) => {
    const confirmed = Number(lookUp(`SELECT count(*) FROM public.guests WHERE event_id = '${E.eventId}' AND rsvp_status = 'attending' AND deleted_at IS NULL`).trim());
    await open(coordinator, `/vendor-dashboard/clients/${E.eventId}/production-sheet`);
    await coordinator.locator('[data-add-portion-rule]:visible').first().click();
    const rule = coordinator.getByRole('dialog').filter({ has: coordinator.locator('[data-form-row="rule-label"]') }).first();
    for (const [row, words] of [['rule-label', 'Rice'], ['rule-qty', '2'], ['rule-unit', 'cups']] as const) {
      const line = rule.locator(`[data-form-row="${row}"]`).first();
      await line.locator('[data-form-row-pill]').click();
      await line.locator('input:visible').first().fill(words);
      await line.locator('input:visible').first().press('Enter');
    }
    await rule.getByRole('button', { name: 'Save rule' }).click();
    const kept = coordinator.locator('[data-production-rules]').first();
    await expect(kept).toContainText('Rice', LONG);
    check('the rule is saved');
    await expect(kept).toContainText(`${2 * confirmed} cups`);
    check(`2 cups for each of ${confirmed} guests coming`);
  });

  // ── L10 · THE SOUVENIR TABLE ────────────────────────────────────────────
  const SOUVENIR = 'L10 · The souvenir table';
  await walk.step(SOUVENIR, 'The couple hands the guest a souvenir, takes it back, and hands it again', () => couple, async (check) => {
    const handed = () => Number(lookUp(`SELECT count(*) FROM public.guest_souvenir_claims WHERE event_id = '${E.eventId}'`).trim());
    await open(couple, `${event}/guests/souvenirs`);
    const find = couple.getByPlaceholder('…or find a guest by name');
    const pick = async () => {
      await find.fill(E.guest.lastName);
      await couple.locator('ul li button:visible', { hasText: E.guest.lastName }).first().click();
    };
    await pick();
    await button(couple, 'Confirm souvenir given').click();
    await expect(couple.getByText(/Souvenir given/).filter({ visible: true }).first()).toBeVisible(LONG);
    await expect.poll(handed, LONG).toBe(1);
    check('given, and counted');
    await button(couple, 'Undo').click();
    await expect.poll(handed, LONG).toBe(0);
    check('taken back');
    await pick();
    await button(couple, 'Confirm souvenir given').click();
    await expect.poll(handed, LONG).toBe(1);
    await again(couple);
    await expect(couple.getByText(/^1$/).filter({ visible: true }).first()).toBeVisible(LONG);
    check('given again, and still counted after a reload');
  });

  // ── L12 · A PHOTO THE COUPLE HIDES ──────────────────────────────────────
  const HIDE = 'L12 · A photo the couple hides';
  await walk.step(HIDE, 'The couple hides a guest’s photo, brings it back, and stops that camera', () => couple, async (check) => {
    // The photo itself is put in the database: taking one needs a real camera.
    const photo = lookUp(`WITH one AS (INSERT INTO public.papic_guest_captures (event_id, guest_id, r2_object_key, moderation_state)
      SELECT '${E.eventId}', guest_id, 'r2://media/test-fixtures/service-cover.webp', 'clean' FROM public.guests
      WHERE event_id = '${E.eventId}' AND last_name = '${E.guest.lastName}' AND deleted_at IS NULL ORDER BY id LIMIT 1 RETURNING capture_id) SELECT capture_id FROM one`).trim();
    const hidden = () => lookUp(`SELECT (hidden_at IS NOT NULL)::text FROM public.papic_guest_captures WHERE capture_id = '${photo}'`).trim();
    await open(couple, `${event}/studio/papic/moderation`);
    const card = couple.locator('li', { has: couple.locator(`input[name="capture_id"][value="${photo}"]`) }).first();
    await card.getByRole('button', { name: 'Hide from Memories' }).click();
    await expect(card.getByRole('button', { name: 'Unhide' })).toBeVisible(LONG);
    await expect.poll(hidden, LONG).toBe('true');
    check('hidden');
    const memories = async () => {
      const shown = lookUp(`SELECT ((SELECT count(*) FROM public.papic_guest_captures WHERE event_id = '${E.eventId}' AND hidden_at IS NULL)
        + (SELECT count(*) FROM public.papic_photos WHERE event_id = '${E.eventId}' AND hidden_at IS NULL))::text`).trim();
      await open(couple, `${event}/galleries`);
      const papic = couple.locator('article:visible', { has: couple.getByRole('heading', { name: 'Papic — candid photos' }) }).first();
      await expect(papic).toContainText(shown === '0' ? 'Collecting' : `Ready · ${shown}`, LONG);
      return shown;
    };
    check(`Memories counts ${await memories()} without it`);
    await open(couple, `${event}/studio/papic/moderation`);
    await card.getByRole('button', { name: 'Unhide' }).click();
    await expect(card.getByRole('button', { name: 'Hide from Memories' })).toBeVisible(LONG);
    await expect.poll(hidden, LONG).toBe('false');
    check('and brought back');
    check(`Memories counts ${await memories()} with it`);
    await open(couple, `${event}/studio/papic/moderation`);
    await card.getByRole('button', { name: /^Block / }).click();
    await expect(card.getByRole('button', { name: /^Unblock / })).toBeVisible(LONG);
    check('their camera is stopped');
    await card.getByRole('button', { name: /^Unblock / }).click();
    await expect(card.getByRole('button', { name: /^Block / })).toBeVisible(LONG);
    check('and allowed again');
    // Papic switched off afterwards: the photo is still theirs to hide.
    const was = lookUp(`SELECT coalesce(papic_on::text, 'null') FROM public.events WHERE event_id = '${E.eventId}'`).trim();
    lookUp(`UPDATE public.events SET papic_on = false WHERE event_id = '${E.eventId}' RETURNING event_id`);
    try {
      await open(couple, `${event}/studio/papic/moderation`);
      await expect(card.getByRole('button', { name: 'Hide from Memories' })).toBeVisible(LONG);
      check('with Papic switched off, the photo is still there to hide');
    } finally {
      lookUp(`UPDATE public.events SET papic_on = ${was} WHERE event_id = '${E.eventId}' RETURNING event_id`);
    }
  });

  // ── L13 · A SUPPLIER ASKS TO SEE THE PLAN ───────────────────────────────
  const LOOK = 'L13 · A supplier asks to see the plan';
  const WHY = 'So we know when to set up';
  const askBox = () => supplier.locator('[data-ask-access]:visible').first();
  await walk.step(LOOK, 'The supplier asks for two parts', () => supplier, async (check) => {
    await open(supplier, `${client}?tab=overview`);
    await askBox().locator('[data-ask-access-parts], button[aria-haspopup="listbox"]').locator('visible=true').first().click();
    for (const part of ['schedule', 'seat_plan']) await supplier.locator(`[data-pick-option="${part}"]:visible`).first().click();
    await supplier.keyboard.press('Escape');
    await askBox().getByLabel('Why you need it (optional)').fill(WHY);
    await askBox().getByRole('button', { name: 'Send request' }).click();
    await expect(askBox().locator('[data-ask-access-waiting]')).toBeVisible(LONG);
    await again(supplier);
    await expect(askBox().locator('[data-ask-access-waiting]'), 'still waiting after a reload').toBeVisible(LONG);
    check('asked, and still waiting after a reload');
  });
  await walk.step(LOOK, 'The couple shares one part and declines the other', () => couple, async (check) => {
    await open(couple, `${event}/access-requests`);
    const card = couple.locator('li:visible', { has: couple.getByRole('heading', { name: /is asking for access$/ }), hasText: WHY }).first();
    await card.getByRole('listitem').filter({ hasText: 'The schedule of the day' }).getByRole('button', { name: 'Share' }).click();
    await card.getByRole('listitem').filter({ hasText: 'Look up where a guest is sitting' }).getByRole('button', { name: 'Decline' }).click();
    await expect(card).toContainText('2 of 2 decided');
    await card.getByRole('button', { name: 'Send my answer' }).click();
    await expect(couple.getByText('you shared some of it').filter({ visible: true }).first()).toBeVisible(LONG);
    await expect(card).toHaveCount(0);
    check('answered part by part, and it leaves the waiting list');
  }, [LOOK]);
  await walk.step(LOOK, 'The supplier has the shared part and not the other', () => supplier, async (check) => {
    await open(supplier, `${client}?tab=overview`);
    const rows = askBox().locator('[data-ask-access-held] li');
    await expect(rows).toHaveCount(1, LONG);
    await expect(rows.first()).toContainText('Schedule');
    await expect(askBox().locator('[data-ask-access-answer]')).toBeVisible();
    check(`they hold: ${(await rows.first().innerText()).trim()}`);
  }, [LOOK]);

  // ── L14 · THE DATE FINDER ───────────────────────────────────────────────
  const FINDER = 'L14 · The date finder';
  await walk.step(FINDER, 'The coordinator checks the suppliers on the day', () => coordinator, async (check) => {
    await open(coordinator, `${event}/find-date`);
    await expect(coordinator.getByRole('heading', { name: 'Find your date' }).filter({ visible: true }).first()).toBeVisible(LONG);
    const day = coordinator.locator('main li:visible', { has: coordinator.locator('button[aria-expanded="true"]') }).first();
    await expect(day).toBeVisible(LONG);
    const said = (await day.innerText()).replace(/\s+/g, ' ');
    const unseen = /no conflict on file, confirm|· confirm/i.test(said);
    if (unseen) expect(said, 'nobody is called free over a calendar we cannot see').not.toMatch(/full team is free|Your supplier is free/);
    check(`${unseen ? 'one to confirm, and the day never says all are free' : 'every calendar could be read'}: ${said.slice(0, 200)}`);
  });

  // ── L15 · AFTER THE DAY ─────────────────────────────────────────────────
  const WRAP = 'L15 · After the day';
  await walk.step(WRAP, 'Closing out the day is offered now, and asks first', () => couple, async (check) => {
    await open(couple, `${event}/clearance`);
    await button(couple, 'Close out the day').click();
    await expect(couple.getByText('Close out the day?').filter({ visible: true }).first()).toBeVisible(LONG);
    await couple.getByRole('button', { name: 'Cancel' }).filter({ visible: true }).first().click();
    await expect(couple.getByText('Close out the day?').filter({ visible: true })).toHaveCount(0, LONG);
    expect(lookUp(`SELECT (cleared_at IS NULL)::text FROM public.events WHERE event_id = '${E.eventId}'`).trim(), 'Cancel changes nothing').toBe('true');
    check('it asks first, and Cancel changes nothing');
  });
  await walk.step(WRAP, 'The supplier’s track record and albums say what is there', () => supplier, async (check) => {
    await open(supplier, '/vendor-dashboard/track-record');
    const record = supplier.locator('main:visible, [role="main"]:visible').first();
    await expect(record).toContainText(/Across life events/i, LONG);
    await expect(record).not.toContainText(/couldn.t read/);
    check(`track record: ${(await record.innerText()).replace(/\s+/g, ' ').slice(0, 160)}`);
    await open(supplier, '/vendor-dashboard/collections/albums');
    const albums = supplier.locator('[data-supplier-albums]:visible').first();
    await expect(albums).toBeVisible(LONG);
    await expect(albums).not.toContainText(/couldn.t load|could not be read/);
    check(`albums: ${(await albums.innerText()).replace(/\s+/g, ' ').slice(0, 200)}`);
  });

  await walk.step(WRAP, 'The supplier’s badges, promote, plan and repertoire open', () => supplier, async (check) => {
    for (const [path, mark] of [
      ['/vendor-dashboard/shop/badges', '[data-tool-page="badges"]'],
      ['/vendor-dashboard/shop/promote', '[data-supplier-promote]'],
      ['/vendor-dashboard/repertoire', '[data-tool-page="repertoire"]'],
      ['/vendor-dashboard/subscription', 'main'],
    ] as const) {
      await open(supplier, path);
      const page = supplier.locator(`${mark}:visible`).first();
      await expect(page, path).toBeVisible(LONG);
      await expect(page, path).not.toContainText(/couldn.t (read|load)|could not be read|something went wrong/i);
      check(`${path.split('/').pop()}: ${(await page.innerText()).replace(/\s+/g, ' ').slice(0, 220)}`);
    }
  });

  // ── L16 · KEEPSAKES ─────────────────────────────────────────────────────
  const KEEP = 'L16 · Keepsakes';
  await walk.step(KEEP, 'Download all includes the photos the supplier took', () => couple, async (check) => {
    await open(couple, `${event}/memories/download-all`);
    await expect(couple.locator('[data-download-all="summary"]:visible').first()).toBeVisible(LONG);
    await expect(couple.locator('[data-download-part^="suppliers:"]')).toHaveCount(0);
    check('with no supplier photo there is no zip for them');
    // One the couple is shown, one that is hidden: only the first is in the zip.
    const added = lookUp(`WITH added AS (
      INSERT INTO public.vendor_papic_captures (vendor_profile_id, event_id, r2_object_key, media_type, orig_bytes, consent_basis, nsfw_checked, hidden_at)
      VALUES ('${SHOP.id}', '${E.eventId}', 'r2://media/rehearsal/supplier-shown.jpg', 'photo', 2097152, 'event_consent', true, NULL),
             ('${SHOP.id}', '${E.eventId}', 'r2://media/rehearsal/supplier-hidden.jpg', 'photo', 2097152, 'event_consent', true, now())
      RETURNING 1) SELECT count(*) FROM added`);
    expect(added.trim()).toBe('2');
    await again(couple);
    const theirs = couple.locator('[data-download-part^="suppliers:"]:visible').first();
    await expect(theirs).toContainText('Your suppliers', LONG);
    await expect(theirs).toContainText('1 photo · about 2 MB');
    await expect(couple.locator('[data-download-all="summary"]:visible').first()).toHaveText('1 photo · about 2 MB in 1 zip.');
    check(`their zip is listed, without the hidden one: ${(await theirs.innerText()).replace(/\s+/g, ' ')}`);
  });
  await walk.step(KEEP, 'The countdown and thank-you videos open', () => couple, async (check) => {
    for (const path of ['memories/countdown', 'memories/thank-you']) {
      await open(couple, `${event}/${path}`);
      const page = couple.locator('main:visible, [role="main"]:visible').first();
      await expect(page, path).toContainText(/video/i, LONG);
      await expect(page, path).not.toContainText(/couldn.t (read|load)|could not be read|something went wrong/i);
      check(`${path.split('/').pop()}: ${(await page.innerText()).replace(/\s+/g, ' ').slice(0, 220)}`);
    }
  });

  // ── L17 · SOMETHING IS MISSING ──────────────────────────────────────────
  const MISSING = 'L17 · Something is missing';
  const PLANNER = E.shops.coordinator;
  const lacking = `The final guest count sheet never came. ${run}`;
  const theirSide = `We sent the sheet by email the night before. ${run}`;
  const ruling = `The sheet was sent on time and is in the files. ${run}`;
  const plannerBooking = () => lookUp(`SELECT vendor_id FROM public.event_vendors WHERE event_id = '${E.eventId}' AND marketplace_vendor_id = '${PLANNER.id}' AND archived_at IS NULL AND status IN ('contracted','deposit_paid','delivered','complete') LIMIT 1`).trim();
  await walk.step(MISSING, 'Before the supplier is done, the couple reads where the booking stands', () => couple, async (check) => {
    check(moveTo('morning_after')); // a month after, a review opens by itself
    await open(couple, `${event}/vendors/${plannerBooking()}/review`);
    const page = couple.locator('main:visible, [role="main"]:visible').first();
    await expect(page).toContainText('Not yet ready for a review', LONG);
    await expect(page, 'no raw status code').not.toContainText(/deposit_paid/i);
    check((await page.innerText()).replace(/\s+/g, ' ').slice(0, 260));
  });
  await walk.step(MISSING, 'The coordinator marks the service complete', () => coordinator, async (check) => {
    await open(coordinator, `${client}?tab=details`);
    await button(coordinator, 'Mark service complete').click();
    await expect(coordinator.locator('[data-completion-stage="waiting"]:visible').first()).toBeVisible(LONG);
    check('it waits for the couple');
  });
  await walk.step(MISSING, 'The couple says something is missing', () => couple, async (check) => {
    await open(couple, `${event}/vendors/${plannerBooking()}/review`);
    await button(couple, 'Something’s missing').click();
    const sheet = couple.getByRole('dialog').filter({ has: couple.locator('input[name="what"]') }).first();
    await sheet.getByText('Something is missing or not right').click();
    await sheet.locator('[data-form-row-pill]').first().click();
    await sheet.locator('textarea:visible').first().fill(lacking);
    await sheet.getByRole('button', { name: 'Send report' }).click();
    await expect(couple.locator('[data-report-stands="open"]:visible').first()).toBeVisible(LONG);
    check('the report is with the supplier and Setnayan, and the review waits');
  }, [MISSING]);
  await walk.step(MISSING, 'The supplier reads it and writes their side', () => coordinator, async (check) => {
    await open(coordinator, '/vendor-dashboard/disputes');
    const row = coordinator.locator('#disputes-list [data-fold="dispute"]:visible').first();
    await expect(row).toContainText('Under review', LONG);
    await row.locator('[data-fold-head]').click();
    await expect(row).toContainText(lacking);
    check('what the couple wrote is there');
    const box = row.locator('[data-form-row="dispute-contest"]').first();
    await box.locator('[data-form-row-pill]').click();
    await box.locator('textarea:visible').first().fill(theirSide);
    await box.locator('textarea:visible').first().blur();
    await row.getByRole('button', { name: 'Submit my response' }).click();
    await expect.poll(() => lookUp(`SELECT coalesce(max(vendor_contest), '-') FROM public.vendor_disputes WHERE vendor_profile_id = '${PLANNER.id}' AND event_id = '${E.eventId}'`).trim(), LONG).toBe(theirSide);
    await again(coordinator);
    await row.locator('[data-fold-head]').click();
    await expect(row).toContainText(theirSide, LONG);
    await expect(row.getByRole('button', { name: 'Update my response' })).toBeVisible();
    check('their side is kept after a reload, and can still be changed');
  }, [MISSING]);
  await walk.step(MISSING, 'Setnayan’s team reads both sides and settles it', () => team, async (check) => {
    const report = lookUp(`SELECT dispute_id FROM public.vendor_disputes WHERE vendor_profile_id = '${PLANNER.id}' AND event_id = '${E.eventId}' AND status = 'open'`).trim();
    await open(team, '/admin/disputes');
    await expect(team.getByText(lacking).filter({ visible: true }).first()).toBeVisible(LONG);
    await team.locator('summary:visible', { hasText: 'Supplier\'s response' }).first().click();
    await expect(team.getByText(theirSide).filter({ visible: true }).first()).toBeVisible(LONG);
    check('both sides are on the desk');
    const how = team.locator(`details:has(input[name="dispute_id"][value="${report}"]):visible`).first();
    await how.locator('summary').click();
    await how.getByRole('button', { name: /Resolution outcome|Choose outcome/ }).first().click();
    await team.locator('[data-pick-option="resolved_for_vendor"]:visible').first().click();
    await how.locator('textarea[name="resolution_notes"]').fill(ruling);
    await how.getByRole('button', { name: 'Apply resolution' }).click();
    await team.getByRole('dialog').filter({ hasText: 'Apply this resolution?' }).getByRole('button', { name: 'Apply resolution' }).click();
    await expect.poll(() => lookUp(`SELECT status FROM public.vendor_disputes WHERE dispute_id = '${report}'`).trim(), LONG).toBe('resolved_for_vendor');
    check('settled');
  }, [MISSING]);
  await walk.step(MISSING, 'The supplier and the couple both hear the answer', () => coordinator, async (check) => {
    await open(coordinator, '/vendor-dashboard/notifications');
    const told = coordinator.getByText(new RegExp(`Resolved in your favor\\. ${ruling.replace(/[.]/g, '\\.')}`)).filter({ visible: true }).first();
    await expect(told).toBeVisible(LONG);
    check('the supplier is told, with the note');
    await open(coordinator, '/vendor-dashboard/disputes');
    await expect(coordinator.locator('#disputes-list:visible').first()).toContainText('Resolved · in your favor', LONG);
    check('their Disputes page says the same');
    await open(couple, `/dashboard/notifications`);
    await expect(couple.getByText(new RegExp(ruling.replace(/[.]/g, '\\.'))).filter({ visible: true }).first()).toBeVisible(LONG);
    check('the couple reads the same note');
  }, [MISSING]);
  await walk.step(MISSING, 'The couple says it is sorted, and may review', () => couple, async (check) => {
    await open(couple, `${event}/vendors/${plannerBooking()}/review`);
    await expect(couple.locator('[data-report-stands="settled"]:visible').first()).toBeVisible(LONG);
    await button(couple, /^It.s sorted\. I got everything$/).click();
    await expect(button(couple, 'Submit review')).toBeVisible(LONG);
    check('the review opens');
  }, [MISSING]);

  // ── L18 · THE SUPPLIER'S ROOM ───────────────────────────────────────────
  const ROOM = 'L18 · The supplier’s room';
  await walk.step(ROOM, 'The coordinator opens the seat plan', () => coordinator, async (check) => {
    check(moveTo('month_after'));
    await open(coordinator, `${client}/seat-plan`);
    await expect(coordinator.locator('[data-their-event-line]:visible').first()).toContainText(E.eventName, LONG);
    const page = coordinator.locator('main:visible, [role="main"]:visible').first();
    await expect(page).toContainText('You can look, not move');
    await expect(page).toContainText('Table 1');
    const hall = (await coordinator.locator('[data-seat-plan-hall]:visible').first().boundingBox())!;
    const drawnTables = coordinator.locator('[data-seat-plan-hall]:visible [data-plan-table]');
    await expect(drawnTables).toHaveCount(2);
    for (const table of await drawnTables.all()) {
      const t = (await table.boundingBox())!;
      expect(t.x >= hall.x && t.x + t.width <= hall.x + hall.width + 1, 'each table is drawn inside the hall').toBe(true);
    }
    await expect(page, 'guest names stay private').not.toContainText(E.guest.lastName);
    check((await page.innerText()).replace(/\s+/g, ' ').slice(0, 300));
  });
  await walk.step(ROOM, 'The coordinator places a booth and a sign in the cocktail area', () => coordinator, async (check) => {
    expect(lookUp(`WITH turned AS (UPDATE public.event_floor_plan SET cocktail_enabled = true WHERE event_id = '${E.eventId}' RETURNING 1) SELECT count(*) FROM turned`).trim(), 'the couple’s plan has a cocktail area').toBe('1');
    await open(coordinator, `${client}/cocktail`);
    await expect(coordinator.locator('[data-their-event-line]:visible').first()).toContainText(E.eventName, LONG);
    await button(coordinator, /^Add booth/).click();
    await coordinator.locator('[data-pick-option="dessert_station"]:visible').first().click();
    const booth = coordinator.locator('[data-cocktail-editor]:visible [role="button"][aria-label$="open its sheet"]');
    await expect(booth).toHaveCount(1, LONG);
    await booth.first().focus();
    await coordinator.keyboard.press('Enter');
    const sheet = coordinator.getByRole('dialog').filter({ hasText: 'serve?' }).first();
    await sheet.locator('textarea').fill('Halo-halo and leche flan');
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect.poll(() => lookUp(`SELECT coalesce(max(offerings), '-') FROM public.event_floor_booths WHERE event_id = '${E.eventId}' AND zone = 'cocktail'`).trim(), LONG).toBe('Halo-halo and leche flan');
    await button(coordinator, 'Add sign').click();
    await expect(booth).toHaveCount(2, LONG);
    await again(coordinator);
    await expect(booth).toHaveCount(2, LONG);
    check('the booth, what it serves and the sign are kept after a reload');
  }, [BOOK]);
  await walk.step(ROOM, 'The supplier opens the Story page for their photos', () => supplier, async (check) => {
    await open(supplier, `${client}/editorial-media`);
    await expect(supplier.locator('[data-their-event-line]:visible').first()).toContainText(E.eventName, LONG);
    const page = supplier.locator('main:visible, [role="main"]:visible').first();
    await expect(page).not.toContainText(/couldn.t (read|load)|something went wrong/i);
    check((await page.innerText()).replace(/\s+/g, ' ').slice(0, 400));
  });

  // ── L19 · A NIKAH ───────────────────────────────────────────────────────
  const NIKAH = 'L19 · A nikah';
  await walk.step(NIKAH, 'A Muslim wedding keeps its mahr and seating', () => couple, async (check) => {
    const rite = lookUp(`SELECT coalesce(ceremony_type, '-') FROM public.events WHERE event_id = '${E.eventId}'`).trim();
    const become = (to: string) => lookUp(`WITH turned AS (UPDATE public.events SET ceremony_type = ${to === '-' ? 'NULL' : `'${to}'`}, ceremony_sub_type = ${to === 'muslim' ? `coalesce(ceremony_sub_type, 'nikah')` : `nullif(ceremony_sub_type, 'nikah')`} WHERE event_id = '${E.eventId}' RETURNING 1) SELECT count(*) FROM turned`);
    become('muslim');
    try {
      await open(couple, `${event}/nikah`);
      const card = couple.locator('section[aria-labelledby="nikah-essentials-heading"]:visible').first();
      const set = async () => Number(/(\d) of 4 set/.exec(await card.innerText())?.[1]);
      await expect(card).toContainText('of 4 set', LONG);
      const before = await set();
      await card.locator('#mahr_description').fill('A gold ring and 10,000 pesos');
      await card.locator('#gender_separation').selectOption('sections');
      await card.getByRole('button', { name: 'Save Nikah details' }).click();
      await expect.poll(set, LONG).toBe(before + 1);
      check(`the mahr counts: ${before} of 4, then ${before + 1} of 4`);
      await again(couple);
      await expect(card.locator('#mahr_description')).toHaveValue('A gold ring and 10,000 pesos', LONG);
      await expect(card.locator('#gender_separation')).toHaveValue('sections');
      check('both are kept after a reload');
    } finally {
      become(rite);
    }
  });

  // ── L20 · PAGES NOBODY HAD OPENED ───────────────────────────────────────
  const UNOPENED = 'L20 · Pages nobody had opened';
  const reading = async (page: Page, path: string, check: (words: string) => void) => {
    await open(page, path);
    const main = page.locator('main:visible, [role="main"]:visible').first();
    await expect(main, path).toBeVisible(LONG);
    await expect.poll(async () => (await main.innerText()).trim().length, LONG).toBeGreaterThan(20);
    expect(new URL(page.url()).pathname, 'it opens, and does not send them elsewhere').toBe(path);
    await expect(main, path).not.toContainText(/couldn.t (read|load)|could not be (read|loaded)|something went wrong/i);
    // The first graph of the supplier's Business page was blank, in its place but see-through: it must be drawn with
    // reduced motion (this walk's own setting) and with motion on, as most people have it.
    const graph = page.locator('[data-snap-track]:visible > [data-snap-slide]').first();
    if (await graph.count()) {
      const drawn = () => graph.evaluate((el) => {
        const card = el.querySelector('.perf-reanim') ?? el;
        const box = el.getBoundingClientRect();
        return `${getComputedStyle(card).opacity} (${card.className}; at ${Math.round(box.left)},${Math.round(box.top)} ${Math.round(box.width)}x${Math.round(box.height)}; ${document.visibilityState})`;
      });
      await expect.poll(drawn, 'the first graph is drawn with reduced motion').toMatch(/^1 /);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      try {
        await open(page, path);
        await expect.poll(drawn, 'the first graph is drawn with motion on').toMatch(/^1 /);
        check(`the first graph is drawn: ${await drawn()}`);
      } finally {
        await page.emulateMedia({ reducedMotion: 'reduce' });
      }
    }
    check(`${path.split('/').pop()}: ${(await main.innerText()).replace(/\s+/g, ' ').slice(0, 260)}`);
  };
  for (const page of ['shop/business', 'spaces', 'creators', 'theft-watch']) {
    await walk.step(UNOPENED, `The supplier opens ${page}`, () => supplier, (check) => reading(supplier, `/vendor-dashboard/${page}`, check));
  }
  for (const page of ['recap', 'crew', 'crew/poster', 'moderation']) {
    await walk.step(UNOPENED, `The couple opens Papic ${page}`, () => couple, (check) => reading(couple, `${event}/studio/papic/${page}`, check));
  }

  // ── M · TWO-STEP SIGN-IN ────────────────────────────────────────────────
  // Last: from here the supplier's sign-in asks for a code. Where clients send money cannot be changed without one.
  const CODE = 'M · Two-step sign-in';
  let key = '';
  const methods = () => Number(lookUp(`SELECT count(*) FROM public.vendor_payment_methods WHERE vendor_profile_id = '${SHOP.id}'`));
  await walk.step(CODE, 'Adding a way to be paid asks for a code first', () => supplier, async (check) => {
    await open(supplier, '/vendor-dashboard/payment-options');
    await button(supplier, 'Add a payment option').click();
    await expect(supplier.locator('[data-pay-second-step="setup"]:visible').first()).toBeVisible(LONG);
    await expect(supplier.locator('#account_number:visible')).toHaveCount(0);
    check('it is said before anything is typed');
    await supplier.locator('[data-pay-second-step] a:visible', { hasText: 'Set it up' }).first().click();
    await expect(supplier.locator('[data-two-step="off"]:visible').first()).toBeVisible(LONG);
    check('"Set it up" opens Sign-in & security');
  }, [SIGN]);
  await walk.step(CODE, 'The supplier turns two-step sign-in on, and is back at the form', () => supplier, async (check) => {
    await awake(supplier);
    key = await turnOnTwoStep(supplier);
    await supplier.waitForURL(/\/vendor-dashboard\/profile/, LONG);
    await expect(supplier.locator('#account_number:visible').first()).toBeVisible(LONG);
    check('the payment form is open, ready to type');
  });
  await walk.step(CODE, 'Now the payment option is saved', () => supplier, async (check) => {
    const before = methods();
    await supplier.locator('#account_name:visible').first().fill('Fixture Walk');
    await supplier.locator('#account_number:visible').first().fill('0000 0000 01');
    await button(supplier, 'Save payment option').click();
    await expect.poll(methods, LONG).toBe(before + 1);
    check('one more way to be paid');
  });
  await walk.step(CODE, 'Signing in again asks for the code, and a wrong one opens nothing', () => supplier, async (check) => {
    await supplier.context().clearCookies();
    await signIn(supplier, E.accounts.supplier.email, '/vendor-dashboard').catch(() => {}); // the code may be asked on /login itself
    await expect(boxes(supplier)).toBeVisible(LONG);
    check('the password alone stops at the code');
    await open(supplier, '/vendor-dashboard/customers');
    await expect(boxes(supplier)).toBeVisible(LONG);
    check('so does going straight to the shop');
    const right = sixDigits(key);
    await boxes(supplier).fill(right === '000000' ? '111111' : '000000');
    await expect(supplier.locator('[data-code-says="wrong"]:visible').first()).toBeVisible(LONG);
    check('a wrong code says so');
    await boxes(supplier).fill(sixDigits(key));
    await supplier.waitForURL(/\/vendor-dashboard/, LONG);
    await expect(supplier.getByText(SHOP.name).first()).toBeAttached(LONG);
    check('the right one opens the shop');
  });
  await walk.step(CODE, 'The supplier turns it off again', () => supplier, async (check) => {
    await open(supplier, '/dashboard/profile?tab=security');
    const row = supplier.locator('[data-two-step="on"]:visible').first();
    await expect(row).toBeVisible(LONG);
    await row.getByRole('button', { name: 'Remove' }).first().click();
    await expect(supplier.locator('[data-two-step="off"]:visible').first()).toBeVisible(LONG);
    check('it reads Off');
  });

  await Promise.all([rest(couple), rest(supplier), rest(coordinator), rest(guest)]);
  finishWalk();
  await Promise.all(contexts.map((c) => c.close()));
  const failed = records.filter((r) => r.ok !== true);
  expect(failed.map((r) => `${r.title}: ${r.error ?? 'failed'}`), 'every step of the whole event must pass').toEqual([]);
});
