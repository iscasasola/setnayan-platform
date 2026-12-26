'use server';

import { revalidatePath } from 'next/cache';
import { isPaidSize } from '@/lib/vendor-tier-caps';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { parseClientRef } from '@/lib/r2-client-ref';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { callerEventFeeBlocksAction } from '@/lib/caller-event-fee-gate.server';
import { sendChatMessageCore } from '@/lib/chat-send';
import { formatCount } from '@/lib/format-number';
import { createHash } from 'node:crypto';
import { r2Copy, r2Delete, r2GetBytes } from '@/lib/r2';
import { randomUUID } from 'node:crypto';
import { parseStoredAsset } from '@/lib/uploads';
import { fileKindOf, readExifTakenAt } from '@/lib/supplier-files';
import { STORAGE_UPGRADE_HREF, isStorageRefusal } from '@/lib/supplier-storage';
import { storageRefusalWords } from '@/lib/supplier-storage.server';
import { canManageVendor, resolveVendorRoleForProfile } from '@/lib/vendor-role';
import { stylistAssetObjectKey } from '@/lib/moodboard-library-key';
import { emitNotification } from '@/lib/notification-emit';
import { FINDABLE_SHOP_GATE } from '@/lib/findable-shop';
import { hostCreditWords, shopCreditWords } from '@/lib/work-credits';
import { mintBookingFeeForBooking } from '@/lib/booking-fee-mint.server';
import { tellCoupleTheBookingIsConfirmed } from '@/lib/couple-booking-confirmed.server';
import { formatPhp } from '@/lib/orders';
import { routes } from '@/lib/routes';

/** Where "move to Supplier Ultra" goes — the shop's Plan, the same page storage sends a shop to. */
const ALBUM_SHARE_UPGRADE_HREF = STORAGE_UPGRADE_HREF;

/**
 * 📁 A SUPPLIER'S FILES FOR ONE EVENT — ONE dispatcher (Piece 3b · DECISION_LOG 2026-11-12), both sides, because every
 * exported server action is one Vercel route and the budget sits at its ceiling (`scripts/lint-server-action-budget.mjs`
 * — raised by ONE for this file, same shape as `couple-photo-share-actions.ts`).
 *
 * Supplier ops (under the shop's own RLS — the database re-checks every rule, migration 20271339773560):
 *   • `known`  — "is this exact file already stored?" by its content hash → the stored copy's id, so the phone SKIPS
 *                the upload and the file becomes a link (one stored copy per photo, never uploaded twice).
 *   • `file`   — file one upload: a photo/video under a QUOTED service, or a document in "This booking". Stores the copy
 *                once (a hash already stored resolves to it — never a second row), then files it.
 *   • `map`    — "From your portfolio": each pick becomes a POINTER (grp linked) to the existing photo — no copy, keeps
 *                its own service. Only the shop's own portfolio / card photos are accepted.
 *   • `albumshare` — 🎬 a Supplier Ultra shares its private album for this event to the event's story (on · off).
 *   • `remove` — a filed row leaves this event (the stored copy stays: it may back other files).
 *   • `tag`    — 🏷 filed photos → the inspirations their card offers (DECISION_LOG 2026-11-14), each pair through the
 *                library's one screened door (`importEditorialMediaToGallery` → `storeScreenedAsset`), landing "Checking".
 *   • `untag`  — 🏷 a tag leaves its inspiration: one never approved is deleted with its copy; an approved one is
 *                RETIRED, never deleted (a couple's saved board keeps it, credited).
 *   • `filechat` — 📥 Piece 3c "File under a service": a photo/video the SHOP sent in this event's chat is filed under a
 *                quoted service. The server reads the chat file's bytes, measures hash + date; bytes already stored are a
 *                link (no copy). New bytes get ONE kept copy in the shop's folder — the chat file itself is deleted by the
 *                90-day chat clean-up, so the filed photo must not lean on it.
 * Couple op:
 *   • `decide` — Show · Hide (one or many, "Approve all") through `couple_decide_supplier_file`, the couple's ONLY write;
 *                then ONE line in the supplier's chat ("Ana & Miguel approved 3 photos · shown on your shop" / "… hid 1
 *                photo · taken off your shop"), private to the shop's owner. 🔑 THE DECISION IS THE SUCCESS: a failed
 *                line is logged, never reported as a failed decision.
 * 🤝 "They worked our event" (`lib/work-credits.ts`), here for the same one-route reason:
 *   • `creditsearch` · `creditadd` · `creditremove` · `creditreview` — the hosts. `creditanswer` · `creditregister` — the shop.
 *   • `creditprice` — both, each their own words.
 *
 * Every write `.select()`s so a write refused to zero rows is never reported as saved.
 */

export type EventFilesState =
  | { status: 'idle' }
  | { status: 'known'; mediaId: string | null }
  | { status: 'done'; message: string; count?: number }
  /** `creditsearch` — shops by name. */
  | { status: 'shops'; shops: ReadonlyArray<{ id: string; name: string; city: string | null }> }
  /** `href` — the way out of a refusal (the Plan, for a file past the plan's storage). */
  | { status: 'error'; message: string; href?: string };

const NOT_SAVED = 'We couldn’t add that file. Nothing was lost — please try again.';
const SHA = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f-]{36}$/i;
/** 🏷 One tag request at most: photos × inspirations (each pair is one screened photo). */
const TAG_MAX_PHOTOS = 12;
const TAG_MAX_PARTS = 6;

export async function eventFilesAction(_prev: EventFilesState, fd: FormData): Promise<EventFilesState> {
  const op = String(fd.get('op') ?? '');
  const eventId = String(fd.get('event_id') ?? '');
  const path = String(fd.get('return_path') ?? '');
  if (!UUID.test(eventId)) return { status: 'error', message: 'Missing event.' };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { status: 'error', message: 'Please sign in again.' };
  const done = (s: EventFilesState): EventFilesState => {
    if (s.status === 'done' && (path.startsWith('/vendor-dashboard/') || path.startsWith('/dashboard/'))) revalidatePath(path);
    return s;
  };

  if (op === 'decide') {
    const decision = String(fd.get('decision') ?? '');
    if (decision !== 'shown' && decision !== 'hidden') return { status: 'error', message: 'Show or hide.' };
    let ids: string[] = [];
    try {
      ids = (JSON.parse(String(fd.get('file_ids') ?? '[]')) as unknown[]).filter((x): x is string => typeof x === 'string' && UUID.test(x));
    } catch {
      ids = [];
    }
    if (ids.length === 0 || ids.length > 200) return { status: 'error', message: 'Pick a photo first.' };
    let n = 0;
    for (const id of ids) {
      const { error } = await supabase.rpc('couple_decide_supplier_file', { p_file_id: id, p_decision: decision });
      if (error) {
        logQueryError('eventFilesAction.decide', error, { event_id: eventId }, 'graceful_degrade');
        return { status: 'error', message: n ? `Saved ${formatCount(n)} — the rest could not be saved. Please try again.` : 'We couldn’t save that. Please try again.' };
      }
      n++;
    }
    await postDecisionLine(supabase, { eventId, fileId: ids[0]!, decision, n, coupleName: String(fd.get('couple_name') ?? '') });
    return done({
      status: 'done',
      count: n,
      message: decision === 'shown' ? `Shown on their shop · ${formatCount(n)}` : 'Taken off their shop',
    });
  }

  // ✓ Today v3 part 3 — the couple answers a wrap-up share for THEIR story (frame 5): Approve all, or Hide some. A hidden
  // photo leaves their story only — the supplier's shop and files are untouched (owner 19 Nov: "only on couple's").
  // The rule is in SQL (`couple_decide_story_photos`, SECURITY DEFINER, couples of this event only).
  if (op === 'storydecide') {
    const decision = String(fd.get('decision') ?? '');
    const shopId = String(fd.get('vendor_profile_id') ?? '');
    if ((decision !== 'approved' && decision !== 'hidden') || !UUID.test(shopId)) return { status: 'error', message: 'Approve or hide.' };
    let fileIds: string[] | null = null;
    if (fd.has('file_ids')) {
      try {
        fileIds = (JSON.parse(String(fd.get('file_ids'))) as unknown[]).filter((x): x is string => typeof x === 'string' && UUID.test(x)).slice(0, 200);
      } catch {
        fileIds = [];
      }
      if (fileIds.length === 0) return { status: 'error', message: 'Pick a photo first.' };
    }
    const { data: n, error } = await supabase.rpc('couple_decide_story_photos', { p_event_id: eventId, p_vendor_profile_id: shopId, p_decision: decision, p_file_ids: fileIds });
    if (error) {
      logQueryError('eventFilesAction.storydecide', error, { event_id: eventId }, 'graceful_degrade');
      return { status: 'error', message: 'We couldn’t save that. Nothing changed — please try again.' };
    }
    const count = typeof n === 'number' ? n : 0;
    return done({ status: 'done', count, message: decision === 'approved' ? `In your story · ${formatCount(count)}` : 'Hidden from your story' });
  }

  // 🤝 They worked our event — the hosts. Every rule (whose event, which days, who may be named) is in `work_credit_host`.
  if (op === 'creditsearch') {
    // Only a host of this event searches here; the names are the ones Find shows anybody.
    const { data: hostRow, error: hostErr } = await supabase
      .from('event_members')
      .select('event_id')
      .eq('event_id', eventId)
      .eq('user_id', user.id)
      .eq('member_type', 'couple')
      .maybeSingle();
    if (hostErr || !hostRow) return { status: 'error', message: hostErr ? 'We couldn’t search right now. Please try again.' : 'Only the hosts can do this.' };
    const q = String(fd.get('q') ?? '').trim().slice(0, 80);
    if (q.length < 2) return { status: 'shops', shops: [] };
    const { data, error } = await createAdminClient()
      .from('vendor_profiles')
      .select('vendor_profile_id, business_name, location_city')
      .ilike('business_name', `%${q.replace(/[\\%_]/g, '\\$&')}%`)
      .match(FINDABLE_SHOP_GATE)
      .order('business_name', { ascending: true })
      .limit(8);
    if (error) {
      logQueryError('eventFilesAction.creditsearch', error, { event_id: eventId }, 'graceful_degrade');
      return { status: 'error', message: 'We couldn’t search right now. Please try again.' };
    }
    return {
      status: 'shops',
      shops: ((data ?? []) as Array<{ vendor_profile_id: string; business_name: string | null; location_city: string | null }>).map((s) => ({
        id: s.vendor_profile_id,
        name: s.business_name?.trim() || 'A supplier',
        city: s.location_city,
      })),
    };
  }
  if (op === 'creditadd' || op === 'creditremove' || op === 'creditreview') {
    const shopId = String(fd.get('vendor_profile_id') ?? '');
    if (!UUID.test(shopId)) return { status: 'error', message: 'Pick a supplier first.' };
    const { data: answer, error } = await supabase.rpc('work_credit_host', { p_event_id: eventId, p_vendor_profile_id: shopId, p_op: op.slice('credit'.length) });
    if (error) logQueryError('eventFilesAction.credit', error, { event_id: eventId, op }, 'graceful_degrade');
    const admin = createAdminClient();
    const { data: shopRow, error: shopErr } = await admin.from('vendor_profiles').select('business_name, user_id').eq('vendor_profile_id', shopId).maybeSingle();
    if (shopErr) logQueryError('eventFilesAction.credit.shop', shopErr, { event_id: eventId }, 'graceful_degrade');
    const said = hostCreditWords(error ? null : (answer as string | null), shopRow?.business_name?.trim() || 'That supplier');
    if (!said.ok) return { status: 'error', message: said.text };
    if (answer === 'added' && shopRow?.user_id) {
      const { data: ev, error: evErr } = await admin.from('events').select('display_name').eq('event_id', eventId).maybeSingle();
      if (evErr) logQueryError('eventFilesAction.credit.event', evErr, { event_id: eventId }, 'graceful_degrade');
      await emitNotification({
        userId: shopRow.user_id as string,
        type: 'work_credit',
        title: 'Did you work this event?',
        body: `${ev?.display_name?.trim() || 'The hosts of an event'} said your shop worked their event. Open it to answer.`,
        relatedUrl: routes.vendorDashboard.customersList(),
        eventId,
      });
    }
    return done({ status: 'done', message: said.text });
  }

  // 💬 The price of a booking registered after the event, when no quote set it: the shop enters it, the hosts say yes or no
  // to that very number, and a shop that thinks its quote is not the price sends it to Setnayan. `work_credit_price` holds
  // who may say what.
  if (op === 'creditprice') {
    const creditId = String(fd.get('credit_id') ?? '');
    const say = String(fd.get('say') ?? '');
    const centavos = Math.round(Number(String(fd.get('price') ?? '').replace(/[₱,\s]/g, '')) * 100);
    if (!UUID.test(creditId)) return { status: 'error', message: 'Reload the page and try again.' };
    const { data: answer, error } = await supabase.rpc('work_credit_price', {
      p_credit_id: creditId,
      p_op: say,
      p_centavos: Number.isFinite(centavos) && centavos > 0 ? centavos : null,
      p_note: String(fd.get('note') ?? '').slice(0, 500) || null,
    });
    if (error) logQueryError('eventFilesAction.creditprice', error, { event_id: eventId }, 'graceful_degrade');
    const admin = createAdminClient();
    const { data: row, error: rowErr } = await admin.from('event_work_credits').select('asked_by, event_id, vendor_profiles(business_name, user_id)').eq('credit_id', creditId).maybeSingle();
    if (rowErr) logQueryError('eventFilesAction.creditprice.row', rowErr, { event_id: eventId }, 'graceful_degrade');
    const owner = row?.vendor_profiles as unknown as { business_name: string | null; user_id: string | null } | null | undefined;
    const name = owner?.business_name?.trim() || 'That supplier';
    const word = error ? null : (answer as string | null);
    const said = say.startsWith('host') ? hostCreditWords(word, name) : shopCreditWords(word);
    if (!said.ok) return { status: 'error', message: said.text };
    if (word === 'price_sent' && row?.asked_by) {
      await emitNotification({
        userId: row.asked_by as string,
        type: 'work_credit',
        title: `Is this the price you agreed with ${name}?`,
        body: `They say ${formatPhp(centavos / 100)}. Say yes or no on your Suppliers page.`,
        relatedUrl: routes.dashboard.vendors.myList(row.event_id as string),
        eventId: row.event_id as string,
      });
    }
    if ((word === 'price_yes' || word === 'price_no') && owner?.user_id) {
      await emitNotification({
        userId: owner.user_id,
        type: 'work_credit',
        title: word === 'price_yes' ? 'The hosts said yes to your price' : 'The hosts say the price is not right',
        body: word === 'price_yes' ? 'You can register the booking now.' : 'Enter the price you agreed on.',
        relatedUrl: routes.vendorDashboard.customersList(),
        eventId: row?.event_id as string,
      });
    }
    return done({ status: 'done', message: said.text });
  }

  // ── the supplier's ops ──────────────────────────────────────────────────
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { status: 'error', message: 'Only a shop files for an event.' };
  const shop = profile.vendor_profile_id;
  // The booking fee unlocks the event (owner, 2026-09-20 · items 5 + 6: the portfolio and the story). What ADDS this
  // shop's work to the event — filing, mapping, a chat file, a tag, the wrap-up, sharing the album ON — waits for the
  // fee. Taking something back (remove · untag · sharing OFF) and the `known` lookup never do.
  const addsToTheEvent =
    op === 'file' ||
    op === 'map' ||
    op === 'filechat' ||
    op === 'tag' ||
    op === 'wrapup' ||
    (op === 'albumshare' && String(fd.get('shared') ?? '') === 'on');
  if (addsToTheEvent) {
    const feeBlocked = await callerEventFeeBlocksAction(supabase, eventId);
    if (feeBlocked) return { status: 'error', message: feeBlocked };
  }

  // 🤝 The shop answers a credit: yes, or no (also to step back from one it accepted). `work_credit_shop` holds the rules.
  if (op === 'creditanswer') {
    const creditId = String(fd.get('credit_id') ?? '');
    const answered = String(fd.get('answer') ?? '');
    if (!UUID.test(creditId) || (answered !== 'accept' && answered !== 'decline')) return { status: 'error', message: 'Say yes or no.' };
    const { data: answer, error } = await supabase.rpc('work_credit_shop', { p_credit_id: creditId, p_op: answered });
    if (error) logQueryError('eventFilesAction.creditanswer', error, { event_id: eventId }, 'graceful_degrade');
    const said = shopCreditWords(error ? null : (answer as string | null));
    if (!said.ok) return { status: 'error', message: said.text };
    if (answer === 'register') return done({ status: 'done', message: said.text });
    const { data: row, error: rowErr } = await createAdminClient().from('event_work_credits').select('asked_by, event_id').eq('credit_id', creditId).maybeSingle();
    if (rowErr) logQueryError('eventFilesAction.creditanswer.asker', rowErr, { event_id: eventId }, 'graceful_degrade');
    if (row?.asked_by) {
      const name = profile.business_name?.trim() || 'A supplier';
      await emitNotification({
        userId: row.asked_by as string,
        type: 'work_credit',
        title: answer === 'accepted' ? `${name} is in your Story` : `${name} is not in your Story`,
        body: answer === 'accepted' ? 'They said yes. They can add their photos, and you choose which ones show.' : 'They said they did not work this event, or took their name off.',
        relatedUrl: routes.dashboard.vendors.myList(row.event_id as string),
        eventId: row.event_id as string,
      });
    }
    return done({ status: 'done', message: said.text });
  }

  // 🤝 "Register this as a booking" — a shop the couple met on Setnayan (`work_credit_register`). The one charge maker opens
  // the bill at this yes; nothing lists the shop until it is settled, and a booking with no fee is listed at once.
  if (op === 'creditregister') {
    const creditId = String(fd.get('credit_id') ?? '');
    if (!UUID.test(creditId)) return { status: 'error', message: 'Reload the page and try again.' };
    const gifts = fd.getAll('gift').filter((g): g is string => typeof g === 'string' && /^[A-Z0-9_]{1,64}$/.test(g));
    const { data: answer, error } = await supabase.rpc('work_credit_register', { p_credit_id: creditId, p_codes: gifts });
    if (error) logQueryError('eventFilesAction.creditregister', error, { event_id: eventId }, 'graceful_degrade');
    const word = error ? null : (answer as string | null);
    if (word !== 'registered' && word !== 'waiting') return { status: 'error', message: shopCreditWords(word).text };
    const admin = createAdminClient();
    const minted = await mintBookingFeeForBooking(admin, { workCreditId: creditId, door: 'work_credit' });
    const { data: now, error: nowErr } = await admin.from('event_work_credits').select('status').eq('credit_id', creditId).maybeSingle();
    if (nowErr) logQueryError('eventFilesAction.creditregister.now', nowErr, { event_id: eventId }, 'graceful_degrade');
    const listed = now?.status === 'booked';
    // Listed at the yes = no fee to wait for: the hosts hear it here, once. With a fee they hear it when it is settled.
    if (listed && word === 'registered' && minted.fee && 'chargeId' in minted.fee) await tellCoupleTheBookingIsConfirmed(admin, minted.fee.chargeId);
    return done({ status: 'done', message: shopCreditWords(listed ? 'booked_now' : word).text });
  }

  if (op === 'known') {
    const sha = String(fd.get('sha256') ?? '');
    if (!SHA.test(sha)) return { status: 'known', mediaId: null };
    const { data } = await supabase.from('supplier_media').select('media_id').eq('vendor_profile_id', shop).eq('content_sha256', sha).maybeSingle();
    return { status: 'known', mediaId: (data as { media_id: string } | null)?.media_id ?? null };
  }

  if (op === 'file') {
    const grp = String(fd.get('grp') ?? '');
    const name = String(fd.get('name') ?? '').trim().slice(0, 200) || 'File';
    const mime = String(fd.get('mime') ?? '').slice(0, 120);
    const size = Number(fd.get('size_bytes') ?? 0);
    const kind = fileKindOf(mime, name);
    const serviceId = String(fd.get('service_id') ?? '');
    if (grp !== 'service' && grp !== 'booking') return { status: 'error', message: NOT_SAVED };
    if (grp === 'service' && kind === 'document') return { status: 'error', message: 'A document goes in This booking, not under a service.' };
    if (grp === 'booking' && kind !== 'document') return { status: 'error', message: 'A photo or a video goes under a quoted service.' };
    if (grp === 'service' && !UUID.test(serviceId)) return { status: 'error', message: 'Pick which quoted service this is for.' };

    let mediaId = String(fd.get('media_id') ?? '');
    let measured: number | null = null;
    if (!UUID.test(mediaId)) {
      const ref = String(fd.get('r2_ref') ?? '');
      const at = parseClientRef(ref, { bucket: 'setnayan-thread-files', prefixes: [`supplier-files/${shop}/`] });
      if (!at) return { status: 'error', message: 'That file could not be kept. Upload it again.' };
      // 🔑 THE SERVER READS THE BYTES ITSELF: the hash and the photo's own date are measured here, never taken from the
      // phone — a phone that lied about either could pad a shop (count one photo twice, or fake an event-day date).
      let sha: string;
      let takenAt: string | null = null;
      try {
        const { bytes } = await r2GetBytes({ bucket: at.bucket, key: at.key });
        sha = createHash('sha256').update(bytes).digest('hex');
        // 💾 The stored size is MEASURED here too — the plan's storage allowance counts it (owner 2026-11-13).
        measured = bytes.byteLength;
        if (kind === 'photo') takenAt = readExifTakenAt(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
      } catch (e) {
        console.error('[eventFilesAction.file] read failed:', e instanceof Error ? e.message : e);
        return { status: 'error', message: 'That file did not finish uploading. Please try again.' };
      }
      if (!SHA.test(sha)) return { status: 'error', message: NOT_SAVED };
      const ins = await supabase
        .from('supplier_media')
        .insert({ vendor_profile_id: shop, content_sha256: sha, r2_ref: ref, mime: mime || 'application/octet-stream', size_bytes: measured ?? (size || null), taken_at: takenAt })
        .select('media_id')
        .single();
      if (ins.data) mediaId = (ins.data as { media_id: string }).media_id;
      else {
        // ONE STORED COPY: the same bytes were already stored, so the object just uploaded is a second copy — remove it.
        await r2Delete({ bucket: at.bucket, key: at.key }).catch(() => undefined);
        // The same bytes are already stored (a race, or the phone skipped `known`) — THAT copy is the one.
        const { data } = await supabase.from('supplier_media').select('media_id').eq('vendor_profile_id', shop).eq('content_sha256', sha).maybeSingle();
        if (!data) {
          if (ins.error) logQueryError('eventFilesAction.store', ins.error, { event_id: eventId }, 'graceful_degrade');
          return { status: 'error', message: NOT_SAVED };
        }
        mediaId = (data as { media_id: string }).media_id;
      }
    }
    const { data, error } = await supabase
      .from('event_supplier_files')
      .insert({
        event_id: eventId,
        vendor_profile_id: shop,
        grp,
        kind,
        vendor_service_id: grp === 'service' ? serviceId : null,
        media_id: mediaId,
        file_name: name,
        size_bytes: size || null,
        mime: mime || null,
      })
      .select('file_id, counts');
    if (error && isStorageRefusal(error.message)) {
      // 💾 Past the plan's storage (the database's backstop). Nothing stored was touched.
      return { status: 'error', message: await storageRefusalWords(createAdminClient(), shop, measured ?? size), href: STORAGE_UPGRADE_HREF };
    }
    if (error || !data || data.length !== 1) {
      if (error) logQueryError('eventFilesAction.file', error, { event_id: eventId }, 'graceful_degrade');
      return {
        status: 'error',
        message: error?.message.includes('quote') ? 'Only a service in this event’s quote can hold photos.' : NOT_SAVED,
      };
    }
    const counted = (data[0] as { counts: boolean }).counts;
    return done({
      status: 'done',
      message: grp === 'booking' ? 'Added to This booking' : counted ? 'Added · waiting for the couple' : 'Already stored · linked, not copied',
    });
  }

  if (op === 'map') {
    let refs: string[] = [];
    try {
      refs = (JSON.parse(String(fd.get('refs') ?? '[]')) as unknown[]).filter((x): x is string => typeof x === 'string').slice(0, 60);
    } catch {
      refs = [];
    }
    if (refs.length === 0) return { status: 'error', message: 'Pick a photo first.' };
    // Only the shop's OWN portfolio and card photos — read back, never trusted from the phone.
    const [profRes, cardsRes] = await Promise.all([
      supabase.from('vendor_profiles').select('portfolio_r2_keys').eq('vendor_profile_id', shop).maybeSingle(),
      supabase.from('vendor_services').select('vendor_service_id, primary_photo_r2_key, showcase_photo_r2_keys').eq('vendor_profile_id', shop),
    ]);
    if (profRes.error || cardsRes.error) return { status: 'error', message: NOT_SAVED };
    const own = new Map<string, string | null>();
    for (const k of (profRes.data as { portfolio_r2_keys: string[] | null } | null)?.portfolio_r2_keys ?? []) own.set(k, null);
    for (const c of (cardsRes.data ?? []) as { vendor_service_id: string; primary_photo_r2_key: string | null; showcase_photo_r2_keys: string[] | null }[]) {
      for (const k of [c.primary_photo_r2_key, ...(c.showcase_photo_r2_keys ?? [])]) if (k) own.set(k, c.vendor_service_id);
    }
    const rows = refs
      .filter((r) => own.has(r))
      .map((r) => ({
        event_id: eventId,
        vendor_profile_id: shop,
        grp: 'linked',
        kind: /\.(mp4|mov|m4v|webm)$/i.test(r) ? 'video' : 'photo',
        vendor_service_id: own.get(r) ?? null,
        portfolio_ref: r,
        file_name: r.split('/').pop()?.slice(0, 200) || 'Portfolio photo',
      }));
    if (rows.length === 0) return { status: 'error', message: 'Those photos are not on your portfolio.' };
    // One pointer per photo per event: a photo already mapped here is not mapped again.
    const { data: had, error: hadErr } = await supabase
      .from('event_supplier_files')
      .select('portfolio_ref')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', shop)
      .eq('grp', 'linked');
    if (hadErr) return { status: 'error', message: NOT_SAVED };
    const already = new Set(((had ?? []) as { portfolio_ref: string }[]).map((h) => h.portfolio_ref));
    const fresh = rows.filter((r) => !already.has(r.portfolio_ref));
    if (fresh.length === 0) return done({ status: 'done', count: 0, message: 'Already linked to this event' });
    const { data, error } = await supabase.from('event_supplier_files').insert(fresh).select('file_id');
    if (error) {
      logQueryError('eventFilesAction.map', error, { event_id: eventId }, 'graceful_degrade');
      return { status: 'error', message: NOT_SAVED };
    }
    return done({ status: 'done', count: (data ?? []).length, message: 'Added · linked, not copied' });
  }

  if (op === 'filechat') {
    const messageId = String(fd.get('message_id') ?? '');
    const serviceId = String(fd.get('service_id') ?? '');
    if (!UUID.test(messageId) || !UUID.test(serviceId)) return { status: 'error', message: 'Pick which quoted service this is for.' };
    // The message: this shop's own, in its thread with THIS event (RLS reads it; the event + shop are re-checked here).
    const { data: msg } = await supabase
      .from('chat_messages')
      .select('message_id, event_id, vendor_profile_id, sender_role, attachment_r2_key, attachment_mime, attachment_name, attachment_size_bytes')
      .eq('message_id', messageId)
      .maybeSingle();
    const m = msg as {
      event_id: string;
      vendor_profile_id: string;
      sender_role: string;
      attachment_r2_key: string | null;
      attachment_mime: string | null;
      attachment_name: string | null;
      attachment_size_bytes: number | null;
    } | null;
    if (!m || m.event_id !== eventId || m.vendor_profile_id !== shop) return { status: 'error', message: 'That file is not in this chat.' };
    if (m.sender_role !== 'vendor') return { status: 'error', message: 'Only your own photos are filed under a service.' };
    const kind = fileKindOf(m.attachment_mime, m.attachment_name ?? '');
    if (kind === 'document') return { status: 'error', message: 'A document goes in This booking, not under a service.' };
    const src = parseStoredAsset(m.attachment_r2_key);
    if (!src || src.kind !== 'r2' || src.bucket !== 'setnayan-thread-files' || !src.key.startsWith('chat/')) {
      return { status: 'error', message: 'That file can no longer be filed. Send it again.' };
    }
    let mediaId: string;
    try {
      const { bytes } = await r2GetBytes({ bucket: src.bucket, key: src.key });
      const sha = createHash('sha256').update(bytes).digest('hex');
      const { data: had } = await supabase.from('supplier_media').select('media_id').eq('vendor_profile_id', shop).eq('content_sha256', sha).maybeSingle();
      if (had) mediaId = (had as { media_id: string }).media_id;
      else {
        const takenAt = kind === 'photo' ? readExifTakenAt(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer) : null;
        const ext = (m.attachment_name ?? '').match(/\.[a-z0-9]{2,5}$/i)?.[0]?.toLowerCase() ?? '';
        const toKey = `supplier-files/${shop}/${eventId}/${randomUUID()}${ext}`;
        await r2Copy({ bucket: src.bucket, fromKey: src.key, toKey });
        const ins = await supabase
          .from('supplier_media')
          .insert({
            vendor_profile_id: shop,
            content_sha256: sha,
            r2_ref: `r2://${src.bucket}/${toKey}`,
            mime: m.attachment_mime || 'application/octet-stream',
            size_bytes: bytes.byteLength, // 💾 measured — the plan's storage allowance counts it
            taken_at: takenAt,
          })
          .select('media_id')
          .single();
        if (ins.error || !ins.data) {
          if (ins.error) logQueryError('eventFilesAction.filechat.store', ins.error, { event_id: eventId }, 'graceful_degrade');
          return { status: 'error', message: NOT_SAVED };
        }
        mediaId = (ins.data as { media_id: string }).media_id;
      }
    } catch (e) {
      console.error('[eventFilesAction.filechat] read failed:', e instanceof Error ? e.message : e);
      return { status: 'error', message: 'That file could not be read just now. Please try again.' };
    }
    const { data, error } = await supabase
      .from('event_supplier_files')
      .insert({
        event_id: eventId,
        vendor_profile_id: shop,
        grp: 'service',
        kind,
        vendor_service_id: serviceId,
        media_id: mediaId,
        chat_message_id: messageId,
        file_name: m.attachment_name?.slice(0, 200) || (kind === 'video' ? 'Video' : 'Photo'),
        size_bytes: m.attachment_size_bytes,
        mime: m.attachment_mime,
      })
      .select('file_id');
    if (error && isStorageRefusal(error.message)) {
      return {
        status: 'error',
        message: await storageRefusalWords(createAdminClient(), shop, m.attachment_size_bytes ?? 0),
        href: STORAGE_UPGRADE_HREF,
      };
    }
    if (error || !data || data.length !== 1) {
      if (error) logQueryError('eventFilesAction.filechat', error, { event_id: eventId }, 'graceful_degrade');
      return { status: 'error', message: error?.message.includes('quote') ? 'Only a service in this event’s quote can hold photos.' : NOT_SAVED };
    }
    return done({ status: 'done', message: 'Filed under the service' });
  }

  if (op === 'albumshare') {
    // 🎬 A Supplier Ultra shares its private album for this event to the event's story (owner 2026-11-13, specs
    // DECISION_LOG "Supplier Ultra shares its album" · "Ultra album share — default"). OFF by default; the switch and
    // the one-time ask after the event both land here, and either answer stamps `asked_at` so the ask is never repeated.
    // Turning it ON needs Supplier Ultra (read now, under the shop's own session); turning it OFF is always allowed.
    // The story reads the plan again at render, so a shop that moves down stops showing without touching this row.
    const want = String(fd.get('shared') ?? '');
    if (want !== 'on' && want !== 'off') return { status: 'error', message: 'On or off.' };
    if (!canManageVendor(await resolveVendorRoleForProfile(supabase, user.id, shop))) {
      return { status: 'error', message: 'Only the shop’s owner can share its album.' };
    }
    if (want === 'on') {
      const { data: plan, error: planErr } = await supabase.from('vendor_profiles').select('tier_state').eq('vendor_profile_id', shop).maybeSingle();
      if (planErr || !plan) return { status: 'error', message: 'We couldn’t check your plan just now. Nothing changed — please try again.' };
      if (!isPaidSize((plan as { tier_state: string | null }).tier_state)) {
        return { status: 'error', message: 'Sharing your album to the event’s story comes with Plus, Pro and Ultra.', href: ALBUM_SHARE_UPGRADE_HREF };
      }
    }
    const now = new Date().toISOString();
    const { data, error } = await supabase
      .from('vendor_event_album_shares')
      .upsert({ vendor_profile_id: shop, event_id: eventId, shared: want === 'on', asked_at: now, updated_at: now }, { onConflict: 'vendor_profile_id,event_id' })
      .select('shared');
    if (error || !data || data.length !== 1) {
      if (error) console.error('[supabase-error] app/_actions/event-files-actions.ts · from:vendor_event_album_shares.upsert', error);
      return { status: 'error', message: 'We couldn’t change sharing just now. Nothing changed — please try again.' };
    }
    return done({ status: 'done', message: want === 'on' ? 'Shared to the event’s story' : 'Your album is private again' });
  }

  // ── ✓ THE WRAP-UP (Today v3 part 3, owner 19 Nov 2026, drawing V3 · 1): ONE tap does it all — the ticked photos to
  // the couple's story (kept on every plan; shown only on Supplier Ultra), the starred ones to Inspiration, the event
  // recorded as wrapped up, and the service marked delivered (the shipped `vendorMarkServiceComplete`, last, which
  // redirects to Today). Nothing is removed. A failure before the delivered step is said, and nothing is marked.
  if (op === 'wrapup') {
    if (!canManageVendor(await resolveVendorRoleForProfile(supabase, user.id, shop))) {
      return { status: 'error', message: 'Only the shop’s owner can confirm this event.' };
    }
    const ids = (k: string) => {
      try {
        return [...new Set((JSON.parse(String(fd.get(k) ?? '[]')) as unknown[]).filter((x): x is string => typeof x === 'string' && UUID.test(x)))].slice(0, 201);
      } catch {
        return [];
      }
    };
    const ticked = ids('file_ids');
    const starred = ids('star_ids').filter((id) => ticked.includes(id));
    if (ticked.length > 200) return { status: 'error', message: 'Up to 200 photos at a time.' };
    if (ticked.length) {
      const { data: mine, error: mineErr } = await supabase
        .from('event_supplier_files')
        .select('file_id')
        .eq('event_id', eventId)
        .eq('vendor_profile_id', shop)
        .eq('kind', 'photo')
        .in('file_id', ticked);
      if (mineErr || !mine || mine.length !== ticked.length) return { status: 'error', message: 'A photo is not in this event’s Files. Nothing was shared.' };
      const share = await supabase
        .from('event_supplier_story_shares')
        .upsert(ticked.map((file_id) => ({ file_id, event_id: eventId, vendor_profile_id: shop, shared_by: user.id })), { onConflict: 'file_id', ignoreDuplicates: true });
      if (share.error) {
        logQueryError('eventFilesAction.wrapup share', share.error, { event_id: eventId }, 'graceful_degrade');
        return { status: 'error', message: 'We couldn’t share the photos just now. Nothing was marked — please try again.' };
      }
    }
    const slot = String(fd.get('slot') ?? '');
    if (starred.length && /^[a-z0-9_]{1,60}$/.test(slot)) {
      const { importEditorialMediaToGallery } = await import('@/app/vendor-dashboard/moodboard-library/actions');
      const rights = String(fd.get('rights') ?? '') === '1';
      for (const fileId of starred.slice(0, TAG_MAX_PHOTOS)) {
        // A refused tag never blocks the wrap-up — the photo still goes to the event; its tag says why on Files.
        await importEditorialMediaToGallery({ eventFileId: fileId, slotKey: slot, rightsWarranted: rights }).catch(() => undefined);
      }
    }
    const wrap = await supabase
      .from('supplier_event_wrap_ups')
      .upsert({ event_id: eventId, vendor_profile_id: shop, wrapped_by: user.id, photos_shared: ticked.length }, { onConflict: 'event_id,vendor_profile_id', ignoreDuplicates: true });
    if (wrap.error) {
      logQueryError('eventFilesAction.wrapup record', wrap.error, { event_id: eventId }, 'graceful_degrade');
      return { status: 'error', message: 'Your photos are shared, but we couldn’t finish. Please press Confirm again.' };
    }
    const complete = new FormData();
    complete.set('event_id', eventId);
    complete.set('return_to', '/vendor-dashboard');
    const { vendorMarkServiceComplete } = await import('@/app/vendor-dashboard/clients/[eventId]/actions');
    await vendorMarkServiceComplete(complete);
    return done({ status: 'done', message: 'Delivered · photos shared' });
  }

  // ── 🏷 Inspiration tags (DECISION_LOG 2026-11-14) — a filed photo tagged to the parts its card offers ──────────
  if (op === 'tag') {
    const parse = (k: string, re: RegExp, max: number) => {
      try {
        const xs = (JSON.parse(String(fd.get(k) ?? '[]')) as unknown[]).filter((x): x is string => typeof x === 'string' && re.test(x));
        return [...new Set(xs)].slice(0, max + 1);
      } catch {
        return [];
      }
    };
    const fileIds = parse('file_ids', UUID, TAG_MAX_PHOTOS);
    const slots = parse('slots', /^[a-z0-9_]{1,60}$/, TAG_MAX_PARTS);
    if (fileIds.length === 0 || slots.length === 0) return { status: 'error', message: 'Pick a photo and an inspiration first.' };
    if (fileIds.length > TAG_MAX_PHOTOS || slots.length > TAG_MAX_PARTS) {
      return { status: 'error', message: `Tag up to ${formatCount(TAG_MAX_PHOTOS)} photos to ${formatCount(TAG_MAX_PARTS)} inspirations at a time.` };
    }
    // The photos must be THIS event's, under the shop's own RLS — the library door re-proves the rest.
    const { data: mine, error: mineErr } = await supabase
      .from('event_supplier_files')
      .select('file_id')
      .eq('event_id', eventId)
      .eq('vendor_profile_id', shop)
      .in('file_id', fileIds);
    if (mineErr || !mine || mine.length !== fileIds.length) return { status: 'error', message: 'That photo is not in this event’s Files.' };
    const rights = String(fd.get('rights') ?? '') === '1';
    // Heavy (screen · watermark · store · scan) — loaded only when a tag is made.
    const { importEditorialMediaToGallery } = await import('@/app/vendor-dashboard/moodboard-library/actions');
    let n = 0;
    let refusal: string | null = null;
    for (const fileId of fileIds) {
      for (const slotKey of slots) {
        try {
          await importEditorialMediaToGallery({ eventFileId: fileId, slotKey, rightsWarranted: rights });
          n++;
        } catch (e) {
          refusal ??= e instanceof Error && e.message ? e.message : 'We couldn’t tag that photo just now.';
        }
      }
    }
    if (n === 0) return { status: 'error', message: refusal ?? 'We couldn’t tag that photo just now.' };
    return done({
      status: 'done',
      count: n,
      message: refusal ? `Tagged ${formatCount(n)} · the rest: ${refusal}` : `Tagged · Setnayan is checking ${n === 1 ? 'it' : 'them'}`,
    });
  }

  if (op === 'untag') {
    const assetId = String(fd.get('asset_id') ?? '');
    if (!UUID.test(assetId)) return { status: 'error', message: 'Pick a tag first.' };
    // event_file_id is the service role's alone (migration 20271345380761) — read there, scoped to this shop.
    const admin = createAdminClient();
    const { data: row } = await admin
      .from('moodboard_library_assets')
      .select('asset_id, vendor_profile_id, event_file_id, approved_at, storage_path, uploaded_by')
      .eq('asset_id', assetId)
      .eq('vendor_profile_id', shop)
      .maybeSingle();
    const fileId = (row as { event_file_id: string | null } | null)?.event_file_id ?? null;
    if (!fileId) return { status: 'error', message: 'That tag is already gone.' };
    const { data: own } = await supabase.from('event_supplier_files').select('file_id').eq('file_id', fileId).eq('event_id', eventId).eq('vendor_profile_id', shop).maybeSingle();
    if (!own) return { status: 'error', message: 'That photo is not in this event’s Files.' };
    // A tag never approved was never in front of a couple: it is DELETED, with its stored copy. 🔑 An approved one is
    // RETIRED, never deleted (ruling 6): a couple may have saved it, and their board tile cascades on a delete.
    const r = row as { approved_at: string | null; storage_path: string | null; uploaded_by: string | null };
    if (!r.approved_at) {
      const { data, error } = await admin
        .from('moodboard_library_assets')
        .delete()
        .eq('asset_id', assetId)
        .eq('vendor_profile_id', shop)
        .is('approved_at', null)
        .select('asset_id');
      if (error || !data || data.length !== 1) {
        if (error) logQueryError('eventFilesAction.untag.pending', error, { event_id: eventId }, 'graceful_degrade');
        return { status: 'error', message: 'We couldn’t remove that tag. Please try again.' };
      }
      const key = r.storage_path && r.uploaded_by ? stylistAssetObjectKey(r.storage_path, r.uploaded_by) : null;
      if (key) await admin.storage.from('moodboard-library').remove([key]);
    } else {
      const { data, error } = await admin
        .from('moodboard_library_assets')
        .update({ retired_at: new Date().toISOString() })
        .eq('asset_id', assetId)
        .eq('vendor_profile_id', shop)
        .is('retired_at', null)
        .select('asset_id');
      if (error || !data || data.length !== 1) {
        if (error) logQueryError('eventFilesAction.untag', error, { event_id: eventId }, 'graceful_degrade');
        return { status: 'error', message: 'We couldn’t remove that tag. Please try again.' };
      }
    }
    return done({ status: 'done', message: 'Taken out of that inspiration · the photo stays in Files' });
  }

  if (op === 'remove') {
    const fileId = String(fd.get('file_id') ?? '');
    const { data, error } = await supabase.from('event_supplier_files').delete().eq('file_id', fileId).eq('vendor_profile_id', shop).select('file_id');
    if (error || !data || data.length !== 1) return { status: 'error', message: 'We couldn’t remove that file. Please try again.' };
    return done({ status: 'done', message: 'Removed from this event' });
  }

  return { status: 'error', message: 'Unknown action.' };
}

/** The decision's one line in the supplier's chat — private to the shop's owner (supplier side only). */
async function postDecisionLine(
  supabase: Awaited<ReturnType<typeof createClient>>,
  args: { eventId: string; fileId: string; decision: 'shown' | 'hidden'; n: number; coupleName: string },
): Promise<void> {
  try {
    const { data: f } = await supabase.from('event_supplier_files').select('vendor_profile_id').eq('file_id', args.fileId).maybeSingle();
    const shop = (f as { vendor_profile_id: string } | null)?.vendor_profile_id;
    if (!shop) return;
    const { data: t } = await supabase.from('chat_threads').select('thread_id').eq('event_id', args.eventId).eq('vendor_profile_id', shop).maybeSingle();
    const threadId = (t as { thread_id: string } | null)?.thread_id;
    if (!threadId) return;
    // The owner's uid is read with the service role, scoped to THIS shop (a couple has no read of vendor_profiles.user_id).
    const { data: owner } = await createAdminClient().from('vendor_profiles').select('user_id').eq('vendor_profile_id', shop).maybeSingle();
    const who = args.coupleName.trim() || 'The couple';
    const photos = `${formatCount(args.n)} photo${args.n === 1 ? '' : 's'}`;
    const body = args.decision === 'shown' ? `${who} approved ${photos} · shown on your shop` : `${who} hid ${photos} · taken off your shop`;
    const r = await sendChatMessageCore(supabase, {
      threadId,
      body,
      privateTo: (owner as { user_id: string | null } | null)?.user_id ?? null,
    });
    if (r && typeof r === 'object' && 'error' in r && r.error) console.error('[eventFilesAction.decide] line failed:', r.error);
  } catch (e) {
    console.error('[eventFilesAction.decide] line failed:', e instanceof Error ? e.message : e);
  }
}
