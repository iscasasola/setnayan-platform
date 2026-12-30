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
 *   · `send_set` — 💎 V2: the couple sends several pieces together (rings, earrings, necklace, headpiece): each checked
 *                 as `send` checks one, stored with one shared set id, posted as ONE "Jewellery set" message. `design`
 *                 reads it back as `op: 'set'` (every piece, and the jeweller's one quote for the set).
 *   · `invite`  — the jeweller's "Ask for a ring design": posts the invite card in their own chat.
 *   · `status`  — the chat's ＋ tray asks whether to draw the Ring tile, for which side, and (V2) the pieces it makes.
 *   · `options` / `save` — Shop › Specialized tools › Ring Maker: read and save the library (the shop's managers).
 *
 * Every refused read is `{ ok: false }` with the words to show — never an empty design or an empty library.
 */
import { createClient } from '@/lib/supabase/server';
import { onlyReadsAsShop } from '@/lib/vendor-role';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { canManageVendor, resolveVendorRoleForProfile } from '@/lib/vendor-role';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sendChatMessageCore } from '@/lib/chat-send';
import { plusGateRefusal } from '@/lib/shop-plus-gate';
import { shopPlusGate } from '@/lib/shop-plus-gate.server';
import { resolveMonogram } from '@/lib/monogram';
import { HERO_MONOGRAM_COLUMNS } from '@/lib/hero-monogram-columns';
import { RING_CONFIG_REFUSAL_WORDS, type RingConfig } from '@/lib/ring-config';
import { JEWEL_CONFIG_REFUSAL_WORDS, isJewelConfig, kindOfDesign, type JewelConfig, type JewelKind, type JewelOffer } from '@/lib/jewel-config';
import { jewelQuoteOf, type JewelQuote } from '@/lib/jewel-maker';
import { makerShopLogoForOpen } from '@/lib/maker-brand.server';
import { JEWEL_SET_REFUSAL_WORDS, checkSetKinds, formatJewelSetBlock, jewelSetQuoteOf, jewelSetRefOf, setPartLabel, type JewelSetQuote } from '@/lib/jewel-set';
import {
  JEWEL_DESIGN_HEAD,
  RING_DESIGN_HEAD,
  RING_DESIGN_NOT_SENT,
  ringInviteBodyFor,
  formatRingDesignBlock,
  jewelOfferOf,
  piecesOf,
  ringDesignRefOf,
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
  buildJewelDesign,
  buildRingDesign,
  dropRingDesign,
  dropRingSet,
  readRingMakerOn,
  readShopRingCards,
  readShopRingMaker,
  readShopRingToolOpen,
  readStoredRingDesign,
  readStoredRingSet,
  saveShopRingMaker,
  storeRingDesign,
} from '@/lib/ring-maker.server';

export type RingDesignRead = {
  ok: true;
  op: 'design';
  viewer: 'vendor' | 'couple';
  /** 💎 Which piece (V2): a ring set, or earrings. */
  kind: JewelKind;
  design: RingDesign;
  config: RingConfig | JewelConfig;
  /** The jeweller's side only: the quote from their library now (null for the couple, or when the library is unread). */
  quote: RingQuote | JewelQuote | null;
  /** The jeweller's side only: their jewellery cards, for Make a quote. */
  cards: ShopRingCard[];
  /** A newer design from the couple in this chat — this card says it was replaced. */
  replaced: boolean;
  sentAt: string;
};

/** 💎 A Jewellery set's card (V2): every piece, in the maker's order. The quote and sheets are the jeweller's alone. */
export type RingSetRead = {
  ok: true;
  op: 'set';
  viewer: 'vendor' | 'couple';
  parts: { kind: JewelKind; design: RingDesign; config: RingConfig | JewelConfig }[];
  /** The jeweller's side only: the set's one quote, a section per piece, from their library now (null for the couple). */
  quote: JewelSetQuote | null;
  /** The jeweller's side only, with `quote`: each piece's own quote, in `parts` order, for the build sheet. */
  partQuotes: (RingQuote | JewelQuote)[] | null;
  cards: ShopRingCard[];
  /** A newer set from the couple in this chat — this card says it was replaced. */
  replaced: boolean;
  sentAt: string;
};

export type RingOpenRead = { ok: true; op: 'open'; shopName: string; offer: JewelOffer; sizeScale: RingSizeScale | null; monogramText: string | null; logoUrl: string | null; floorLogo: boolean };

export type RingActionInput =
  | { op: 'design'; threadId: string; messageId: string }
  | { op: 'open'; threadId: string }
  | { op: 'send'; threadId: string; config: unknown }
  | { op: 'send_set'; threadId: string; configs: unknown }
  | { op: 'invite'; threadId: string }
  | { op: 'status'; threadId: string }
  | { op: 'options' }
  | { op: 'save'; options: unknown };

export type RingActionResult =
  | RingDesignRead
  | RingSetRead
  | RingOpenRead
  | { ok: true; op: 'send' | 'send_set' | 'invite' | 'save' }
  | { ok: true; op: 'status'; on: boolean; side: 'couple' | 'vendor'; /** 💎 The pieces the shop makes (V2) — the tile's words follow them. */ pieces: JewelKind[] }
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
    // 💎 A rings-only shop keeps the shipped ring invite; a shop that makes more asks for jewellery (V2).
    const sent = await sendChatMessageCore(supabase, { threadId, body: ringInviteBodyFor(piecesOf(options.data)), asSide: 'vendor' });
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
    return { ok: true, op: 'status', on: on.data !== null, pieces: on.data ?? [], side: profile && profile.vendor_profile_id === shop ? 'vendor' : 'couple' };
  }

  // ── A design's card (either side of the chat) ────────────────────────────
  if (op === 'design') {
    const messageId = String((input as { messageId?: string }).messageId ?? '');
    const [msgRes, threadRes] = await Promise.all([
      supabase.from('chat_messages').select('message_id, body, sender_role, created_at').eq('message_id', messageId).eq('thread_id', threadId).maybeSingle(),
      supabase.from('chat_threads').select('thread_id, event_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle(),
    ]);
    const failed = msgRes.error ?? threadRes.error;
    if (failed) {
      logQueryError('ringAction.design', failed, { thread_id: threadId }, 'graceful_degrade');
      return fail();
    }
    const msg = msgRes.data as { body: string | null; sender_role: string | null; created_at: string } | null;
    // Only the couple's own words name a design.
    if (!threadRes.data || !msg || msg.sender_role !== 'couple') return fail();
    // The design carries its price: a shop role without `client_money` doesn't open it.
    const of = threadRes.data as { vendor_profile_id: string; event_id: string | null };
    if (of.event_id && (await onlyReadsAsShop(supabase, user.id, of.vendor_profile_id, of.event_id))) return fail();
    const setRef = jewelSetRefOf(msg.body);
    if (setRef) return readRingSet(supabase, user.id, { threadId, setId: setRef, vendorProfileId: (threadRes.data as { vendor_profile_id: string }).vendor_profile_id, sentAt: msg.created_at });
    const ref = ringDesignRefOf(msg.body);
    if (!ref) return fail();
    const thread = threadRes.data as { vendor_profile_id: string };
    const [stored, profile, newer] = await Promise.all([
      readStoredRingDesign(supabase, { threadId, designId: ref }),
      fetchOwnVendorProfile(supabase, user.id),
      supabase.from('ring_designs').select('design_id, config').eq('thread_id', threadId).gt('created_at', msg.created_at).limit(20),
    ]);
    if (stored.status !== 'ok' || newer.error) return fail();
    // 💎 A newer design replaces this one only when it is the same piece (new earrings never replace the rings).
    const kindOf = (c: unknown): JewelKind => (isJewelConfig(c) ? c.kind : 'ring');
    const replaced = ((newer.data ?? []) as { config: unknown }[]).some((r) => kindOf(r.config) === stored.data.kind);
    const viewer = profile && profile.vendor_profile_id === thread.vendor_profile_id ? 'vendor' : 'couple';
    let quote: RingQuote | JewelQuote | null = null;
    let cards: ShopRingCard[] = [];
    if (viewer === 'vendor') {
      // 💰 The quote is the jeweller's alone, priced from their library as it stands now (a refused read leaves the
      // card without Make a quote and is logged — never a quote from a guessed price).
      const admin = createAdminClient();
      const [lib, cardRead] = await Promise.all([readShopRingMaker(admin, thread.vendor_profile_id), readShopRingCards(admin, thread.vendor_profile_id)]);
      if (lib.status === 'ok') quote = !isJewelConfig(stored.data.config) ? ringQuoteOf(lib.data, stored.data.config) : jewelQuoteOf(lib.data, stored.data.config);
      if (cardRead.status === 'ok') cards = cardRead.data;
    }
    return { ok: true, op: 'design', viewer, kind: stored.data.kind, design: stored.data.design, config: stored.data.config, quote, cards, replaced, sentAt: msg.created_at };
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

  if (op === 'send_set') {
    // 💎 A set: every piece checked exactly as a single send checks it, against what the shop makes now.
    const raw = (input as { configs: unknown }).configs;
    if (!Array.isArray(raw)) return fail(JEWEL_SET_REFUSAL_WORDS.shape);
    const refused = checkSetKinds(raw.map(kindOfDesign));
    if (refused) return fail(JEWEL_SET_REFUSAL_WORDS[refused]);
    const lib = await readShopRingMaker(admin, t.vendor_profile_id);
    if (lib.status === 'unread') return fail('Couldn’t check your set. Try again.');
    if (lib.status !== 'ok') return fail('This jeweller’s Ring Maker isn’t on.');
    const makes = piecesOf(lib.data);
    if (!raw.every((c) => makes.includes(kindOfDesign(c)))) return fail('This jeweller doesn’t make every piece in your set. Send the pieces they make.');
    const built: { kind: JewelKind; built: Extract<Awaited<ReturnType<typeof buildRingDesign>>, { ok: true }>['built'] }[] = [];
    for (const config of raw) {
      const jewel = isJewelConfig(config);
      const b = jewel
        ? await buildJewelDesign(admin, { vendorProfileId: t.vendor_profile_id, eventId: t.event_id, config })
        : await buildRingDesign(admin, { vendorProfileId: t.vendor_profile_id, eventId: t.event_id, config });
      if (!b.ok) {
        const why = jewel ? JEWEL_CONFIG_REFUSAL_WORDS[b.reason as keyof typeof JEWEL_CONFIG_REFUSAL_WORDS] : RING_CONFIG_REFUSAL_WORDS[b.reason as keyof typeof RING_CONFIG_REFUSAL_WORDS];
        return fail(`${setPartLabel(kindOfDesign(config))}: ${why}`);
      }
      built.push({ kind: kindOfDesign(config), built: b.built });
    }
    const setId = crypto.randomUUID();
    for (const b of built) {
      if (!(await storeRingDesign(admin, { threadId, built: b.built, userId: user.id, setId }))) {
        await dropRingSet(admin, setId);
        return fail(RING_DESIGN_NOT_SENT);
      }
    }
    const sent = await sendChatMessageCore(supabase, { threadId, body: formatJewelSetBlock(built.map((b) => ({ kind: b.kind, design: b.built.design })), setId) });
    if (!sent.ok) {
      await dropRingSet(admin, setId);
      return fail(RING_DESIGN_NOT_SENT);
    }
    return { ok: true, op: 'send_set' };
  }

  if (op === 'send') {
    const config = (input as { config: unknown }).config;
    // 💎 A ring goes through the ring's own check; any other piece through the jewel check (same gate, same library).
    const jewel = isJewelConfig(config);
    const built = jewel
      ? await buildJewelDesign(admin, { vendorProfileId: t.vendor_profile_id, eventId: t.event_id, config })
      : await buildRingDesign(admin, { vendorProfileId: t.vendor_profile_id, eventId: t.event_id, config });
    if (!built.ok) return fail(jewel ? JEWEL_CONFIG_REFUSAL_WORDS[built.reason as keyof typeof JEWEL_CONFIG_REFUSAL_WORDS] : RING_CONFIG_REFUSAL_WORDS[built.reason as keyof typeof RING_CONFIG_REFUSAL_WORDS]);
    const id = await storeRingDesign(admin, { threadId, built: built.built, userId: user.id });
    if (!id) return fail(RING_DESIGN_NOT_SENT);
    const sent = await sendChatMessageCore(supabase, { threadId, body: formatRingDesignBlock(built.built.design, id, jewel ? JEWEL_DESIGN_HEAD : RING_DESIGN_HEAD) });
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
    offer: jewelOfferOf(options.data),
    sizeScale: options.data.sizeScale,
    monogramText: ev ? resolveMonogram(ev).text || null : null,
    // The one maker rule (`makerShopLogoForOpen`): a pasted https URL, or an uploaded logo signed; else the shop name.
    logoUrl: await makerShopLogoForOpen(shop?.logo_url),
    floorLogo: options.data.floorLogo !== false,
  };
}

/**
 * 💎 A Jewellery set's card (V2): every piece, read on the reader's own session. The jeweller's side also gets the set's
 * one quote — each piece priced from THEIR library now, a section per piece — and each piece's own quote for the build
 * sheet. A refused library read leaves the card without Make a quote (never a quote from a guessed price).
 */
async function readRingSet(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  args: { threadId: string; setId: string; vendorProfileId: string; sentAt: string },
): Promise<RingActionResult> {
  const [stored, profile, newer] = await Promise.all([
    readStoredRingSet(supabase, { threadId: args.threadId, setId: args.setId }),
    fetchOwnVendorProfile(supabase, userId),
    // A newer SET replaces this one (a single piece sent later keeps its own card; the jeweller sees both).
    supabase.from('ring_designs').select('design_id').eq('thread_id', args.threadId).gt('created_at', args.sentAt).not('set_id', 'is', null).neq('set_id', args.setId).limit(1),
  ]);
  if (stored.status !== 'ok' || newer.error) {
    if (newer.error) logQueryError('ringAction.set', newer.error, { thread_id: args.threadId }, 'graceful_degrade');
    return fail();
  }
  const viewer = profile && profile.vendor_profile_id === args.vendorProfileId ? 'vendor' : 'couple';
  let quote: JewelSetQuote | null = null;
  let partQuotes: (RingQuote | JewelQuote)[] | null = null;
  let cards: ShopRingCard[] = [];
  if (viewer === 'vendor') {
    const admin = createAdminClient();
    const [lib, cardRead] = await Promise.all([readShopRingMaker(admin, args.vendorProfileId), readShopRingCards(admin, args.vendorProfileId)]);
    if (lib.status === 'ok') {
      partQuotes = stored.data.map((p) => (isJewelConfig(p.config) ? jewelQuoteOf(lib.data, p.config) : ringQuoteOf(lib.data, p.config)));
      quote = jewelSetQuoteOf(stored.data.map((p, i) => ({ kind: p.kind, title: p.design.title, quote: partQuotes![i]! })));
    }
    if (cardRead.status === 'ok') cards = cardRead.data;
  }
  return {
    ok: true,
    op: 'set',
    viewer,
    parts: stored.data.map((p) => ({ kind: p.kind, design: p.design, config: p.config })),
    quote,
    partQuotes,
    cards,
    replaced: (newer.data ?? []).length > 0,
    sentAt: args.sentAt,
  };
}
