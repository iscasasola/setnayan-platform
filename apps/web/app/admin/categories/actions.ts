'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { GLOBAL_SETTINGS_TAGS } from '@/lib/global-settings-tags';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { normalizeIconName } from '@/lib/taxonomy-icon-name';
import { validateReorder, computeReorder } from '@/lib/taxonomy-studio-order';
import {
  VALID_PHOTO,
  addOptionCore,
  removeOptionCore,
  updateLeafCore,
  updateOptionCore,
} from '@/lib/refinements-mutations';
import {
  addLeafAttributeField,
  addLeafAttributeOption,
  relabelLeafAttributeField,
  retireLeafAttributeField,
  retireLeafAttributeOption,
  type LeafAttributeMap,
  type SchemaMutationResult,
} from '@/lib/leaf-attribute-schema';
import {
  setWeddingTypeStatusCore,
  setWeddingTypeThresholdCore,
  LAUNCH_STATUSES,
  type LaunchStatus,
} from '@/lib/wedding-types-mutations';
import {
  createEventTypeCore,
  updateEventTypeCore,
  setEventTypeForWhomCore,
  setEventTypeEnabledCore,
  retireEventTypeCore,
  unretireEventTypeCore,
} from '@/lib/event-types-mutations';
import { FAITH_REGISTRY } from '@/lib/faith-registry';
import { logQueryError } from '@/lib/supabase/error-detect';
import { secondaryTilesVerdict } from './_components/model';
import { formatCount } from '@/lib/format-number';
import { addCategoryCore, addServiceCore, moveServiceCore, slugify } from './_components/taxonomy-writes';
import { recordCollectedTradePhrase } from '@/lib/service-trade-aliases-db';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import {
  ADMIN_SERVICE_REQUESTS_HREF,
  decisionProblem,
  isDecisionChoice,
  sameNameKey,
  STATUS_FOR_CHOICE,
  type DecisionChoice,
} from '@/lib/service-requests';
import {
  cardsFollowingRequests,
  moveCardsToService,
  saveDecidedSearchWords,
  type DecidedRequest,
} from '@/lib/service-requests-decide.server';
import { CATEGORIES_PATH, backHref, type BackState } from './_components/back';
import { workBackHref, workReturnTo } from '@/lib/admin/supplier-work';
import { isHubToolTemplate, parseHubToolsSave, type HubToolTemplate } from '@/lib/hub-tools';
import { clearHomeShelf } from '@/lib/home-shelf-clear';
import { AdminAreaRefusal, requireAdminCan } from '@/lib/admin/can.server';
import { getTaxonomy } from '@/lib/taxonomy-db';
import { deletionWouldBreakCoupleLinks } from '@/lib/vendor-category-taxonomy';
import { VENDOR_CATEGORY_LABEL } from '@/lib/vendors';
import { tellAsksTheTypeIsReady } from '@/lib/event-type-requests.server';

const BASE = CATEGORIES_PATH;
/** The onboarding read path (getOnboardingRefinements is DB-first) renders here —
 *  revalidate it alongside the categories page so a refinement edit shows up live. */
const ONBOARDING_PATH = '/onboarding/wedding';
/** The vendor form that renders these leaf refinements (fetchSchemaWithSharedGroups
 *  is a server read) — revalidate it so a schema edit surfaces to vendors live. */
const VENDOR_ATTR_PATH = '/vendor-dashboard/attributes';

/** JSON result for the page's in-place actions — they cannot redirect (they fire
 *  from `useTransition`, not a form navigation), so they hand the client a
 *  `{ ok }` / `{ error }` shape and the client calls `router.refresh()`. */
export type StudioActionResult = { ok: true; message: string } | { ok: false; error: string };

// A sample photo must be a /public image path or an r2:// ref — never arbitrary
// text (a tampered POST cannot inject a `url(…)` background). The ONE copy of
// that rule lives in lib/refinements-mutations.ts (VALID_PHOTO, imported below).

const SAFE_ANCHOR = /[^a-z0-9_-]/g;

/**
 * Redirect back to the panel the form was submitted from. Reads the hidden
 * `_list` / `_open` / `_q` / `_show` fields every form carries (`<BackFields>`,
 * see `_components/back.ts`). `override.anchor` lets actions that KNOW the
 * destination land there instead: a `t-<category>` anchor opens that
 * category's panel, an `f-<group>` anchor opens the group's panel, and
 * `override.show` keeps (or leaves) a Show ▾ filter such as Unfiled.
 */
function redirectBack(
  formData: FormData,
  kind: 'ok' | 'error',
  msg: string,
  override?: { anchor?: string; show?: BackState['show']; open?: string },
): never {
  const anchor = (override?.anchor ?? '').replace(SAFE_ANCHOR, '').slice(0, 80);
  const next: Partial<BackState> = {};
  if (anchor.startsWith('t-')) next.open = `c:${anchor.slice(2)}`;
  if (anchor.startsWith('f-')) next.open = `g:${anchor.slice(2)}`;
  if (override?.show !== undefined) next.show = override.show;
  if (override?.open) next.open = override.open;
  // ➕ A form posted from ADMIN › WORK (admin supplier slice, owner 2026-10-28 — "done in its row, no jumping") carries
  // `return_to`: it lands back on Work with the outcome, never on this page. Only a Work address is honoured.
  const returnTo = workReturnTo(formData.get('return_to'));
  if (returnTo) redirect(workBackHref(returnTo, kind === 'ok' ? 'type-added' : 'refused', msg));
  redirect(backHref(formData, kind, msg, next));
}

/**
 * A8·L-8: "hide for everyone · combine · retire" is Catalogue · Escalated
 * (lib/admin/areas.ts `ADMIN_AREA_LIST`). Asked before any read or write; a
 * refusal lands back on the page as a plain sentence, never a crash.
 */
async function requireCatalogueEscalated(formData: FormData): Promise<void> {
  try {
    await requireAdminCan('catalogue', 'escalated');
  } catch (err) {
    if (err instanceof AdminAreaRefusal) redirectBack(formData, 'error', err.message);
    throw err;
  }
}


/**
 * Defense-in-depth admin gate (the /admin layout already 404s non-admins;
 * server actions re-check). Mirrors /admin/songs + /admin/pricing. Returns the
 * acting user so writes can stamp `admin_audit_log.actor_user_id`.
 */
async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: me } = await supabase
    .from('users')
    .select('is_internal, is_team_member, account_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!(me?.is_internal || me?.is_team_member || me?.account_type === 'admin')) {
    throw new Error('Forbidden');
  }
  return user;
}

/**
 * Admin: update a `planning_deadlines` row's offset (the recommended lock-by
 * deadline the Home reminders read). It asks `requireAdmin()` like every other
 * action here, and the row rules stand behind it. An UPDATE that matches no row
 * is not an error to Postgres, so the row is read back: "Deadline saved." is
 * said only when one changed.
 */
export async function updatePlanningDeadline(formData: FormData) {
  await requireAdmin();
  const deadlineId = formData.get('deadline_id');
  const offsetValue = Number(formData.get('offset_value'));
  const offsetUnit = formData.get('offset_unit');

  if (typeof deadlineId !== 'string' || !deadlineId) {
    throw new Error('Missing deadline_id');
  }
  if (!Number.isInteger(offsetValue) || offsetValue < 0) {
    throw new Error('Offset must be a non-negative whole number');
  }
  if (offsetUnit !== 'day' && offsetUnit !== 'week' && offsetUnit !== 'month') {
    throw new Error('Invalid offset unit');
  }

  const supabase = await createClient();
  const { data: saved, error } = await supabase
    .from('planning_deadlines')
    .update({
      offset_value: offsetValue,
      offset_unit: offsetUnit,
      updated_at: new Date().toISOString(),
    })
    .eq('deadline_id', deadlineId)
    .select('deadline_id');

  if (error) {
    console.error('[admin/categories] planning deadline not saved:', error.message);
    redirectBack(formData, 'error', 'Couldn’t save the deadline. Nothing changed. Try again.');
  }
  if (!saved?.length) {
    redirectBack(formData, 'error', 'That deadline is no longer there, so nothing was saved. Reload the page.');
  }

  revalidatePath(BASE);
  redirectBack(formData, 'ok', 'Deadline saved.');
}

/**
 * Admin: set (upsert) the platform last-minute START for a category — the month
 * before the wedding when "last-minute" begins for that category's services
 * (Setnayan AI §4). Writes a `planning_deadlines` row with
 * kind='last_minute_start', scope='category', ref_key = plan-group id. No row =
 * dormant (the whole last-minute mechanic does nothing until a START is set, so
 * this is the on-switch). Audit-logged; the marketplace reads it live.
 */
export async function setLastMinuteStart(formData: FormData) {
  const user = await requireAdmin();
  const refKey = String(formData.get('ref_key') ?? '').trim();
  const label = String(formData.get('label') ?? '').trim() || null;
  const months = Number(formData.get('months'));
  if (!refKey) throw new Error('Missing ref_key');
  if (!Number.isInteger(months) || months < 0 || months > 60) {
    redirectBack(formData, 'error', 'Last-minute start must be a whole number of months (0–60).');
  }
  const admin = createAdminClient();
  const { error } = await admin.from('planning_deadlines').upsert(
    {
      kind: 'last_minute_start',
      ref_key: refKey,
      scope: 'category',
      label,
      offset_value: months,
      offset_unit: 'month',
      is_active: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'kind,ref_key,scope' },
  );
  if (error) redirectBack(formData, 'error', error.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.set_last_minute_start',
    target_table: 'planning_deadlines',
    target_id: refKey,
    after_json: { kind: 'last_minute_start', ref_key: refKey, scope: 'category', offset_value: months },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  redirectBack(
    formData,
    'ok',
    `Last-minute starts ${months} month${months === 1 ? '' : 's'} before the wedding for ${refKey}.`,
  );
}

/**
 * Admin: clear a category's last-minute START → back to dormant (delete the row).
 * The category stops surfacing last-minute vendors / showing the badge.
 */
export async function clearLastMinuteStart(formData: FormData) {
  const user = await requireAdmin();
  const refKey = String(formData.get('ref_key') ?? '').trim();
  if (!refKey) throw new Error('Missing ref_key');
  const admin = createAdminClient();
  const { error } = await admin
    .from('planning_deadlines')
    .delete()
    .eq('kind', 'last_minute_start')
    .eq('scope', 'category')
    .eq('ref_key', refKey);
  if (error) redirectBack(formData, 'error', error.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.clear_last_minute_start',
    target_table: 'planning_deadlines',
    target_id: refKey,
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  redirectBack(formData, 'ok', `Last-minute disabled for ${refKey}.`);
}

/**
 * Admin: rename a taxonomy node (parent or tile) in `service_categories`. The
 * new label is read live by `getTaxonomy()` (no deploy) — the ♾️ "Finalize =
 * permanent live publish" lock. Audit-logged.
 */
export async function renameTaxonomyNode(formData: FormData) {
  const user = await requireAdmin();
  const id = String(formData.get('id') ?? '').trim();
  const label = String(formData.get('label_en') ?? '').trim();
  // The group's SHORT name (the /explore strip). Optional and only written
  // when the form actually carries the field — a category rename never sends
  // it, so it can never blank a short name it did not show.
  const hasShort = formData.has('label_short');
  const short = String(formData.get('label_short') ?? '').trim();
  if (!id) throw new Error('Missing node id');
  if (label.length < 2 || label.length > 80) {
    redirectBack(formData, 'error', 'Label must be 2–80 characters.');
  }
  const shortOutOfRange = hasShort && short.length > 0 && (short.length < 2 || short.length > 40);
  if (shortOutOfRange) {
    redirectBack(formData, 'error', 'Short name must be 2–40 characters.');
  }
  const admin = createAdminClient();
  const { data: before } = await admin
    .from('service_categories')
    .select('id, label_en, label_short')
    .eq('id', id)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Node not found.');
  const nextShort = hasShort ? short || null : (before.label_short ?? null);
  if (before.label_en === label && (before.label_short ?? null) === nextShort) {
    redirectBack(formData, 'ok', 'No change.');
  }
  const { error } = await admin
    .from('service_categories')
    .update({ label_en: label, label_short: nextShort, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) redirectBack(formData, 'error', error.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.rename',
    target_table: 'service_categories',
    target_id: id,
    before_json: before,
    after_json: { id, label_en: label, label_short: nextShort },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', `Renamed to "${label}".`);
}

/**
 * Admin: set (or clear) a taxonomy node's couple-facing Lucide icon override in
 * `service_categories.icon_name`. Read live by `getTaxonomy()` → the /explore
 * folder/tile grids swap the icon with no deploy; empty clears back to the
 * hardcoded code default. The name is validated against the curated Lucide
 * allowlist (the nav-registry source of truth) so a bad value can never reach
 * the render path. Audit-logged.
 */
export async function setCategoryIcon(formData: FormData) {
  const user = await requireAdmin();
  const categoryId = String(formData.get('category_id') ?? '').trim();
  if (!categoryId) throw new Error('Missing category_id');
  const next = normalizeIconName(String(formData.get('icon_name') ?? ''));
  if (next === null) {
    redirectBack(formData, 'error', 'Pick an icon from the list.');
  }
  const iconName = next === '' ? null : next;

  const admin = createAdminClient();
  const { data: before } = await admin
    .from('service_categories')
    .select('id, icon_name')
    .eq('id', categoryId)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Category not found.');
  if ((before.icon_name ?? null) === iconName) {
    redirectBack(formData, 'ok', 'No change.');
  }

  const { error } = await admin
    .from('service_categories')
    .update({ icon_name: iconName, updated_at: new Date().toISOString() })
    .eq('id', categoryId);
  if (error) redirectBack(formData, 'error', error.message);

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.set_icon',
    target_table: 'service_categories',
    target_id: categoryId,
    before_json: { icon_name: before.icon_name ?? null },
    after_json: { icon_name: iconName },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(
    formData,
    'ok',
    iconName ? `Icon set to ${iconName}.` : 'Icon cleared — back to the default.',
  );
}

/**
 * Admin: set (or clear) a taxonomy node's sample photo in
 * `service_categories.sample_photo_r2_key`. Accepts the same refs as
 * /admin/refinements — a `/public` image path or an `r2://` ref, validated by
 * the shared VALID_PHOTO regex (an invalid value is rejected, never stored, so
 * a tampered POST can't inject a `url(…)` background). Empty clears. The value
 * is resolved to a display URL by consumers via `displayUrlForStoredAsset()`.
 * Audit-logged. (No couple-facing photo render ships in this PR.)
 */
export async function setCategoryPhoto(formData: FormData) {
  const user = await requireAdmin();
  const categoryId = String(formData.get('category_id') ?? '').trim();
  if (!categoryId) throw new Error('Missing category_id');
  const raw = String(formData.get('photo_ref') ?? '').trim();
  let photoRef: string | null = null;
  if (raw) {
    if (!VALID_PHOTO.test(raw)) {
      redirectBack(formData, 'error', 'Photo must be a /public image path or an r2:// ref.');
    }
    photoRef = raw;
  }

  const admin = createAdminClient();
  const { data: before } = await admin
    .from('service_categories')
    .select('id, sample_photo_r2_key')
    .eq('id', categoryId)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Category not found.');
  if ((before.sample_photo_r2_key ?? null) === photoRef) {
    redirectBack(formData, 'ok', 'No change.');
  }

  const { error } = await admin
    .from('service_categories')
    .update({ sample_photo_r2_key: photoRef, updated_at: new Date().toISOString() })
    .eq('id', categoryId);
  if (error) redirectBack(formData, 'error', error.message);

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.set_photo',
    target_table: 'service_categories',
    target_id: categoryId,
    before_json: { sample_photo_r2_key: before.sample_photo_r2_key ?? null },
    after_json: { sample_photo_r2_key: photoRef },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', photoRef ? 'Photo saved.' : 'Photo cleared.');
}

/**
 * Admin: toggle a taxonomy node's `service_categories.marketplace_hidden` — an
 * admin-only tile/folder that never surfaces on couple-facing browse surfaces
 * (/explore tile grid, onboarding picker) but stays fully visible in this Studio
 * and to the vendor services picker (vendors must be able to list under hidden
 * tiles like officiants for faith-readiness counts). Boolean toggle read from the
 * `hidden` field ('1' = hide, else visible). No-op guarded. Audit-logged.
 */
export async function setCategoryHidden(formData: FormData) {
  const user = await requireAdmin();
  await requireCatalogueEscalated(formData);
  const categoryId = String(formData.get('category_id') ?? '').trim();
  if (!categoryId) throw new Error('Missing category_id');
  const next = String(formData.get('hidden') ?? '') === '1';

  const admin = createAdminClient();
  const { data: before } = await admin
    .from('service_categories')
    .select('id, marketplace_hidden')
    .eq('id', categoryId)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Category not found.');
  if ((before.marketplace_hidden ?? false) === next) {
    redirectBack(formData, 'ok', 'No change.');
  }

  const { error } = await admin
    .from('service_categories')
    .update({ marketplace_hidden: next, updated_at: new Date().toISOString() })
    .eq('id', categoryId);
  if (error) redirectBack(formData, 'error', error.message);

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.set_hidden',
    target_table: 'service_categories',
    target_id: categoryId,
    before_json: { marketplace_hidden: before.marketplace_hidden ?? false },
    after_json: { marketplace_hidden: next },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', next ? 'Hidden from couples.' : 'Visible on /explore again.');
}

/**
 * Admin: re-map a `canonical_service` to a different tile (+ its parent folder)
 * in `canonical_service_taxonomy`. Read live by `getCanonicalBuckets()` → the
 * /vendors marketplace re-buckets that vendor set with no deploy. Audit-logged.
 * Success lands on the DESTINATION tile (opened) so the move is verifiable —
 * EXCEPT when filing from the Unfiled view, where the tree isn't rendered:
 * stay in the tray so serial filing keeps its place (E1).
 */
export async function remapCanonical(formData: FormData) {
  const user = await requireAdmin();
  const canonical = String(formData.get('canonical_service') ?? '').trim();
  const tileId = String(formData.get('tile_id') ?? '').trim();
  if (!canonical || !tileId) throw new Error('Missing canonical_service or tile_id');
  const stayInTray = formData.get('_show') === 'unfiled';
  // Moved from its own panel: stay on the service, which now sits elsewhere.
  const fromServicePanel = String(formData.get('_open') ?? '').startsWith('s:');
  // The one rule for "move a service" — shared with the map's drag-a-service-onto-a-category
  // (`moveServiceCore`, _components/taxonomy-writes.ts).
  const res = await moveServiceCore(createAdminClient(), user.id, canonical, tileId);
  if (!res.ok) redirectBack(formData, 'error', res.error);
  const landing = stayInTray || fromServicePanel ? undefined : { anchor: `t-${tileId}`, show: '' as const };
  if (res.message === 'Already in that category.') redirectBack(formData, 'ok', res.message, landing);
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', 'Moved — the marketplace re-buckets live.', landing);
}

/**
 * Admin: set (or clear) the faith tag on a canonical service — the write
 * control the faith column never had (`createCanonicalLeaf` minted every
 * service faith-NULL and the badge was read-only). Validated against
 * `faith_vocab` (active rows); empty selection = NULL = universal ("untagged
 * always delivered"). Faith is INCLUDE-only match-scope: it makes a service
 * surface ONLY for matching couples, so it stays reserved for genuinely
 * faith-restricted services (officiants / seminars / counseling) — never food
 * or cultural items (de-faith lock, 2026-06-11). Audit-logged.
 */
export async function setServiceFaith(formData: FormData) {
  const user = await requireAdmin();
  const canonical = String(formData.get('canonical_service') ?? '').trim();
  const faithRaw = String(formData.get('faith') ?? '').trim();
  if (!canonical) throw new Error('Missing canonical_service');

  const admin = createAdminClient();
  let faith: string | null = null;
  if (faithRaw) {
    const { data: vocabRow } = await admin
      .from('faith_vocab')
      .select('faith_key')
      .eq('faith_key', faithRaw)
      .eq('status', 'active')
      .maybeSingle();
    if (!vocabRow) {
      redirectBack(formData, 'error', `Unknown faith "${faithRaw}".`);
    }
    faith = faithRaw;
  }

  const { data: before } = await admin
    .from('canonical_service_taxonomy')
    .select('canonical_service, faith, dietary')
    .eq('canonical_service', canonical)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Canonical not found.');
  if (before.faith === faith) redirectBack(formData, 'ok', 'Faith unchanged.');

  // De-faith guard: a dietary canonical must never be faith-gated — the
  // marketplace filter is INCLUDE-only and would hide it from every
  // non-matching couple (the exact bug fixed 2026-06-11).
  if (faith && before.dietary) {
    redirectBack(
      formData,
      'error',
      'Dietary services stay universal — dietary capability is a per-supplier grade, not a faith gate.',
    );
  }

  const { error } = await admin
    .from('canonical_service_taxonomy')
    .update({ faith, updated_at: new Date().toISOString() })
    .eq('canonical_service', canonical);
  if (error) redirectBack(formData, 'error', error.message);

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.set_faith',
    target_table: 'canonical_service_taxonomy',
    target_id: canonical,
    before_json: { faith: before.faith ?? null },
    after_json: { faith },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(
    formData,
    'ok',
    faith ? `Faith set to ${faith} — surfaces only for matching couples.` : 'Faith cleared — universal.',
  );
}

/**
 * Admin: rename a SERVICE — its English name and its Tagalog name
 * (`canonical_service_schemas.display_name_en` / `display_name_tl`). The key is
 * permanent; only what people read changes. The Tagalog name was read by the
 * supplier attributes page and written by nobody — this is its writer
 * (owner approval 2026-10-02). An empty Tagalog box clears it to NULL.
 */
export async function renameCanonicalService(formData: FormData) {
  const user = await requireAdmin();
  const canonical = String(formData.get('canonical_service') ?? '').trim();
  const en = String(formData.get('display_name_en') ?? '').trim();
  const tl = String(formData.get('display_name_tl') ?? '').trim();
  if (!canonical) throw new Error('Missing canonical_service');
  if (en.length < 2 || en.length > 80) {
    redirectBack(formData, 'error', 'The English name must be 2–80 characters.');
  }
  const tlTooLong = tl.length > 80;
  if (tlTooLong) redirectBack(formData, 'error', 'The Tagalog name must be at most 80 characters.');
  const admin = createAdminClient();
  const { data: before } = await admin
    .from('canonical_service_schemas')
    .select('canonical_service, display_name_en, display_name_tl')
    .eq('canonical_service', canonical)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Service not found.');
  const nextTl = tl || null;
  if (before.display_name_en === en && (before.display_name_tl ?? null) === nextTl) {
    redirectBack(formData, 'ok', 'No change.');
  }
  const { error } = await admin
    .from('canonical_service_schemas')
    .update({ display_name_en: en, display_name_tl: nextTl, updated_at: new Date().toISOString() })
    .eq('canonical_service', canonical);
  if (error) redirectBack(formData, 'error', error.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.rename_service',
    target_table: 'canonical_service_schemas',
    target_id: canonical,
    before_json: { display_name_en: before.display_name_en, display_name_tl: before.display_name_tl ?? null },
    after_json: { display_name_en: en, display_name_tl: nextTl },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  revalidatePath(VENDOR_ATTR_PATH);
  redirectBack(formData, 'ok', `Renamed to "${en}"${nextTl ? ` · ${nextTl}` : ''}.`);
}

/**
 * Admin: the per-SERVICE event override — `canonical_service_taxonomy.
 * applicable_event_types`. The column existed with no editor. NULL/empty =
 * "Same as its category" (the service follows the category's own scope);
 * a list = only these event types. Every active type selected collapses back
 * to NULL, like the category-level writer always has. The DB trigger
 * (validate_applicable_event_types) rejects unknown types as a backstop.
 */
export async function setServiceEventTypes(formData: FormData) {
  const user = await requireAdmin();
  const canonical = String(formData.get('canonical_service') ?? '').trim();
  if (!canonical) throw new Error('Missing canonical_service');
  const selected = Array.from(
    new Set(
      formData
        .getAll('event_types')
        .map((v) => String(v).trim())
        .filter(Boolean),
    ),
  );
  const admin = createAdminClient();
  const { data: before } = await admin
    .from('canonical_service_taxonomy')
    .select('canonical_service, applicable_event_types')
    .eq('canonical_service', canonical)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Service not found.');

  let next: string[] | null = null;
  if (selected.length > 0) {
    const { data: vocab } = await admin.from('event_type_vocab').select('event_type').eq('status', 'active');
    const valid = new Set((vocab ?? []).map((v) => v.event_type as string));
    const unknown = selected.filter((t) => !valid.has(t));
    if (unknown.length > 0) {
      redirectBack(formData, 'error', 'Unknown event type(s): ' + unknown.join(', '));
    }
    next = selected.length >= valid.size ? null : selected.sort();
  }

  const { error } = await admin
    .from('canonical_service_taxonomy')
    .update({ applicable_event_types: next, updated_at: new Date().toISOString() })
    .eq('canonical_service', canonical);
  if (error) redirectBack(formData, 'error', error.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.set_service_event_types',
    target_table: 'canonical_service_taxonomy',
    target_id: canonical,
    before_json: { applicable_event_types: before.applicable_event_types ?? null },
    after_json: { applicable_event_types: next },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(
    formData,
    'ok',
    next === null ? 'Shows for the same events as its category.' : `Shows only for ${formatCount(next.length)} event type${next.length === 1 ? '' : 's'}.`,
  );
}


/**
 * Admin: add a new tile under a parent — the expandable-taxonomy core. The
 * tile goes live on `/explore` with no deploy (the catalog reads the snapshot),
 * ready to receive re-mapped canonicals. Audit-logged.
 */
export async function createTaxonomyNode(formData: FormData) {
  const user = await requireAdmin();
  const parentId = String(formData.get('parent_id') ?? '').trim();
  if (!parentId) throw new Error('Missing parent_id');
  // The one rule for "a new category" — shared with the map's in-place "＋ Add a category" row
  // (`addCategoryCore`, _components/taxonomy-writes.ts). `coarse_category` is left to the BEFORE INSERT
  // trigger (③0-c part 2), and a new-and-empty group shows to couples with its first category.
  const res = await addCategoryCore(createAdminClient(), user.id, parentId, String(formData.get('label_en') ?? ''));
  if (!res.ok) redirectBack(formData, 'error', res.error);
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', res.message, { anchor: `t-${res.id}` });
}

/**
 * Admin: mint a BRAND-NEW bookable canonical service (a "leaf") under a chosen
 * tile — the capability that lets the taxonomy GROW from the editor with no
 * deploy (the ♾️ "Finalize = permanent live publish" lock). A leaf lives in two
 * tables, so we write both atomically-ish (schema first, then mapping, rolling
 * back the schema if the mapping insert fails):
 *   • canonical_service_schemas    — the attribute-schema row, so the service
 *     shows in the vendor onboarding "add a service" picker
 *     (listCanonicalServices reads this table) and can carry refinements.
 *   • canonical_service_taxonomy   — the tile placement + facet flags, so the
 *     /vendors marketplace buckets it (getCanonicalBuckets reads this) the
 *     moment it's added.
 *
 * An optional starter refinement seeds the leaf's first category-specific
 * attribute as a `multi_select` (e.g. a "Customization" refinement with
 * options plain · custom_monogram · custom_logo for a new table-linen-rental
 * service). Audit-logged. Success lands on the destination tile, opened, so
 * the new service is on screen.
 */
export async function createCanonicalLeaf(formData: FormData) {
  const user = await requireAdmin();
  const tileId = String(formData.get('tile_id') ?? '').trim();
  const label = String(formData.get('display_name_en') ?? '').trim();
  const isRental = formData.get('is_rental') === 'on';
  const isPh = formData.get('is_ph') === 'on';
  const isTradition = formData.get('is_tradition') === 'on';
  const faith = String(formData.get('faith') ?? '').trim();
  const refinementLabel = String(formData.get('refinement_label') ?? '').trim();
  const refinementOptions = String(formData.get('refinement_options') ?? '').trim();
  if (!tileId) throw new Error('Missing tile_id');
  // Said here as well as in the core, so the form refuses before a round trip and the admin-jobs
  // checklist (lib/admin-map) still reads this field's refusal off the action.
  if (label.length < 2 || label.length > 80) {
    redirectBack(formData, 'error', 'Service name must be 2–80 characters.');
  }
  // The one rule for "a new service" — shared with the map's in-place "＋ Add a service" row
  // (`addServiceCore`, _components/taxonomy-writes.ts): faith validated against faith_vocab, schema
  // then placement with a rollback, last among its category's services.
  const res = await addServiceCore(createAdminClient(), user.id, {
    tileId,
    label,
    faith,
    isPh,
    isRental,
    isTradition,
    refinementLabel,
    refinementOptions,
  });
  if (!res.ok) redirectBack(formData, 'error', res.error);
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', res.message, { anchor: `t-${tileId}` });
}

// ── Vendor "request a category" review (taxonomy_category_requests · §3.2c) ───
// A vendor's proposal lands as a PENDING request; an admin resolves it with one
// of four outcomes. All audit-logged; the vendor tracks the result read-only.

/**
 * The one two-table leaf write behind "a supplier's service becomes a real service": a schema row
 * and a taxonomy row under `tileId`, rolled back together. Shared by `promoteCategoryRequest` and
 * `decideServiceRequest` so the mint has ONE spelling. Refuses a key that already exists.
 */
async function mintServiceLeaf(
  admin: ReturnType<typeof createAdminClient>,
  canonical: string,
  mintLabel: string,
  tileId: string,
  folderId: string,
): Promise<{ ok: true } | { ok: false; duplicate: boolean; error: string }> {
  const [schemaDupe, taxDupe] = await Promise.all([
    admin.from('canonical_service_schemas').select('canonical_service').eq('canonical_service', canonical).maybeSingle(),
    admin.from('canonical_service_taxonomy').select('canonical_service').eq('canonical_service', canonical).maybeSingle(),
  ]);
  if (schemaDupe.data || taxDupe.data) return { ok: false, duplicate: true, error: `"${canonical}" already exists.` };

  const { error: schemaErr } = await admin.from('canonical_service_schemas').insert({
    canonical_service: canonical,
    schema_version: 1,
    display_name_en: mintLabel,
    shared_attribute_groups: [],
    category_specific_attributes: {},
    filter_facets: [],
    required_for_visibility: {},
    ranking_signal_weights: {},
  });
  if (schemaErr) return { ok: false, duplicate: false, error: schemaErr.message };

  const { error: taxErr } = await admin.from('canonical_service_taxonomy').insert({
    canonical_service: canonical,
    folder_id: folderId,
    tile_id: tileId,
    phase: 'V1.1 base',
    marketplace_hidden: false,
    secondary_tiles: [],
  });
  if (taxErr) {
    await admin.from('canonical_service_schemas').delete().eq('canonical_service', canonical);
    return { ok: false, duplicate: false, error: taxErr.message };
  }
  return { ok: true };
}

/**
 * PROMOTE — mint a real canonical leaf for the request under a chosen tile, then
 * mark the request `promoted` (the proposing vendor keeps first-vendor credit via
 * the audit trail). Same two-table leaf write as `createCanonicalLeaf`. Success
 * lands on the destination tile, opened, so the new service is on screen.
 */
export async function promoteCategoryRequest(formData: FormData) {
  const user = await requireAdmin();
  const requestId = String(formData.get('request_id') ?? '').trim();
  const tileId = String(formData.get('tile_id') ?? '').trim();
  if (!requestId || !tileId) throw new Error('Missing request_id or tile_id');
  const admin = createAdminClient();

  const { data: req } = await admin
    .from('taxonomy_category_requests')
    .select('request_id, proposed_label, status')
    .eq('request_id', requestId)
    .maybeSingle();
  if (!req) redirectBack(formData, 'error', 'Request not found.');
  if (req.status !== 'pending') {
    redirectBack(formData, 'error', 'That request was already resolved.');
  }

  const { data: tile } = await admin
    .from('service_categories')
    .select('id, parent_id, tier')
    .eq('id', tileId)
    .maybeSingle();
  if (!tile || tile.tier !== 2 || !tile.parent_id) {
    redirectBack(formData, 'error', 'Pick a valid category.');
  }

  // The NAME the new trade is minted under. Defaults to the supplier's own
  // words — absent this field the behaviour is byte-identical to before it
  // existed — but the reviewer may correct it in the box, which is what makes
  // the C4 draft's "clean name" something other than decoration ("Pet grooming
  // for weddings" → "Pet Attendants"). A supplier types a sentence; a
  // canonical_service key is not a sentence.
  //
  // 🔒 A PRESENT-BUT-BAD OVERRIDE IS REFUSED, NEVER IGNORED. Falling back to
  // the supplier's label would mint a trade the admin did not type while
  // reporting success — the one outcome worse than an error on a control that
  // creates a permanent public category.
  //
  // 🪤 THE RANGE TEST IS DELIBERATELY NOT WRITTEN AS
  // `if (overrideRaw && (overrideRaw.length < 2 || …))`. `scan-admin-jobs.ts`
  // reads a refusal as "an `if` line testing this local's emptiness with a
  // refusal within three lines", so that shape publishes this OPTIONAL field to
  // the ⌘K checklist as `refusedWhenEmpty` — a checklist demanding something
  // nobody has to give, which is the exact failure that scanner's own docblock
  // warns about. Named rather than worked around silently: the scanner cannot
  // currently tell an optional RANGE check from a required-field check.
  const overrideRaw = String(formData.get('proposed_label_override') ?? '').trim();
  const overrideLength = overrideRaw.length;
  const overrideOutOfRange = overrideLength > 0 && (overrideLength < 2 || overrideLength > 80);
  if (overrideOutOfRange) {
    redirectBack(formData, 'error', 'Name must be 2–80 characters.');
  }
  const mintLabel = overrideRaw || req.proposed_label;

  const canonical = slugify(mintLabel, '_');
  if (!canonical) {
    redirectBack(formData, 'error', 'Label needs letters or numbers.');
  }

  const minted = await mintServiceLeaf(admin, canonical, mintLabel, tileId, tile.parent_id);
  if (!minted.ok) {
    redirectBack(formData, 'error', minted.duplicate ? `"${canonical}" already exists — use Map instead of Promote.` : minted.error);
  }

  await admin
    .from('taxonomy_category_requests')
    .update({
      status: 'promoted',
      mapped_to_canonical: canonical,
      reviewed_by_admin_id: user.id,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('request_id', requestId);

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.request_promote',
    target_table: 'taxonomy_category_requests',
    target_id: requestId,
    after_json: {
      canonical_service: canonical,
      tile_id: tileId,
      label: mintLabel,
      // What the SUPPLIER asked for, kept beside what was minted — the two
      // differ whenever a reviewer accepted or edited the drafted name.
      requested_label: req.proposed_label,
    },
    actor_user_id: user.id,
  });

  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', `Promoted "${req.proposed_label}" → new service "${canonical}".`, {
    anchor: `t-${tileId}`,
  });
}

/**
 * MAP — "your X is our existing Y": point the request at an existing canonical.
 * The count of requests mapped to the same target is the demand signal that the
 * node has earned its own promotion later.
 */
export async function mapCategoryRequest(formData: FormData) {
  const user = await requireAdmin();
  const requestId = String(formData.get('request_id') ?? '').trim();
  const canonical = String(formData.get('mapped_to_canonical') ?? '').trim();
  if (!requestId || !canonical) throw new Error('Missing request_id or target');
  const admin = createAdminClient();

  const { data: target } = await admin
    .from('canonical_service_taxonomy')
    .select('canonical_service')
    .eq('canonical_service', canonical)
    .maybeSingle();
  if (!target) {
    redirectBack(formData, 'error', 'Pick an existing service to map to.');
  }

  const { data: mapped, error } = await admin
    .from('taxonomy_category_requests')
    .update({
      status: 'mapped',
      mapped_to_canonical: canonical,
      resolution_note: `Mapped to "${canonical}".`,
      reviewed_by_admin_id: user.id,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('request_id', requestId)
    .eq('status', 'pending')
    .select('proposed_label')
    .maybeSingle();
  if (error) redirectBack(formData, 'error', error.message);
  // A zero-row update is not a success: the request was already resolved.
  if (!mapped) redirectBack(formData, 'error', 'That request was already resolved.');

  // The supplier's own word becomes a WAITING search word on the trade it was
  // mapped to (flow B on the approved page): a real supplier typed it, so it
  // is 'collected', and like every collected row it answers nobody until an
  // admin approves it on the service panel. Best-effort, never overwrites.
  await recordCollectedTradePhrase(mapped.proposed_label, canonical);

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.request_map',
    target_table: 'taxonomy_category_requests',
    target_id: requestId,
    after_json: { mapped_to_canonical: canonical, search_word_waiting: mapped.proposed_label },
    actor_user_id: user.id,
  });

  revalidatePath(BASE);
  redirectBack(
    formData,
    'ok',
    `Mapped to "${canonical}". The supplier sees it mapped, and "${mapped.proposed_label}" waits as a search word.`,
  );
}

/**
 * KEEP-PRIVATE or REJECT — the two terminal acknowledgements (no new node).
 * `outcome` ∈ kept_private | rejected; an optional note is shown to the vendor.
 */
export async function resolveCategoryRequest(formData: FormData) {
  const user = await requireAdmin();
  const requestId = String(formData.get('request_id') ?? '').trim();
  const outcome = String(formData.get('outcome') ?? '');
  const note = String(formData.get('resolution_note') ?? '').trim() || null;
  if (!requestId) throw new Error('Missing request_id');
  if (outcome !== 'kept_private' && outcome !== 'rejected') {
    throw new Error('Bad outcome');
  }
  const admin = createAdminClient();

  const { error } = await admin
    .from('taxonomy_category_requests')
    .update({
      status: outcome,
      resolution_note: note,
      reviewed_by_admin_id: user.id,
      reviewed_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('request_id', requestId)
    .eq('status', 'pending');
  if (error) redirectBack(formData, 'error', error.message);

  await admin.from('admin_audit_log').insert({
    action: `taxonomy.request_${outcome}`,
    target_table: 'taxonomy_category_requests',
    target_id: requestId,
    after_json: { status: outcome, resolution_note: note },
    actor_user_id: user.id,
  });

  revalidatePath(BASE);
  redirectBack(formData, 'ok', outcome === 'kept_private' ? 'Kept private.' : 'Request rejected.');
}

// ── Admin › Service requests (owner rulings 2026-11-13) ──────────────────────
/**
 * DECIDE — the ONE Decision dropdown on /admin/categories/requests/[id]: Add as a new service ·
 * Move to an existing service · Keep just for this shop · Not added. The same four shipped outcomes
 * (promoted · mapped · kept_private · rejected), with what they never did before:
 *
 *   · EVERY pending request with the same name (any shop) is decided together, and each shop's
 *     notice on Services comes from its own row (ruling 6);
 *   · on Add / Move, those shops' cards leave "<category> › Others" for the service
 *     (`moveCardsToService`); on Keep / Not added they stay online under Others (ruling 7);
 *   · on Add, the words they typed become reviewed search words for the new service (ruling 6);
 *     on Move, waiting ones, exactly as `mapCategoryRequest` does;
 *   · a note goes with every choice and is REQUIRED on Not added (`decisionProblem`).
 *
 * Refused requests go back to the detail page with the reason; nothing is half-written before the
 * check passes.
 */
export async function decideServiceRequest(formData: FormData) {
  const user = await requireAdmin();
  const requestId = String(formData.get('request_id') ?? '').trim();
  const choiceRaw = String(formData.get('choice') ?? '');
  const here = `${ADMIN_SERVICE_REQUESTS_HREF}/${encodeURIComponent(requestId)}`;
  const refuse: (msg: string) => never = (msg) => redirect(`${here}?error=${encodeURIComponent(msg)}`);
  if (!requestId) refuse('Missing request.');
  if (!isDecisionChoice(choiceRaw)) refuse('Choose what to do.');
  const choice = choiceRaw as DecisionChoice;
  const input = {
    choice,
    name: String(formData.get('name') ?? '').trim(),
    tileId: String(formData.get('tile_id') ?? '').trim(),
    target: String(formData.get('target') ?? '').trim(),
    note: String(formData.get('resolution_note') ?? '').trim(),
  };
  const problem = decisionProblem(input);
  if (problem) refuse(problem);
  const admin = createAdminClient();

  const { data: req, error: reqErr } = await admin
    .from('taxonomy_category_requests')
    .select('request_id, proposed_label, proposed_by_vendor_id, status')
    .eq('request_id', requestId)
    .maybeSingle();
  if (reqErr) refuse('Couldn’t read the request. Try again.');
  if (!req) refuse('That request is gone.');
  if (req.status !== 'pending') refuse('That request was already decided.');

  // Every pending request with the same name moves together.
  const { data: pending, error: pendErr } = await admin
    .from('taxonomy_category_requests')
    .select('request_id, proposed_label, proposed_by_vendor_id')
    .eq('status', 'pending');
  if (pendErr) refuse('Couldn’t read the other requests with this name. Try again.');
  const key = sameNameKey(req.proposed_label);
  const siblings = ((pending ?? []) as DecidedRequest[]).filter((r) => sameNameKey(r.proposed_label) === key);
  if (!siblings.some((r) => r.request_id === requestId)) siblings.push(req as DecidedRequest);
  const ids = siblings.map((r) => r.request_id);

  // Where the cards go (Add / Move), checked BEFORE anything is written.
  let canonical: string | null = null;
  if (choice === 'add') {
    const { data: tile } = await admin.from('service_categories').select('id, parent_id, tier').eq('id', input.tileId).maybeSingle();
    if (!tile || tile.tier !== 2 || !tile.parent_id) refuse('Pick a valid category.');
    canonical = slugify(input.name, '_');
    if (!canonical) refuse('The name needs letters or numbers.');
    const minted = await mintServiceLeaf(admin, canonical, input.name, input.tileId, tile!.parent_id as string);
    if (!minted.ok) {
      refuse(minted.duplicate ? `“${input.name}” is already a service — use Move to an existing service.` : minted.error);
    }
  } else if (choice === 'move') {
    const { data: target } = await admin
      .from('canonical_service_taxonomy')
      .select('canonical_service')
      .eq('canonical_service', input.target)
      .maybeSingle();
    if (!target) refuse('Pick an existing service to move to.');
    canonical = input.target;
  }

  const now = new Date().toISOString();
  const { data: decided, error: updErr } = await admin
    .from('taxonomy_category_requests')
    .update({
      status: STATUS_FOR_CHOICE[choice],
      mapped_to_canonical: canonical,
      resolution_note: input.note || null,
      reviewed_by_admin_id: user.id,
      reviewed_at: now,
      updated_at: now,
      supplier_seen_at: null,
    })
    .in('request_id', ids)
    .eq('status', 'pending')
    .select('request_id');
  if (updErr) refuse(updErr.message);
  // A zero-row update is not a success: somebody decided it a moment ago.
  if (!decided || decided.length === 0) refuse('That request was already decided.');

  let moved = 0;
  if (canonical) {
    const following = await cardsFollowingRequests(admin, siblings);
    if (!following.ok) refuse('Decided, but the cards could not be read — they are still under Others. Try the move again from Categories.');
    const res = await moveCardsToService(admin, following.ok ? following.cards : [], canonical);
    if (!res.ok) refuse(`Decided, but ${res.error}`);
    moved = res.ok ? res.moved : 0;
    if (choice === 'add') {
      await saveDecidedSearchWords(admin, siblings.map((r) => r.proposed_label), canonical, user.id);
    } else {
      // Move: the supplier's own word waits as a search word, exactly as Map has always done.
      await recordCollectedTradePhrase(req.proposed_label, canonical);
    }
  }

  const { error: auditErr } = await admin.from('admin_audit_log').insert(
    ids.map((id) => ({
      action: `taxonomy.request_${STATUS_FOR_CHOICE[choice]}`,
      target_table: 'taxonomy_category_requests',
      target_id: id,
      after_json: {
        status: STATUS_FOR_CHOICE[choice],
        canonical_service: canonical,
        resolution_note: input.note || null,
        same_name_requests: ids.length,
        cards_moved: moved,
        decided_from: requestId,
      },
      actor_user_id: user.id,
    })),
  );  // The decision already stands; a lost audit row is logged, never shown as a failed decision.
  if (auditErr) logQueryError('decideServiceRequest (admin_audit_log)', auditErr);


  // Every shop whose cards moved shows them under the decided service on its public page — clear each cached copy.
  if (canonical) for (const shop of new Set(siblings.map((r) => r.proposed_by_vendor_id))) revalidateShopPage(shop);
  revalidatePath(BASE);
  revalidatePath(ADMIN_SERVICE_REQUESTS_HREF);
  revalidatePath('/explore');
  revalidatePath('/vendor-dashboard/shop');
  const shops = new Set(siblings.map((r) => r.proposed_by_vendor_id)).size;
  const who = shops > 1 ? ` · ${shops} shops told` : '';
  const cardsWord = moved ? ` · ${moved} card${moved === 1 ? '' : 's'} moved` : '';
  const done =
    choice === 'add'
      ? `Added “${input.name}”${cardsWord}${who}`
      : choice === 'move'
        ? `Moved to the service${cardsWord}${who}`
        : choice === 'keep'
          ? `Kept for the shop${who}`
          : `Not added · note sent${who}`;
  redirect(`${ADMIN_SERVICE_REQUESTS_HREF}?ok=${encodeURIComponent(done)}`);
}

// ── Taxonomy Studio drag actions (JSON-returning · Phase 2 visual editor) ─────
// These fire from the drag/drop client (a `fetch` to the server action, NOT a
// form navigation), so they return `{ ok }` / `{ error }` and the client calls
// `router.refresh()` on success. They keep the SAME admin gate + audit-log
// contract as every other action here; only the error channel differs (a JSON
// payload instead of a redirect-with-?error=).

/**
 * JSON-flavoured admin gate for the Studio actions: same defense-in-depth check
 * as `requireAdmin`, but returns `{ user }` or `{ error }` instead of throwing /
 * redirecting so the caller can hand the client a clean `StudioActionResult`.
 */
async function requireAdminJson(): Promise<
  { user: { id: string } } | { error: string }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not signed in.' };
  const { data: me } = await supabase
    .from('users')
    .select('is_internal, is_team_member, account_type')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!(me?.is_internal || me?.is_team_member || me?.account_type === 'admin')) {
    return { error: 'Forbidden.' };
  }
  return { user };
}

/**
 * Admin: persist a drag-to-reorder of the tiles under one folder. The client
 * sends the folder id + the full new order of its child tile ids. We validate
 * the set is EXACTLY that folder's current children (a permutation — a drag can
 * shuffle but never add / drop / dupe a tile) via the pure `validateReorder`,
 * then write only the rows whose sort_order actually changed (`computeReorder`).
 * ONE audit row carries the before/after order arrays. The /explore catalogue
 * reads tile order from the snapshot, so the marketplace re-orders live.
 */
export async function reorderCategories(
  parentId: string,
  orderedIds: string[],
): Promise<StudioActionResult> {
  const gate = await requireAdminJson();
  if ('error' in gate) return { ok: false, error: gate.error };

  const parent = String(parentId ?? '').trim();
  const ordered = (orderedIds ?? []).map((s) => String(s).trim()).filter(Boolean);
  if (!parent) return { ok: false, error: 'Missing folder.' };

  const admin = createAdminClient();
  const { data: children } = await admin
    .from('service_categories')
    .select('id, sort_order')
    .eq('parent_id', parent)
    .eq('tier', 2);
  const rows = (children ?? []) as { id: string; sort_order: number }[];
  if (rows.length === 0) return { ok: false, error: 'No categories under this group.' };

  const currentIds = rows.map((r) => r.id);
  const valid = validateReorder(currentIds, ordered);
  if (!valid.ok) return { ok: false, error: valid.reason };

  const currentSort: Record<string, number> = {};
  for (const r of rows) currentSort[r.id] = r.sort_order;
  const writes = computeReorder(ordered, currentSort);
  if (writes.length === 0) return { ok: true, message: 'Order unchanged.' };

  // Sequential writes (no unique constraint on sort_order → interim collisions
  // are fine). A failure mid-way leaves a partially-applied order, but every
  // sort_order is still a valid integer and the next successful reorder makes it
  // dense again — no orphan / stranded canonical can result from a sort shuffle.
  for (const w of writes) {
    const { error } = await admin
      .from('service_categories')
      .update({ sort_order: w.sort_order, updated_at: new Date().toISOString() })
      .eq('id', w.id);
    if (error) return { ok: false, error: error.message };
  }

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.reorder',
    target_table: 'service_categories',
    target_id: parent,
    before_json: { order: currentIds },
    after_json: { order: ordered },
    actor_user_id: gate.user.id,
  });

  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  return { ok: true, message: 'Order saved.' };
}

/**
 * Admin: move a TILE to a different parent folder (drag onto a folder in the
 * left rail, or the inspector's "Move to folder…" picker). Re-parents the tile
 * AND re-points the DENORMALIZED `canonical_service_taxonomy.folder_id` for every
 * canonical filed on it — the two writes must stay consistent, so the second is
 * guarded with a compensating rollback if it fails. The tile appends to the end
 * of the destination folder (max sibling sort_order + 1). A tile with child
 * nodes (tier-3) is refused — only leaf tiles move here. ONE audit row carries
 * the before/after parent + the re-pointed canonical count.
 */
export async function moveTileToFolder(
  tileId: string,
  newParentId: string,
): Promise<StudioActionResult> {
  const gate = await requireAdminJson();
  if ('error' in gate) return { ok: false, error: gate.error };

  const tile = String(tileId ?? '').trim();
  const newParent = String(newParentId ?? '').trim();
  if (!tile || !newParent) return { ok: false, error: 'Missing category or destination.' };
  if (tile === newParent) return { ok: false, error: 'Pick a different folder.' };

  const admin = createAdminClient();
  const { data: tileRow } = await admin
    .from('service_categories')
    .select('id, parent_id, tier')
    .eq('id', tile)
    .maybeSingle();
  if (!tileRow || tileRow.tier !== 2) return { ok: false, error: 'That’s not a movable category.' };
  if (tileRow.parent_id === newParent) return { ok: true, message: 'Already in that folder.' };

  const { data: destRow } = await admin
    .from('service_categories')
    .select('id, tier')
    .eq('id', newParent)
    .maybeSingle();
  if (!destRow || destRow.tier !== 1) return { ok: false, error: 'Pick a valid folder.' };

  // A tile with sub-categories (tier-3) can't be blindly re-homed here.
  const { count: childCount } = await admin
    .from('service_categories')
    .select('id', { count: 'exact', head: true })
    .eq('parent_id', tile);
  if ((childCount ?? 0) > 0) {
    return { ok: false, error: 'This category has sub-categories — move those first.' };
  }

  // Append to the end of the destination folder.
  const { data: lastSibling } = await admin
    .from('service_categories')
    .select('sort_order')
    .eq('parent_id', newParent)
    .eq('tier', 2)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextSort = ((lastSibling?.sort_order as number | undefined) ?? -1) + 1;

  const prevParent = tileRow.parent_id;

  // 1. Re-parent the tile.
  const { error: parentErr } = await admin
    .from('service_categories')
    .update({ parent_id: newParent, sort_order: nextSort, updated_at: new Date().toISOString() })
    .eq('id', tile);
  if (parentErr) return { ok: false, error: parentErr.message };

  // 2. Re-point the denormalized folder_id on every canonical filed on the tile.
  const { data: mapped } = await admin
    .from('canonical_service_taxonomy')
    .select('canonical_service')
    .eq('tile_id', tile);
  const repointCount = (mapped ?? []).length;
  const { error: mapErr } = await admin
    .from('canonical_service_taxonomy')
    .update({ folder_id: newParent, updated_at: new Date().toISOString() })
    .eq('tile_id', tile);
  if (mapErr) {
    // Compensating rollback — restore the tile's parent so the denormalized
    // folder_id and the tile's parent never disagree (a split state would
    // mis-bucket the whole tile in the marketplace).
    await admin
      .from('service_categories')
      .update({ parent_id: prevParent, updated_at: new Date().toISOString() })
      .eq('id', tile);
    return { ok: false, error: `Could not re-point services: ${mapErr.message}` };
  }

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.move_tile',
    target_table: 'service_categories',
    target_id: tile,
    before_json: { parent_id: prevParent },
    after_json: { parent_id: newParent, repointed_canonicals: repointCount },
    actor_user_id: gate.user.id,
  });

  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  return {
    ok: true,
    message: repointCount > 0 ? `Moved — ${formatCount(repointCount)} service(s) re-pointed.` : 'Moved.',
  };
}

/**
 * Admin: delete a tile, moving its contents to a destination tile first. Extends
 * the guarded `deleteTaxonomyNode`: if the tile still has canonicals or anchored
 * refinements, a `destinationTileId` is REQUIRED (no operation may strand a
 * canonical off a leaf — the never-strand lock). We re-point
 * `canonical_service_taxonomy` (tile_id + denormalized folder_id) and
 * `onboarding_refinements.tile_id` to the destination, then delete the tile.
 * Sequential writes with a compensating rollback if a later step fails. A tile
 * with child nodes (tier-3) still hard-blocks. ONE audit row carries the full
 * before-map. An EMPTY tile needs no destination (plain delete).
 */
export async function deleteTileWithDestination(
  tileId: string,
  destinationTileId?: string,
): Promise<StudioActionResult> {
  const gate = await requireAdminJson();
  if ('error' in gate) return { ok: false, error: gate.error };
  // A8·L-8: removing a category (folding its services into another) is
  // "combine · retire" — Catalogue · Escalated.
  try {
    await requireAdminCan('catalogue', 'escalated');
  } catch (err) {
    if (err instanceof AdminAreaRefusal) return { ok: false, error: err.message };
    throw err;
  }

  const tile = String(tileId ?? '').trim();
  const dest = String(destinationTileId ?? '').trim();
  if (!tile) return { ok: false, error: 'Missing category.' };

  const admin = createAdminClient();
  const { data: tileRow } = await admin
    .from('service_categories')
    .select('id, tier, label_en, parent_id')
    .eq('id', tile)
    .maybeSingle();
  if (!tileRow) return { ok: false, error: 'Category not found.' };
  if (tileRow.tier === 1) return { ok: false, error: 'Folders are owner-managed — can’t delete here.' };

  // ③0-c — a couple-side category still anchored here hard-blocks. It is a code mapping
  // (`VENDOR_CATEGORY_CANONICAL`), so it cannot be re-pointed from this page; deleting the
  // category would drop every couple's supplier in it off their Suppliers page. This used to be
  // only a "N couple-side links broken" number on the counts line, read after the damage.
  const anchored = deletionWouldBreakCoupleLinks(await getTaxonomy(), tile);
  if (anchored.length > 0) {
    const names = anchored.map((d) => VENDOR_CATEGORY_LABEL[d.category] ?? d.category).join(', ');
    return {
      ok: false,
      error:
        `Couples’ suppliers are filed under “${tileRow.label_en}” (${names}). ` +
        'Deleting it would take them off their Suppliers page — it needs a code change first.',
    };
  }

  // Sub-categories still hard-block (tier-3) — those aren't re-pointable here.
  const { count: childCount } = await admin
    .from('service_categories')
    .select('id', { count: 'exact', head: true })
    .eq('parent_id', tile);
  if ((childCount ?? 0) > 0) {
    return { ok: false, error: 'This category has sub-categories — remove those first.' };
  }

  const [canonRes, refRes] = await Promise.all([
    admin.from('canonical_service_taxonomy').select('canonical_service').eq('tile_id', tile),
    admin.from('onboarding_refinements').select('leaf_key').eq('tile_id', tile),
  ]);
  const canonicals = (canonRes.data ?? []).map((r) => r.canonical_service as string);
  const refinements = (refRes.data ?? []).map((r) => r.leaf_key as string);
  const hasContents = canonicals.length > 0 || refinements.length > 0;

  // Empty tile → plain delete, no destination needed.
  if (!hasContents) {
    const { error } = await admin.from('service_categories').delete().eq('id', tile);
    if (error) return { ok: false, error: error.message };
    await admin.from('admin_audit_log').insert({
      action: 'taxonomy.delete_tile',
      target_table: 'service_categories',
      target_id: tile,
      before_json: { label_en: tileRow.label_en, parent_id: tileRow.parent_id, canonicals: [], refinements: [] },
      actor_user_id: gate.user.id,
    });
    revalidatePath(BASE);
    revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
    return { ok: true, message: `Deleted "${tileRow.label_en}".` };
  }

  // Non-empty → a destination is mandatory (never strand a canonical).
  if (!dest) {
    return {
      ok: false,
      error: 'This category still holds services or “what couples choose” cards — choose a destination category for them.',
    };
  }
  if (dest === tile) return { ok: false, error: 'Pick a different destination category.' };
  const { data: destRow } = await admin
    .from('service_categories')
    .select('id, parent_id, tier')
    .eq('id', dest)
    .maybeSingle();
  if (!destRow || destRow.tier !== 2 || !destRow.parent_id) {
    return { ok: false, error: 'Pick a valid destination category.' };
  }

  // 1. Re-point canonicals (tile_id + denormalized folder_id → dest's folder).
  if (canonicals.length > 0) {
    const { error } = await admin
      .from('canonical_service_taxonomy')
      .update({ tile_id: dest, folder_id: destRow.parent_id, updated_at: new Date().toISOString() })
      .eq('tile_id', tile);
    if (error) return { ok: false, error: `Could not move services: ${error.message}` };
  }

  // 2. Re-point anchored refinements.
  if (refinements.length > 0) {
    const { error } = await admin
      .from('onboarding_refinements')
      .update({ tile_id: dest, updated_at: new Date().toISOString() })
      .eq('tile_id', tile);
    if (error) {
      // Compensating rollback of step 1 so nothing is stranded on a
      // half-emptied, about-to-be-deleted tile.
      if (canonicals.length > 0) {
        await admin
          .from('canonical_service_taxonomy')
          .update({ tile_id: tile, folder_id: tileRow.parent_id, updated_at: new Date().toISOString() })
          .in('canonical_service', canonicals);
      }
      return { ok: false, error: `Could not move refinements: ${error.message}` };
    }
  }

  // 3. Delete the now-empty tile.
  const { error: delErr } = await admin.from('service_categories').delete().eq('id', tile);
  if (delErr) {
    // Rollback both re-points — the tile survives, so its contents must too.
    if (canonicals.length > 0) {
      await admin
        .from('canonical_service_taxonomy')
        .update({ tile_id: tile, folder_id: tileRow.parent_id, updated_at: new Date().toISOString() })
        .in('canonical_service', canonicals);
    }
    if (refinements.length > 0) {
      await admin
        .from('onboarding_refinements')
        .update({ tile_id: tile, updated_at: new Date().toISOString() })
        .in('leaf_key', refinements);
    }
    return { ok: false, error: delErr.message };
  }

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.delete_tile',
    target_table: 'service_categories',
    target_id: tile,
    before_json: {
      label_en: tileRow.label_en,
      parent_id: tileRow.parent_id,
      canonicals,
      refinements,
      moved_to: dest,
    },
    after_json: { moved_to: dest, moved_canonicals: canonicals.length, moved_refinements: refinements.length },
    actor_user_id: gate.user.id,
  });

  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  return {
    ok: true,
    message: `Deleted "${tileRow.label_en}" — ${canonicals.length} service(s) and ${refinements.length} refinement set(s) moved.`,
  };
}

// ── Refinements (Studio inspector · Refinements tab) ────────────────────────────
//
// These edit the onboarding "what kind of X?" refinements anchored to a tile
// (onboarding_refinements.tile_id + onboarding_refinement_options). The four CRUD
// actions are redirect-back form actions (they re-open the tile on the
// Refinements tab via the `t-<tile>` anchor + `_opentab=refinements`). The two
// reorder actions return JSON (drag/up-down) following the PR-2 pattern exactly.
// All logic lives in lib/refinements-mutations.ts so it's shared, key-immutable,
// and photo-validated in one place. leaf_key / option_key are NEVER regenerated.

/** Update a refinement leaf's label / description / status / main photo. */
export async function updateRefinementLeaf(leafKey: string, formData: FormData) {
  const user = await requireAdmin();
  const key = String(leafKey ?? '').trim();
  if (!key) redirectBack(formData, 'error', 'Missing leaf.');
  const admin = createAdminClient();
  const res = await updateLeafCore(admin, key, {
    label: String(formData.get('label_en') ?? ''),
    description: String(formData.get('description_en') ?? ''),
    mainPhotoUploaded: formData.get('main_photo_url'),
    mainPhotoCurrent: formData.get('main_photo_current'),
    retired: formData.get('status') === 'retired',
  });
  if (!res.ok) redirectBack(formData, 'error', res.error);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.update_refinement_leaf',
    target_table: 'onboarding_refinements',
    target_id: key,
    after_json: { label_en: String(formData.get('label_en') ?? '').trim(), retired: formData.get('status') === 'retired' },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath(ONBOARDING_PATH);
  redirectBack(formData, 'ok', 'Refinement saved.');
}

/** Update an existing option's emoji / label / status / photo. */
export async function updateRefinementOption(leafKey: string, optionKey: string, formData: FormData) {
  const user = await requireAdmin();
  const key = String(leafKey ?? '').trim();
  const opt = String(optionKey ?? '').trim();
  if (!key || !opt) redirectBack(formData, 'error', 'Missing option.');
  const admin = createAdminClient();
  const res = await updateOptionCore(admin, key, opt, {
    emoji: String(formData.get('emoji') ?? ''),
    label: String(formData.get('label_en') ?? ''),
    photoUploaded: formData.get('photo_url'),
    photoCurrent: formData.get('photo_current'),
    retired: formData.get('status') === 'retired',
  });
  if (!res.ok) redirectBack(formData, 'error', res.error);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.update_refinement_option',
    target_table: 'onboarding_refinement_options',
    target_id: `${key}:${opt}`,
    after_json: { label_en: String(formData.get('label_en') ?? '').trim(), retired: formData.get('status') === 'retired' },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath(ONBOARDING_PATH);
  redirectBack(formData, 'ok', 'Option saved.');
}

/** Add a new option to a leaf (photo REQUIRED · projectable leaves blocked). */
export async function addRefinementOption(leafKey: string, formData: FormData) {
  const user = await requireAdmin();
  const key = String(leafKey ?? '').trim();
  if (!key) redirectBack(formData, 'error', 'Missing leaf.');
  const admin = createAdminClient();
  const label = String(formData.get('label_en') ?? '').trim();
  const res = await addOptionCore(admin, key, {
    emoji: String(formData.get('emoji') ?? ''),
    label,
    photoUploaded: formData.get('photo_url'),
  });
  if (!res.ok) redirectBack(formData, 'error', res.error);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.add_refinement_option',
    target_table: 'onboarding_refinement_options',
    target_id: `${key}:${label}`,
    after_json: { leaf_key: key, option_key: label },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath(ONBOARDING_PATH);
  redirectBack(formData, 'ok', `Added “${label}”.`);
}

/** Permanently remove an option (projectable leaves blocked). */
export async function removeRefinementOption(leafKey: string, optionKey: string, formData: FormData) {
  const user = await requireAdmin();
  const key = String(leafKey ?? '').trim();
  const opt = String(optionKey ?? '').trim();
  if (!key || !opt) redirectBack(formData, 'error', 'Missing option.');
  const admin = createAdminClient();
  const res = await removeOptionCore(admin, key, opt);
  if (!res.ok) redirectBack(formData, 'error', res.error);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.remove_refinement_option',
    target_table: 'onboarding_refinement_options',
    target_id: `${key}:${opt}`,
    before_json: { leaf_key: key, option_key: opt },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath(ONBOARDING_PATH);
  redirectBack(formData, 'ok', 'Option removed.');
}

/**
 * Admin: persist a drag-to-reorder of the LEAVES anchored to one tile. The
 * client sends the tile id + the full new order of its leaf keys. Validated as a
 * permutation of the tile's current leaves (a drag can shuffle but never add /
 * drop / dupe) via the shared `validateReorder`, then only the rows whose
 * sort_order actually changed get a write (`computeReorder`). ONE audit row
 * carries the before/after order arrays. Onboarding reads leaf order live.
 */
export async function reorderRefinementLeaves(
  tileId: string,
  orderedLeafKeys: string[],
): Promise<StudioActionResult> {
  const gate = await requireAdminJson();
  if ('error' in gate) return { ok: false, error: gate.error };

  const tile = String(tileId ?? '').trim();
  const ordered = (orderedLeafKeys ?? []).map((s) => String(s).trim()).filter(Boolean);
  if (!tile) return { ok: false, error: 'Missing category.' };

  const admin = createAdminClient();
  const { data: leaves } = await admin
    .from('onboarding_refinements')
    .select('leaf_key, sort_order')
    .eq('tile_id', tile);
  const rows = (leaves ?? []) as { leaf_key: string; sort_order: number }[];
  if (rows.length === 0) return { ok: false, error: 'No “what couples choose” cards anchored to this category.' };

  const currentIds = rows.map((r) => r.leaf_key);
  const valid = validateReorder(currentIds, ordered);
  if (!valid.ok) return { ok: false, error: valid.reason };

  const currentSort: Record<string, number> = {};
  for (const r of rows) currentSort[r.leaf_key] = r.sort_order;
  const writes = computeReorder(ordered, currentSort);
  if (writes.length === 0) return { ok: true, message: 'Order unchanged.' };

  for (const w of writes) {
    const { error } = await admin
      .from('onboarding_refinements')
      .update({ sort_order: w.sort_order, updated_at: new Date().toISOString() })
      .eq('leaf_key', w.id);
    if (error) return { ok: false, error: error.message };
  }

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.reorder_refinement_leaves',
    target_table: 'onboarding_refinements',
    target_id: tile,
    before_json: { order: currentIds },
    after_json: { order: ordered },
    actor_user_id: gate.user.id,
  });

  revalidatePath(BASE);
  revalidatePath(ONBOARDING_PATH);
  return { ok: true, message: 'Order saved.' };
}

/**
 * Admin: persist a drag-to-reorder of the OPTIONS within one leaf. Same shape as
 * reorderRefinementLeaves — validated as a permutation of the leaf's current
 * option keys, minimal-diff writes, ONE audit row. Option order is what couples
 * see in the "what kind of X?" grid.
 */
export async function reorderRefinementOptions(
  leafKey: string,
  orderedOptionKeys: string[],
): Promise<StudioActionResult> {
  const gate = await requireAdminJson();
  if ('error' in gate) return { ok: false, error: gate.error };

  const leaf = String(leafKey ?? '').trim();
  const ordered = (orderedOptionKeys ?? []).map((s) => String(s).trim()).filter(Boolean);
  if (!leaf) return { ok: false, error: 'Missing leaf.' };

  const admin = createAdminClient();
  const { data: opts } = await admin
    .from('onboarding_refinement_options')
    .select('option_key, sort_order')
    .eq('leaf_key', leaf);
  const rows = (opts ?? []) as { option_key: string; sort_order: number }[];
  if (rows.length === 0) return { ok: false, error: 'No options under this refinement.' };

  const currentIds = rows.map((r) => r.option_key);
  const valid = validateReorder(currentIds, ordered);
  if (!valid.ok) return { ok: false, error: valid.reason };

  const currentSort: Record<string, number> = {};
  for (const r of rows) currentSort[r.option_key] = r.sort_order;
  const writes = computeReorder(ordered, currentSort);
  if (writes.length === 0) return { ok: true, message: 'Order unchanged.' };

  for (const w of writes) {
    const { error } = await admin
      .from('onboarding_refinement_options')
      .update({ sort_order: w.sort_order, updated_at: new Date().toISOString() })
      .eq('leaf_key', leaf)
      .eq('option_key', w.id);
    if (error) return { ok: false, error: error.message };
  }

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.reorder_refinement_options',
    target_table: 'onboarding_refinement_options',
    target_id: leaf,
    before_json: { order: currentIds },
    after_json: { order: ordered },
    actor_user_id: gate.user.id,
  });

  revalidatePath(BASE);
  revalidatePath(ONBOARDING_PATH);
  return { ok: true, message: 'Order saved.' };
}

// ── Leaf REFINEMENTS (vendor attribute schema) ──────────────────────────────
//
// The owner-clarified "refinements" = the per-leaf vendor attributes stored in
// `canonical_service_schemas.category_specific_attributes` (shooting_style,
// cuisine, coverage_hours, …). These redirect-back form actions are the Studio's
// FIRST editor for them. Every write is ADDITIVE-ONLY (0044 never-orphan
// contract, enforced in lib/leaf-attribute-schema.ts): keys + option VALUES are
// immutable, retire is soft, and each write bumps schema_version +1. The pure
// module does all the JSONB shaping + validation; these actions only load the
// row, apply the result, audit before/after of the touched field, and
// revalidate the Studio + the vendor form that renders the schema.

/**
 * Shared spine for the five leaf-refinement form actions. Loads the schema row,
 * runs the caller's pure mutation, writes `category_specific_attributes` +
 * `schema_version` in one UPDATE, and audits the before/after of just the
 * touched field so the log stays legible. Redirect-back keeps the service's
 * panel open so a save lands where the admin was.
 */
async function applyLeafAttributeMutation(
  formData: FormData,
  fieldKeyForAudit: string,
  auditAction: string,
  mutate: (attrs: LeafAttributeMap, version: number) => SchemaMutationResult,
  successMsg: (result: Extract<SchemaMutationResult, { ok: true }>) => string,
): Promise<never> {
  const user = await requireAdmin();
  const canonical = String(formData.get('canonical_service') ?? '').trim();
  if (!canonical) redirectBack(formData, 'error', 'Missing service.');

  const admin = createAdminClient();
  const { data: row, error: readErr } = await admin
    .from('canonical_service_schemas')
    .select('canonical_service, schema_version, category_specific_attributes')
    .eq('canonical_service', canonical)
    .maybeSingle();
  if (readErr) redirectBack(formData, 'error', readErr.message);
  if (!row) redirectBack(formData, 'error', `Unknown service "${canonical}".`);

  const before = (row.category_specific_attributes ?? {}) as LeafAttributeMap;
  const version = (row.schema_version as number) ?? 1;
  const result = mutate(before, version);
  if (!result.ok) redirectBack(formData, 'error', result.error);

  const { error: writeErr } = await admin
    .from('canonical_service_schemas')
    .update({
      category_specific_attributes: result.attributes,
      schema_version: result.schemaVersion,
      updated_at: new Date().toISOString(),
    })
    .eq('canonical_service', canonical);
  if (writeErr) redirectBack(formData, 'error', writeErr.message);

  await admin.from('admin_audit_log').insert({
    action: auditAction,
    target_table: 'canonical_service_schemas',
    target_id: canonical,
    before_json: {
      schema_version: version,
      field: fieldKeyForAudit || null,
      def: fieldKeyForAudit ? before[fieldKeyForAudit] ?? null : null,
    },
    after_json: {
      schema_version: result.schemaVersion,
      field: fieldKeyForAudit || null,
      def: fieldKeyForAudit ? result.attributes[fieldKeyForAudit] ?? null : null,
    },
    actor_user_id: user.id,
  });

  revalidatePath(BASE);
  revalidatePath(VENDOR_ATTR_PATH);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  // Lands back on the service's own panel (its `_open` field) — the editor
  // lives there now, not on a category tab.
  redirectBack(formData, 'ok', successMsg(result));
}

/**
 * Admin: add a NEW refinement (attribute field) to a leaf. Label → immutable
 * snake_case key (collision-checked against every existing field, retired or
 * not). Type is one of the vendor-form-supported shapes; enum / multi_select
 * carry an initial comma-separated option list.
 */
export async function addLeafAttributeFieldAction(formData: FormData): Promise<never> {
  const label = String(formData.get('field_label') ?? '').trim();
  const type = String(formData.get('field_type') ?? '').trim();
  const optionsRaw = String(formData.get('field_options') ?? '').trim();
  const options = optionsRaw
    ? optionsRaw.split(',').map((o) => o.trim()).filter(Boolean)
    : [];
  const key = slugify(label, '_');
  return applyLeafAttributeMutation(
    formData,
    key,
    'taxonomy.leaf_attr_add_field',
    (attrs, v) => addLeafAttributeField(attrs, v, { label, type, options }),
    () => `Added refinement "${label}".`,
  );
}

/** Admin: add an option to an existing pick-one / pick-many refinement. */
export async function addLeafAttributeOptionAction(formData: FormData): Promise<never> {
  const fieldKey = String(formData.get('field_key') ?? '').trim();
  const label = String(formData.get('option_label') ?? '').trim();
  return applyLeafAttributeMutation(
    formData,
    fieldKey,
    'taxonomy.leaf_attr_add_option',
    (attrs, v) => addLeafAttributeOption(attrs, v, { fieldKey, label }),
    () => `Added option to "${fieldKey}".`,
  );
}

/** Admin: relabel a refinement's display label. Key is never touched (safe —
 *  the payload keys on the field key, never the label). */
export async function relabelLeafAttributeFieldAction(formData: FormData): Promise<never> {
  const fieldKey = String(formData.get('field_key') ?? '').trim();
  const label = String(formData.get('field_label') ?? '').trim();
  return applyLeafAttributeMutation(
    formData,
    fieldKey,
    'taxonomy.leaf_attr_relabel_field',
    (attrs, v) => relabelLeafAttributeField(attrs, v, { fieldKey, label }),
    () => `Renamed "${fieldKey}".`,
  );
}

/** Admin: soft-retire OR un-retire a whole refinement. The def + its options
 *  stay in the schema so saved vendor payloads keep validating. */
export async function retireLeafAttributeFieldAction(formData: FormData): Promise<never> {
  await requireCatalogueEscalated(formData);
  const fieldKey = String(formData.get('field_key') ?? '').trim();
  const retired = String(formData.get('retired') ?? '') === 'true';
  return applyLeafAttributeMutation(
    formData,
    fieldKey,
    'taxonomy.leaf_attr_retire_field',
    (attrs, v) => retireLeafAttributeField(attrs, v, { fieldKey, retired }),
    () => `${retired ? 'Retired' : 'Restored'} "${fieldKey}".`,
  );
}

/** Admin: soft-retire OR un-retire a single option VALUE. The value stays inside
 *  `options` (validation survives); only the render layer hides it. */
export async function retireLeafAttributeOptionAction(formData: FormData): Promise<never> {
  await requireCatalogueEscalated(formData);
  const fieldKey = String(formData.get('field_key') ?? '').trim();
  const option = String(formData.get('option') ?? '').trim();
  const retired = String(formData.get('retired') ?? '') === 'true';
  return applyLeafAttributeMutation(
    formData,
    fieldKey,
    'taxonomy.leaf_attr_retire_option',
    (attrs, v) => retireLeafAttributeOption(attrs, v, { fieldKey, option, retired }),
    () => `${retired ? 'Retired' : 'Restored'} option "${option}".`,
  );
}

// ════════════════════════════════════════════════════════════════════════════
// VOCABULARIES — the scoping vocab tables folded into the Studio (PR 6).
//
// Two additive-only vocabularies power classification scoping:
//   • event_type_vocab — validates applicable_event_types on tiles + canonicals.
//   • faith_vocab      — the FK/CHECK target for canonical faith tags (Title-Case).
//
// Additive-only contract (mirrors the leaf-attribute + refinement editors):
//   - KEYS are IMMUTABLE once minted; rows are NEVER deleted.
//   - "deactivate" = soft (status → inactive/retired); existing arrays keep the
//     key and behavior stays fail-open. Only add-new + relabel + reorder + status.
//
// Event-type vocab edits here touch ONLY event_type_vocab. They NEVER touch the
// `events.event_type` enum/CHECK (rebuilt by swap migrations) nor the couple-
// side Event-Type Engine gating — a vocab row is for CATEGORY SCOPING, not a
// couple-facing launch. That separation is intentional.
// ════════════════════════════════════════════════════════════════════════════

/**
 * Admin: relabel an event-type vocab row (label_en only — the key is permanent).
 * Redirect-back to the Vocabularies → Event types view.
 */
export async function relabelEventTypeVocab(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const key = String(formData.get('event_type') ?? '').trim();
  const label = String(formData.get('label_en') ?? '').trim();
  if (!key) redirectBack(formData, 'error', 'Missing event type.');
  if (label.length < 2 || label.length > 80) {
    redirectBack(formData, 'error', 'Label must be 2–80 characters.');
  }
  const admin = createAdminClient();
  const { data: before } = await admin
    .from('event_type_vocab')
    .select('label_en')
    .eq('event_type', key)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Event type not found.');
  const { error } = await admin
    .from('event_type_vocab')
    .update({ label_en: label, updated_at: new Date().toISOString() })
    .eq('event_type', key);
  revalidateTag(GLOBAL_SETTINGS_TAGS.eventTypeVocab);
  // The home page remembers the event types for 60 s — forget them now (lib/home-shelf-clear.ts).
  clearHomeShelf('eventTypes');
  if (error) redirectBack(formData, 'error', error.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.vocab_event_relabel',
    target_table: 'event_type_vocab',
    target_id: key,
    before_json: { label_en: before.label_en },
    after_json: { label_en: label },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', `Renamed to "${label}".`);
}

/**
 * Admin: nudge an event-type vocab row up or down in sort order (swap with its
 * neighbor). Sort order drives the order it appears in scoping pickers.
 */
export async function reorderEventTypeVocab(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const key = String(formData.get('event_type') ?? '').trim();
  const dir = String(formData.get('dir') ?? '').trim();
  if (!key || (dir !== 'up' && dir !== 'down')) redirectBack(formData, 'error', 'Bad move.');
  const admin = createAdminClient();
  const { data: rows } = await admin
    .from('event_type_vocab')
    .select('event_type, sort_order')
    .eq('status', 'active')
    .order('sort_order', { ascending: true });
  const list = (rows ?? []) as { event_type: string; sort_order: number }[];
  const idx = list.findIndex((r) => r.event_type === key);
  if (idx === -1) redirectBack(formData, 'error', 'Event type not found.');
  const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= list.length) redirectBack(formData, 'ok', 'Already at the edge.');
  const a = list[idx]!;
  const b = list[swapIdx]!;
  const { error: e1 } = await admin
    .from('event_type_vocab')
    .update({ sort_order: b.sort_order, updated_at: new Date().toISOString() })
    .eq('event_type', a.event_type);
  const { error: e2 } = await admin
    .from('event_type_vocab')
    .update({ sort_order: a.sort_order, updated_at: new Date().toISOString() })
    .eq('event_type', b.event_type);
  revalidateTag(GLOBAL_SETTINGS_TAGS.eventTypeVocab);
  if (e1 || e2) redirectBack(formData, 'error', (e1 ?? e2)!.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.vocab_event_reorder',
    target_table: 'event_type_vocab',
    target_id: key,
    before_json: { [a.event_type]: a.sort_order, [b.event_type]: b.sort_order },
    after_json: { [a.event_type]: b.sort_order, [b.event_type]: a.sort_order },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', 'Reordered.');
}

// ── Event-type ROSTER grain (couple launch) — folded from /admin/event-types ──
//
// The event_type_vocab row carries TWO lifecycle levers, edited from ONE Studio
// bucket now (Taxonomy Studio PR 7 folds the standalone /admin/event-types
// roster in). The vocab actions above own the CATEGORY-SCOPING grain (relabel /
// reorder / activate-deactivate for the scoping pickers). The actions below own
// the COUPLE-LAUNCH grain that used to live on /admin/event-types: the `enabled`
// create-event-picker lever, the richer presentation fields (emoji · tagline ·
// sort · onboarding href · hero photo), and retire/unretire (status). They
// delegate to the SAME shared cores the legacy surface calls
// (lib/event-types-mutations) — one source of truth, byte-identical writes, no
// gating-semantics change. `status` is one column: "Deactivate" (scoping) and
// "Retire" (launch) write the same value; both surfaces are shown so the admin
// sees the full lifecycle without leaving the bucket.

/** Every surface that renders the event-type roster — refresh after a launch/
 *  presentation/retire write so the couple picker + vendor checkboxes + the
 *  marketplace filter follow live (matches the legacy revalidateRosterSurfaces). */
function revalidateEventTypeRosterSurfaces() {
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  revalidatePath('/dashboard/create-event');
  revalidatePath('/vendor-dashboard/profile');
}

/** The three words of an event type's Status ▾, over two columns. */
const EVENT_TYPE_STATUSES = {
  picker: { label: 'In the picker', status: 'active', enabled: true },
  hidden: { label: 'Hidden from couples', status: 'active', enabled: false },
  retired: { label: 'Retired', status: 'retired', enabled: false },
} as const;
type EventTypeStatusWord = keyof typeof EVENT_TYPE_STATUSES;

/**
 * The merged Status ▾ (owner approval 2026-10-02): ONE word replaces the four
 * buttons across two grains (Deactivate · Retire · Show in picker · Un-retire).
 * It writes both columns through the SAME shared cores the four buttons used,
 * in the order that keeps every intermediate state legal under the
 * `event_type_vocab_retired_is_hidden` CHECK: un-retire before showing,
 * retire (which forces enabled=false) in one write. Wedding is locked in the
 * picker — the cores refuse, and so does the database.
 */
export async function setEventTypeStatus(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  // A8·L-8: Retired and Hidden from couples are "retire · hide for everyone" — Catalogue · Escalated, asked before
  // anything is written (the host-ask answer below writes too).
  const askedWord = String(formData.get('status') ?? '').trim();
  if (askedWord === 'retired' || askedWord === 'hidden') await requireCatalogueEscalated(formData);
  // ➕ An answer to a host's "Ask us to add it" rides this action (+0 actions — owner 2026-10-28).
  if (formData.has('request_id')) await answerEventTypeAsk(formData, user.id);
  const key = String(formData.get('event_type') ?? '').trim();
  const word = String(formData.get('status') ?? '').trim();
  if (!key) redirectBack(formData, 'error', 'Missing event type.');
  if (!(word in EVENT_TYPE_STATUSES)) redirectBack(formData, 'error', 'Pick a status.');
  const want = EVENT_TYPE_STATUSES[word as EventTypeStatusWord];
  if (key === 'wedding' && word !== 'picker') {
    redirectBack(formData, 'error', 'Wedding always stays in the picker.');
  }
  const admin = createAdminClient();
  const { data: before } = await admin
    .from('event_type_vocab')
    .select('status, enabled, label_en')
    .eq('event_type', key)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Event type not found.');
  if (before.status === want.status && before.enabled === want.enabled) {
    redirectBack(formData, 'ok', `${before.label_en} is already “${want.label}”.`);
  }

  if (want.status === 'retired') {
    const res = await retireEventTypeCore(admin, user.id, key);
    if (!res.ok) redirectBack(formData, 'error', res.error === 'not_found' ? 'Event type not found.' : res.error);
  } else {
    if (before.status === 'retired') {
      const res = await unretireEventTypeCore(admin, user.id, key);
      if (!res.ok) redirectBack(formData, 'error', res.error === 'not_found' ? 'Event type not found.' : res.error);
    }
    if (before.enabled !== want.enabled || before.status === 'retired') {
      const res = await setEventTypeEnabledCore(admin, user.id, key, want.enabled);
      if (!res.ok) redirectBack(formData, 'error', res.error === 'not_found' ? 'Event type not found.' : res.error);
    }
  }
  revalidateEventTypeRosterSurfaces();
  // ➕ In the picker now: every host who asked for it is told, in the app (owner 2026-10-28 — no email).
  const told = word === 'picker' ? await tellAsksTheTypeIsReady(admin, key, before.label_en, user.id) : 0;
  redirectBack(
    formData,
    'ok',
    `${before.label_en} is now “${want.label}”.${told > 0 ? ` ${formatCount(told)} ${told === 1 ? 'host who asked was' : 'hosts who asked were'} told.` : ''}`,
  );
}

/**
 * ➕ The admin's answer to one host's ask (Admin › Event types › "Asked for by hosts"; owner 2026-10-28). Posted to
 * `setEventTypeStatus` with `request_id` and ONE of:
 *   · `request_answer=dismiss`            → closed without a type;
 *   · `request_answer=link` + `event_type` → it IS that existing type. In the picker already → the host is told now;
 *                                            hidden → told the moment its Status becomes “In the picker”.
 * Always ends in a redirect — the status half of the action never runs for an answer.
 */
async function answerEventTypeAsk(formData: FormData, adminUserId: string): Promise<never> {
  const requestId = String(formData.get('request_id') ?? '').trim();
  const answer = String(formData.get('request_answer') ?? '').trim();
  const key = String(formData.get('event_type') ?? '').trim();
  const admin = createAdminClient();
  const now = new Date().toISOString();
  if (answer === 'dismiss') {
    const { data, error } = await admin
      .from('event_type_requests')
      .update({ status: 'dismissed', resolved_at: now, resolved_by: adminUserId })
      .eq('request_id', requestId)
      .in('status', ['pending', 'linked'])
      .select('request_id');
    if (error) redirectBack(formData, 'error', error.message);
    if (!data || data.length === 0) redirectBack(formData, 'error', 'That ask was already answered.');
    revalidatePath(BASE);
    redirectBack(formData, 'ok', 'Ask closed.');
  }
  if (answer !== 'link' || !key) redirectBack(formData, 'error', 'Pick the event type it is.');
  const { data: type } = await admin
    .from('event_type_vocab')
    .select('label_en, status, enabled')
    .eq('event_type', key)
    .maybeSingle();
  if (!type) redirectBack(formData, 'error', 'Event type not found.');
  const { data: linked, error: linkError } = await admin
    .from('event_type_requests')
    .update({ status: 'linked', event_type: key, resolved_at: now, resolved_by: adminUserId })
    .eq('request_id', requestId)
    .in('status', ['pending', 'linked'])
    .select('request_id');
  if (linkError) redirectBack(formData, 'error', linkError.message);
  if (!linked || linked.length === 0) redirectBack(formData, 'error', 'That ask was already answered.');
  const inPicker = type.status === 'active' && type.enabled === true;
  const told = inPicker ? await tellAsksTheTypeIsReady(admin, key, type.label_en, adminUserId) : 0;
  revalidatePath(BASE);
  redirectBack(
    formData,
    'ok',
    inPicker
      ? `Linked to ${type.label_en} — ${formatCount(told)} told.`
      : `Linked to ${type.label_en}. They’re told when its Status is “In the picker”.`,
  );
}

/**
 * Studio: create an event type with the FULL roster shape (explicit snake_case
 * key + name + emoji + tagline + sort). Lands status='active', enabled=FALSE.
 * Delegates to the shared core; the legacy /admin/event-types create-form uses
 * the same core. Replaces the label-only scoping quick-add for the Studio bucket
 * so there is ONE add path. A blank key is made from the name (snake_case), so
 * the page's "+ Add" row needs only the name; the key is permanent either way.
 */
export async function createEventTypeRoster(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const label = String(formData.get('label_en') ?? '').trim();
  const typedKey = String(formData.get('event_type') ?? '').trim().toLowerCase();
  const key = typedKey || slugify(label, '_').slice(0, 31);
  const admin = createAdminClient();
  const res = await createEventTypeCore(admin, user.id, {
    key,
    label: String(formData.get('label_en') ?? ''),
    emoji: String(formData.get('emoji') ?? ''),
    description: String(formData.get('description') ?? ''),
    sortOrder: Number(formData.get('sort_order')),
  });
  if (!res.ok) {
    if (res.error === 'exists') {
      redirectBack(formData, 'error', `"${key}" already exists — keys are permanent, edit the existing row instead.`);
    }
    redirectBack(formData, 'error', res.error);
  }
  // ➕ Made from a host's ask (owner 2026-10-28): the ask is linked to the new type now; the host is told when its
  // Status becomes “In the picker” (`setEventTypeStatus`). A lost link is said, never silent.
  const askId = String(formData.get('request_id') ?? '').trim();
  if (askId) {
    const { error: askError } = await admin
      .from('event_type_requests')
      .update({ status: 'linked', event_type: res.data.key, resolved_at: new Date().toISOString(), resolved_by: user.id })
      .eq('request_id', askId)
      .in('status', ['pending', 'linked']);
    if (askError) {
      logQueryError('createEventTypeRoster.linkAsk', askError, { request_id: askId }, 'graceful_degrade');
      redirectBack(formData, 'error', `${res.data.label} created, but the ask could not be linked — link it from the list.`, {
        open: res.data.key,
      });
    }
  }
  revalidateEventTypeRosterSurfaces();
  redirectBack(
    formData,
    'ok',
    `${res.data.label} created. It stays hidden from couples until its Status is “In the picker”.`,
    { open: res.data.key },
  );
}

/**
 * ➕ ADMIN › CATEGORIES › HUB TOOLS — save ONE category's tool switches + its default scan mode (admin supplier slice,
 * owner 2026-10-28; DECISION_LOG "HUB TOOLS BY SERVICE — … ONE SHARED LIBRARY"). In place: returns a result for the
 * client to say "Saved ✓" — a save never resets the screen. The whole decision (known category id, known tools, known
 * mode) is `parseHubToolsSave` in lib/hub-tools.ts, which a test calls.
 */
export async function setCategoryHubTools(formData: FormData): Promise<StudioActionResult> {
  const user = await requireAdmin();
  const admin = createAdminClient();
  // The ACTIVE library, read at press time — a switch can only name a tool record that exists and is on.
  const { data: libRows, error: libErr } = await admin
    .from('hub_tools')
    .select('tool_key, label, template')
    .eq('is_active', true);
  if (libErr || !libRows) return { ok: false, error: 'Couldn’t read the tool library — nothing was saved.' };
  const library = (libRows as Array<{ tool_key: string; label: string; template: string }>)
    .filter((r) => isHubToolTemplate(r.template))
    .map((r) => ({ key: r.tool_key, label: r.label, template: r.template as HubToolTemplate }));
  const parsed = parseHubToolsSave(
    { categoryId: formData.get('category_id'), tools: formData.getAll('tool'), scan: formData.get('scan_default') },
    library,
  );
  if (!parsed) return { ok: false, error: 'That switch names a tool or a scan mode we do not have.' };
  const { data: cat, error: catErr } = await admin
    .from('service_categories')
    .select('id')
    .eq('id', parsed.categoryId)
    .eq('tier', 2)
    .maybeSingle();
  if (catErr) return { ok: false, error: 'Couldn’t check that category — nothing was saved.' };
  if (!cat) return { ok: false, error: 'Category not found — nothing was saved.' };

  const now = new Date().toISOString();
  // 1 · the switches ON (idempotent) · 2 · every other ACTIVE tool OFF for this category · 3 · the settings row.
  // An inactive tool's switch is left alone — Turn off keeps data.
  if (parsed.tools.length > 0) {
    const { error } = await admin
      .from('category_hub_tool_switches')
      .upsert(parsed.tools.map((tool_key) => ({ category_id: parsed.categoryId, tool_key })), { onConflict: 'category_id,tool_key', ignoreDuplicates: true });
    if (error) return { ok: false, error: 'Couldn’t save — nothing changed. Try again.' };
  }
  const off = library.map((t) => t.key).filter((k) => !parsed.tools.includes(k));
  if (off.length > 0) {
    const { error } = await admin
      .from('category_hub_tool_switches')
      .delete()
      .eq('category_id', parsed.categoryId)
      .in('tool_key', off);
    if (error) return { ok: false, error: 'Saved the switches you turned on, but not the ones you turned off — refresh and try again.' };
  }
  const { error: setErr } = await admin
    .from('category_hub_settings')
    .upsert({ category_id: parsed.categoryId, scan_default: parsed.scan, updated_at: now, updated_by: user.id }, { onConflict: 'category_id' });
  if (setErr) return { ok: false, error: 'Saved the switches, but not the scan default — try again.' };

  // supabase-error-ignored: the audit row is best-effort, as on every other write in this file — the switches already saved.
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.set_hub_tools',
    target_table: 'category_hub_settings',
    target_id: parsed.categoryId,
    after_json: { tools: parsed.tools, scan_default: parsed.scan },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  return { ok: true, message: 'Saved ✓' };
}

/**
 * Studio: edit an event type's presentation fields (name · emoji · tagline ·
 * sort · onboarding href · hero photo). The key is immutable. Delegates to the
 * shared core.
 */
export async function updateEventTypePresentation(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const key = String(formData.get('event_type') ?? '').trim();
  const admin = createAdminClient();
  const res = await updateEventTypeCore(admin, user.id, {
    key,
    label: String(formData.get('label_en') ?? ''),
    emoji: String(formData.get('emoji') ?? ''),
    description: String(formData.get('description') ?? ''),
    onboardingHref: String(formData.get('onboarding_href') ?? ''),
    heroPhotoUrl: String(formData.get('hero_photo_url') ?? ''),
    sortOrder: Number(formData.get('sort_order')),
  });
  if (!res.ok) {
    if (res.error === 'not_found') redirectBack(formData, 'error', 'Event type not found.');
    redirectBack(formData, 'error', res.error);
  }
  revalidateEventTypeRosterSurfaces();
  redirectBack(formData, 'ok', `${res.data.label} saved.`);
}

/**
 * Studio: WHO an event type can be for (owner 2026-10-26) — the four ticks under
 * "Who it's for". Delegates to the shared core.
 */
export async function updateEventTypeForWhom(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const key = String(formData.get('event_type') ?? '').trim();
  const admin = createAdminClient();
  const res = await setEventTypeForWhomCore(admin, user.id, { key, forWhom: formData.getAll('for_whom') });
  if (!res.ok) {
    if (res.error === 'not_found') redirectBack(formData, 'error', 'Event type not found.');
    redirectBack(formData, 'error', res.error);
  }
  revalidateEventTypeRosterSurfaces();
  redirectBack(formData, 'ok', 'Who it’s for saved.');
}

// ── Faith vocabulary ─────────────────────────────────────────────────────────
//
// ⚠ FAITH LANDMINE: faith_vocab.faith_key is TITLE-CASE and compared with strict
// `===`. NEVER lowercase, re-case, or normalize a faith key — the add-new mint
// preserves the admin's casing from the label; storage + comparisons stay
// Title-Case. New keys are Title-Cased for a clean default but the raw label
// wins if it already contains casing (e.g. 'INC').

/** Faith launch key = the LOWERCASE ceremony_type that wedding_type_launch_status
 *  rows on, derived from a Title-Case faith_key via the faith registry (NEVER by
 *  lowercasing the faith_key blindly — 'Born Again' → 'born_again', not
 *  'born again'). Falls back to a conservative lowercase+underscore for keys the
 *  registry doesn't row (a freshly-minted faith), which matches the launch seed
 *  convention. */
function faithKeyToCeremonyType(faithKey: string): string {
  if (faithKey === 'Civil') return 'civil';
  const entry = FAITH_REGISTRY.find((f) => f.faithCol === faithKey);
  if (entry) return entry.key;
  return faithKey.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** Title-Case a fresh faith key from a label — capitalizes each word. Preserves
 *  an all-caps acronym the admin typed (INC, LDS, SDA, JW). */
function titleCaseFaithKey(label: string): string {
  return label
    .trim()
    .split(/\s+/)
    .map((w) => (w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join(' ');
}

/** Admin: relabel a faith vocab row (label_en only — faith_key is permanent). */
export async function relabelFaithVocab(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const key = String(formData.get('faith_key') ?? '').trim();
  const label = String(formData.get('label_en') ?? '').trim();
  if (!key) redirectBack(formData, 'error', 'Missing faith.');
  if (label.length < 2 || label.length > 80) {
    redirectBack(formData, 'error', 'Label must be 2–80 characters.');
  }
  const admin = createAdminClient();
  const { data: before } = await admin
    .from('faith_vocab')
    .select('label_en')
    .eq('faith_key', key)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Faith not found.');
  const { error } = await admin
    .from('faith_vocab')
    .update({ label_en: label, updated_at: new Date().toISOString() })
    .eq('faith_key', key);
  if (error) redirectBack(formData, 'error', error.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.vocab_faith_relabel',
    target_table: 'faith_vocab',
    target_id: key,
    before_json: { label_en: before.label_en },
    after_json: { label_en: label },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', `Renamed to "${label}".`);
}

/**
 * Admin: activate / deactivate a faith vocab row (SOFT — status → 'retired').
 * Existing canonical faith tags keep the key; it just drops out of the faith
 * scoping pickers. The couple-facing launch is governed separately by the
 * launch-gate rows (below), not by this taxonomy status.
 */
export async function setFaithVocabStatus(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const key = String(formData.get('faith_key') ?? '').trim();
  const active = String(formData.get('active') ?? '') === '1';
  if (!key) redirectBack(formData, 'error', 'Missing faith.');
  const nextStatus = active ? 'active' : 'retired';
  const admin = createAdminClient();
  const { data: before } = await admin
    .from('faith_vocab')
    .select('status')
    .eq('faith_key', key)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Faith not found.');
  if (before.status === nextStatus) redirectBack(formData, 'ok', 'Status unchanged.');
  const { error } = await admin
    .from('faith_vocab')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('faith_key', key);
  if (error) redirectBack(formData, 'error', error.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.vocab_faith_status',
    target_table: 'faith_vocab',
    target_id: key,
    before_json: { status: before.status },
    after_json: { status: nextStatus },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(
    formData,
    'ok',
    active
      ? `"${key}" is active for faith scoping.`
      : `"${key}" hidden from scoping pickers (existing tags keep working).`,
  );
}

/** Admin: swap a faith vocab row's sort order with its neighbor. */
export async function reorderFaithVocab(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const key = String(formData.get('faith_key') ?? '').trim();
  const dir = String(formData.get('dir') ?? '').trim();
  if (!key || (dir !== 'up' && dir !== 'down')) redirectBack(formData, 'error', 'Bad move.');
  const admin = createAdminClient();
  const { data: rows } = await admin
    .from('faith_vocab')
    .select('faith_key, sort_order')
    .eq('status', 'active')
    .order('sort_order', { ascending: true });
  const list = (rows ?? []) as { faith_key: string; sort_order: number }[];
  const idx = list.findIndex((r) => r.faith_key === key);
  if (idx === -1) redirectBack(formData, 'error', 'Faith not found.');
  const swapIdx = dir === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= list.length) redirectBack(formData, 'ok', 'Already at the edge.');
  const a = list[idx]!;
  const b = list[swapIdx]!;
  const { error: e1 } = await admin
    .from('faith_vocab')
    .update({ sort_order: b.sort_order, updated_at: new Date().toISOString() })
    .eq('faith_key', a.faith_key);
  const { error: e2 } = await admin
    .from('faith_vocab')
    .update({ sort_order: a.sort_order, updated_at: new Date().toISOString() })
    .eq('faith_key', b.faith_key);
  if (e1 || e2) redirectBack(formData, 'error', (e1 ?? e2)!.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.vocab_faith_reorder',
    target_table: 'faith_vocab',
    target_id: key,
    before_json: { [a.faith_key]: a.sort_order, [b.faith_key]: b.sort_order },
    after_json: { [a.faith_key]: b.sort_order, [b.faith_key]: a.sort_order },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', 'Reordered.');
}

/**
 * Admin: which event types ask "Which religion?" and offer this one
 * (`faith_vocab.asked_on_event_types`, migration 20271260148112). Set HERE
 * only — the event type panel shows the result read-only. An empty pick is a
 * real answer (asked nowhere) and is stored as an empty list; NULL, the value
 * every religion starts with, means wedding only. Only ACTIVE event types are
 * accepted (the DB trigger agrees).
 */
export async function setFaithAskedOn(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const key = String(formData.get('faith_key') ?? '').trim();
  if (!key) redirectBack(formData, 'error', 'Missing religion.');
  const selected = Array.from(
    new Set(
      formData
        .getAll('event_types')
        .map((v) => String(v).trim())
        .filter(Boolean),
    ),
  );
  const admin = createAdminClient();
  const { data: before } = await admin
    .from('faith_vocab')
    .select('faith_key, label_en, asked_on_event_types')
    .eq('faith_key', key)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Religion not found.');
  if (selected.length > 0) {
    const { data: vocab } = await admin.from('event_type_vocab').select('event_type').eq('status', 'active');
    const valid = new Set((vocab ?? []).map((v) => v.event_type as string));
    const unknown = selected.filter((t) => !valid.has(t));
    if (unknown.length > 0) {
      redirectBack(formData, 'error', 'Unknown event type(s): ' + unknown.join(', '));
    }
  }
  const next = selected.sort();
  const { error } = await admin
    .from('faith_vocab')
    .update({ asked_on_event_types: next, updated_at: new Date().toISOString() })
    .eq('faith_key', key);
  if (error) redirectBack(formData, 'error', error.message);
  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.vocab_faith_asked_on',
    target_table: 'faith_vocab',
    target_id: key,
    before_json: { asked_on_event_types: before.asked_on_event_types ?? null },
    after_json: { asked_on_event_types: next },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  redirectBack(
    formData,
    'ok',
    next.length === 0
      ? `${before.label_en} is no longer asked on any event type.`
      : `${before.label_en} is asked on ${formatCount(next.length)} event type${next.length === 1 ? '' : 's'}.`,
  );
}

/**
 * Admin: mint a new faith vocab row. The Title-Case key is derived from the
 * label (acronyms preserved) and is IMMUTABLE. Additive-only. A matching
 * launch-gate row (region 'all', status 'coming_soon') is seeded so the new
 * faith is immediately gate-able. ⚠ NEVER lowercase the minted key.
 */
export async function createFaithVocab(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const label = String(formData.get('label_en') ?? '').trim();
  if (label.length < 2 || label.length > 80) {
    redirectBack(formData, 'error', 'Label must be 2–80 characters.');
  }
  const key = titleCaseFaithKey(label);
  if (!key || key.length > 40) redirectBack(formData, 'error', 'Could not derive a faith key.');
  const admin = createAdminClient();
  const { data: existing } = await admin
    .from('faith_vocab')
    .select('faith_key')
    .eq('faith_key', key)
    .maybeSingle();
  if (existing) redirectBack(formData, 'error', `A faith "${key}" already exists.`);
  const { data: last } = await admin
    .from('faith_vocab')
    .select('sort_order')
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();
  const nextSort = ((last?.sort_order as number | undefined) ?? -1) + 1;
  const row = {
    faith_key: key,
    label_en: label,
    sort_order: nextSort,
    status: 'active',
    is_civil: false,
  };
  const { error } = await admin.from('faith_vocab').insert(row);
  if (error) redirectBack(formData, 'error', error.message);

  // Seed a launch-gate row (coming_soon) so the new faith is immediately
  // gate-able from the readiness panel. Non-fatal if it collides.
  const ceremonyType = faithKeyToCeremonyType(key);
  await admin
    .from('wedding_type_launch_status')
    .upsert(
      { ceremony_type: ceremonyType, region: 'all', status: 'coming_soon', updated_at: new Date().toISOString() },
      { onConflict: 'ceremony_type,region', ignoreDuplicates: true },
    );

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.vocab_faith_create',
    target_table: 'faith_vocab',
    target_id: key,
    after_json: { ...row, launch_ceremony_type: ceremonyType },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(formData, 'ok', `${label} added.`, { open: key });
}

// ── Faith launch gate (folded from /admin/wedding-types) ─────────────────────

/**
 * Admin: flip a faith's launch status (Live / Coming soon / Disabled). Delegates
 * to the shared launch-gate core. The form carries the TITLE-CASE faith_key; we
 * map it to the lowercase ceremony_type via the registry (never lowercase the
 * key). Refreshes the couple-facing picker surfaces too.
 */
export async function setFaithLaunchStatus(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const faithKey = String(formData.get('faith_key') ?? '').trim();
  const status = String(formData.get('status') ?? '').trim();
  if (!faithKey || !LAUNCH_STATUSES.includes(status as LaunchStatus)) {
    redirectBack(formData, 'error', 'Invalid input.');
  }
  const admin = createAdminClient();
  const ceremonyType = faithKeyToCeremonyType(faithKey);
  const res = await setWeddingTypeStatusCore(
    admin,
    user.id,
    ceremonyType,
    'all',
    status as LaunchStatus,
  );
  if (!res.ok) redirectBack(formData, 'error', res.error);
  revalidatePath(BASE);
  revalidatePath('/dashboard/create-event');
  revalidatePath('/onboarding/wedding');
  const label =
    status === 'active' ? 'live' : status === 'coming_soon' ? 'coming soon' : 'disabled';
  redirectBack(formData, 'ok', `${faithKey} is now ${label} for couples.`);
}

/** Admin: set a faith's vendor-readiness threshold. Delegates to the shared
 *  launch-gate core; maps faith_key → ceremony_type via the registry. */
export async function setFaithLaunchThreshold(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const faithKey = String(formData.get('faith_key') ?? '').trim();
  const threshold = Number(formData.get('threshold'));
  if (!faithKey) redirectBack(formData, 'error', 'Missing faith.');
  const admin = createAdminClient();
  const ceremonyType = faithKeyToCeremonyType(faithKey);
  const res = await setWeddingTypeThresholdCore(admin, user.id, ceremonyType, 'all', threshold);
  if (!res.ok) redirectBack(formData, 'error', res.error);
  revalidatePath(BASE);
  redirectBack(formData, 'ok', `Threshold saved for ${faithKey}.`);
}

// ════════════════════════════════════════════════════════════════════════════
// LEAF FLAGS — the per-canonical scoping/marketplace flags, editable after
// creation (PR 6). These were settable ONLY at leaf creation before.
//   is_tradition · is_ph · is_rental · marketplace_hidden  (booleans)
//   secondary_tiles (text[] — cross-listing on additional tiles)
// The `dietary` column stays READ-ONLY here (a dietary canonical must never be
// faith-gated — mirrors setServiceFaith's de-faith guard; dietary is a per-vendor
// grade, edited elsewhere). Every write is audit-logged + redirect-back.
// ════════════════════════════════════════════════════════════════════════════

const SERVICE_BOOLEAN_FLAGS: Record<string, string> = {
  is_tradition: 'Cultural / tradition',
  is_ph: 'PH-specific',
  is_rental: 'Rental',
  marketplace_hidden: 'Hidden from marketplace',
};

/**
 * Admin: toggle ONE boolean scoping flag on a canonical. The form carries the
 * flag name + the desired value. Audit-logged, redirect-back to the tile.
 */
export async function setServiceFlag(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  // A8·L-8: `marketplace_hidden` hides a trade for everyone — Catalogue · Escalated. The other flags classify (Basic).
  if (String(formData.get('flag') ?? '').trim() === 'marketplace_hidden') await requireCatalogueEscalated(formData);
  const canonical = String(formData.get('canonical_service') ?? '').trim();
  const flag = String(formData.get('flag') ?? '').trim();
  const value = String(formData.get('value') ?? '') === '1';
  if (!canonical) redirectBack(formData, 'error', 'Missing canonical_service.');
  if (!(flag in SERVICE_BOOLEAN_FLAGS)) redirectBack(formData, 'error', 'Unknown flag.');

  const admin = createAdminClient();
  // Select all four boolean flags (static columns) rather than a dynamic column
  // name — the typed query builder can't accept an interpolated select string.
  const { data: before } = await admin
    .from('canonical_service_taxonomy')
    .select('canonical_service, is_tradition, is_ph, is_rental, marketplace_hidden')
    .eq('canonical_service', canonical)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Canonical not found.');
  const beforeVal = Boolean((before as Record<string, unknown>)[flag]);
  if (beforeVal === value) redirectBack(formData, 'ok', 'Flag unchanged.');

  const { error } = await admin
    .from('canonical_service_taxonomy')
    .update({ [flag]: value, updated_at: new Date().toISOString() })
    .eq('canonical_service', canonical);
  if (error) redirectBack(formData, 'error', error.message);

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.set_service_flag',
    target_table: 'canonical_service_taxonomy',
    target_id: canonical,
    before_json: { [flag]: beforeVal },
    after_json: { [flag]: value },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(
    formData,
    'ok',
    `${SERVICE_BOOLEAN_FLAGS[flag]} ${value ? 'on' : 'off'} for ${canonical}.`,
  );
}

/**
 * Admin: set a canonical's `secondary_tiles` (cross-listing on additional tiles
 * beyond its home tile). Values are validated against the LIVE tier-2
 * `service_categories` rows (`secondaryTilesVerdict`, model.ts) — so a category
 * created on this page can be cross-listed onto at once — and the home tile is
 * excluded (it's not a "secondary"). Empty selection clears the array to `{}`.
 * Audit-logged, redirect-back.
 */
export async function setServiceSecondaryTiles(formData: FormData): Promise<never> {
  const user = await requireAdmin();
  const canonical = String(formData.get('canonical_service') ?? '').trim();
  if (!canonical) redirectBack(formData, 'error', 'Missing canonical_service.');
  const selected = Array.from(
    new Set(
      formData
        .getAll('secondary_tiles')
        .map((v) => String(v).trim())
        .filter(Boolean),
    ),
  );

  const admin = createAdminClient();
  const { data: before } = await admin
    .from('canonical_service_taxonomy')
    .select('canonical_service, tile_id, secondary_tiles')
    .eq('canonical_service', canonical)
    .maybeSingle();
  if (!before) redirectBack(formData, 'error', 'Canonical not found.');

  // Validate every selected tile against the categories that exist NOW (one source:
  // the same tier-2 rows the page offers); never let the home tile be its own secondary.
  const { data: liveCats, error: catsError } = await admin
    .from('service_categories')
    .select('id')
    .eq('tier', 2);
  if (catsError || !liveCats) {
    logQueryError('admin/categories/actions.ts: setServiceSecondaryTiles service_categories', catsError);
    redirectBack(formData, 'error', 'Could not read the categories — nothing was changed.');
  }
  const verdict = secondaryTilesVerdict(
    selected,
    (before as { tile_id: string | null }).tile_id,
    (liveCats as { id: string }[]).map((c) => c.id),
  );
  if (!verdict.ok) {
    redirectBack(formData, 'error', 'Unknown category(s): ' + verdict.unknown.join(', '));
  }
  const next = verdict.next;

  const { error } = await admin
    .from('canonical_service_taxonomy')
    .update({ secondary_tiles: next, updated_at: new Date().toISOString() })
    .eq('canonical_service', canonical);
  if (error) redirectBack(formData, 'error', error.message);

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.set_secondary_tiles',
    target_table: 'canonical_service_taxonomy',
    target_id: canonical,
    before_json: { secondary_tiles: (before as { secondary_tiles: string[] | null }).secondary_tiles ?? [] },
    after_json: { secondary_tiles: next },
    actor_user_id: user.id,
  });
  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  redirectBack(
    formData,
    'ok',
    next.length > 0
      ? `Cross-listed on ${next.length} more ${next.length === 1 ? 'tile' : 'tiles'}.`
      : 'Cross-listing cleared.',
  );
}

// ── Merging two TRADES · the undo the taxonomy never had ────────────────────
//
// Owner, 2026-08-28: "if ever a category added a new one, are we capable of
// rerouting them, combining them to an existing, or renaming the category in
// the future?"
//
// Renaming was already safe (`renameTaxonomyNode` writes label_en, never the
// key). Moving a trade between branches shipped (`remapCanonical`). Combining
// two BRANCHES shipped (`deleteTileWithDestination`). Combining two TRADES did
// not exist at all — this is it.

/**
 * Admin: fold trade A into trade B.
 *
 * 🔑 THE WORK IS IN SQL, NOT HERE, AND THAT IS THE DESIGN.
 * `merge_canonical_service()` moves all TWELVE columns that hold a trade key in
 * ONE TRANSACTION. Two measured reasons it is not a sequence of writes in this
 * file, the way `deleteTileWithDestination` above does it:
 *
 *   1. SIX of the twelve sit under a UNIQUE constraint that includes the key
 *      (vendor_coverages, vendor_service_attributes, event_vendor_preferences,
 *      vendor_screen_name_sequences, vendor_schedule_pool_categories,
 *      vendor_service_links). A plain UPDATE throws the moment one shop holds
 *      BOTH trades — the ordinary case for a merge, not an edge case. Each one
 *      drops the colliding source row first.
 *   2. Twelve tables with compensating rollback leaves shops HALF-MOVED on any
 *      failure. One function is one transaction: whole, or nothing.
 *
 * The source trade is never deleted. It stays as a tombstone carrying
 * `merged_into` so an old key on a printed QR still resolves — read by
 * `lib/service-merge-forward.ts`, wired into /explore in the same change.
 *
 * @see lib/taxonomy-merge-holders.ts — the registry of who holds a trade key
 */
export async function mergeCanonicalService(
  sourceKey: string,
  destinationKey: string,
): Promise<StudioActionResult> {
  const gate = await requireAdminJson();
  if ('error' in gate) return { ok: false, error: gate.error };
  // A8·L-8: merging one trade into another is "combine" — Catalogue · Escalated.
  try {
    await requireAdminCan('catalogue', 'escalated');
  } catch (err) {
    if (err instanceof AdminAreaRefusal) return { ok: false, error: err.message };
    throw err;
  }

  const source = String(sourceKey ?? '').trim();
  const dest = String(destinationKey ?? '').trim();
  if (!source || !dest) return { ok: false, error: 'Pick both a trade and where it should go.' };
  if (source === dest) return { ok: false, error: 'Pick a different destination trade.' };

  const admin = createAdminClient();

  // Labels for the message + the audit row, read BEFORE the merge — afterwards
  // the source is hidden and a later read would have to explain itself.
  const { data: names } = await admin
    .from('canonical_service_schemas')
    .select('canonical_service, display_name_en')
    .in('canonical_service', [source, dest]);
  const labelOf = (k: string) =>
    (names ?? []).find((n) => n.canonical_service === k)?.display_name_en ?? k;

  const { data, error } = await admin.rpc('merge_canonical_service', {
    p_source: source,
    p_dest: dest,
    p_actor: gate.user.id,
  });
  if (error) return { ok: false, error: error.message };

  const moved = (data as { moved?: Record<string, number> } | null)?.moved ?? {};
  const totalMoved = Object.values(moved).reduce((a, b) => a + (Number(b) || 0), 0);

  await admin.from('admin_audit_log').insert({
    action: 'taxonomy.merge_canonical',
    target_table: 'canonical_service_taxonomy',
    target_id: source,
    before_json: { canonical_service: source, label_en: labelOf(source) },
    after_json: { merged_into: dest, label_en: labelOf(dest), moved },
    actor_user_id: gate.user.id,
  });

  revalidatePath(BASE);
  revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  return {
    ok: true,
    message: `"${labelOf(source)}" is now part of "${labelOf(dest)}" — ${formatCount(totalMoved)} record(s) moved. The old name still resolves.`,
  };
}
