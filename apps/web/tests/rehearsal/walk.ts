/**
 * RELEASE REHEARSAL — what every walk is made of: a phone that can only reach this machine, a step that is counted,
 * checked, photographed and filed, and the two reports the summary reads. `journey.spec.ts` and `whole-event.spec.ts`
 * run in processes of their own, so the state kept here is one walk's.
 *
 * ⛔ Every address passes `assertLocalUrl`; the browser refuses the rest.
 */
import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { assertLocalUrl, isLocalUrl, isStandInStore } from './local-only';

const OUT = process.env.REHEARSAL_OUT ?? path.resolve(__dirname, '../../rehearsal-out');
export const SCREENS = path.join(OUT, 'screens');
export const BASE = assertLocalUrl(process.env.REHEARSAL_BASE_URL ?? 'http://localhost:3000', 'the app under rehearsal').origin;
const COUNTER = process.env.REHEARSAL_COUNTER_URL
  ? assertLocalUrl(process.env.REHEARSAL_COUNTER_URL, 'the request counter').origin
  : '';

/** What the phone asked the APP for during a step — the reason behind its database count. */
type AppAsks = {
  /**
   * Screens the phone asked the app's server to draw: the one the person
   * opened, plus every screen the app loaded in the background on its own
   * (link preloads and the app's own preloader). Each one reads the database.
   */
  screens: number;
  /** Of those, the ones sent as a link preload. */
  preloads: number;
  /** Presses that reached the server (server actions). */
  presses: number;
};

type StepRecord = {
  chapter: string;
  title: string;
  /** The name this step has in the request counter's report. */
  counted?: string;
  ok: boolean | null;
  checks: string[];
  app: AppAsks;
  screenshot?: string;
  error?: string;
};

export const records: StepRecord[] = [];
/** The step now running — the browser's requests to the app are filed under it. */
let running: StepRecord | null = null;
const blocked = new Map<string, number>();
let finished = false;
/** The report this walk writes, and what its screenshots start with. */
let file = 'steps.json';
let prefix = '';

export function nameWalk(as: { file: string; prefix: string }): void {
  file = as.file;
  prefix = as.prefix;
}

/** The walk reached its end: its report says so, and every step must have passed. */
export function finishWalk(): void {
  finished = true;
  writeReports();
}

function writeReports(): void {
  fs.mkdirSync(SCREENS, { recursive: true });
  fs.writeFileSync(path.join(OUT, file), JSON.stringify({ finished, steps: records }, null, 2));
  const hosts = [...blocked].map(([host, count]) => ({ host, count })).sort((a, b) => b.count - a.count);
  fs.writeFileSync(
    path.join(OUT, `${prefix}blocked-requests.json`),
    JSON.stringify({ total: hosts.reduce((n, h) => n + h.count, 0), hosts }, null, 2),
  );
}

const slugOf = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

/** A phone-sized context that can only talk to this machine. */
export async function phone(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext({
    // The service worker would answer from its own cache; a rehearsal must see
    // what the server sends. Reduced motion skips intro animations a person
    // would simply wait through.
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    ignoreHTTPSErrors: true, // the stand-in store's own certificate (file-store.mts)
  });
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = request.url();
    if (isLocalUrl(url) || isStandInStore(url)) {
      if (running && url.startsWith(BASE)) {
        const h = request.headers();
        if (h['next-action']) running.app.presses += 1;
        else if (request.resourceType() === 'document' || h['rsc']) {
          running.app.screens += 1;
          if (h['next-router-prefetch']) running.app.preloads += 1;
        }
      }
      return route.continue();
    }
    let host = 'unparseable';
    try {
      host = new URL(url).hostname;
    } catch {
      /* keep the placeholder */
    }
    blocked.set(host, (blocked.get(host) ?? 0) + 1);
    return route.abort('blockedbyclient');
  });
  // "Copy invitation link" hands the link to the clipboard. Keep the real
  // behaviour (the button still says "Copied") and remember what was copied.
  await context.addInitScript(() => {
    const w = window as unknown as { __rehearsalCopied?: string[] };
    w.__rehearsalCopied = [];
    const clip = navigator.clipboard;
    if (clip && typeof clip.writeText === 'function') {
      const original = clip.writeText.bind(clip);
      clip.writeText = async (text: string) => {
        w.__rehearsalCopied?.push(text);
        try {
          await original(text);
        } catch {
          /* a headless browser may refuse the real clipboard; the copy is kept above */
        }
      };
    }
  });
  return context;
}

/** Park a page on nothing, so what it would keep asking is not billed to another visitor's step. */
export async function rest(page: Page): Promise<void> {
  await page.goto('about:blank').catch(() => {});
}

/** Read the request counter. `stepDb` is what the running step has cost so far. */
export async function counted(): Promise<{ total: number; stepDb: number }> {
  if (!COUNTER) return { total: -1, stepDb: -1 };
  try {
    const j = (await (await fetch(`${COUNTER}/__rehearsal/total`)).json()) as { total?: number; stepDb?: number };
    return { total: Number(j.total ?? -1), stepDb: Number(j.stepDb ?? -1) };
  } catch {
    return { total: -1, stepDb: -1 };
  }
}

/**
 * Wait until the database has heard nothing for a moment. The browser going
 * quiet is not enough: the server may still be drawing the screens it was asked
 * to preload, and those requests belong to THIS step, not the next one.
 */
async function settle(maxMs = 30_000): Promise<void> {
  if (!COUNTER) return;
  const until = Date.now() + maxMs;
  let last = -2;
  let same = 0;
  while (Date.now() < until) {
    const { total } = await counted();
    if (total === last) {
      same += 1;
      if (same >= 3) return;
    } else {
      same = 0;
      last = total;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** A figure on the Home counts up for a moment — read it once it stops moving. */
export async function settledNumber(tile: Locator): Promise<number> {
  let last = Number.NaN;
  for (let i = 0; i < 40; i++) {
    const m = /\d[\d,]*/.exec(await tile.innerText());
    const now = m ? Number(m[0].replace(/,/g, '')) : Number.NaN;
    if (!Number.isNaN(now) && now === last) return now;
    last = now;
    await tile.page().waitForTimeout(500);
  }
  throw new Error('the figure never settled on a number');
}

export class Walk {
  private n = 0;
  private broken = new Set<string>();

  /** True when an earlier step of a chapter this one needs has failed. */
  private blockedBy(needs: readonly string[]): string | undefined {
    return needs.find((c) => this.broken.has(c));
  }

  async step(
    chapter: string,
    title: string,
    page: () => Page,
    run: (check: (what: string) => void) => Promise<void>,
    needs: readonly string[] = [],
  ): Promise<void> {
    this.n += 1;
    const num = String(this.n).padStart(2, '0');
    const record: StepRecord = { chapter, title, ok: null, checks: [], app: { screens: 0, preloads: 0, presses: 0 } };
    records.push(record);

    const waitingOn = this.blockedBy([chapter, ...needs]);
    if (waitingOn) {
      record.error = `not reached — an earlier step of "${waitingOn}" failed`;
      // What follows in this chapter leans on this step: it is not reached either, rather than failing for no news.
      this.broken.add(chapter);
      writeReports();
      return;
    }

    record.counted = `${num} ${title}`;
    if (COUNTER) {
      await fetch(`${COUNTER}/__rehearsal/step?name=${encodeURIComponent(record.counted)}`).catch(() => {});
    }
    running = record;

    try {
      await run((what) => record.checks.push(what));
      // Let the screen settle the way an eye would before the picture is taken
      // — and so the background loads it set off are counted under THIS step.
      await page().waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {});
      await settle();
      await page().evaluate(() => window.scrollTo(0, 0)).catch(() => {});
      record.screenshot = `${prefix}${num}-${slugOf(title)}.png`;
      await page().screenshot({ path: path.join(SCREENS, record.screenshot) });
      record.ok = true;
    } catch (e) {
      record.ok = false;
      const message = (e instanceof Error ? e.message : String(e))
        // eslint-disable-next-line no-control-regex -- Playwright colours its messages; the summary is plain text
        .replace(/\u001b\[[0-9;]*m/g, '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        // What was asked, and how it ended: the reason a press never landed is in the log's LAST lines.
        .filter((_, i, all) => i < 5 || i >= all.length - 8)
        .map((l) => l.slice(0, 260))
        .join(' ')
        .slice(0, 2_400);
      record.error = message;
      this.broken.add(chapter);
      record.screenshot = `${prefix}${num}-${slugOf(title)}-FAILED.png`;
      try {
        const p = page();
        await p.screenshot({ path: path.join(SCREENS, record.screenshot), fullPage: true });
        fs.writeFileSync(path.join(OUT, `failure-${prefix}${num}-${slugOf(title)}.html`), await p.content());
        fs.writeFileSync(path.join(OUT, `failure-${prefix}${num}-${slugOf(title)}.url.txt`), p.url());
        const presses = await p.evaluate(() => (window as unknown as { __presses?: string[] }).__presses ?? []).catch(() => []);
        fs.writeFileSync(path.join(OUT, `failure-${prefix}${num}-${slugOf(title)}.presses.txt`), presses.join('\n'));
      } catch {
        record.screenshot = undefined;
      }
      // Loud, named, and on the run page — not only in an artifact.
      await settle(10_000);
      console.log(
        `::error title=Rehearsal failed at step ${num}: ${title}::${message.replace(/\r?\n/g, ' ')} — screenshot: rehearsal-screens/${record.screenshot ?? '(none)'}`,
      );
    }
    writeReports();
  }
}

/**
 * Writes down, in the page itself, what became of each press: did React own the button yet, was a form sent, was the
 * button taken off the page. A press the app loses leaves nothing else behind (three walks, 30 Dec 2026). Read on a
 * failure only (`failure-….presses.txt`); it changes nothing.
 */
export async function recordPresses(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const lines: string[] = [];
    (window as unknown as { __presses: string[] }).__presses = lines;
    const say = (words: string) => {
      lines.push(`${Math.round(performance.now())}ms ${words}`);
      if (lines.length > 120) lines.shift();
    };
    const owned = (el: Element) => Object.keys(el).some((k) => k.startsWith('__reactProps$'));
    const nameOf = (el: Element) => (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40);
    for (const kind of ['pointerdown', 'click'] as const) {
      window.addEventListener(
        kind,
        (e) => {
          const t = e.target as Element;
          const b = t.closest?.('button, a, [role="button"], [role="switch"]') ?? t;
          say(`${kind} on <${b.tagName.toLowerCase()}> "${nameOf(b)}" owned=${owned(b)} disabled=${b.hasAttribute('disabled')}`);
          if (kind === 'click') {
            for (const ms of [100, 1_000, 5_000]) setTimeout(() => say(`  +${ms}ms: "${nameOf(b)}" on the page=${b.isConnected}`), ms);
          }
        },
        true,
      );
    }
    window.addEventListener(
      'submit',
      (e) => {
        const f = e.target as HTMLFormElement;
        say(`submit, form owned=${owned(f)}`);
        setTimeout(() => say(`  after submit: prevented=${e.defaultPrevented}, form on the page=${f.isConnected}`), 0);
      },
      true,
    );
    window.addEventListener('error', (e) => say(`error: ${e.message}`));
    window.addEventListener('unhandledrejection', (e) => say(`rejected: ${String((e as PromiseRejectionEvent).reason).slice(0, 200)}`));
    const ask = window.fetch;
    window.fetch = async (...args) => {
      const method = args[1]?.method ?? (args[0] instanceof Request ? args[0].method : 'GET');
      const where = args[0] instanceof Request ? args[0].url : String(args[0]);
      if (method === 'GET' || /telemetry|csp-report|rpc\//.test(where)) return ask(...args);
      say(`${method} ${where.slice(0, 120)}`);
      try {
        const r = await ask(...args);
        say(`  answered ${r.status}`);
        return r;
      } catch (err) {
        say(`  never answered: ${String(err).slice(0, 120)}`);
        throw err;
      }
    };
  });
}
