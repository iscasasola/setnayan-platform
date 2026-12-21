import 'server-only';

/**
 * 💍 THE RING MAKER'S SERVER SIDE — NOT an action of its own. The action budget is full, so, like the Cake and Attire
 * Makers, every ring read and write rides the Specialized tools' existing dispatcher, `supplierScan`
 * (`app/_actions/supplier-scan-actions.ts`), as `{ op: 'ring_tool', input }`. The client calls `ringAction` (`./ring-call`).
 *
 *   · `design`  — one "Ring design" message, read for its card (both sides of the chat): the message names its stored
 *                 row ("Design ref:"), and the row (`ring_designs`, RLS: thread members) is the design. The jeweller's
 *                 side also gets the quote, priced from THEIR library now; the couple's side never gets a cost.
 *   · `open`    — the couple opens "Design a ring" in their chat: the jeweller's offer (server-side, scoped to the shop of
 *                 THEIR chat), its size scale, the event's monogram. No prices leave the server.
 *   · `send`    — the couple sends the design: re-checked against the library, stored once, posted as ONE message.
 *   · `invite`  — the jeweller's "Ask for a ring design": posts the invite card in their own chat.
 *   · `status`  — the chat's ＋ tray asks whether to draw the Ring tile, and for which side.
 *   · `options` / `save` — Shop › Specialized tools › Ring Maker: read and save the library (the shop's managers).
 *
 * Every refused read is `{ ok: false }` with the words to show — never an empty design or an empty library.
 */
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { canManageVendor, resolveVendorRoleForProfile } from '@/lib/vendor-role';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sendChatMessageCore } from '@/lib/chat-send';
import { plusGateRefusal } from '@/lib/shop-plus-gate';
import { shopPlusGate } from '@/lib/shop-plus-gate.server';
import { resolveMonogram } from '@/lib/monogram';
import { HERO_MONOGRAM_COLUMNS } from '@/lib/hero-monogram-columns';
import { RING_CONFIG_REFUSAL_WORDS, type RingConfig, type RingOffer } from '@/lib/ring-config';
import {
  RING_DESIGN_NOT_SENT,
  RING_INVITE_BODY,
  formatRingDesignBlock,
  ringDesignRefOf,
  ringOfferOf,
  ringQuoteOf,
  ringShopTemplate,
  sanitizeRingShopOptions,
  type RingDesign,
  type RingQuote,
  type RingShopOptions,
  type RingSizeScale,
  type ShopRingCard,
} from '@/lib/ring-maker';
import {
  buildRingDesign,
  dropRingDesign,
  readRingMakerOn,
  readShopRingCards,
  readShopRingMaker,
  readShopRingToolOpen,
  readStoredRingDesign,
  saveShopRingMaker,
  storeRingDesign,
} from '@/lib/ring-maker.server';

export type RingDesignRead = {
  ok: true;
  op: 'design';
  viewer: 'vendor' | 'couple';
  design: RingDesign;
  config: RingConfig;
  /** The jeweller's side only: the quote from their library now (null for the couple, or when the library is unread). */
  quote: RingQuote | null;
  /** The jeweller's side only: their jewellery cards, for Make a quote. */
  cards: ShopRingCard[];
  /** A newer design from the couple in this chat — this card says it was replaced. */
  replaced: boolean;
  sentAt: string;
};

export type RingOpenRead = { ok: true; op: 'open'; shopName: string; offer: RingOffer; sizeScale: RingSizeScale | null; monogramText: string | null; logoUrl: string | null; floorLogo: boolean };

export type RingActionInput =
  | { op: 'design'; threadId: string; messageId: string }
  | { op: 'open'; threadId: string }
  | { op: 'send'; threadId: string; config: unknown }
  | { op: 'invite'; threadId: string }
  | { op: 'status'; threadId: string }
  | { op: 'options' }
  | { op: 'save'; options: unknown };

export type RingActionResult =
  | RingDesignRead
  | RingOpenRead
  | { ok: true; op: 'send' | 'invite' | 'save' }
  | { ok: true; op: 'status'; on: boolean; side: 'couple' | 'vendor' }
  | { ok: true; op: 'options'; options: RingShopOptions; saved: boolean; locked: boolean }
  | { ok: false; message: string };

const READ_FAILED = 'Couldn’t load this. Try again.';
const fail = (message = READ_FAILED) => ({ ok: false as const, message });

export async function runRingAction(input: RingActionInput): Promise<RingActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Sign in again to use the Ring Maker.');
  const op = input?.op;

  // ── The shop's own tool page, and its invite ──────────────────────────────
  if (op === 'options' || op === 'save' || op === 'invite') {
    const profile = await fetchOwnVendorProfile(supabase, user.id);
    if (!profile) return fail('Only a shop can do this.');
    const shop = profile.vendor_profile_id;
    // 🔒 The library is the Shop Manager's (owner · admin), like every shop write. A refused role read denies.
    if ((op === 'options' || op === 'save') && !canManageVendor(await resolveVendorRoleForProfile(supabase, user.id, shop))) {
      return fail('Only the shop owner or an admin can change the Ring Maker.');
    }
    const admin = createAdminClient();
    const allowed = await readShopRingToolOpen(admin, shop);
    if (allowed.status !== 'ok') return fail();
    if (op === 'options') {
      const read = await readShopRingMaker(supabase, shop);
      if (read.status === 'unread') return fail('Couldn’t load your Ring Maker. Try again.');
      return { ok: true, op, options: read.status === 'ok' ? read.data : ringShopTemplate(), saved: read.status === 'ok', locked: !allowed.data };
    }
    if (!allowed.data) return fail('The Ring Maker is a paid tool. Get it in the Toolkit to change it. Your saved library is kept.');
    if (op === 'save') {
      const checked = sanitizeRingShopOptions((input as { options: unknown }).options);
      if (!checked.ok) return fail(checked.problem);
      return (await saveShopRingMaker(admin, { vendorProfileId: shop, options: checked.options, userId: user.id })) ? { ok: true, op } : fail('Your Ring Maker didn’t save. Try again.');
    }
    const threadId = String((input as { threadId?: string }).threadId ?? '');
    const [thread, options] = await Promise.all([
      supabase.from('chat_threads').select('thread_id').eq('thread_id', threadId).eq('vendor_profile_id', shop).maybeSingle(),
      // The service client: the chat (read under RLS above) proves this person works this client, and an Account
      // Manager cannot read the library under RLS — they must still be able to invite.
      readShopRingMaker(admin, shop),
    ]);
    if (thread.error || options.status === 'unread') return fail();
    if (!thread.data) return fail('This chat is not your shop’s.');
    if (options.status !== 'ok') return fail('Set up your Ring Maker first: Shop › Your widgets › Ring Maker.');
    // 🪪 A ＋ tool needs a verified shop — asked HERE, at the server, before the invite is written.
    const plusRefusal = plusGateRefusal(await shopPlusGate(admin, shop));
    if (plusRefusal) return fail(plusRefusal);
    const sent = await sendChatMessageCore(supabase, { threadId, body: RING_INVITE_BODY, asSide: 'vendor' });
    return sent.ok ? { ok: true, op } : fail('The invite didn’t send. Try again.');
  }

  const threadId = String((input as { threadId?: string }).threadId ?? '');
  if (!threadId) return fail();

  if (op === 'status') {
    const [threadRes, profile] = await Promise.all([supabase.from('chat_threads').select('vendor_profile_id').eq('thread_id', threadId).maybeSingle(), fetchOwnVendorProfile(supabase, user.id)]);
    if (threadRes.error) {
      logQueryError('ringAction.status', threadRes.error, { thread_id: threadId }, 'graceful_degrade');
      return fail();
    }
    const shop = (threadRes.data as { vendor_profile_id: string } | null)?.vendor_profile_id;
    if (!shop) return fail();
    const on = await readRingMakerOn(createAdminClient(), shop);
    if (on.status !== 'ok') return fail();
    return { ok: true, op: 'status', on: on.data, side: profile && profile.vendor_profile_id === shop ? 'vendor' : 'couple' };
  }

  // ── A design's card (either side of the chat) ────────────────────────────
  if (op === 'design') {
    const messageId = String((input as { messageId?: string }).messageId ?? '');
    const [msgRes, threadRes] = await Promise.all([
      supabase.from('chat_messages').select('message_id, body, sender_role, created_at').eq('message_id', messageId).eq('thread_id', threadId).maybeSingle(),
      supabase.from('chat_threads').select('thread_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle(),
    ]);
    const failed = msgRes.error ?? threadRes.error;
    if (failed) {
      logQueryError('ringAction.design', failed, { thread_id: threadId }, 'graceful_degrade');
      return fail();
    }
    const msg = msgRes.data as { body: string | null; sender_role: string | null; created_at: string } | null;
    // Only the couple's own words name a design.
    if (!threadRes.data || !msg || msg.sender_role !== 'couple') return fail();
    const ref = ringDesignRefOf(msg.body);
    if (!ref) return fail();
    const thread = threadRes.data as { vendor_profile_id: string };
    const [stored, profile, newer] = await Promise.all([
      readStoredRingDesign(supabase, { threadId, designId: ref }),
      fetchOwnVendorProfile(supabase, user.id),
      supabase.from('ring_designs').select('design_id').eq('thread_id', threadId).gt('created_at', msg.created_at).limit(1),
    ]);
    if (stored.status !== 'ok' || newer.error) return fail();
    const viewer = profile && profile.vendor_profile_id === thread.vendor_profile_id ? 'vendor' : 'couple';
    let quote: RingQuote | null = null;
    let cards: ShopRingCard[] = [];
    if (viewer === 'vendor') {
      // 💰 The quote is the jeweller's alone, priced from their library as it stands now (a refused read leaves the
      // card without Make a quote and is logged — never a quote from a guessed price).
      const admin = createAdminClient();
      const [lib, cardRead] = await Promise.all([readShopRingMaker(admin, thread.vendor_profile_id), readShopRingCards(admin, thread.vendor_profile_id)]);
      if (lib.status === 'ok') quote = ringQuoteOf(lib.data, stored.data.config);
      if (cardRead.status === 'ok') cards = cardRead.data;
    }
    return { ok: true, op: 'design', viewer, design: stored.data.design, config: stored.data.config, quote, cards, replaced: (newer.data ?? []).length > 0, sentAt: msg.created_at };
  }

  // ── The couple's side: their own chat with a jeweller ────────────────────
  const { data: threadRow, error: threadErr } = await supabase.from('chat_threads').select('thread_id, event_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  if (threadErr) {
    logQueryError('ringAction.thread', threadErr, { thread_id: threadId }, 'graceful_degrade');
    return fail();
  }
  const t = threadRow as { event_id: string | null; vendor_profile_id: string } | null;
  if (!t || !t.event_id) return fail('Open this from your chat with the jeweller.');
  const admin = createAdminClient();

  if (op === 'send') {
    const built = await buildRingDesign(admin, { vendorProfileId: t.vendor_profile_id, eventId: t.event_id, config: (input as { config: unknown }).config });
    if (!built.ok) return fail(RING_CONFIG_REFUSAL_WORDS[built.reason]);
    const id = await storeRingDesign(admin, { threadId, built: built.built, userId: user.id });
    if (!id) return fail(RING_DESIGN_NOT_SENT);
    const sent = await sendChatMessageCore(supabase, { threadId, body: formatRingDesignBlock(built.built.design, id) });
    if (!sent.ok) {
      await dropRingDesign(admin, id);
      return fail(RING_DESIGN_NOT_SENT);
    }
    return { ok: true, op: 'send' };
  }

  if (op !== 'open') return fail();
  const [options, allowed, shopRes, eventRes] = await Promise.all([
    readShopRingMaker(admin, t.vendor_profile_id),
    readShopRingToolOpen(admin, t.vendor_profile_id, t.event_id),
    admin.from('vendor_profiles').select('business_name, logo_url').eq('vendor_profile_id', t.vendor_profile_id).maybeSingle(),
    supabase.from('events').select(HERO_MONOGRAM_COLUMNS).eq('event_id', t.event_id).maybeSingle(),
  ]);
  if (options.status === 'unread' || allowed.status === 'unread' || shopRes.error || eventRes.error) {
    for (const e of [shopRes.error, eventRes.error]) if (e) logQueryError('ringAction.open', e, { thread_id: threadId }, 'graceful_degrade');
    return fail('Couldn’t open the Ring Maker. Try again.');
  }
  if (options.status !== 'ok' || allowed.status !== 'ok' || !allowed.data) return fail('This jeweller’s Ring Maker isn’t on.');
  const shop = shopRes.data as { business_name: string | null; logo_url: string | null } | null;
  const ev = eventRes.data as Parameters<typeof resolveMonogram>[0] | null;
  return {
    ok: true,
    op: 'open',
    shopName: (shop?.business_name ?? '').trim() || 'the jeweller',
    offer: ringOfferOf(options.data),
    sizeScale: options.data.sizeScale,
    monogramText: ev ? resolveMonogram(ev).text || null : null,
    // `logo_url` is not always a URL (an upload holds a storage key) — only a plain https URL is drawn; else the shop name.
    logoUrl: shop?.logo_url && /^https:\/\//.test(shop.logo_url) ? shop.logo_url : null,
    floorLogo: options.data.floorLogo !== false,
  };
}
