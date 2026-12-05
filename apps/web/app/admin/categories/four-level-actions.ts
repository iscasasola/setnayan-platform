'use server';

/**
 * four-level-actions.ts — the in-place doors of the four-level Categories page (🌳 ③b; corpus
 * prototypes/admin_taxonomy_four_levels_2026-10-26/interactive-v4.html). The last-row "＋ Add …" rows,
 * the part picker's ticks, drag-onto-a-parent and the drawer's Order ▾ / Move to ▾ / Services ▾ picks fire
 * these from a `useTransition` — they cannot redirect, so each answers `{ ok, message }` /
 * `{ ok:false, error }` and the client refreshes. Every one re-checks admin (the /admin layout already
 * 404s everyone else) and calls the ONE core in `_components/taxonomy-writes.ts` that the shipped forms
 * call too.
 *
 * 🔢 THREE EXPORTS, NOT FIFTEEN. Every exported server action is one Vercel route and the deployment
 * refuses above 2,048 (`scripts/lint-server-action-budget.mjs`, 2026-09-26: production stopped for ~7
 * hours). So the map's writes share one door per argument shape: `mapWrite(op)` for the typed calls,
 * `mapReorder(level, parent, ids)` for every Order ▾, `mapWriteForm(kind, formData)` for the shipped
 * FormData pickers (ListPick · SavePick). The op is re-validated here — it arrives from the browser.
 */
import { revalidatePath } from 'next/cache';
import { isRedirectError } from 'next/dist/client/components/redirect-error';
import { getURLFromRedirectError } from 'next/dist/client/components/redirect';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { AdminAreaRefusal, requireAdminCan } from '@/lib/admin/can.server';
import { CATEGORIES_PATH } from './_components/back';
import { approveAllIds } from './_components/model';
import { formatCount } from '@/lib/format-number';
import {
  addCategoryCore,
  addGroupCore,
  addPartCore,
  addServiceCore,
  linkPartServicesCore,
  movePartHomeCore,
  moveServiceCore,
  renamePartCore,
  reorderGroupsCore,
  reorderPartsCore,
  reorderServicesCore,
  setCoarseCategoryCore,
  setPartHiddenCore,
  setOnePerEventCore,
  setDefaultChapterCore,
  setInfoTextCore,
  setPartServicesCore,
  setServiceInfoTextCore,
  setAvailabilityStyleCore,
  setCategoryAvailabilityCore,
  type WriteResult,
} from './_components/taxonomy-writes';
import {
  addLeafAttributeFieldAction,
  addLeafAttributeOptionAction,
  addRefinementOption,
  clearLastMinuteStart,
  relabelLeafAttributeFieldAction,
  remapCanonical,
  removeRefinementOption,
  renameCanonicalService,
  renameTaxonomyNode,
  retireLeafAttributeFieldAction,
  retireLeafAttributeOptionAction,
  setCategoryHidden,
  setCategoryIcon,
  setCategoryPhoto,
  setLastMinuteStart,
  setServiceEventTypes,
  setServiceFlag,
  setServiceSecondaryTiles,
  updatePlanningDeadline,
  updateRefinementLeaf,
  updateRefinementOption,
} from './actions';
import { addTradeAlias, approveTradeAlias, rejectTradeAlias, unteachTradeAlias } from './search-word-actions';

export type MapOp =
  | { op: 'addGroup'; label: string }
  | { op: 'addCategory'; groupId: string; label: string }
  | { op: 'addService'; categoryId: string; label: string; availability?: string }
  | { op: 'addPart'; categoryId: string; label: string; services: string[] }
  | { op: 'link'; slotKey: string; services: string[]; on: boolean }
  | { op: 'movePart'; slotKey: string; categoryId: string }
  | { op: 'moveService'; key: string; categoryId: string }
  | { op: 'renamePart'; slotKey: string; label: string }
  | { op: 'hidePart'; slotKey: string; hidden: boolean }
  | { op: 'onePerEvent'; categoryId: string; on: boolean }
  | { op: 'defaultChapter'; categoryId: string; key: string; on: boolean };

async function gate(): Promise<{ id: string } | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: me } = await supabase.from('users').select('is_internal, is_team_member, account_type').eq('user_id', user.id).maybeSingle();
  return me?.is_internal || me?.is_team_member || me?.account_type === 'admin' ? { id: user.id } : null;
}

/** Run one core as the signed-in admin, then redraw every surface the taxonomy feeds. */
async function asAdmin(run: (actorId: string) => Promise<WriteResult>): Promise<WriteResult> {
  const me = await gate();
  if (!me) return { ok: false, error: 'Forbidden.' };
  const res = await run(me.id);
  if (res.ok) {
    revalidatePath(CATEGORIES_PATH);
    revalidatePath('/'); // 2026-11-12: the marketplace lives on Discover now (/explore forwards to /)
  }
  return res;
}

const str = (v: unknown) => String(v ?? '');
const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);

/** Every typed in-place write of the map — add · link · move · rename · hide. */
export async function mapWrite(op: MapOp): Promise<WriteResult> {
  const admin = createAdminClient();
  switch (op?.op) {
    case 'addGroup':
      return asAdmin((a) => addGroupCore(admin, a, str(op.label)));
    case 'addCategory':
      return asAdmin((a) => addCategoryCore(admin, a, str(op.groupId), str(op.label)));
    case 'addService':
      return asAdmin((a) => addServiceCore(admin, a, { tileId: str(op.categoryId), label: str(op.label), availability: str(op.availability) }));
    case 'addPart':
      return asAdmin((a) => addPartCore(admin, a, { homeCategoryId: str(op.categoryId), label: str(op.label), services: list(op.services) }));
    case 'link':
      return asAdmin((a) => linkPartServicesCore(admin, a, str(op.slotKey), list(op.services), op.on === true));
    case 'movePart':
      return asAdmin((a) => movePartHomeCore(admin, a, str(op.slotKey), str(op.categoryId)));
    case 'moveService':
      return asAdmin((a) => moveServiceCore(admin, a, str(op.key), str(op.categoryId)));
    case 'renamePart':
      return asAdmin((a) => renamePartCore(admin, a, str(op.slotKey), str(op.label)));
    case 'hidePart':
      // A8·L-8: hiding a part for everyone is Catalogue · Escalated.
      return asAdmin(async (a) => {
        try {
          await requireAdminCan('catalogue', 'escalated');
        } catch (err) {
          if (err instanceof AdminAreaRefusal) return { ok: false, error: err.message };
          throw err;
        }
        return setPartHiddenCore(admin, a, str(op.slotKey), op.hidden === true);
      });
    case 'onePerEvent':
      return asAdmin((a) => setOnePerEventCore(admin, a, str(op.categoryId), op.on === true));
    case 'defaultChapter':
      return asAdmin((a) => setDefaultChapterCore(admin, a, str(op.categoryId), str(op.key), op.on === true));
    default:
      return { ok: false, error: 'Unknown change.' };
  }
}

/** Order ▾ on a group (parent ''), a category's services, or a home's parts — bound per drawer. */
export async function mapReorder(level: 'groups' | 'services' | 'parts', parentId: string, orderedIds: string[]): Promise<WriteResult> {
  const admin = createAdminClient();
  const ids = list(orderedIds);
  if (level === 'groups') return asAdmin((a) => reorderGroupsCore(admin, a, ids));
  if (level === 'services') return asAdmin((a) => reorderServicesCore(admin, a, str(parentId), ids));
  if (level === 'parts') return asAdmin((a) => reorderPartsCore(admin, a, str(parentId), ids));
  return { ok: false, error: 'Unknown order.' };
}

/**
 * 💾 THE DRAWER SAVES IN PLACE (owner 2026-10-29, Admin › Categories panels approved — "a save never resets the
 * screen"). The drawer's text fields, switches and pickers that USED to post a redirect-back form (`actions.ts`,
 * `search-word-actions.ts`) now post the SAME FormData here and get an answer instead of a page load. The shipped
 * action still does the work — its validation, its audit row, its revalidatePath — and its `redirectBack(…, 'ok' |
 * 'error', words)` is read back as the answer (the Papic in-place door's pattern, `studio/papic/in-place-actions.ts`).
 * A redirect anywhere else (`/login`) is let through. +0 exported functions: one more `kind` on an existing door.
 */
const SHIPPED_FORMS = {
  'rename-node': renameTaxonomyNode,
  'rename-service': renameCanonicalService,
  'category-hidden': setCategoryHidden,
  'service-flag': setServiceFlag,
  'service-category': remapCanonical,
  'service-also': setServiceSecondaryTiles,
  'service-events': setServiceEventTypes,
  deadline: updatePlanningDeadline,
  'last-minute': setLastMinuteStart,
  'last-minute-off': clearLastMinuteStart,
  icon: setCategoryIcon,
  photo: setCategoryPhoto,
  'word-add': addTradeAlias,
  'word-approve': approveTradeAlias,
  'word-reject': rejectTradeAlias,
  'word-remove': unteachTradeAlias,
  'field-add': addLeafAttributeFieldAction,
  'field-option-add': addLeafAttributeOptionAction,
  'field-relabel': relabelLeafAttributeFieldAction,
  'field-retire': retireLeafAttributeFieldAction,
  'field-option-retire': retireLeafAttributeOptionAction,
  'card-save': (fd: FormData) => updateRefinementLeaf(str(fd.get('_leaf')), fd),
  'option-save': (fd: FormData) => updateRefinementOption(str(fd.get('_leaf')), str(fd.get('_option')), fd),
  'option-add': (fd: FormData) => addRefinementOption(str(fd.get('_leaf')), fd),
  'option-remove': (fd: FormData) => removeRefinementOption(str(fd.get('_leaf')), str(fd.get('_option')), fd),
} as const satisfies Record<string, (fd: FormData) => Promise<unknown>>;

export type ShippedFormKind = keyof typeof SHIPPED_FORMS;

async function answerOf(run: () => Promise<unknown>): Promise<WriteResult> {
  try {
    await run();
    return { ok: true, message: 'Saved.' };
  } catch (e) {
    if (!isRedirectError(e)) {
      const words = e instanceof Error && e.message && e.message.length < 200 ? e.message : null;
      return { ok: false, error: words ?? 'That could not be saved just now. Please try again.' };
    }
    const url = new URL(getURLFromRedirectError(e) ?? '', 'http://in-place.local');
    if (url.pathname !== CATEGORIES_PATH) throw e;
    const error = url.searchParams.get('error');
    if (error) return { ok: false, error };
    return { ok: true, message: url.searchParams.get('ok') ?? 'Saved.' };
  }
}

/**
 * The FormData doors, bound per use: "Services ▾" on a part (a `ListPick` posting `slot_key` + every `services`),
 * "Files shops as ▾" on a category (a `SavePick` posting `category_id` + `coarse_category`), and every shipped
 * redirect-back form of the drawer, answered in place (`SHIPPED_FORMS` above).
 */
export async function mapWriteForm(
  kind: 'part-services' | 'coarse' | 'rename-part' | 'info-text' | 'availability' | 'category-availability' | 'word-approve-all' | ShippedFormKind,
  formData: FormData,
): Promise<WriteResult> {
  if (kind === 'word-approve-all') {
    // Approve all (owner 3 Dec 2026, "add the approve all button") — +0 exported actions: one more kind on this door.
    // It approves exactly the waiting words the list showed, and only ones still waiting: a word somebody else
    // decided meanwhile is never re-stamped. Each word can still be removed one by one on its service's panel.
    const ids = approveAllIds(str(formData.get('ids')));
    if (ids.length === 0) return { ok: false, error: 'No words to approve.' };
    return asAdmin(async (actor) => {
      const now = new Date().toISOString();
      const { data, error } = await createAdminClient()
        .from('canonical_service_aliases')
        .update({ reviewed_at: now, reviewed_by: actor, updated_at: now })
        .in('id', ids)
        .is('reviewed_at', null)
        .select('id');
      if (error) return { ok: false, error: 'Couldn’t approve the words — nothing changed. Try again.' };
      const n = data?.length ?? 0;
      return { ok: true, message: n === 1 ? 'Approved 1 word.' : `Approved ${formatCount(n)} words.` };
    });
  }
  if (kind === 'availability') {
    // Availability ▾ on a service (plan step 2) — +0 exported actions: one more kind on this door.
    const admin = createAdminClient();
    return asAdmin((a) => setAvailabilityStyleCore(admin, a, str(formData.get('canonical_service')), str(formData.get('availability_style'))));
  }
  if (kind === 'category-availability') {
    const admin = createAdminClient();
    return asAdmin((a) => setCategoryAvailabilityCore(admin, a, str(formData.get('category_id')), str(formData.get('availability_style'))));
  }
  if (kind === 'info-text') {
    const admin = createAdminClient();
    // ONE door for every ⓘ text (+0 exported actions): a SERVICE row posts `canonical_service` (plan D4,
    // `canonical_service_schemas.hint_en`); a group or a category posts `id` (`service_categories.hint_en`).
    const canonical = str(formData.get('canonical_service'));
    if (canonical) return asAdmin((a) => setServiceInfoTextCore(admin, a, canonical, str(formData.get('hint_en'))));
    return asAdmin((a) => setInfoTextCore(admin, a, str(formData.get('id')), str(formData.get('hint_en'))));
  }
  if (kind === 'rename-part') {
    const admin = createAdminClient();
    return asAdmin((a) => renamePartCore(admin, a, str(formData.get('slot_key')), str(formData.get('label'))));
  }
  if (kind === 'part-services') {
    const admin = createAdminClient();
    return asAdmin((a) => setPartServicesCore(admin, a, str(formData.get('slot_key')), formData.getAll('services').map(String)));
  }
  if (kind === 'coarse') {
    const admin = createAdminClient();
    return asAdmin((a) => setCoarseCategoryCore(admin, a, str(formData.get('category_id')), str(formData.get('coarse_category'))));
  }
  const shipped = Object.prototype.hasOwnProperty.call(SHIPPED_FORMS, kind) ? SHIPPED_FORMS[kind as ShippedFormKind] : null;
  if (!shipped) return { ok: false, error: 'Unknown change.' };
  return answerOf(() => shipped(formData));
}
