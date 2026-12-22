import 'server-only';

/**
 * 👟 THE SHOE MAKER'S SERVER SIDE — NOT an action of its own (owner, 21 Dec 2026: *"make ring maker and other makers
 * live"*; specs SHOE_MAKER_PLAN_2026-12-12 S3). Like the Cake and Gown Makers (`../cake-maker/cake-actions.ts`), every
 * shoe read and write rides the Specialized tools' existing dispatcher, `supplierScan`, as `{ op: 'shoe_tool', input }`.
 * The client calls `shoeAction` from `./shoe-call`.
 *
 *   · `status` — the chat's ＋ tray asks: is this chat's shop's Shoe Maker open, and which side is asking?
 *   · `open`   — the client opens "Design shoes" in their chat: the shop's name and logo, their Mood Board colours, and
 *                 (v2) her gown's colour, fabric and lace for Match my gown.
 *   · `invite` — the shop's "Ask for a shoe design": posts the invite card in its own chat (a verified shop only).
 *   · `options` / `save` — Shop › Your widgets › Shoe Maker: the shop's library (the types, materials and embellishments
 *                 it makes, its making days, house rules and its own prices). Reading: any member; saving: the Shop Manager
 *                 (owner · admin), and only while the maker is open. A locked shop still reads what it saved.
 *   · `send`   — the client sends: checked again against the shop's library on the server, stored once (no price), posted
 *                 as ONE message that names the stored row.
 *   · `design` — one design message, read for its card (either side of the chat), with the feet sent. The shop also
 *                 gets its own fit, the warnings (only three block an order) and the quote: the design as its note and
 *                 its own library prices as its lines (S5).
 *   · `fit`    — the shoemaker saves its own fit for one sent pair (`shoe_fittings`, the shop only).
 *   · `forget` — the client forgets the feet kept on their record.
 *
 * Every refused read is `{ ok: false }` with the words to show — never "off" for a failed read and never an empty maker.
 */
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sendChatMessageCore } from '@/lib/chat-send';
import { plusGateRefusal } from '@/lib/shop-plus-gate';
import { shopPlusGate } from '@/lib/shop-plus-gate.server';
import { readMoodCakeColours } from '@/lib/cake-maker.server';
import { makerFloorLogoOn } from '@/lib/maker-brand';
import { makerShopLogoForOpen } from '@/lib/maker-brand.server';
import { canManageVendor, resolveVendorRoleForProfile } from '@/lib/vendor-role';
import { sanitizeShoeConfig } from '@/lib/shoe-config';
import { SHOE_DESIGN_NOT_SENT, SHOE_INVITE_BODY, formatShoeDesignBlock, shoeDesignOf, shoeDesignRefOf, shoeQuoteNote, type ShoeDesignRow } from '@/lib/shoe-maker';
import { sanitizeShoeShopOptions, shoeOfferOf, shoeOfferProblem, shoeShopTemplate, type ShoeOffer, type ShoeShopOptions } from '@/lib/shoe-shop';
import {
  dropShoeDesign,
  forgetShoeFeet,
  keepShoeFeet,
  readKeptShoeFeet,
  readShoeGownMatch,
  readShoeFitting,
  readShoeMakerOn,
  saveShopShoeMaker,
  saveShoeFitting,
  readShopShoeMaker,
  readShopShoeToolOpen,
  readStoredShoeDesign,
  shoeStoredFeetOf,
  storeShoeDesign,
} from '@/lib/shoe-maker.server';
import type { ShoeGownMatch } from '@/lib/shoe-gown';
import { sanitizeShoeFeet, sanitizeShoeFit, shoeFeetHasAny, shoeFeetMeasured, shoeFitWarnings, shoeQuotePrefill, type ShoeFeet, type ShoeFit, type ShoeQuotePrefill, type ShoeWarning } from '@/lib/shoe-fit';

export type ShoeOpenRead = {
  ok: true;
  op: 'open';
  shopName: string;
  /** The shop's own logo for the maker's corner mark (lib/maker-brand.ts); null = the Setnayan line alone. */
  logoUrl: string | null;
  /** The shop's "Logo on the floor" switch (`makerFloorLogoOn`); left out = on (previews and labs). The corner mark always shows. */
  floorLogo?: boolean;
  /** The event's own Mood Board colours, offered before the house list. */
  mood: { hex: string; name: string }[];
  /** What this shop makes — the lists only, never its prices. */
  offer: ShoeOffer;
  /** The shop's own words, shown before Send. */
  houseRules: string;
  /** The client's own kept feet (their record): offered, used only when they pick them. `unread` is said, never "none". */
  keptFeet: { s: 'ok'; feet: ShoeFeet } | { s: 'none' } | { s: 'unread' };
  /** v2 · Match my gown: her gown's colour, fabric and lace when she has a gown design in this event; null otherwise. */
  gown: ShoeGownMatch | null;
};

export type ShoeDesignRead = {
  ok: true;
  op: 'design';
  viewer: 'vendor' | 'couple';
  designId: string;
  /** The stored design, so the client's Change my design starts from it. */
  config: unknown;
  title: string;
  rows: ShoeDesignRow[];
  /** The shop only: what Make a quote opens with (the design in words). Null for the client. */
  quoteNote: string | null;
  /** The feet sent with the design (both sides read them: they are the client's own). `unread` is said, never empty. */
  feet: { s: 'sent'; feet: ShoeFeet } | { s: 'none' } | { s: 'unread' };
  /** The shop only (S5): its own fit, the warnings, and the quote its Make a quote opens with. Null for the client. */
  forShop: {
    fit: { s: 'ok'; fit: ShoeFit; fitAt: string } | { s: 'none' } | { s: 'unread' };
    warnings: ShoeWarning[];
    /** Null when the shop's library did not read: Make a quote then opens with the note alone. */
    quote: ShoeQuotePrefill | null;
  } | null;
  replaced: boolean;
  sentAt: string;
};

export type ShoeActionInput =
  | { op: 'status'; threadId: string }
  | { op: 'open'; threadId: string }
  | { op: 'invite'; threadId: string }
  | { op: 'options' }
  | { op: 'save'; options: unknown }
  | { op: 'send'; threadId: string; config: unknown; feet?: unknown; keep?: unknown }
  | { op: 'design'; threadId: string; messageId: string }
  | { op: 'fit'; threadId: string; designId: string; fit: unknown }
  | { op: 'forget' };

export type ShoeOptionsRead = { ok: true; op: 'options'; shopName: string; locked: boolean; options: ShoeShopOptions; saved: boolean; canEdit: boolean };

export type ShoeActionResult =
  | ShoeOpenRead
  | ShoeDesignRead
  | ShoeOptionsRead
  | { ok: true; op: 'invite' | 'save' | 'fit' | 'forget' }
  | { ok: true; op: 'send'; /** Asked to keep the feet, and the keep did not save (the design itself went across). */ keepFailed: boolean }
  | { ok: true; op: 'status'; on: boolean; side: 'couple' | 'vendor' }
  | { ok: false; message: string };

const READ_FAILED = 'Couldn’t load this — try again.';
const fail = (message = READ_FAILED) => ({ ok: false as const, message });

export async function runShoeAction(input: ShoeActionInput): Promise<ShoeActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Sign in again to use the Shoe Maker.');
  const op = input?.op;

  // ── The client forgets the feet kept on their record ───────────────────
  if (op === 'forget') {
    return (await forgetShoeFeet(createAdminClient(), user.id)) ? { ok: true, op } : fail('Your feet weren’t forgotten. Try again.');
  }

  // ── The shop's own tile ─────────────────────────────────────────────────
  if (op === 'options' || op === 'save') {
    const profile = await fetchOwnVendorProfile(supabase, user.id);
    if (!profile) return fail('Only a shop can do this.');
    const shop = profile.vendor_profile_id;
    const admin = createAdminClient();
    // 🔒 The library and its prices are the Shop Manager's (owner · admin), like every shop write. A refused role read denies.
    const [allowed, canEdit] = await Promise.all([readShopShoeToolOpen(admin, shop), resolveVendorRoleForProfile(supabase, user.id, shop).then(canManageVendor)]);
    if (allowed.status !== 'ok') return fail('Couldn’t load your Shoe Maker — try again.');
    if (op === 'options') {
      const read = await readShopShoeMaker(supabase, shop);
      if (read.status === 'unread') return fail('Couldn’t load your Shoe Maker — try again.');
      return {
        ok: true,
        op,
        shopName: (profile.business_name ?? '').trim() || 'Your shop',
        locked: !allowed.data,
        options: read.status === 'ok' ? read.data : shoeShopTemplate(),
        saved: read.status === 'ok',
        canEdit,
      };
    }
    if (!canEdit) return fail('Only the shop owner or an admin can change the Shoe Maker.');
    if (!allowed.data) return fail('The Shoe Maker isn’t on for your shop yet. Open it in the Toolkit; your saved library is kept.');
    const checked = sanitizeShoeShopOptions((input as { options: unknown }).options);
    if (!checked.ok) return fail(checked.problem);
    return (await saveShopShoeMaker(admin, { vendorProfileId: shop, options: checked.options, userId: user.id })) ? { ok: true, op } : fail('Your Shoe Maker didn’t save. Try again.');
  }

  const threadId = String((input as { threadId?: string }).threadId ?? '');
  if (!threadId) return fail();

  // ── The shop's "Ask for a shoe design" ─────────────────────────────────
  if (op === 'invite') {
    const profile = await fetchOwnVendorProfile(supabase, user.id);
    if (!profile) return fail('Only a shop can do this.');
    const shop = profile.vendor_profile_id;
    const admin = createAdminClient();
    const [thread, allowed, options] = await Promise.all([
      supabase.from('chat_threads').select('thread_id').eq('thread_id', threadId).eq('vendor_profile_id', shop).maybeSingle(),
      readShopShoeToolOpen(admin, shop),
      readShopShoeMaker(admin, shop),
    ]);
    if (thread.error || allowed.status !== 'ok' || options.status === 'unread') return fail();
    if (!thread.data) return fail('This chat is not your shop’s.');
    if (!allowed.data) return fail('Your Shoe Maker isn’t on. Get it in the Toolkit.');
    if (options.status !== 'ok') return fail('Set up your Shoe Maker first: Shop › Your widgets › Shoe Maker.');
    // 🪪 A ＋ tool needs a verified shop (owner 21 Nov 2026) — asked HERE, at the server: hiding the tile is not a check.
    const plusRefusal = plusGateRefusal(await shopPlusGate(admin, shop));
    if (plusRefusal) return fail(plusRefusal);
    const sent = await sendChatMessageCore(supabase, { threadId, body: SHOE_INVITE_BODY, asSide: 'vendor' });
    return sent.ok ? { ok: true, op } : fail('The invite didn’t send — try again.');
  }

  // ── The ＋ tray's question (either side): is the Shoe Maker on for this chat's shop? ──
  if (op === 'status') {
    const [threadRes, profile] = await Promise.all([
      supabase.from('chat_threads').select('vendor_profile_id').eq('thread_id', threadId).maybeSingle(),
      fetchOwnVendorProfile(supabase, user.id),
    ]);
    if (threadRes.error) {
      logQueryError('shoeAction.status', threadRes.error, { thread_id: threadId }, 'graceful_degrade');
      return fail();
    }
    const shop = (threadRes.data as { vendor_profile_id: string } | null)?.vendor_profile_id;
    if (!shop) return fail();
    const on = await readShoeMakerOn(createAdminClient(), shop);
    if (on.status !== 'ok') return fail();
    return { ok: true, op: 'status', on: on.data, side: profile && profile.vendor_profile_id === shop ? 'vendor' : 'couple' };
  }

  // ── A design's card (either side of the chat) ──────────────────────────
  if (op === 'design') {
    const messageId = String((input as { messageId?: string }).messageId ?? '');
    const [msgRes, threadRes] = await Promise.all([
      supabase.from('chat_messages').select('message_id, body, sender_role, created_at').eq('message_id', messageId).eq('thread_id', threadId).maybeSingle(),
      supabase.from('chat_threads').select('thread_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle(),
    ]);
    const failed = msgRes.error ?? threadRes.error;
    if (failed) {
      logQueryError('shoeAction.design', failed, { thread_id: threadId }, 'graceful_degrade');
      return fail();
    }
    const msg = msgRes.data as { body: string | null; sender_role: string | null; created_at: string } | null;
    // Only the client's own words name a design.
    if (!threadRes.data || !msg || msg.sender_role !== 'couple') return fail();
    const ref = shoeDesignRefOf(msg.body);
    if (!ref) return fail();
    const shop = (threadRes.data as { vendor_profile_id: string }).vendor_profile_id;
    const [stored, profile, newer] = await Promise.all([
      readStoredShoeDesign(supabase, { threadId, designId: ref }),
      fetchOwnVendorProfile(supabase, user.id),
      supabase.from('shoe_designs').select('design_id').eq('thread_id', threadId).gt('created_at', msg.created_at).limit(1),
    ]);
    if (stored.status !== 'ok' || newer.error) return fail();
    const isShop = !!profile && profile.vendor_profile_id === shop;
    const feetRead = shoeStoredFeetOf(stored.data.feet);
    const feet: ShoeDesignRead['feet'] = feetRead.status === 'ok' ? { s: 'sent', feet: feetRead.data } : feetRead.status === 'none' ? { s: 'none' } : { s: 'unread' };
    let forShop: ShoeDesignRead['forShop'] = null;
    if (isShop) {
      // 🔒 The fit and the prices exist only here, for the shop: the fit on the shop's own session (RLS: the shop
      // alone), the library on the service role (the shop's own row; a client never reads it).
      const [fitRead, options] = await Promise.all([readShoeFitting(supabase, ref), readShopShoeMaker(createAdminClient(), shop)]);
      const fit: NonNullable<ShoeDesignRead['forShop']>['fit'] = fitRead.status === 'ok' ? { s: 'ok', ...fitRead.data } : fitRead.status === 'none' ? { s: 'none' } : { s: 'unread' };
      const clientFeet = feet.s === 'sent' ? feet.feet : null;
      forShop = {
        fit,
        warnings: shoeFitWarnings(stored.data.config, clientFeet, fit.s === 'ok' ? fit.fit : null),
        quote: options.status === 'ok' ? shoeQuotePrefill(stored.data.config, options.data, shoeQuoteNote(stored.data.design)) : null,
      };
    }
    return {
      ok: true,
      op: 'design',
      viewer: isShop ? 'vendor' : 'couple',
      designId: ref,
      config: stored.data.config,
      title: stored.data.design.title,
      rows: stored.data.design.rows,
      quoteNote: isShop ? shoeQuoteNote(stored.data.design) : null,
      feet,
      forShop,
      replaced: (newer.data ?? []).length > 0,
      sentAt: msg.created_at,
    };
  }

  // ── The shoemaker's own fit (the shop only) ────────────────────────────
  if (op === 'fit') {
    const { designId, fit } = input as { designId: string; fit: unknown };
    const profile = await fetchOwnVendorProfile(supabase, user.id);
    if (!profile) return fail('Only the shop can save the fit.');
    // The design must be this shop's, read on the shop's own session (RLS: the chat's members and the shop).
    const { data: row, error } = await supabase.from('shoe_designs').select('design_id').eq('design_id', String(designId ?? '')).eq('thread_id', threadId).eq('vendor_profile_id', profile.vendor_profile_id).maybeSingle();
    if (error) return fail();
    if (!row) return fail('This design is not your shop’s.');
    const checked = sanitizeShoeFit(fit);
    if (!checked.ok) return fail(checked.problem);
    return (await saveShoeFitting(createAdminClient(), { designId: String(designId), fit: checked.fit, userId: user.id })) ? { ok: true, op: 'fit' } : fail('The fit didn’t save. Try again.');
  }

  if (op !== 'open' && op !== 'send') return fail();
  // ── The client's side: their own chat with a shoe shop ─────────────────
  const { data: threadRow, error: threadErr } = await supabase.from('chat_threads').select('thread_id, event_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  if (threadErr) {
    logQueryError('shoeAction.thread', threadErr, { thread_id: threadId }, 'graceful_degrade');
    return fail();
  }
  const t = threadRow as { event_id: string | null; vendor_profile_id: string } | null;
  if (!t || !t.event_id) return fail('Open this from your chat with the shop.');
  const admin = createAdminClient();

  if (op === 'send') {
    const [options, allowed] = await Promise.all([readShopShoeMaker(admin, t.vendor_profile_id), readShopShoeToolOpen(admin, t.vendor_profile_id, t.event_id)]);
    if (options.status === 'unread' || allowed.status === 'unread') return fail(SHOE_DESIGN_NOT_SENT);
    if (options.status !== 'ok' || allowed.status !== 'ok' || !allowed.data) return fail('This shop’s Shoe Maker isn’t on.');
    const checked = sanitizeShoeConfig((input as { config: unknown }).config);
    if (!checked.ok) return fail(checked.problem);
    // 🔒 Checked again HERE against the shop's own library: the browser's lists are a convenience, not the check.
    const problem = shoeOfferProblem(checked.config, shoeOfferOf(options.data));
    if (problem) return fail(problem);
    // The feet are optional (the shoemaker measures); sent ones are checked, an empty pair is sent as none.
    const i = input as { feet?: unknown; keep?: unknown };
    let feet: ShoeFeet | null = null;
    if (i.feet != null) {
      const f = sanitizeShoeFeet(i.feet);
      if (!f.ok) return fail(f.problem);
      feet = shoeFeetHasAny(f.feet) ? f.feet : null;
    }
    const design = shoeDesignOf(checked.config);
    const id = await storeShoeDesign(admin, { threadId, vendorProfileId: t.vendor_profile_id, config: checked.config, design, feet, userId: user.id });
    if (!id) return fail(SHOE_DESIGN_NOT_SENT);
    const sent = await sendChatMessageCore(supabase, { threadId, body: formatShoeDesignBlock(design, id) });
    if (!sent.ok) {
      await dropShoeDesign(admin, id);
      return fail(SHOE_DESIGN_NOT_SENT);
    }
    // 👣 Kept on their own record only with their yes (plan §4.3): the tick on Send. Measured feet only — an estimate
    // from the size chart is not their feet.
    const keepFailed = i.keep === true && !!feet && feet.source === 'measured' && shoeFeetMeasured(feet) ? !(await keepShoeFeet(admin, { userId: user.id, feet })) : false;
    return { ok: true, op: 'send', keepFailed };
  }

  const [options, allowed, mood, shopRes, kept, gown] = await Promise.all([
    readShopShoeMaker(admin, t.vendor_profile_id),
    readShopShoeToolOpen(admin, t.vendor_profile_id, t.event_id),
    readMoodCakeColours(supabase, t.event_id),
    admin.from('vendor_profiles').select('business_name, logo_url').eq('vendor_profile_id', t.vendor_profile_id).maybeSingle(),
    readKeptShoeFeet(supabase, user.id),
    // 🧵 Match my gown: on HER session, the Bag Maker's rule. A refused read leaves the button out (logged), never blocks.
    readShoeGownMatch(supabase, t.event_id),
  ]);
  if (options.status === 'unread' || allowed.status === 'unread' || mood.status === 'unread' || shopRes.error) {
    if (shopRes.error) logQueryError('shoeAction.open', shopRes.error, { thread_id: threadId }, 'graceful_degrade');
    return fail('Couldn’t open the Shoe Maker — try again.');
  }
  if (options.status !== 'ok' || allowed.status !== 'ok' || !allowed.data) return fail('This shop’s Shoe Maker isn’t on.');
  const shop = shopRes.data as { business_name: string | null; logo_url: string | null } | null;
  // The one maker rule (`makerShopLogoForOpen`): a pasted https URL, or an uploaded logo signed, never handed to the
  // browser raw. A failed sign leaves the line alone.
  const logoUrl = await makerShopLogoForOpen(shop?.logo_url);
  return {
    ok: true,
    op: 'open',
    shopName: (shop?.business_name ?? '').trim() || 'the shop',
    logoUrl,
    floorLogo: makerFloorLogoOn(options.data),
    mood: mood.status === 'ok' ? mood.data.map((c) => ({ hex: c.hex, name: c.name })) : [],
    // 🔒 The lists only: never the shop's prices.
    offer: shoeOfferOf(options.data),
    houseRules: options.data.houseRules,
    keptFeet: kept.status === 'ok' ? { s: 'ok', feet: kept.data } : kept.status === 'none' ? { s: 'none' } : { s: 'unread' },
    gown: gown.status === 'ok' ? gown.data : null,
  };
}
