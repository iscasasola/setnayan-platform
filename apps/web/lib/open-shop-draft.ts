/**
 * open-shop-draft.ts — what a stranger typed into the shop wizard survives leaving
 * the page for Google or Apple.
 *
 * ── WHY ───────────────────────────────────────────────────────────────────────
 * Step 3 of `/open-shop` now creates the account (owner 2026-09-22). "Continue with
 * Google" on that step genuinely LEAVES: it is Google's page, and the OAuth callback
 * brings the person back to `/open-shop` as a brand-new vendor (`lib/oauth-signup.ts`
 * · `buildOAuthCallbackUrl`). Nothing is written to the database before the final
 * submit, so without this the shop name, address, service and events typed on steps
 * 1–2 would be gone when they land — the exact loss `four-steps.test.ts` guards
 * against on the server side, reproduced by the client.
 *
 * ── WHAT IT IS, AND IS NOT ────────────────────────────────────────────────────
 * A short-lived, same-tab note in `sessionStorage`: the 2026-07-21 onboarding verdict
 * proposed a signed 7-day cookie for a logged-out draft; this is the smaller thing
 * that the OAuth round trip actually needs — one tab, one hour. It NEVER carries the
 * password (the account is created by the provider on this path, and a password in
 * web storage is a leak waiting for an XSS), and everything read back is re-validated
 * by the server action as if typed fresh. Pure: no `window`, so it can be executed
 * by a test; the wizard supplies the storage.
 *
 * The chosen web address is NOT carried across the OAuth round trip: `AddressPreview` owns
 * that choice and re-derives it from the shop name, so a restored name yields the same
 * default and the vendor re-picks a custom one on the step they land back on.
 *
 * ── PARKED AT SUBMIT TOO (owner "yes to all" 2026-10-22, journey_fixes_later Supplier 4c) ──
 * The step-1 availability check makes a taken address rare, not impossible: two people can
 * pick one word in the same minute, the unique index refuses at Submit, and `becomeVendor`
 * redirects to `/open-shop?…&error=`. The page reloads with only the step and the banner —
 * and name, logo, service, events and contact were React state, gone. So the wizard parks
 * this same draft as the form submits (`atSubmit`), WITH the address it sent (`slug`, the
 * one that was refused), and restores it only on that error reload: the person changes one
 * word instead of typing four steps again. A submit that succeeded leaves the dashboard, and
 * the parked note is dropped unread the next time the wizard opens without an error.
 */
import { wholePesosText } from '@/lib/read-pesos';

export const OPEN_SHOP_DRAFT_KEY = 'setnayan.open-shop.draft.v1';
/** One hour: long enough for a slow OAuth consent, short enough to be a DRAFT. */
export const OPEN_SHOP_DRAFT_TTL_MS = 60 * 60 * 1000;

export type OpenShopDraft = {
  v: 1;
  /** Epoch ms when it was written. */
  at: number;
  step: 1 | 2 | 3 | 4 | 5;
  shopName: string;
  logoUrl: string;
  service: string;
  serviceLabel: string | null;
  events: string[];
  position: string;
  phone: string;
  email: string;
  /** Parked as the form submitted — restored only when the server sends it back with `?error=`. */
  atSubmit?: boolean;
  /** The web address that was submitted (parked at submit only) — the one the refusal is about. */
  slug?: string;
  /** "Your name" (step 4) and the typed address (step 3) — added 2026-11-06 so "Tap Reload to keep going" after a
   *  deploy, and Google / Apple, bring back the two boxes the old draft dropped. Optional: an older draft has none. */
  name?: string;
  address?: string;
  /** 🏙 The city (two-step door, owner 2026-12-01 — the pin comes after opening). Optional: an older draft has none. */
  city?: string;
  /** 🗓 "In business since" as typed (owner 1 Dec 2026, "Ask it in signup") — four digits only. Optional. */
  since?: string;
  /** 📏 A venue's room as typed (controller 1 Dec 2026) — width · length · seats from · up to, digits only. Optional. */
  room?: { w: string; l: string; min: string; max: string };
  /** 🧺 The services added under the main (owner 2026-11-06, prototype v7/v8) — `events: null` = "Same events as the
   *  main". Optional: an older draft has none. Keys only; the server re-resolves every one on submit. */
  added?: { key: string; label: string; events: string[] | null }[];
  /** ④ The services unticked under each event (prototype v16) — `{ event: [service keys] }`. Optional. */
  evOff?: Record<string, string[]>;
  /** ③ The specialties picked — `{ service: { field: [values] } }`. Optional; the server re-validates every one. */
  specialties?: Record<string, Record<string, string[]>>;
  /** ② The plan explainer's box was ticked. Optional. */
  planAgreed?: boolean;
  /** ④ The first service card (supplier onboarding, 19 Nov) — its name, its typed price, the way picked. Optional. */
  card?: { title: string; price: string; choice: '' | 'approve' | 'edit' | 'skip' };
};

export type OpenShopDraftInput = Omit<OpenShopDraft, 'v' | 'at'>;

const MAX = { name: 128, address: 200, city: 64, shopName: 128, logoUrl: 512, service: 64, serviceLabel: 128, position: 64, phone: 32, email: 254, event: 64, slug: 32 } as const;

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '');

/** A `{ key: [strings] }` map, shape-checked both ways (the per-event offs, one service's specialties). */
function listMap(v: unknown, maxKeys = 64): Record<string, string[]> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, string[]> = {};
  for (const [k, vals] of Object.entries(v as Record<string, unknown>).slice(0, maxKeys)) {
    if (!Array.isArray(vals)) continue;
    const list = vals.filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 128)).slice(0, 64);
    if (list.length) out[k.slice(0, 64)] = list;
  }
  return out;
}

/** The specialties, shape-checked both ways. */
function specialtyMap(v: unknown): Record<string, Record<string, string[]>> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
  const out: Record<string, Record<string, string[]>> = {};
  for (const [svc, fields] of Object.entries(v as Record<string, unknown>).slice(0, 64)) {
    const m = listMap(fields, 32);
    if (Object.keys(m).length) out[svc.slice(0, 64)] = m;
  }
  return out;
}

/** The added services, shape-checked both ways (write and read). */
function addedList(v: unknown): NonNullable<OpenShopDraft['added']> {
  if (!Array.isArray(v)) return [];
  const out: NonNullable<OpenShopDraft['added']> = [];
  for (const x of v) {
    if (!x || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    const key = str(r.key, MAX.service);
    if (!key) continue;
    out.push({
      key,
      label: str(r.label, MAX.serviceLabel) || key,
      events: Array.isArray(r.events)
        ? r.events.filter((e): e is string => typeof e === 'string').map((e) => e.slice(0, MAX.event)).slice(0, 32)
        : null,
    });
  }
  return out;
}

export function serializeOpenShopDraft(d: OpenShopDraftInput, now: number = Date.now()): string {
  const draft: OpenShopDraft = {
    v: 1,
    at: now,
    step: d.step,
    shopName: str(d.shopName, MAX.shopName),
    logoUrl: str(d.logoUrl, MAX.logoUrl),
    service: str(d.service, MAX.service),
    serviceLabel: d.serviceLabel ? str(d.serviceLabel, MAX.serviceLabel) : null,
    events: d.events.filter((e): e is string => typeof e === 'string').map((e) => e.slice(0, MAX.event)),
    position: str(d.position, MAX.position),
    phone: str(d.phone, MAX.phone),
    email: str(d.email, MAX.email),
    ...(d.atSubmit ? { atSubmit: true } : {}),
    ...(d.slug ? { slug: str(d.slug, MAX.slug) } : {}),
    ...(d.name ? { name: str(d.name, MAX.name) } : {}),
    ...(d.address ? { address: str(d.address, MAX.address) } : {}),
    ...(d.city ? { city: str(d.city, MAX.city) } : {}),
    ...(sinceOf(d.since) ? { since: sinceOf(d.since) } : {}),
    ...(roomOf(d.room) ? { room: roomOf(d.room)! } : {}),
    ...(d.added && d.added.length ? { added: addedList(d.added) } : {}),
    ...(d.evOff && Object.keys(d.evOff).length ? { evOff: listMap(d.evOff) } : {}),
    ...(d.specialties && Object.keys(d.specialties).length ? { specialties: specialtyMap(d.specialties) } : {}),
    ...(d.planAgreed ? { planAgreed: true } : {}),
    ...(d.card && (d.card.title || d.card.price || d.card.choice) ? { card: cardOf(d.card) } : {}),
  };
  return JSON.stringify(draft);
}

/**
 * Null for anything that is not a fresh draft of this version: junk, another
 * version, expired, a clock that says it was written in the future, or a payload
 * that smuggles a password (dropped on the floor — never read, never restored).
 */
export function parseOpenShopDraft(raw: string | null | undefined, now: number = Date.now()): OpenShopDraft | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 65536) return null; // room for the added services' own events
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object') return null;
  const d = o as Record<string, unknown>;
  if (d.v !== 1) return null;
  if (typeof d.at !== 'number' || !Number.isFinite(d.at)) return null;
  if (d.at > now || now - d.at > OPEN_SHOP_DRAFT_TTL_MS) return null;
  const step = d.step === 1 || d.step === 2 || d.step === 3 || d.step === 4 || d.step === 5 ? d.step : 1;
  return {
    v: 1,
    at: d.at,
    step,
    shopName: str(d.shopName, MAX.shopName),
    logoUrl: str(d.logoUrl, MAX.logoUrl),
    service: str(d.service, MAX.service),
    serviceLabel: typeof d.serviceLabel === 'string' && d.serviceLabel ? d.serviceLabel.slice(0, MAX.serviceLabel) : null,
    events: Array.isArray(d.events)
      ? d.events.filter((e): e is string => typeof e === 'string').map((e) => e.slice(0, MAX.event)).slice(0, 32)
      : [],
    position: str(d.position, MAX.position),
    phone: str(d.phone, MAX.phone),
    email: str(d.email, MAX.email),
    ...(d.atSubmit === true ? { atSubmit: true } : {}),
    ...(typeof d.slug === 'string' && d.slug ? { slug: d.slug.slice(0, MAX.slug) } : {}),
    ...(typeof d.name === 'string' && d.name ? { name: d.name.slice(0, MAX.name) } : {}),
    ...(typeof d.address === 'string' && d.address ? { address: d.address.slice(0, MAX.address) } : {}),
    ...(typeof d.city === 'string' && d.city ? { city: d.city.slice(0, MAX.city) } : {}),
    ...(sinceOf(d.since) ? { since: sinceOf(d.since) } : {}),
    ...(roomOf(d.room) ? { room: roomOf(d.room)! } : {}),
    ...(Array.isArray(d.added) && d.added.length ? { added: addedList(d.added) } : {}),
    ...(d.evOff && typeof d.evOff === 'object' ? { evOff: listMap(d.evOff) } : {}),
    ...(d.specialties && typeof d.specialties === 'object' ? { specialties: specialtyMap(d.specialties) } : {}),
    ...(d.planAgreed === true ? { planAgreed: true } : {}),
    ...(d.card && typeof d.card === 'object' ? { card: cardOf(d.card) } : {}),
  };
}

/** The typed year, shape-checked both ways — four digits or nothing (the server's `parseInBusinessSince` judges it). */
function sinceOf(v: unknown): string {
  return typeof v === 'string' && /^\d{4}$/.test(v.trim()) ? v.trim() : '';
}

/** The typed room, shape-checked both ways — numbers only; null when every box is empty. */
function roomOf(v: unknown): NonNullable<OpenShopDraft['room']> | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  const num = (x: unknown) => (typeof x === 'string' && /^\d{1,6}(\.\d{1,2})?$/.test(x.trim()) ? x.trim() : '');
  const room = { w: num(r.w), l: num(r.l), min: num(r.min), max: num(r.max) };
  return room.w || room.l || room.min || room.max ? room : null;
}

/** The first card, shape-checked both ways — a name, digits for the price, one of the three ways. */
function cardOf(v: unknown): NonNullable<OpenShopDraft['card']> {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const choice = r.choice === 'approve' || r.choice === 'edit' || r.choice === 'skip' ? r.choice : '';
  return { title: str(r.title, 80), price: wholePesosText(str(r.price, 16)), choice };
}

/**
 * Should the wizard restore this draft on THIS load? An OAuth round-trip draft — always. A draft parked at
 * submit — only when the server sent the form back with an error (`?error=`); after a submit that succeeded
 * there is nothing to restore.
 */
export function restoresOnThisLoad(d: Pick<OpenShopDraft, 'atSubmit'>, cameBackWithError: boolean): boolean {
  return d.atSubmit ? cameBackWithError : true;
}
