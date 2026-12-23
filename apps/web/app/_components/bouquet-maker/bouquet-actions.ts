import 'server-only';

/**
 * 💐 THE BOUQUET MAKER'S SERVER SIDE — NOT an action of its own. The action budget is full, so every bouquet read and
 * write rides the Specialized tools' existing dispatcher `supplierScan` as `{ op: 'bouquet_tool', input }`, exactly as
 * the Bag, Ring, Cake and Gown makers do. The client calls `bouquetAction` from `./bouquet-call`. Specs
 * BOUQUET_MAKER_PLAN_2026-12-22 phase B2 (owner, 22 Dec 2026: "keep building the next versions of the makers").
 *
 *   · `options` / `save` — Shop › Your widgets › Bouquet Maker: the florist's library and price list (Shop Manager
 *                          only; the maker held to save; a locked shop still reads what it saved).
 *   · `status`  — the chat's ＋ tray: is this florist's Bouquet Maker on, and which side am I?
 *   · `invite`  — the florist's "Ask for a bouquet design": posts the invite card in its own chat.
 *   · `open`    — the bride opens "Design a bouquet" in her chat: what she may see of the florist (its name, its
 *                 library as catalogue ids) — NEVER a price — with her Mood Board colours.
 *   · `send`    — the bride sends: re-checked against the florist's library, stored once (no cost), posted as ONE message.
 *   · `design`  — one design message, read for its card: the bride gets her design; the florist also gets the quote,
 *                 figured now from its own list — never stored where she can read it.
 *
 * 🔒 NOT ON SALE (B2): `readShopBouquetToolOpen` answers false for every shop while `lib/makers.ts` says `tool: null`, so
 *    status is off, invite / send / save refuse, and options reads as locked. A Setnayan admin opens the maker on a sample
 *    florist from Admin › Studio › Makers. Every refused read is `{ ok: false }` with the words to show.
 */
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { canManageVendor, resolveVendorRoleForProfile } from '@/lib/vendor-role';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sendChatMessageCore } from '@/lib/chat-send';
import { plusGateRefusal } from '@/lib/shop-plus-gate';
import { shopPlusGate } from '@/lib/shop-plus-gate.server';
import type { BouquetConfig, BouquetOffer } from '@/lib/bouquet-config';
import { makerFloorLogoOn } from '@/lib/maker-brand';
import { makerShopLogoForOpen } from '@/lib/maker-brand.server';
import {
  BOUQUET_DESIGN_NOT_SENT,
  BOUQUET_DESIGN_UNREADABLE,
  BOUQUET_INVITE_BODY,
  bouquetDesignRefOf,
  bouquetDesignRows,
  bouquetOfferOf,
  bouquetQuoteOf,
  bouquetQuotePrefill,
  bouquetShopTemplate,
  formatBouquetDesignBlock,
  sanitizeBouquetShopOptions,
  type BouquetCounts,
  type BouquetQuote,
  type BouquetQuoteLine,
  type BouquetShopOptions,
} from '@/lib/bouquet-maker';
import {
  buildBouquetDesign,
  dropBouquetDesign,
  readBouquetMakerOn,
  readMoodBouquetColours,
  readShopBouquetMaker,
  readShopBouquetToolOpen,
  readStoredBouquetDesign,
  saveShopBouquetMaker,
  storeBouquetDesign,
  type MoodBouquetColour,
} from '@/lib/bouquet-maker.server';

export type BouquetOpenRead = {
  ok: true;
  op: 'open';
  shopName: string;
  /** The florist's own logo (`makerShopLogoForOpen`) for the floor print; null = the Setnayan mark. */
  logoUrl: string | null;
  /** The florist's "Logo on the floor" switch (`makerFloorLogoOn`); left out = on (previews and labs). */
  floorLogo?: boolean;
  /** What the florist offers, as catalogue ids — no price. */
  offer: BouquetOffer;
  /** Her Mood Board colours, offered first on the Flowers step. */
  mood: MoodBouquetColour[];
};

export type BouquetDesignRead = {
  ok: true;
  op: 'design';
  viewer: 'vendor' | 'couple';
  config: BouquetConfig;
  counts: BouquetCounts;
  rows: { label: string; words: string }[];
  /** The florist only: the quote figured now from its own list, and what Make a quote opens with. Null for the bride. */
  quote: (BouquetQuote & { prefill: { offerCentavos: number; note: string; lines: BouquetQuoteLine[] } }) | null;
  replaced: boolean;
  sentAt: string;
};

export type BouquetActionInput =
  | { op: 'design'; threadId: string; messageId: string }
  | { op: 'open'; threadId: string }
  | { op: 'send'; threadId: string; config: unknown; counts: unknown }
  | { op: 'invite'; threadId: string }
  | { op: 'status'; threadId: string }
  | { op: 'options' }
  | { op: 'save'; options: unknown };

export type BouquetActionResult =
  | BouquetDesignRead
  | BouquetOpenRead
  | { ok: true; op: 'send' | 'invite' | 'save' }
  | { ok: true; op: 'status'; on: boolean; side: 'couple' | 'vendor' }
  | { ok: true; op: 'options'; options: BouquetShopOptions; saved: boolean; locked: boolean }
  | { ok: false; message: string };

const READ_FAILED = 'Couldn’t load this — try again.';
const fail = (message = READ_FAILED) => ({ ok: false as const, message });

export async function runBouquetAction(input: BouquetActionInput): Promise<BouquetActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Sign in again to use the Bouquet Maker.');
  const op = input?.op;

  // ── The florist's own pages ──────────────────────────────────────────────
  if (op === 'options' || op === 'save' || op === 'invite') {
    const profile = await fetchOwnVendorProfile(supabase, user.id);
    if (!profile) return fail('Only a shop can do this.');
    const shop = profile.vendor_profile_id;
    // 🔒 The library is the Shop Manager's (owner · admin), like every shop write. A refused role read denies.
    if ((op === 'options' || op === 'save') && !canManageVendor(await resolveVendorRoleForProfile(supabase, user.id, shop))) {
      return fail('Only the shop owner or an admin can change the Bouquet Maker.');
    }
    const admin = createAdminClient();
    const allowed = await readShopBouquetToolOpen(admin, shop);
    if (allowed.status !== 'ok') return fail();
    if (op === 'options') {
      const read = await readShopBouquetMaker(supabase, shop);
      if (read.status === 'unread') return fail('Couldn’t load your Bouquet Maker — try again.');
      return { ok: true, op, options: read.status === 'ok' ? read.data : bouquetShopTemplate(), saved: read.status === 'ok', locked: !allowed.data };
    }
    if (!allowed.data) return fail('The Bouquet Maker is in your Toolkit. Get it there to change it — your saved library is kept.');
    if (op === 'save') {
      const checked = sanitizeBouquetShopOptions((input as { options: unknown }).options);
      if (!checked.ok) return fail(checked.problem);
      return (await saveShopBouquetMaker(admin, { vendorProfileId: shop, options: checked.options, userId: user.id })) ? { ok: true, op } : fail('Your Bouquet Maker didn’t save — try again.');
    }
    // invite
    const threadId = String((input as { threadId?: string }).threadId ?? '');
    const [thread, options] = await Promise.all([
      supabase.from('chat_threads').select('thread_id').eq('thread_id', threadId).eq('vendor_profile_id', shop).maybeSingle(),
      readShopBouquetMaker(admin, shop),
    ]);
    if (thread.error || options.status === 'unread') return fail();
    if (!thread.data) return fail('This chat is not your shop’s.');
    if (options.status !== 'ok') return fail('Set up your Bouquet Maker first — Shop › Your widgets › Bouquet Maker.');
    // 🪪 A ＋ tool needs a verified shop — asked here, at the server, before the invite is written.
    const plusRefusal = plusGateRefusal(await shopPlusGate(admin, shop));
    if (plusRefusal) return fail(plusRefusal);
    const sent = await sendChatMessageCore(supabase, { threadId, body: BOUQUET_INVITE_BODY, asSide: 'vendor' });
    return sent.ok ? { ok: true, op } : fail('The invite didn’t send — try again.');
  }

  const threadId = String((input as { threadId?: string }).threadId ?? '');
  if (!threadId) return fail();

  // ── The ＋ tray's question (either side) ──────────────────────────────────
  if (op === 'status') {
    const [threadRes, profile] = await Promise.all([supabase.from('chat_threads').select('vendor_profile_id').eq('thread_id', threadId).maybeSingle(), fetchOwnVendorProfile(supabase, user.id)]);
    if (threadRes.error) {
      logQueryError('bouquetAction.status', threadRes.error, { thread_id: threadId }, 'graceful_degrade');
      return fail();
    }
    const shop = (threadRes.data as { vendor_profile_id: string } | null)?.vendor_profile_id;
    if (!shop) return fail();
    const on = await readBouquetMakerOn(createAdminClient(), shop);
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
      logQueryError('bouquetAction.design', failed, { thread_id: threadId }, 'graceful_degrade');
      return fail();
    }
    const msg = msgRes.data as { body: string | null; sender_role: string | null; created_at: string } | null;
    if (!threadRes.data || !msg || msg.sender_role !== 'couple') return fail();
    const ref = bouquetDesignRefOf(msg.body);
    if (!ref) return fail();
    const thread = threadRes.data as { vendor_profile_id: string };
    const [stored, profile, newer] = await Promise.all([
      readStoredBouquetDesign(supabase, { threadId, designId: ref }),
      fetchOwnVendorProfile(supabase, user.id),
      supabase.from('bouquet_designs').select('design_id').eq('thread_id', threadId).gt('created_at', msg.created_at).limit(1),
    ]);
    if (stored.status !== 'ok' || newer.error) return fail();
    const { config, counts } = stored.data;
    const viewer: 'vendor' | 'couple' = profile && profile.vendor_profile_id === thread.vendor_profile_id ? 'vendor' : 'couple';
    const rows = bouquetDesignRows(config, counts);
    let quote: BouquetDesignRead['quote'] = null;
    if (viewer === 'vendor') {
      // The florist's own list, read now (the price is never stored on the design the bride can read).
      const list = await readShopBouquetMaker(createAdminClient(), thread.vendor_profile_id);
      if (list.status === 'ok') {
        const q = bouquetQuoteOf(list.data, config, counts);
        quote = { ...q, prefill: bouquetQuotePrefill(q, rows) };
      } else if (list.status === 'unread') return fail();
    }
    return { ok: true, op: 'design', viewer, config, counts, rows, quote, replaced: (newer.data ?? []).length > 0, sentAt: msg.created_at };
  }

  // ── The bride's side: her own chat with a florist ────────────────────────
  const { data: threadRow, error: threadErr } = await supabase.from('chat_threads').select('thread_id, event_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  if (threadErr) {
    logQueryError('bouquetAction.thread', threadErr, { thread_id: threadId }, 'graceful_degrade');
    return fail();
  }
  const t = threadRow as { event_id: string | null; vendor_profile_id: string } | null;
  if (!t || !t.event_id) return fail('Open this from your chat with the florist.');
  const admin = createAdminClient();

  if (op === 'send') {
    const built = await buildBouquetDesign(admin, {
      vendorProfileId: t.vendor_profile_id,
      eventId: t.event_id,
      config: (input as { config: unknown }).config,
      counts: (input as { counts?: unknown }).counts,
    });
    if (!built.ok) return fail(built.reason === 'unread' ? BOUQUET_DESIGN_UNREADABLE : built.reason === 'off' ? 'This florist’s Bouquet Maker isn’t on.' : built.reason);
    const id = await storeBouquetDesign(admin, { threadId, config: built.config, counts: built.counts, userId: user.id });
    if (!id) return fail(BOUQUET_DESIGN_NOT_SENT);
    const sent = await sendChatMessageCore(supabase, { threadId, body: formatBouquetDesignBlock(built.config, built.counts, id) });
    if (!sent.ok) {
      await dropBouquetDesign(admin, id);
      return fail(BOUQUET_DESIGN_NOT_SENT);
    }
    return { ok: true, op: 'send' };
  }

  if (op !== 'open') return fail();
  const [options, allowed, mood, shopRes] = await Promise.all([
    readShopBouquetMaker(admin, t.vendor_profile_id),
    readShopBouquetToolOpen(admin, t.vendor_profile_id, t.event_id),
    readMoodBouquetColours(supabase, t.event_id),
    admin.from('vendor_profiles').select('business_name, logo_url').eq('vendor_profile_id', t.vendor_profile_id).maybeSingle(),
  ]);
  if (options.status === 'unread' || allowed.status === 'unread' || shopRes.error) {
    if (shopRes.error) logQueryError('bouquetAction.open', shopRes.error, { thread_id: threadId }, 'graceful_degrade');
    return fail('Couldn’t open the Bouquet Maker — try again.');
  }
  if (options.status !== 'ok' || allowed.status !== 'ok' || !allowed.data) return fail('This florist’s Bouquet Maker isn’t on.');
  // Her colours are a way to start — a refused read leaves them out (logged), never blocks.
  return {
    ok: true,
    op: 'open',
    shopName: ((shopRes.data as { business_name: string | null } | null)?.business_name ?? '').trim() || 'the florist',
    logoUrl: await makerShopLogoForOpen((shopRes.data as { logo_url: string | null } | null)?.logo_url),
    floorLogo: makerFloorLogoOn(options.data),
    offer: bouquetOfferOf(options.data),
    mood: mood.status === 'ok' ? mood.data : [],
  };
}
