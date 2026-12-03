import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { heroMarkSvg } from '@/lib/hero-monogram-data';
import { readHubDraft } from '@/lib/hub-draft-store';
import { overlayHubDraftEvent } from '@/lib/hub-draft';
import { fetchCoupleThreads, fetchThreadById } from '@/lib/chat';
import { readCoupleThreadSupplierNames, nameForThread } from '@/lib/chat-supplier-names';
import { buildCoupleConversationRows, initialsForSupplierName } from '@/lib/conversation-list';
import { interestLabeller } from '@/lib/thread-interest-labels.server';
import { interestChipLabel } from '@/lib/thread-interests';
import { isShareableThread } from '@/lib/service-share-targets';
import { sendChatMessageCore } from '@/lib/chat-send';
import { dayMonthYear } from '@/lib/service-open-bookings';
import {
  LOGO_PRINT_PX,
  logoFileBackground,
  logoFileMark,
  logoFileName,
  logoFileSvg,
} from '@/lib/logo-files';

/**
 * 📤 "YOUR LOGO" — DOWNLOAD IT, SEND IT TO SUPPLIERS (owner 3 Dec 2026; drawing `logo_dashboard_2026-12-03_fable.html`).
 *
 * WHICH LOGO: the one guests see — `heroMarkSvg` on the LIVE event row (the Maker composition first, the upload only
 * while none exists, painted in the reception ink). Never the Maker's unapplied draft: `draftDiffers` only says one
 * is waiting, so the sheet can say "Apply to share the new one".
 *
 * WHO IT GOES TO: the couple's own supplier chats for this event that are open to writing (`isShareableThread`, the
 * same predicate the supplier side's share uses). "Booked" is the couple chat list's OWN stage
 * (`buildCoupleConversationRows`), so the sheet and Messages can never disagree. Names come from the one name reader
 * (`couple_thread_supplier_names`), which honours the anonymity rules. Suppliers the couple added by hand have no
 * Setnayan chat; they are listed so the couple can share the file from the phone.
 *
 * HOW IT IS SENT: the shipped chat send (`sendChatMessageCore`) with the PNG as an ordinary attachment and the note
 * as its words — it judges the file, stores it in the private thread-files bucket and tells the supplier exactly as
 * any chat photo does. No new channel, no email. The PNG is drawn HERE from the live row (`sharp`), so nothing is
 * uploaded from the phone and the file sent is always the logo guests see.
 */

// Not a canonical list (`lint:dup-rule`): the columns this sheet alone draws from.
const LOGO_SHEET_READS =
  'event_id, slug, display_name, event_date, monogram_color, monogram_custom_svg, monogram_uploaded_svg, role_palette, logo_wanted';

type LogoEventRow = {
  event_id: string;
  slug: string | null;
  display_name: string | null;
  event_date: string | null;
  monogram_color: string | null;
  monogram_custom_svg: string | null;
  monogram_uploaded_svg: string | null;
  role_palette: unknown;
  logo_wanted: boolean | null;
};

export type { LogoShareChat, LogoShareManual, LogoSheet, LogoSheetRead, LogoSendResult } from '@/lib/logo-share-types';
import type { LogoSheet, LogoSheetRead, LogoSendResult, LogoShareChat } from '@/lib/logo-share-types';

import { logoInkOf as inkOf } from '@/lib/logo-tile';
const HEX = /^#[0-9a-f]{6}$/i;

async function readLiveRow(supabase: SupabaseClient, eventId: string): Promise<LogoEventRow | null> {
  const { data, error } = await supabase.from('events').select(LOGO_SHEET_READS).eq('event_id', eventId).maybeSingle();
  if (error) {
    logQueryError('logoShare.event', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  return (data as LogoEventRow | null) ?? null;
}

async function readChats(supabase: SupabaseClient, eventId: string): Promise<LogoSheet['chats']> {
  try {
    const all = await fetchCoupleThreads(supabase, eventId);
    const open = all.filter(
      (t) => Boolean(t.vendor_profile_id) && isShareableThread({ inquiry_status: t.inquiry_status ?? null, archived_at: t.archived_at ?? null }),
    );
    if (open.length === 0) return { status: 'ok', rows: [] };
    const ids = open.map((t) => t.thread_id);
    const [names, interestsRes] = await Promise.all([
      readCoupleThreadSupplierNames(supabase, eventId),
      supabase
        .from('thread_service_interests')
        .select('thread_id, category_key, vendor_service_id, created_at')
        .in('thread_id', ids)
        .order('created_at', { ascending: true }),
    ]);
    if (interestsRes.error) logQueryError('logoShare.interests', interestsRes.error, { event_id: eventId }, 'graceful_degrade');
    const interests = (interestsRes.data ?? []) as Array<{ thread_id: string; category_key: string | null; vendor_service_id: string | null }>;
    const label = await interestLabeller(createAdminClient(), interests);
    const categoryOf = new Map<string, string>();
    for (const i of interests) if (!categoryOf.has(i.thread_id) && (i.category_key || i.vendor_service_id)) categoryOf.set(i.thread_id, label(i));

    const displayNames = new Map<string, string>();
    for (const t of open) displayNames.set(t.vendor_profile_id, nameForThread(names, t.thread_id).name);
    // The chat list's own stage — "Booked" here is "Booked" in Messages.
    const rows = await buildCoupleConversationRows({
      supabase,
      eventId,
      threads: open.map((t) => ({
        thread_id: t.thread_id,
        vendor_profile_id: t.vendor_profile_id,
        inquiry_status: t.inquiry_status ?? null,
        updated_at: t.updated_at,
      })),
      displayNames,
      labels: new Map(),
      lastMessages: new Map(),
      unreadThreadIds: new Set(),
      formatTime: () => '',
    } as Parameters<typeof buildCoupleConversationRows>[0]);
    const out: LogoShareChat[] = rows.map((r) => ({
      threadId: r.threadId,
      name: r.displayName,
      initials: r.initials,
      category: categoryOf.get(r.threadId) ?? null,
      booked: r.stage === 'booked' || r.stage === 'completed',
    }));
    // Booked first, then the newest conversation (the read's own order).
    out.sort((a, b) => Number(b.booked) - Number(a.booked));
    return { status: 'ok', rows: out };
  } catch (e) {
    console.error('[logo-share] chats read failed:', e instanceof Error ? e.message : e);
    return { status: 'unreadable' };
  }
}

async function readManual(supabase: SupabaseClient, eventId: string): Promise<LogoSheet['manual']> {
  const [mv, ev] = await Promise.all([
    supabase.from('event_manual_vendors').select('manual_vendor_id, business_name').eq('event_id', eventId),
    supabase.from('event_vendors').select('manual_vendor_id, category').eq('event_id', eventId).not('manual_vendor_id', 'is', null),
  ]);
  if (mv.error) {
    logQueryError('logoShare.manual', mv.error, { event_id: eventId }, 'graceful_degrade');
    return { status: 'unreadable' };
  }
  if (ev.error) logQueryError('logoShare.manualCategory', ev.error, { event_id: eventId }, 'graceful_degrade');
  const catOf = new Map<string, string>();
  for (const r of (ev.data ?? []) as Array<{ manual_vendor_id: string; category: string | null }>) {
    if (r.category && !catOf.has(r.manual_vendor_id)) catOf.set(r.manual_vendor_id, interestChipLabel({ category_key: r.category }));
  }
  const rows = ((mv.data ?? []) as Array<{ manual_vendor_id: string; business_name: string }>).map((r) => ({
    id: r.manual_vendor_id,
    name: r.business_name,
    initials: initialsForSupplierName(r.business_name),
    category: catOf.get(r.manual_vendor_id) ?? null,
  }));
  return { status: 'ok', rows };
}

/** Everything the "Your logo" sheet draws — one call when the sheet opens, so the page under it pays nothing. */
export async function readLogoSheet(supabase: SupabaseClient, eventId: string): Promise<LogoSheetRead> {
  const [live, draft, chats, manual] = await Promise.all([
    readLiveRow(supabase, eventId),
    readHubDraft(supabase as never, eventId).catch(() => null),
    readChats(supabase, eventId),
    readManual(supabase, eventId),
  ]);
  if (!live) return { status: 'unreadable' };
  const ink = inkOf(live);
  const mark = heroMarkSvg(live);
  const drafted = overlayHubDraftEvent(live as unknown as Record<string, unknown>, draft as never) as unknown as LogoEventRow;
  const draftDiffers = heroMarkSvg(drafted) !== mark;
  const colour = live.monogram_color && HEX.test(live.monogram_color) ? live.monogram_color.toLowerCase() : null;
  return {
    status: 'ok',
    slug: live.slug,
    names: live.display_name,
    dateLabel: live.event_date ? dayMonthYear(live.event_date) : null,
    mark,
    fileable: logoFileMark(mark) !== null,
    eventColour: colour,
    fallbackInk: ink,
    draftDiffers,
    chats,
    manual,
  };
}



export const LOGO_SEND_CLOSED = 'This chat is closed, so nothing was posted.';
export const LOGO_SEND_FAILED = 'The connection dropped, so nothing reached their chat.';

/**
 * Post the logo guests see into each picked chat of THIS event. Each thread is checked on the server (it is this
 * event's, and open to writing right now); one that fails never stops the others, and each answer is reported.
 */
export async function sendLogoToChats(
  supabase: SupabaseClient,
  input: { eventId: string; threadIds: readonly string[]; note: string },
): Promise<LogoSendResult> {
  const threadIds = [...new Set(input.threadIds.filter((t) => typeof t === 'string' && t.length > 0))].slice(0, 50);
  if (threadIds.length === 0) return { status: 'error', message: 'Pick a supplier first.' };
  const live = await readLiveRow(supabase, input.eventId);
  if (!live) return { status: 'error', message: 'Your logo could not be read just now. Nothing was sent.' };
  const flat = logoFileMark(heroMarkSvg(live));
  if (!flat) return { status: 'no_logo' };
  const svg = logoFileSvg(flat, { ink: null, fallbackInk: inkOf(live), background: logoFileBackground('png'), size: LOGO_PRINT_PX });
  let png: Buffer;
  try {
    png = await sharp(Buffer.from(svg)).png().toBuffer();
  } catch (e) {
    console.error('[logo-share] render failed:', e instanceof Error ? e.message : e);
    return { status: 'error', message: 'Your logo could not be made into a file just now. Nothing was sent.' };
  }
  const fileName = logoFileName(live.slug, 'png', 'own');
  const note = (input.note ?? '').slice(0, 4000);

  const results: Array<{ threadId: string; ok: true } | { threadId: string; ok: false; reason: string }> = [];
  for (const threadId of threadIds) {
    try {
      const thread = await fetchThreadById(supabase, threadId);
      if (!thread || thread.event_id !== input.eventId) {
        results.push({ threadId, ok: false, reason: LOGO_SEND_CLOSED });
        continue;
      }
      if (!isShareableThread({ inquiry_status: thread.inquiry_status, archived_at: thread.archived_at ?? null })) {
        results.push({ threadId, ok: false, reason: LOGO_SEND_CLOSED });
        continue;
      }
      const file = new File([new Uint8Array(png)], fileName, { type: 'image/png' });
      const sent = await sendChatMessageCore(supabase, { threadId, body: note, attachment: file });
      results.push(sent.ok ? { threadId, ok: true } : { threadId, ok: false, reason: sent.message });
    } catch (e) {
      console.error('[logo-share] send failed:', e instanceof Error ? e.message : e);
      results.push({ threadId, ok: false, reason: LOGO_SEND_FAILED });
    }
  }
  return { status: 'ok', results };
}
