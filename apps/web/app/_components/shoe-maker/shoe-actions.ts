import 'server-only';

/**
 * 👟 THE SHOE MAKER'S SERVER SIDE — NOT an action of its own (owner, 21 Dec 2026: *"make ring maker and other makers
 * live"*; specs SHOE_MAKER_PLAN_2026-12-12 S3). Like the Cake and Gown Makers (`../cake-maker/cake-actions.ts`), every
 * shoe read and write rides the Specialized tools' existing dispatcher, `supplierScan`, as `{ op: 'shoe_tool', input }`.
 * The client calls `shoeAction` from `./shoe-call`.
 *
 *   · `status` — the chat's ＋ tray asks: is this chat's shop's Shoe Maker open, and which side is asking?
 *   · `open`   — the client opens "Design shoes" in their chat: the shop's name and logo, their Mood Board colours.
 *   · `invite` — the shop's "Ask for a shoe design": posts the invite card in its own chat (a verified shop only).
 *   · `options` — Shop › Your widgets › Shoe Maker: is it open for this shop (held, on Pro or Ultra)?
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
import { displayLogoUrl } from '@/lib/uploads';
import { SHOE_INVITE_BODY } from '@/lib/shoe-maker';
import { readShoeMakerOn, readShopShoeToolOpen } from '@/lib/shoe-maker.server';

export type ShoeOpenRead = {
  ok: true;
  op: 'open';
  shopName: string;
  /** The shop's own logo for the maker's corner mark (lib/maker-brand.ts); null = the Setnayan line alone. */
  logoUrl: string | null;
  /** The event's own Mood Board colours, offered before the house list. */
  mood: { hex: string; name: string }[];
};

export type ShoeActionInput = { op: 'status'; threadId: string } | { op: 'open'; threadId: string } | { op: 'invite'; threadId: string } | { op: 'options' };

export type ShoeActionResult = ShoeOpenRead | { ok: true; op: 'invite' } | { ok: true; op: 'options'; shopName: string; locked: boolean } | { ok: true; op: 'status'; on: boolean; side: 'couple' | 'vendor' } | { ok: false; message: string };

const READ_FAILED = 'Couldn’t load this — try again.';
const fail = (message = READ_FAILED) => ({ ok: false as const, message });

export async function runShoeAction(input: ShoeActionInput): Promise<ShoeActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail('Sign in again to use the Shoe Maker.');
  const op = input?.op;

  // ── The shop's own tile ─────────────────────────────────────────────────
  if (op === 'options') {
    const profile = await fetchOwnVendorProfile(supabase, user.id);
    if (!profile) return fail('Only a shop can do this.');
    const allowed = await readShopShoeToolOpen(createAdminClient(), profile.vendor_profile_id);
    if (allowed.status !== 'ok') return fail('Couldn’t load your Shoe Maker — try again.');
    return { ok: true, op, shopName: (profile.business_name ?? '').trim() || 'Your shop', locked: !allowed.data };
  }

  const threadId = String((input as { threadId?: string }).threadId ?? '');
  if (!threadId) return fail();

  // ── The shop's "Ask for a shoe design" ─────────────────────────────────
  if (op === 'invite') {
    const profile = await fetchOwnVendorProfile(supabase, user.id);
    if (!profile) return fail('Only a shop can do this.');
    const shop = profile.vendor_profile_id;
    const admin = createAdminClient();
    const [thread, allowed] = await Promise.all([
      supabase.from('chat_threads').select('thread_id').eq('thread_id', threadId).eq('vendor_profile_id', shop).maybeSingle(),
      readShopShoeToolOpen(admin, shop),
    ]);
    if (thread.error || allowed.status !== 'ok') return fail();
    if (!thread.data) return fail('This chat is not your shop’s.');
    if (!allowed.data) return fail('Your Shoe Maker isn’t on. Get it in the Toolkit.');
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

  if (op !== 'open') return fail();
  // ── The client's side: their own chat with a shoe shop ─────────────────
  const { data: threadRow, error: threadErr } = await supabase.from('chat_threads').select('thread_id, event_id, vendor_profile_id').eq('thread_id', threadId).maybeSingle();
  if (threadErr) {
    logQueryError('shoeAction.thread', threadErr, { thread_id: threadId }, 'graceful_degrade');
    return fail();
  }
  const t = threadRow as { event_id: string | null; vendor_profile_id: string } | null;
  if (!t || !t.event_id) return fail('Open this from your chat with the shop.');
  const admin = createAdminClient();
  const [allowed, mood, shopRes] = await Promise.all([
    readShopShoeToolOpen(admin, t.vendor_profile_id, t.event_id),
    readMoodCakeColours(supabase, t.event_id),
    admin.from('vendor_profiles').select('business_name, logo_url').eq('vendor_profile_id', t.vendor_profile_id).maybeSingle(),
  ]);
  if (allowed.status === 'unread' || mood.status === 'unread' || shopRes.error) {
    if (shopRes.error) logQueryError('shoeAction.open', shopRes.error, { thread_id: threadId }, 'graceful_degrade');
    return fail('Couldn’t open the Shoe Maker — try again.');
  }
  if (allowed.status !== 'ok' || !allowed.data) return fail('This shop’s Shoe Maker isn’t on.');
  const shop = shopRes.data as { business_name: string | null; logo_url: string | null } | null;
  // A stored logo is an `r2://` tag: signed here, never handed to the browser raw. A failed sign leaves the line alone.
  const logoUrl = await displayLogoUrl({ logo_url: shop?.logo_url ?? null }).catch(() => null);
  return {
    ok: true,
    op: 'open',
    shopName: (shop?.business_name ?? '').trim() || 'the shop',
    logoUrl,
    mood: mood.status === 'ok' ? mood.data.map((c) => ({ hex: c.hex, name: c.name })) : [],
  };
}
