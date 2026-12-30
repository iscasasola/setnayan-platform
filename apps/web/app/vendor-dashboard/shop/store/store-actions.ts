'use server';

import { MY_QRS_HREF, PROMOTE_HREF } from '@/lib/supplier-qr-codes';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { compOrderRowFor, orderRowFor, paymentRowFor } from '@/lib/order-mint-identity';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { resolveVendorRoleForProfile, canManageVendor } from '@/lib/vendor-role';
import { payPath } from '@/lib/pay-path';
import { railForNewOrder } from '@/lib/rail-for-new-order';
import { PAYMENTS_PAUSED_MESSAGE } from '@/lib/payment-channels';
import { logQueryError } from '@/lib/supabase/error-detect';
import { routes } from '@/lib/routes';
import {
  cleanLayoutRow,
  isLayoutRow,
  isMakerPeriod,
  isMakerStoreTool,
  isPaidStoreTool,
  layoutColumn,
  makerSku,
  MAKER_TRIAL_STARTED_WORDS,
  trialDayWords,
  storeToolOf,
  storeToolSku,
  noCardWords,
  toolRowFor,
  toolStatus,
  withLayoutRow,
  type LayoutRow,
  type PaidStoreTool,
  type StoreLayout,
} from '@/lib/supplier-store';
import { readStoreLayout, readStoreToolFacts } from '@/lib/supplier-store.server';
import { MAKER_NEEDS_PLAN_WORDS, MAKER_RESUBSCRIBE_WORDS, PAID_WIDGET_NEEDS_PLAN_WORDS, PAID_WIDGET_RESUBSCRIBE_WORDS } from '@/lib/special-tools';
import {
  avTemplateOf,
  installedToast,
  payTemplateOf,
  templatePlanItems,
  withAvInstalled,
  withPayInstalled,
  readPlanParts,
  type PlanPart,
} from '@/lib/toolkit-templates';
import { cleanPlanName } from '@/lib/vendor-pay-plans';
import { MAYA_CHANNEL } from '@/lib/maya-checkout';
import { readMakerCardRail, removeShopCard, setMakerRenewal, startCardSave, type CardStep } from '@/lib/maya-vault.server';
import { renewalOffToast } from '@/lib/maker-subscription';
import { siteOrigin } from '@/lib/site-origin';
import { settleMaya } from '@/app/admin/payments/maya';
import { retryMakerRenewalNow } from '@/app/admin/payments/maker-renewals';
import { manilaTodayISO } from '@/lib/event-board';

/**
 * 🛍 THE STORE'S ONE SERVER ACTION (owner 23 Nov 2026; drawing specs `prototypes/supplier_store_graphs_badges_2026-11-23/`).
 *
 * ONE export on purpose: every exported action is one Vercel route and the budget sits at its ceiling
 * (`scripts/lint-server-action-budget.mjs`); the slot was freed by folding the Suggested coverage pair into one.
 *
 *   op=layout        ONE row of the Shop set at once — `row` (graphs · badges · tools), its keys in the new order
 *                    (repeated `key`), and for tools the paid ones taken off (repeated `off`). Add ([+] → Store: the
 *                    list + the new key), remove (the list without it) and reorder (the Edit sheet's Done) are all
 *                    this one write → vendor_profiles.store_layout. `intent` (add · remove · order) only picks the toast.
 *   op=buy           a PAID tool, once: apply-then-pay — a 'submitted' order + a pending payment, then the one pay page.
 *                    The price is the `vendor_billing_catalog` row `vendor_tool_<tool>`; the form sends the tool and the
 *                    pay channel only, never a price. A MAKER (owner 2026-12-01, e3d4af51) also sends `period`
 *                    (month · year) and reads that period's row (`vendor_tool_<tool>` · `vendor_tool_<tool>_year`); it
 *                    may be paid again while a term runs (the next term starts at its end — the database stamps it). Approval needs no hook: the paid order IS the ownership
 *                    (`vendor_store_tool_open`), so a refund takes it back on its own.
 *   op=trial         🆓 a maker's free week (owner 2026-12-01, DECISION_LOG 723109bc): one tap, nothing asked, no card, no
 *                    payment. A ₱0 order of the maker's MONTH SKU marked `trial`, minted settled (`compOrderRowFor`); the
 *                    database ends it at 00:00 Manila on day 8 and allows one per maker per shop. Only on Pro or Ultra,
 *                    only for a maker the shop never held, and only while its month price is on sale (what it costs after).
 *   op=card          💳 a maker kept by card (owner 2026-12-01, 723109bc): act = pay · save · off · on · remove — see `cardOp`.
 *   op=template      🧩 a ready-made template (Toolkit templates, specs 24dcf90c), `of` = pay · av, `key`, `act`:
 *                      install — pay: one new saved plan (`vendor_pay_plans`, the shop's own from then on) holding the
 *                                template's percents and days; av: the card maker's "From a template" row offers it.
 *                                Either way its key goes into `store_layout.templates`. Nothing touches a card.
 *                      remove  — pay: the plan leaves the saved plans (`retired_at`, as Templates' delete does); every
 *                                card keeps its own copy of the payments. The Undo is the caller's window (nothing is
 *                                written until it closes). av: it leaves the card maker's row.
 *                      save    — pay: the installed plan's name and parts, as changed in the plan editor (total 100%).
 *
 * Who: the shop's owner or an admin of it (`canManageVendor`) — an agent or a viewer cannot change the Shop or buy.
 */

export type StoreActionState = { status: 'idle' } | { status: 'ok'; message: string } | { status: 'error'; message: string };

const err = (message: string): StoreActionState => ({ status: 'error', message });
const ok = (message: string): StoreActionState => ({ status: 'ok', message });

const SHOP = routes.vendorDashboard.shop.index();

function generateReferenceCode(): string {
  const arr = new Uint8Array(4);
  crypto.getRandomValues(arr);
  return (
    'SN' +
    Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function revalidateStore() {
  revalidatePath(SHOP);
  revalidatePath(routes.vendorDashboard.shop.store.index());
  revalidatePath(routes.vendorDashboard.shop.badges());
  revalidatePath(routes.vendorDashboard.performance());
  // A QR design installed or removed shows or hides on the My QRs list (also drawn on Promote and the cover's QR sheet).
  revalidatePath(MY_QRS_HREF);
  revalidatePath(PROMOTE_HREF);
}

export async function storeAction(_prev: StoreActionState, formData: FormData): Promise<StoreActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return err('No supplier profile found.');
  const shopId = profile.vendor_profile_id as string;
  const role = await resolveVendorRoleForProfile(supabase, user.id, shopId);
  if (!canManageVendor(role)) return err('Only the owner or an admin of this shop can change it.');

  const admin = createAdminClient();
  const op = String(formData.get('op') ?? '');

  if (op === 'buy') return buyTool(formData, { userId: user.id, shopId, services: (profile.services ?? []) as string[] });
  if (op === 'trial') return startTrial(formData, { userId: user.id, shopId, services: (profile.services ?? []) as string[] });
  if (op === 'card') return cardOp(formData, { userId: user.id, shopId, services: (profile.services ?? []) as string[], name: String(profile.business_name ?? ''), email: user.email ?? null });
  if (op === 'template') return templateOp(formData, shopId);

  if (op !== 'layout') return err('Nothing to do.');
  const row = formData.get('row');
  if (!isLayoutRow(row)) return err('Nothing to do.');
  const keys = cleanLayoutRow(row, formData.getAll('key'));
  const off = row === 'tools' ? cleanLayoutRow('tools', formData.getAll('off')) : [];

  // The other rows are kept as they are: read the column first, so one row's save never resets another's.
  const layout = await readStoreLayout(admin, shopId);
  if (!layout) return err('Couldn’t read your shop just now. Nothing was changed — try again.');
  const next = withLayoutRow(layout, row, keys, off);
  if (!(await saveLayout(admin, shopId, next, 'storeAction.layout'))) return err('Couldn’t save that just now. Try again.');
  revalidateStore();
  return ok(layoutToast(row, String(formData.get('intent') ?? 'order')));
}

/** THE ONE WRITE of `vendor_profiles.store_layout` — op=layout and op=template both go through it. */
async function saveLayout(admin: ReturnType<typeof createAdminClient>, shopId: string, next: StoreLayout, where: string): Promise<boolean> {
  const { error } = await admin.from('vendor_profiles').update({ store_layout: layoutColumn(next) }).eq('vendor_profile_id', shopId);
  if (error) logQueryError(where, error, { vendor_profile_id: shopId });
  return !error;
}

const ADDED: Readonly<Record<LayoutRow, string>> = { graphs: 'On your Analytics', badges: 'On your Shop', tools: 'In Your widgets', qrs: 'On your My QRs' };

function layoutToast(row: LayoutRow, intent: string): string {
  if (intent === 'add') return ADDED[row];
  if (intent === 'remove') return row === 'tools' ? 'Taken off your Shop. It stays yours in the Toolkit.' : row === 'qrs' ? 'Taken off your My QRs. The code still works — install it again any time.' : 'Taken off your Shop';
  return 'Saved';
}

/** 🧩 op=template — install · remove · save a ready-made template (see the header). Never a price, never a card. */
async function templateOp(formData: FormData, shopId: string): Promise<StoreActionState> {
  const of = String(formData.get('of') ?? '');
  const key = String(formData.get('key') ?? '');
  const act = String(formData.get('act') ?? '');
  const pay = of === 'pay' ? payTemplateOf(key) : null;
  const av = of === 'av' ? avTemplateOf(key) : null;
  if (!pay && !av) return err('That template is not in the Toolkit.');
  const supabase = await createClient();
  const admin = createAdminClient();
  const layout = await readStoreLayout(admin, shopId);
  if (!layout) return err('Couldn’t read your shop just now. Nothing was changed — try again.');
  const writeLayout = (templates: typeof layout.templates) => saveLayout(admin, shopId, { ...layout, templates }, 'storeAction.template');

  if (av) {
    if (act !== 'install' && act !== 'remove') return err('Nothing to do.');
    if (!(await writeLayout(withAvInstalled(layout.templates, av.key, act === 'install')))) return err('Couldn’t save that just now. Try again.');
    revalidateTemplates();
    return ok(act === 'install' ? installedToast(av.name) : `${av.name} is removed. Cards that use it keep their settings.`);
  }

  const t = pay!;
  const planId = layout.templates.pay[t.key] ?? null;
  if (act === 'install') {
    const { data, error } = await supabase
      .from('vendor_pay_plans')
      .insert({ vendor_profile_id: shopId, name: t.name, items: templatePlanItems(t) })
      .select('pay_plan_id')
      .single();
    if (error) {
      if (error.code === '23505') return err(`You already have a plan named “${t.name}”. Rename or delete it in Payment Strategies, then install again.`);
      logQueryError('storeAction.templateInstall', error, { vendor_profile_id: shopId, key: t.key });
      return err('Couldn’t install that just now. Nothing was changed — try again.');
    }
    const id = (data as { pay_plan_id: string }).pay_plan_id;
    if (!(await writeLayout(withPayInstalled(layout.templates, t.key, id)))) {
      // Keep the two in step: a plan the Toolkit cannot mark installed is taken back out.
      const back = await supabase.from('vendor_pay_plans').update({ retired_at: new Date().toISOString() }).eq('pay_plan_id', id).eq('vendor_profile_id', shopId);
      if (back.error) logQueryError('storeAction.templateInstallUndo', back.error, { vendor_profile_id: shopId, pay_plan_id: id });
      return err('Couldn’t install that just now. Nothing was changed — try again.');
    }
    revalidateTemplates();
    return ok(installedToast(t.name));
  }
  if (!planId) return err('That plan is not installed.');
  if (act === 'remove') {
    const { data, error } = await supabase
      .from('vendor_pay_plans')
      .update({ retired_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('pay_plan_id', planId)
      .eq('vendor_profile_id', shopId)
      .is('retired_at', null)
      .select('pay_plan_id');
    if (error) logQueryError('storeAction.templateRemove', error, { vendor_profile_id: shopId, key: t.key });
    if (error || !data) return err('Couldn’t remove that just now. Try again.');
    if (!(await writeLayout(withPayInstalled(layout.templates, t.key, null)))) return err('Couldn’t remove that just now. Try again.');
    revalidateTemplates();
    return ok(`${t.name} is removed`);
  }
  if (act === 'save') {
    const name = cleanPlanName(formData.get('name'));
    if (!name) return err('Give the plan a name, up to 60 letters.');
    const parts: PlanPart[] | string = readPlanParts(formData);
    if (typeof parts === 'string') return err(parts);
    const { data, error } = await supabase
      .from('vendor_pay_plans')
      .update({ name, items: templatePlanItems({ ...t, parts }), updated_at: new Date().toISOString() })
      .eq('pay_plan_id', planId)
      .eq('vendor_profile_id', shopId)
      .is('retired_at', null)
      .select('pay_plan_id');
    if (error?.code === '23505') return err(`You already have a plan named “${name}”. Pick another name.`);
    if (error) logQueryError('storeAction.templateSave', error, { vendor_profile_id: shopId, key: t.key });
    if (error || !data || data.length !== 1) return err('Couldn’t save your plan just now. Try again.');
    revalidateTemplates();
    return ok('Saved. Pick it under Pay plan on any card.');
  }
  return err('Nothing to do.');
}

function revalidateTemplates() {
  revalidateStore();
  revalidatePath(routes.vendorDashboard.shop.store.shelf('payment_plans'));
  revalidatePath(routes.vendorDashboard.shop.store.shelf('availability'));
  revalidatePath(routes.vendorDashboard.services());
}

/**
 * 🆓 op=trial — a maker's free week (owner 2026-12-01, DECISION_LOG 4f25fbd1 · af68afbf · 723109bc; drawing specs
 * prototypes/maker_free_trial_card_on_file_2026-12-01 frames 1–2). Nothing is asked and nothing is charged: a ₱0 order
 * of the maker's month SKU, `trial = TRUE`, minted already settled by the server (`compOrderRowFor`, the free-grant
 * door). `vendor_store_tool_open` opens it like any paid term; `orders_stamp_maker_term` ends it at 00:00 Manila on
 * day 8; `orders_one_trial_per_maker` refuses a second one even if two taps race.
 */
async function startTrial(formData: FormData, who: { userId: string; shopId: string; services: string[] }): Promise<StoreActionState> {
  const key = String(formData.get('tool') ?? '');
  if (!isMakerStoreTool(key)) return err('That widget has no free trial.');
  const supabase = await createClient();
  const admin = createAdminClient();
  const facts = await readStoreToolFacts(supabase, admin, who.shopId, who.services, null);
  const state = toolStatus(key, facts);
  if (state.kind === 'unread' || facts.trials === null || facts.trials === undefined) return err('Couldn’t check your widgets just now. Nothing was started — try again.');
  if (state.kind === 'owned') return ok(state.trial ? 'Your free trial is already running.' : 'It is already yours. Open it from Your widgets.');
  if (state.kind === 'resubscribe') return err(`${MAKER_RESUBSCRIBE_WORDS}. Choose a plan first.`);
  if (state.kind === 'pending') return err('Your payment for this widget is in review. It opens once our team confirms it.');
  if (state.kind === 'no_price') return err('This widget’s price is not set yet, so its trial cannot start. Nothing was started.');
  if (state.kind !== 'buy') return err('Nothing to do.');
  if (state.needsPlan) return err(`${MAKER_NEEDS_PLAN_WORDS}. Choose a plan first.`);
  if (state.trial?.kind !== 'available') return err('Your free trial of this maker is used. Pay a month or a year to keep it.');
  const gated = toolRowFor(key, facts)?.status;
  if (gated?.kind === 'no_card') return err(`${noCardWords(gated.category)} Nothing was started.`);

  const sku = makerSku(key, 'month');
  const { data: skuRow } = await admin.from('vendor_billing_catalog').select('title, is_active').eq('sku_code', sku).maybeSingle();
  const catalog = skuRow as { title?: string | null; is_active?: boolean | null } | null;
  if (!catalog || catalog.is_active !== true) return err('This widget is not on sale just now, so its trial cannot start. Nothing was started.');
  const title = catalog.title ?? storeToolOf(key)?.title ?? 'Maker';

  const { error } = await createMoneyWriterClient()
    .from('orders')
    .insert(
      compOrderRowFor(
        { userId: who.userId, eventId: null, vendorProfileId: who.shopId },
        { service_key: sku, description: `${title} — free trial`, reference_code: generateReferenceCode(), trial: true },
      ),
    );
  if (error) {
    if (error.code === '23505') return err('Your free trial of this maker is used. Pay a month or a year to keep it.');
    logQueryError('storeAction.trial', error, { vendor_profile_id: who.shopId, tool: key });
    return err('Couldn’t start your free trial just now. Nothing was charged — try again.');
  }
  revalidateStore();
  revalidatePath(routes.vendorDashboard.shop.store.item('tools', key));
  // A free grant RETURNS — it never reaches the pay page (every-buy-button-lands-on-the-payment-page.test.ts).
  return { status: 'ok', message: MAKER_TRIAL_STARTED_WORDS };
}

async function buyTool(formData: FormData, who: { userId: string; shopId: string; services: string[] }): Promise<StoreActionState> {
  const minted = await mintToolOrder(formData, who, null);
  if ('status' in minted) return minted;
  const { referenceCode } = minted;
  revalidateStore();
  redirect(payPath(referenceCode));
}

type MintedOrder = { orderId: string; referenceCode: string; pricePhp: number; tool: PaidStoreTool };

/**
 * Every check `op=buy` makes, then the order and its pending payment — the ONE mint for a Toolkit purchase. `card`
 * set = a maker kept by card (owner 2026-12-01, 723109bc): the order waits for Maya (`awaiting_payment`, channel
 * maya) instead of going to the pay page, so a card that is not confirmed never reads as "Payment in review".
 */
async function mintToolOrder(
  formData: FormData,
  who: { userId: string; shopId: string; services: string[] },
  card: { channel: string } | null,
): Promise<MintedOrder | StoreActionState> {
  const key = String(formData.get('tool') ?? '');
  if (!isPaidStoreTool(key)) return err('That widget is not sold in the Toolkit.');
  const tool: PaidStoreTool = key;
  const supabase = await createClient();
  const admin = createAdminClient();

  // ── Never charge for what the shop already has (owned, or an order in review), and never sell a widget that would
  //    not work: a bought widget works only on Plus, Pro or Ultra (owner a02673ac) — Free and Verified get the plans door.
  const facts = await readStoreToolFacts(supabase, admin, who.shopId, who.services, null);
  const state = toolStatus(tool, facts);
  // 🛠 A maker is paid a month or a year at a time and works only on Pro or Ultra (owner 2026-12-01, e3d4af51).
  const maker = isMakerStoreTool(tool);
  const period = formData.get('period');
  if (maker && !isMakerPeriod(period)) return err('Choose a month or a year. You have not been charged.');
  if (maker && state.kind === 'owned' && state.trial) {
    // 🆓 The free week asks for nothing (723109bc): paying opens once it ends.
    return err(`Your free trial runs to ${trialDayWords(state.trial.ends)}. You can pay from then — you have not been charged.`);
  }
  if (maker && state.kind === 'owned' && state.renewing) return err('Your next period is in review. It starts once our team confirms it.');
  if (maker && state.kind === 'resubscribe') return err(`${MAKER_RESUBSCRIBE_WORDS}. Choose a plan first — you have not been charged.`);
  if (maker && state.kind === 'buy' && state.needsPlan) return err(`${MAKER_NEEDS_PLAN_WORDS}. Choose a plan first — you have not been charged.`);
  if (state.kind === 'owned' && !maker) return ok('It is already yours. Open it from Your widgets.');
  if (state.kind === 'resubscribe') return err(`It is already yours. ${PAID_WIDGET_RESUBSCRIBE_WORDS}.`);
  if (state.kind === 'buy' && state.needsPlan) return err(`${PAID_WIDGET_NEEDS_PLAN_WORDS}. Choose a plan first — you have not been charged.`);
  if (state.kind === 'pending') return err('Your payment for this widget is in review. It opens once our team confirms it.');
  if (state.kind === 'unread') return err('Couldn’t check your widgets just now. You have not been charged — try again.');
  // 🟢 Never sell a widget no online service card serves (DECISION_LOG 3a2419fd) — it would arrive greyed.
  const gated = toolRowFor(tool, facts)?.status;
  if (gated?.kind === 'no_card') return err(`${noCardWords(gated.category)} You have not been charged.`);

  // ── The authoritative price + is_active, from the admin-managed row. No row, a retired row or no price refuses.
  const sku = maker && isMakerPeriod(period) ? makerSku(tool, period) : storeToolSku(tool);
  const { data: skuRow } = await admin.from('vendor_billing_catalog').select('price_php, is_active, title').eq('sku_code', sku).maybeSingle();
  const row = skuRow as { price_php?: number | string | null; is_active?: boolean | null; title?: string | null } | null;
  const pricePhp = row ? Number(row.price_php) : Number.NaN;
  if (!row || row.is_active !== true || !Number.isFinite(pricePhp) || pricePhp <= 0) {
    return err('This widget’s price is not set yet. You have not been charged.');
  }

  const channel = card ? card.channel : await railForNewOrder(supabase, formData.get('channel'));
  if (!channel) return err(PAYMENTS_PAUSED_MESSAGE);
  const referenceCode = generateReferenceCode();

  const { data: orderRow, error: oErr } = await createMoneyWriterClient()
    .from('orders')
    .insert(
      orderRowFor(
        { userId: who.userId, eventId: null, vendorProfileId: who.shopId },
        {
          service_key: sku,
          description: row.title ?? storeToolOf(tool)?.title ?? 'Widget',
          requested_total_php: pricePhp,
          status: card ? 'awaiting_payment' : 'submitted',
          reference_code: referenceCode,
        },
      ),
    )
    .select('order_id')
    .maybeSingle();
  if (oErr || !orderRow) return err('Could not start the order. Please try again.');
  const orderId = (orderRow as { order_id: string }).order_id;

  const { error: pErr } = await createMoneyWriterClient().from('payments').insert(
    paymentRowFor(
      { userId: who.userId, verifiedOrderId: orderId },
      {
        amount_php: pricePhp,
        channel,
        reference_number: null,
        screenshot_url: null,
        paid_at: manilaTodayISO(),
      },
    ),
  );
  if (pErr) {
    const { error: rbErr } = await createMoneyWriterClient().from('orders').delete().eq('order_id', orderId);
    if (rbErr) console.error('[supabase-error] store-actions: order rollback failed', orderId, rbErr);
    return err('Could not start the payment. Please try again.');
  }
  return { orderId, referenceCode, pricePhp, tool };
}

/**
 * 💳 op=card — a maker kept by card (owner 2026-12-01, DECISION_LOG 723109bc · f22db349; drawing specs
 * prototypes/maker_free_trial_card_on_file_2026-12-01 frames 5, 7, 8). `act`:
 *   pay      — Pay and Save: the browser already turned the card into Maya's one-time `token` (the number never reaches
 *              us); the maker order is minted exactly as op=buy mints it, then the card is linked (3DS while the shop is
 *              here) and the first period charged. Settled by the shipped Maya path; it then renews by itself.
 *   save     — Change / Use another card: link a new card; once verified it replaces the old on every maker.
 *   off · on — Turn off renewal (one tap, open to the end of what was paid, nothing more charged) · Turn it back on.
 *   remove   — Remove the card, only once nothing renews on it.
 *   retry    — 🔁 Try again after a declined renewal (PR C): charge the saved card now, 3DS allowed.
 * 🍎 Web-only like every Toolkit price. Inert while `maya_vault_enabled` is off: pay and save refuse, off/on/remove
 * touch only rows that exist.
 */
async function cardOp(formData: FormData, who: { userId: string; shopId: string; services: string[]; name: string; email: string | null }): Promise<StoreActionState> {
  const act = String(formData.get('act') ?? '');
  const key = String(formData.get('tool') ?? '');
  if (!isMakerStoreTool(key)) return err('Only a maker renews by card.');
  const itemPath = routes.vendorDashboard.shop.store.item('tools', key);

  if (act === 'off' || act === 'on') {
    const res = await setMakerRenewal(who.shopId, key, act === 'on');
    if (res === 'error') return err('Couldn’t change renewal just now. Nothing changed — try again.');
    if (res === 'none') return err('This maker does not renew by card.');
    revalidateStore();
    revalidatePath(itemPath);
    if (act === 'on') return ok('Renewal on. It renews by itself.');
    const facts = await readStoreToolFacts(await createClient(), createAdminClient(), who.shopId, who.services, null);
    const until = facts.heldUntil?.[key];
    return ok(renewalOffToast(until ? `${until}T00:00:00+08:00` : null));
  }
  if (act === 'remove') {
    const res = await removeShopCard(who.shopId);
    if (res === 'renewing') return err('Turn off renewal first. Then you can remove the card.');
    if (res === 'none') return ok('No card is saved.');
    if (res === 'error') return err('Couldn’t remove the card just now. Try again.');
    revalidatePath(itemPath);
    return ok('Card removed.');
  }
  if (act === 'retry') {
    // 🔁 Try again (frames 9, 10; owner f22db349): the supplier is here, so Maya may ask for 3DS. Never a second
    // charge — every earlier attempt is asked about first (lib/maker-renewals.server.ts).
    const res = await retryMakerRenewalNow(who.shopId, key);
    revalidateStore();
    revalidatePath(itemPath);
    if (res.kind === 'redirect') redirect(res.url);
    if (res.kind === 'paid') return ok('Paid. It renews by itself — turn that off anytime on this page.');
    if (res.kind === 'declined') return err('Your card was declined again. Nothing was charged — use another card or pay another way.');
    if (res.kind === 'not_due') return ok('Nothing is due. It is already paid.');
    if (res.kind === 'closed' && res.why === 'rail_off') return err('Card payments are not open just now. Pay another way — nothing was charged.');
    if (res.kind === 'closed' && res.why === 'no_plan') return err(`${MAKER_NEEDS_PLAN_WORDS}. Choose a plan first — nothing was charged.`);
    if (res.kind === 'closed' && res.why === 'not_their_card') return err('This card can’t be charged: whoever added it no longer looks after your shop’s payments. Use another card or pay another way. Nothing was charged.');
    if (res.kind === 'closed') return err('Couldn’t charge your card just now. Nothing was charged — try again.');
    return ok('Checking your payment with Maya. This page updates once it is confirmed.');
  }
  if (act !== 'pay' && act !== 'save') return err('Nothing to do.');

  const token = String(formData.get('token') ?? '').trim();
  if (!token || token.length > 128) return err('Maya could not read that card. Nothing was charged.');
  const rail = await readMakerCardRail();
  if (!rail.open) return err('Card payments are not open just now. Pay by GCash or BDO — nothing was charged.');
  const origin = siteOrigin();

  if (act === 'save') {
    const step = await startCardSave({ shop: { id: who.shopId, name: who.name, email: who.email }, userId: who.userId, paymentTokenId: token, origin, order: null, tool: key });
    return finishCardStep(step, itemPath, 'Card saved. Your makers renew on it.');
  }

  const minted = await mintToolOrder(formData, who, { channel: MAYA_CHANNEL });
  if ('status' in minted) return minted;
  const step = await startCardSave({
    shop: { id: who.shopId, name: who.name, email: who.email },
    userId: who.userId,
    paymentTokenId: token,
    origin,
    order: { orderId: minted.orderId, reference: minted.referenceCode, amountPhp: minted.pricePhp },
    tool: key,
  });
  if (step.kind === 'failed') await closeUnchargedOrder(minted.orderId);
  return finishCardStep(step, itemPath, null);
}

/** A card that never reached a charge leaves no open order behind (nothing was charged, nothing waits). */
async function closeUnchargedOrder(orderId: string): Promise<void> {
  const { data } = await createAdminClient().from('maya_checkouts').select('checkout_id').eq('order_id', orderId).limit(1);
  if ((data ?? []).length) return; // a charge was sent — Maya decides, never us
  const { error } = await createMoneyWriterClient().from('orders').update({ status: 'cancelled' }).eq('order_id', orderId).eq('status', 'awaiting_payment');
  if (error) logQueryError('storeAction.card.close', error, { order_id: orderId });
}

/** Do what Maya's answer asks: its 3DS page, a settle now, or the plain reason. */
async function finishCardStep(step: CardStep, itemPath: string, savedWords: string | null): Promise<StoreActionState> {
  if (step.kind === 'failed') return err(step.message);
  if (step.kind === 'redirect') redirect(step.url);
  revalidateStore();
  revalidatePath(itemPath);
  if (step.kind === 'linked') return ok(savedWords ?? 'Card saved.');
  const settled = await settleMaya({ mayaPaymentId: step.mayaPaymentId, reference: step.reference });
  revalidatePath(itemPath);
  return settled.outcome === 'approved' || settled.outcome === 'already'
    ? ok('Paid. It renews by itself — turn that off anytime on this page.')
    : settled.outcome === 'closed'
      ? err('Your card was declined. Nothing was charged — try another card or pay by GCash or BDO.')
      : ok('Checking your payment with Maya. This page updates once it is confirmed.');
}
