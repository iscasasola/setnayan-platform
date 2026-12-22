import 'server-only';

/**
 * 👜 THE BAG MAKER'S SERVER SIDE — NOT an action of its own. The action budget is full, so every bag read and write
 * rides the Specialized tools' existing dispatcher `supplierScan` as `{ op: 'bag_tool', input }`, exactly as the Cake
 * and Gown makers do. The client calls `bagAction` from `./bag-call`.
 *
 *   · `options` / `save` — Shop › Your widgets › Bag Maker: the shop's library and price list (Shop Manager only; the
 *                          maker held to save; a locked shop still reads what it saved).
 *   · `status`  — the chat's ＋ tray: is this shop's Bag Maker on, and which side am I?
 *   · `invite`  — the shop's "Ask for a bag design": posts the invite card in its own chat.
 *   · `open`    — the bride opens "Design a bag" in her chat: what she may see of the shop (its name, its library as
 *                 catalog ids, its own colours) — NEVER a price — with her Mood Board colours, her gown's match and the
 *                 event monogram.
 *   · `send`    — the bride sends: re-checked against the shop's library, stored once (no cost), posted as ONE message.
 *   · `design`  — one design message, read for its card: the bride gets her design; the shop also gets the quote,
 *                 figured now from its own list — never stored where she can read it.
 *
 * Every refused read is `{ ok: false }` with the words to show — never an empty Bag Maker.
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
import { bagDesignRows, type BagConfig, type BagOffer } from '@/lib/bag-config';
import { makerFloorLogoOn } from '@/lib/maker-brand';
import { makerShopLogoForOpen } from '@/lib/maker-brand.server';
import {
  BAG_DESIGN_NOT_SENT,
  BAG_DESIGN_UNREADABLE,
  BAG_INVITE_BODY,
  bagDesignRefOf,
  bagOfferOf,
  bagQuoteOf,
  bagQuotePrefill,
  bagShopTemplate,
  formatBagDesignBlock,
  sanitizeBagShopOptions,
  type BagQuote,
  type BagQuoteLine,
  type BagShopOptions,
} from '@/lib/bag-maker';
import {
  buildBagDesign,
  dropBagDesign,
  readBagGownMatch,
  readBagMakerOn,
  readMoodBagColours,
  readShopBagMaker,
  readShopBagToolOpen,
  readStoredBagDesign,
  saveShopBagMaker,
  storeBagDesign,
  type BagGownMatch,
  type MoodBagColour,
} from '@/lib/bag-maker.server';

export type BagOpenRead = {
  ok: true;
  op: 'open';
  shopName: string;
  /** The shop's own logo (`makerShopLogoForOpen`: a pasted https URL, or an upload signed) for the floor print and the label inside; null = the placeholder. */
  logoUrl: string | null;
  /** The shop's "Logo on the floor" switch (`makerFloorLogoOn`); left out = on (previews and labs). The corner mark always shows. */
  floorLogo?: boolean;
  /** What the shop offers, as catalog ids — no price. */
  offer: BagOffer;
  shopColours: { name: string; hex: string }[];
  mood: MoodBagColour[];
  /** Her gown's colour, fabric card and lace, when she has a gown design in this event; null otherwise. */
  gown: BagGownMatch | null;
  monogramText: string | null;
};

export type BagDesignRead = {
  ok: true;
  op: 'design';
  viewer: 'vendor' | 'couple';
  config: BagConfig;
  rows: { label: string; words: string }[];
  monogramText: string | null;
  /** The shop only: the quote figured now from its own list, and what Make a quote opens with. Null for the bride. */
  quote: (BagQuote & { prefill: { offerCentavos: number; note: string; lines: BagQuoteLine[] } }) | null;
  replaced: boolean;
  sentAt: string;
};

export type BagActionInput =
  | { op: 'design'; threadId: string; messageId: string }
  | { op: 'open'; threadId: string }
  | { op: 'send'; threadId: string; config: unknown }
  | { op: 'invite'; threadId: string }
  | { op: 'status'; threadId: string }
  | { op: 'options' }
  | { op: 'save'; options: unknown };

export type BagActionResult =
  | BagDesignRead
  | BagOpenRead
  | { ok: true; op: 'send' | 'invite' | 'save' }
  | { ok: true; op: 'status'; on: boolean; side: 'couple' | 'vendor' }
  | { ok: true; op: 'options'; options: BagShopOptions; saved: boolean; locked: boolean }
  | { ok: false; message: string };

const READ_FAILED = 'Couldn’t load this — try again.';
const fail = (message = READ_FAILED) => ({ ok: false as const, message });

export async function runBagAction(input: BagActionInput): Promise<BagActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Sign in again to use the Bag Maker.');
  const op = input?.op;

  // ── The shop's own pages ─────────────────────────────────────────────────
  if (op === 'options' || op === 'save' || op === 'invite') {
    const profile = await fetchOwnVendorProfile(supabase, user.id);
    if (!profile) return fail('Only a shop can do this.');
    const shop = profile.vendor_profile_id;
    // 🔒 The library is the Shop Manager's (owner · admin), like every shop write. A refused role read denies.
    if ((op === 'options' || op === 'save') && !canManageVendor(await resolveVendorRoleForProfile(supabase, user.id, shop))) {
      return fail('Only the shop owner or an admin can change the Bag Maker.');
    }
    const admin = createAdminClient();
    const allowed = await readShopBagToolOpen(admin, shop);
    if (allowed.status !== 'ok') return fail();
    if (op === 'options') {
      const read = await readShopBagMaker(supabase, shop);
      if (read.status === 'unread') return fail('Couldn’t load your Bag Maker — try again.');
      return { ok: true, op, options: read.status === 'ok' ? read.data : bagShopTemplate(), saved: read.status === 'ok', locked: !allowed.data };
    }
    if (!allowed.data) return fail('The Bag Maker is in your Toolkit. Get it there to change it — your saved library is kept.');
    if (op === 'save') {
      const checked = sanitizeBagShopOptions((input as { options: unknown }).options);
      if (!checked.ok) return fail(checked.problem);
      return (await saveShopBagMaker(admin, { vendorProfileId: shop, options: checked.options, userId: user.id })) ? { ok: true, op } : fail('Your Bag Maker didn’t save — try again.');
    }
    // invite
    const threadId = String((input as { threadId?: string }).threadId ?? '');
    const [thread, options] = await Promise.all([
      supabase.from('chat_threads').select('thread_id').eq('thread_id', threadId).eq('vendor_profile_id', shop).maybeSingle(),
      readShopBagMaker(admin, shop),
    ]);
    if (thread.error || options.status === 'unread') return fail();
    if (!thread.data) return fail('This chat is not your shop’s.');
    if (options.status !== 'ok') return fail('Set up your Bag Maker first — Shop › Your widgets › Bag Maker.');
    // 🪪 A ＋ tool needs a verified shop — asked here, at the server, before the invite is written.
    const plusRefusal = plusGateRefusal(await shopPlusGate(admin, shop));
    if (plusRefusal) return fail(plusRefusal);
    const sent = await sendChatMessageCore(supabase, { threadId, body: BAG_INVITE_BODY, asSide: 'vendor' });
    return sent.ok ? { ok: true, op } : fail('The invite didn’t send — try again.');
  }

  const threadId = String((input as { threadId?: string }).threadId ?? '');
  if (!threadId) return fail();

  // ── The ＋ tray's question (either side) ──────────────────────────────────
  if (op === 'status') {
    const [threadRes, profile] = await Promise.all([supabase.from('chat_threads').select('vendor_profile_id').eq('thread_id', threadId).maybeSingle(), fetchOwnVendorProfile(supabase, user.id)]);
    if (threadRes.error) {
      logQueryError('bagAction.status', threadRes.error, { thread_id: threadId }, 'graceful_degrade');
      return fail();
    }
    const shop = (threadRes.data as { vendor_profile_id: string } | null)?.vendor_profile_id;
    if (!shop) return fail();
    const on = await readBagMakerOn(createAdminClient(), shop);
    if (on.status !== 'ok') return fail();
    return { ok: true, op: 'status', on: on.data, side: profile && profile.vendor_profile_id === shop ? 'vendor' : 'couple' };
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
      logQueryError('bagAction.design', failed, { thread_id: threadId }, 'graceful_degrade');
      return fail();
    }
    const msg = msgRes.data as { body: string | null; sender_role: string | null; created_at: string } | null;
    if (!threadRes.data || !msg || msg.sender_role !== 'couple') return fail();
    const ref = bagDesignRefOf(msg.body);
    if (!ref) return fail();
    const thread = threadRes.data as { event_id: string | null; vendor_profile_id: string };
    const [stored, profile, newer] = await Promise.all([
      readStoredBagDesign(supabase, { threadId, designId: ref }),
      fetchOwnVendorProfile(supabase, user.id),
      supabase.from('bag_designs').select('design_id').eq('thread_id', threadId).gt('created_at', msg.created_at).limit(1),
    ]);
    if (stored.status !== 'ok' || newer.error) return fail();
    const config = stored.data.config;
    const viewer: 'vendor' | 'couple' = profile && profile.vendor_profile_id === thread.vendor_profile_id ? 'vendor' : 'couple';
    const eventRes = config.monogram && thread.event_id ? await supabase.from('events').select(HERO_MONOGRAM_COLUMNS).eq('event_id', thread.event_id).maybeSingle() : { data: null, error: null };
    if (eventRes.error) logQueryError('bagAction.design.monogram', eventRes.error, { thread_id: threadId }, 'graceful_degrade');
    const ev = eventRes.data as Parameters<typeof resolveMonogram>[0] | null;
    const monogramText = ev ? resolveMonogram(ev).text || null : null;
    const rows = bagDesignRows(config, monogramText);
    let quote: BagDesignRead['quote'] = null;
    if (viewer === 'vendor') {
      // The shop's own list, read now (the price is never stored on the design the bride can read).
      const list = await readShopBagMaker(createAdminClient(), thread.vendor_profile_id);
      if (list.status === 'ok') {
        const q = bagQuoteOf(list.data, config);
        quote = { ...q, prefill: bagQuotePrefill(q, rows) };
      } else if (list.status === 'unread') return fail();
    }
    return { ok: true, op: 'design', viewer, config, rows, monogramText, quote, replaced: (newer.data ?? []).length > 0, sentAt: msg.created_at };
  }

  // ── The bride's side: her own chat with a bag shop ───────────────────────
  const { data: threadRow, error: threadErr } = await supabase.from('chat_threads').select('thread_id, event_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  if (threadErr) {
    logQueryError('bagAction.thread', threadErr, { thread_id: threadId }, 'graceful_degrade');
    return fail();
  }
  const t = threadRow as { event_id: string | null; vendor_profile_id: string } | null;
  if (!t || !t.event_id) return fail('Open this from your chat with the shop.');
  const admin = createAdminClient();

  if (op === 'send') {
    const built = await buildBagDesign(admin, { vendorProfileId: t.vendor_profile_id, eventId: t.event_id, config: (input as { config: unknown }).config });
    if (!built.ok) return fail(built.reason === 'unread' ? BAG_DESIGN_UNREADABLE : built.reason === 'off' ? 'This shop’s Bag Maker isn’t on.' : built.reason);
    const eventRes = built.config.monogram ? await supabase.from('events').select(HERO_MONOGRAM_COLUMNS).eq('event_id', t.event_id).maybeSingle() : { data: null, error: null };
    const ev = eventRes.data as Parameters<typeof resolveMonogram>[0] | null;
    const id = await storeBagDesign(admin, { threadId, config: built.config, userId: user.id });
    if (!id) return fail(BAG_DESIGN_NOT_SENT);
    const sent = await sendChatMessageCore(supabase, { threadId, body: formatBagDesignBlock(built.config, id, ev ? resolveMonogram(ev).text || null : null) });
    if (!sent.ok) {
      await dropBagDesign(admin, id);
      return fail(BAG_DESIGN_NOT_SENT);
    }
    return { ok: true, op: 'send' };
  }

  if (op !== 'open') return fail();
  const [options, allowed, mood, gown, shopRes, eventRes] = await Promise.all([
    readShopBagMaker(admin, t.vendor_profile_id),
    readShopBagToolOpen(admin, t.vendor_profile_id, t.event_id),
    readMoodBagColours(supabase, t.event_id),
    readBagGownMatch(supabase, t.event_id),
    admin.from('vendor_profiles').select('business_name, logo_url').eq('vendor_profile_id', t.vendor_profile_id).maybeSingle(),
    supabase.from('events').select(HERO_MONOGRAM_COLUMNS).eq('event_id', t.event_id).maybeSingle(),
  ]);
  if (options.status === 'unread' || allowed.status === 'unread' || shopRes.error) {
    if (shopRes.error) logQueryError('bagAction.open', shopRes.error, { thread_id: threadId }, 'graceful_degrade');
    return fail('Couldn’t open the Bag Maker — try again.');
  }
  if (options.status !== 'ok' || allowed.status !== 'ok' || !allowed.data) return fail('This shop’s Bag Maker isn’t on.');
  // Her colours, her gown and the monogram are ways to start — a refused read leaves them out (logged), never blocks.
  if (eventRes.error) logQueryError('bagAction.open.monogram', eventRes.error, { thread_id: threadId }, 'graceful_degrade');
  const ev = eventRes.data as Parameters<typeof resolveMonogram>[0] | null;
  return {
    ok: true,
    op: 'open',
    shopName: ((shopRes.data as { business_name: string | null } | null)?.business_name ?? '').trim() || 'the shop',
    logoUrl: await makerShopLogoForOpen((shopRes.data as { logo_url: string | null } | null)?.logo_url),
    floorLogo: makerFloorLogoOn(options.data),
    offer: bagOfferOf(options.data),
    shopColours: options.data.colours,
    mood: mood.status === 'ok' ? mood.data : [],
    gown: gown.status === 'ok' ? gown.data : null,
    monogramText: ev ? resolveMonogram(ev).text || null : null,
  };
}
