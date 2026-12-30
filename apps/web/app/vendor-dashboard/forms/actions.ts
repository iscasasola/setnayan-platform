'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { parseClientRef } from '@/lib/r2-client-ref';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { clientChangeRefusal, shopFormsRefusal } from '@/lib/vendor-role';
import { asVendorTier, firstPlanWith, tierCaps, TIER_LABEL } from '@/lib/vendor-tier-caps';
import { notifyHostsOfForm } from '@/lib/vendor-forms-on-booking.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { readBookedCardIds, readShopForms } from '@/lib/vendor-forms.server';
import {
  draftItemsOfTemplate,
  formsForThisClient,
  itemRow,
  validateFormDraft,
  type FormDraft,
  type FormItemDraft,
} from '@/lib/vendor-forms';
import { plusGateRefusal } from '@/lib/shop-plus-gate';
import { shopPlusGate } from '@/lib/shop-plus-gate.server';

/**
 * 📋 THE FORM MAKER'S WRITES — ONE dispatcher (THE ONE BUILD · C3 Forms; B2 §2.7).
 *
 * One export, four ops, because every exported server action is one Vercel route and the budget sits at its ceiling
 * (`scripts/lint-server-action-budget.mjs`, same shape as `couple-photo-share-actions.ts`):
 *   • `save`   — title + items + card links in ONE call; item order = list index; an item dropped from the list is
 *                RETIRED (`is_asked = false`), never deleted — a couple may already have answered it.
 *   • `retire` — the form leaves the library (`retired_at`); sends and answers stay.
 *   • `use`    — "Use this": COPIES an admin suggestion into the shop's own form (never a live link — an admin edit
 *                never rewrites the copy, DECISION_LOG 2026-10-28).
 *   • `send`   — "Send to chat": records the send (`event_form_sends`), posts ONE line in the conversation as the
 *                supplier, tells the hosts in the app. 🔑 THE SEND IS THE SUCCESS (the shipped
 *                `sendQuestionsToEvent` rule): a failed line or notice is logged, never reported as a failed send.
 *   • `keep`   — "Save to my library": a form made for one event joins the library (`in_library` → TRUE, never back).
 *   • `plan-retire` — Shop › Templates › Payment Strategies: a saved pay plan leaves the library (`retired_at`); every
 *                card keeps its own payment rows (Card Maker part 4).
 *   • `send` + `again=1` — "Send again" (owner 18 Nov 2026): the SAME send record (the upsert moves `sent_at` only), so
 *                the couple's answers stay on it and their last picks come back ticked; the chat line says so.
 *   • `client` — the forms ONE client may be sent (owner 18 Nov 2026, `formsForThisClient`): the chat's ＋ Form card asks
 *                this, since the cards a client asked about sit on `event_vendors`, which only the service role reads.
 *
 * 📋 PIECE 3a (DECISION_LOG 2026-11-12 "AN EDIT SAVES A NEW FORM"): a `save` whose draft carries `forEventId` is an
 * edit made from a client's page — its FIRST save INSERTS a new form for that event (`for_event_id`,
 * `edited_from_form_id`, `in_library` = the "Also keep in my library" switch); the original and anything already sent
 * stay as they were. Later saves of that sheet update the new row (its id is kept). A form kept out of the library links
 * to no card (it would send itself into other couples' events on booking) — the database refuses it too
 * (migration 20271340142149).
 *
 * Authorisation is RLS's (`vendor_forms_owner_all`, `event_form_sends_vendor_insert`, the same-shop triggers); every
 * write `.select()`s so a write refused to zero rows is never reported as saved. FORM MEDIA BY PLAN is checked here
 * through the ONE caps home (`tierCaps`), never inline. No email (no new emails without the owner's word).
 *
 * 💾 A save never resets the screen: this returns a state, no redirect.
 */

export type FormsActionState =
  | { status: 'idle' }
  | { status: 'saved'; formId: string; message: string }
  | { status: 'sent'; formId: string; message: string }
  | { status: 'retired'; formId: string }
  /** `client`: the form ids this client may be sent (the shop's live forms, narrowed by `formsForThisClient`). */
  | { status: 'client'; formIds: string[] }
  /** `formId` set when the form row exists although a later step failed — the next save updates it, never duplicates. */
  | { status: 'error'; message: string; formId?: string };

const NOT_SAVED = 'We couldn’t save this form. Nothing you typed was lost — please try again.';

async function shopContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Please sign in again.' } as const;
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { error: 'Only a shop keeps forms.' } as const;
  return { supabase, user, profile } as const;
}

/** The plan gate for one draft — the first refused item names the plan it needs. */
async function planRefusal(
  supabase: Awaited<ReturnType<typeof createClient>>,
  vendorProfileId: string,
  items: FormItemDraft[],
): Promise<string | null> {
  const wantsMedia = items.some((i) => i.kind === 'media');
  const wantsVideo = items.some((i) => i.kind === 'video_link');
  if (!wantsMedia && !wantsVideo) return null;
  const { data, error } = await supabase.from('vendor_profiles').select('tier_state').eq('vendor_profile_id', vendorProfileId).maybeSingle();
  if (error) {
    logQueryError('formsAction.planRefusal', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return 'We couldn’t read your plan. Nothing was saved — please try again.';
  }
  const caps = tierCaps(asVendorTier((data as { tier_state: string | null } | null)?.tier_state));
  if (wantsMedia && !caps.formMediaUploads) {
    const plan = firstPlanWith((c) => c.formMediaUploads);
    return `Media files on a form come with ${plan ? TIER_LABEL[plan] : 'a higher plan'}.`;
  }
  if (wantsVideo && !caps.formVideoLinks) {
    const plan = firstPlanWith((c) => c.formVideoLinks);
    return `Video links on a form come with ${plan ? TIER_LABEL[plan] : 'a higher plan'}.`;
  }
  return null;
}

function parseDraft(raw: FormDataEntryValue | null): FormDraft | null {
  if (typeof raw !== 'string') return null;
  try {
    const d = JSON.parse(raw) as Partial<FormDraft>;
    if (typeof d.title !== 'string' || !Array.isArray(d.items)) return null;
    return {
      formId: typeof d.formId === 'string' && d.formId ? d.formId : undefined,
      title: d.title,
      items: d.items as FormItemDraft[],
      serviceIds: Array.isArray(d.serviceIds) ? d.serviceIds.filter((s): s is string => typeof s === 'string') : [],
      forEventId: typeof d.forEventId === 'string' && d.forEventId ? d.forEventId : undefined,
      editedFromFormId: typeof d.editedFromFormId === 'string' && d.editedFromFormId ? d.editedFromFormId : undefined,
      inLibrary: d.inLibrary === false ? false : d.inLibrary === true ? true : undefined,
    };
  } catch {
    return null;
  }
}

export async function formsAction(_prev: FormsActionState, formData: FormData): Promise<FormsActionState> {
  const op = String(formData.get('op') ?? '');
  const ctx = await shopContext();
  if ('error' in ctx) return { status: 'error', message: ctx.error ?? 'Please sign in again.' };
  const { supabase, user, profile } = ctx;
  const shop = profile.vendor_profile_id;
  const path = String(formData.get('return_path') ?? '');

  // Reading which forms a client may be sent (`client`) stays open; writing one, or sending one, is by role.
  if (op !== 'client' && op !== 'send') {
    const refusal = await shopFormsRefusal(supabase, user.id, shop);
    if (refusal) return { status: 'error', message: refusal };
  }

  if (op === 'save') {
    const draft = parseDraft(formData.get('draft'));
    if (!draft) return { status: 'error', message: NOT_SAVED };
    const problems = validateFormDraft(draft);
    if (problems.length) return { status: 'error', message: problems[0]!.message };
    const refusal = await planRefusal(supabase, shop, draft.items);
    if (refusal) return { status: 'error', message: refusal };
    // A media file must be the shop's OWN upload in its forms folder — never a typed URL, never another shop's file.
    for (const it of draft.items) {
      if (it.kind !== 'media') continue;
      if (!it.mediaKeys.every((k) => parseClientRef(k, { prefixes: [`vendors/${shop}/forms/`] }))) {
        return { status: 'error', message: 'A file on this form could not be kept. Upload it again.' };
      }
    }
    const saved = await saveDraft(supabase, shop, draft);
    if ('error' in saved) return { status: 'error', message: saved.error, formId: saved.formId };
    if (path.startsWith('/vendor-dashboard/')) revalidatePath(path);
    const forEvent = Boolean(draft.forEventId);
    return {
      status: 'saved',
      formId: saved.formId,
      message: forEvent ? (draft.inLibrary ? 'Saved for this event · also in your library' : 'Saved for this event') : 'Saved to your library',
    };
  }

  if (op === 'keep') {
    const formId = String(formData.get('form_id') ?? '');
    const { data, error } = await supabase
      .from('vendor_forms')
      .update({ in_library: true, updated_at: new Date().toISOString() })
      .eq('form_id', formId)
      .eq('vendor_profile_id', shop)
      .is('retired_at', null)
      .select('form_id');
    if (error || !data || data.length !== 1) return { status: 'error', message: 'We couldn’t add that form to your library. Please try again.' };
    if (path.startsWith('/vendor-dashboard/')) revalidatePath(path);
    return { status: 'saved', formId, message: 'Saved to your library · reuse it with other clients' };
  }

  if (op === 'retire') {
    const formId = String(formData.get('form_id') ?? '');
    const { data, error } = await supabase
      .from('vendor_forms')
      .update({ retired_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('form_id', formId)
      .eq('vendor_profile_id', shop)
      .select('form_id');
    if (error || !data || data.length !== 1) return { status: 'error', message: 'We couldn’t remove that form. Please try again.' };
    if (path.startsWith('/vendor-dashboard/')) revalidatePath(path);
    return { status: 'retired', formId };
  }

  // 💳 SHOP › TEMPLATES › PAYMENT STRATEGIES (Card Maker part 4) — a saved pay plan leaves the library. It rides THIS
  // dispatcher because Templates is where forms and plans are kept together and the action budget is at its ceiling.
  // Every card keeps its own payment rows (`vendor_service_payment_schedules`); the plan only stops being offered.
  // The Undo is the caller's `deleteWithUndo` window (nothing is written until it closes), so no restore op.
  if (op === 'plan-retire') {
    const planId = String(formData.get('plan_id') ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(planId)) return { status: 'error', message: 'We couldn’t delete that plan. Please try again.' };
    const { data, error } = await supabase
      .from('vendor_pay_plans')
      .update({ retired_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('pay_plan_id', planId)
      .eq('vendor_profile_id', shop)
      .is('retired_at', null)
      .select('pay_plan_id');
    if (error) logQueryError('formsAction.planRetire', error, { vendor_profile_id: shop }, 'graceful_degrade');
    if (error || !data || data.length !== 1) return { status: 'error', message: 'We couldn’t delete that plan. Please try again.' };
    if (path.startsWith('/vendor-dashboard/')) revalidatePath(path);
    return { status: 'retired', formId: planId };
  }

  if (op === 'use') {
    const key = String(formData.get('template_key') ?? '');
    const { data: t, error } = await supabase
      .from('form_templates')
      .select('template_key, title, items')
      .eq('template_key', key)
      .eq('is_active', true)
      .maybeSingle();
    if (error || !t) return { status: 'error', message: 'We couldn’t open that suggestion. Please try again.' };
    const tpl = t as { template_key: string; title: string; items: unknown };
    const items = draftItemsOfTemplate(tpl.items);
    if (items.length === 0) return { status: 'error', message: 'That suggestion has no questions yet.' };
    const saved = await saveDraft(supabase, shop, { title: tpl.title, items, serviceIds: [] }, tpl.template_key);
    if ('error' in saved) return { status: 'error', message: saved.error };
    if (path.startsWith('/vendor-dashboard/')) revalidatePath(path);
    return { status: 'saved', formId: saved.formId, message: 'Added to your library' };
  }

  if (op === 'send') {
    const formId = String(formData.get('form_id') ?? '');
    const eventId = String(formData.get('event_id') ?? '');
    const again = formData.get('again') === '1';
    if (!formId || !eventId) return { status: 'error', message: 'Missing form.' };
    const onlyLooks = await clientChangeRefusal(supabase, user.id, shop, eventId);
    if (onlyLooks) return { status: 'error', message: onlyLooks };
    // 🪪 A ＋ tool needs a verified shop — asked before the form reaches the chat; a refused read refuses too.
    const unverified = plusGateRefusal(await shopPlusGate(supabase, shop));
    if (unverified) return { status: 'error', message: unverified };
    const sent = await sendFormIntoEvent(supabase, { shop, shopName: profile.business_name, formId, eventId, again });
    if ('error' in sent) return { status: 'error', message: sent.error };
    if (path.startsWith('/vendor-dashboard/')) revalidatePath(path);
    return { status: 'sent', formId, message: again ? 'Sent again · their last answers stay ticked' : `Sent to the chat` };
  }

  if (op === 'client') {
    const eventId = String(formData.get('event_id') ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(eventId)) return { status: 'error', message: 'Missing client.' };
    // Scoped to THIS shop on THIS event (the helper's own rule); a refused read is said, never an empty list.
    const [library, booked] = await Promise.all([readShopForms(supabase, shop), readBookedCardIds(createAdminClient(), eventId, shop)]);
    if (library.status !== 'ok' || booked.status !== 'ok') return { status: 'error', message: 'We couldn’t load your forms.' };
    return { status: 'client', formIds: formsForThisClient(library.forms, booked.cardIds).map((f) => f.formId) };
  }

  return { status: 'error', message: 'Unknown action.' };
}

/** One write path for a form + its items + its links (also `use`). */
async function saveDraft(
  supabase: Awaited<ReturnType<typeof createClient>>,
  shop: string,
  draft: FormDraft,
  fromTemplateKey?: string,
): Promise<{ formId: string } | { error: string; formId?: string }> {
  const now = new Date().toISOString();
  const title = draft.title.trim();
  let formId = draft.formId;
  // 📋 Piece 3a: a form kept with one event links to no card (DB-refused too); "Also keep in my library" lifts that.
  const eventOnly = Boolean(draft.forEventId) && draft.inLibrary !== true;
  if (eventOnly) draft = { ...draft, serviceIds: [] };
  if (formId) {
    const { data, error } = await supabase
      .from('vendor_forms')
      // in_library only ever goes ON here — a library form leaves the library by being retired.
      .update(draft.forEventId && draft.inLibrary ? { title, in_library: true, updated_at: now } : { title, updated_at: now })
      .eq('form_id', formId)
      .eq('vendor_profile_id', shop)
      .is('retired_at', null)
      .select('form_id');
    if (error || !data || data.length !== 1) return { error: NOT_SAVED };
  } else {
    const { data, error } = await supabase
      .from('vendor_forms')
      .insert({
        vendor_profile_id: shop,
        title,
        from_template_key: fromTemplateKey ?? null,
        ...(draft.forEventId
          ? { for_event_id: draft.forEventId, edited_from_form_id: draft.editedFromFormId ?? null, in_library: draft.inLibrary === true }
          : {}),
      })
      .select('form_id')
      .single();
    if (error || !data) return { error: NOT_SAVED };
    formId = (data as { form_id: string }).form_id;
    // A NEW form owns no items yet — an item id carried over from the form it was edited from is never re-pointed
    // (that would move the ORIGINAL's question into the copy). Every line is inserted fresh.
    draft = { ...draft, items: draft.items.map(({ id: _id, ...rest }) => rest as FormItemDraft) };
  }

  // Items: the existing rows of this form, then update / insert in list order; retire what left the list.
  const { data: existing, error: exErr } = await supabase
    .from('vendor_questions')
    .select('question_id')
    .eq('vendor_profile_id', shop)
    .eq('form_id', formId)
    .eq('is_asked', true);
  if (exErr) return { error: NOT_SAVED, formId };
  const keep = new Set<string>();
  for (const [i, it] of draft.items.entries()) {
    const base = itemRow(it, i);
    // `is_required` named here on purpose: this save IS the Required switch's handle (gates-have-handles).
    const row = { ...base, is_required: base.is_required, updated_at: now };
    if (it.id) {
      keep.add(it.id);
      const { data, error } = await supabase
        .from('vendor_questions')
        .update(row)
        .eq('question_id', it.id)
        .eq('form_id', formId)
        .select('question_id');
      if (error || !data || data.length !== 1) return { error: NOT_SAVED, formId };
    } else {
      const { error } = await supabase.from('vendor_questions').insert({ ...row, vendor_profile_id: shop, form_id: formId });
      if (error) return { error: NOT_SAVED, formId };
    }
  }
  const dropped = ((existing ?? []) as { question_id: string }[]).map((r) => r.question_id).filter((id) => !keep.has(id));
  if (dropped.length) {
    const { error } = await supabase
      .from('vendor_questions')
      .update({ is_asked: false, updated_at: now })
      .eq('form_id', formId)
      .in('question_id', dropped);
    if (error) return { error: NOT_SAVED, formId };
  }

  // Links: exactly the picked cards.
  const want = new Set(draft.serviceIds);
  const { data: links, error: lErr } = await supabase.from('vendor_form_service_links').select('vendor_service_id').eq('form_id', formId);
  if (lErr) return { error: NOT_SAVED, formId };
  const have = new Set(((links ?? []) as { vendor_service_id: string }[]).map((l) => l.vendor_service_id));
  const add = [...want].filter((s) => !have.has(s));
  const remove = [...have].filter((s) => !want.has(s));
  if (add.length) {
    const { error } = await supabase
      .from('vendor_form_service_links')
      .insert(add.map((vendor_service_id) => ({ form_id: formId, vendor_service_id })));
    if (error) return { error: 'Saved — but a service card could not be linked. Please try again.', formId };
  }
  if (remove.length) {
    const { error } = await supabase.from('vendor_form_service_links').delete().eq('form_id', formId).in('vendor_service_id', remove);
    if (error) return { error: 'Saved — but a service card could not be unlinked. Please try again.', formId };
  }
  return { formId: formId! };
}

/** Send one of the shop's live forms into an event it talks to (the supplier's own session). */
async function sendFormIntoEvent(
  supabase: Awaited<ReturnType<typeof createClient>>,
  args: { shop: string; shopName: string | null; formId: string; eventId: string; again?: boolean },
): Promise<{ ok: true } | { error: string }> {
  const { data: thread, error: tErr } = await supabase
    .from('chat_threads')
    .select('thread_id, event_id, vendor_profile_id')
    .eq('event_id', args.eventId)
    .eq('vendor_profile_id', args.shop)
    .maybeSingle();
  if (tErr) return { error: 'We couldn’t send this form. Please try again.' };
  if (!thread) return { error: 'Start a conversation with this couple first.' };
  const t = thread as { thread_id: string; event_id: string; vendor_profile_id: string };

  const { data: form, error: fErr } = await supabase
    .from('vendor_forms')
    .select('form_id, title')
    .eq('form_id', args.formId)
    .eq('vendor_profile_id', args.shop)
    .is('retired_at', null)
    .maybeSingle();
  if (fErr || !form) return { error: 'That form is not in your library.' };
  const title = (form as { title: string }).title;

  // 1 · the send. Upsert: a re-send moves sent_at only (first_sent_at is the database's).
  const { data: rows, error: sErr } = await supabase
    .from('event_form_sends')
    .upsert(
      {
        event_id: t.event_id,
        form_id: args.formId,
        vendor_profile_id: args.shop,
        thread_id: t.thread_id,
        sent_by: 'supplier',
        sent_at: new Date().toISOString(),
      },
      { onConflict: 'event_id,form_id' },
    )
    .select('form_id');
  if (sErr || !rows || rows.length !== 1) {
    if (sErr) console.error('[formsAction.send] send failed:', sErr.message);
    return { error: 'We couldn’t send this form. Please try again.' };
  }

  // 2 · one line in the conversation, as the supplier.
  const { error: msgError } = await supabase.from('chat_messages').insert({
    thread_id: t.thread_id,
    event_id: t.event_id,
    vendor_profile_id: t.vendor_profile_id,
    // "Send again" keeps the same send, so their answers are still on it: the line says they can re-pick, not restart.
    body: args.again
      ? `I sent you a form again — “${title}”. Your last answers are still ticked; change any you like in your event.`
      : `I sent you a form — “${title}”. Answer it in your event.`,
    sent_as: 'vendor', // "as the supplier" — never derived couple-first (walk 24 Nov 2026)
  });
  if (msgError) console.error('[formsAction.send] line failed:', msgError.message);

  // 3 · tell the hosts, in the app only.
  await notifyHostsOfForm({ eventId: t.event_id, threadId: t.thread_id, shop: args.shop, shopName: args.shopName, title });
  return { ok: true };
}
