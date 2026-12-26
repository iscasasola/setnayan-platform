import { planItemInsertOrder, type DraftPackage, type DraftProblem } from '@/lib/package-authoring';

/**
 * A package's lines as `save_vendor_package` takes them: parents before the follow-ups that hang on their choices, each
 * line keeping its place in the draft (`display_order`). A follow-up names its choice by the draft's own ref; the
 * database gives the choice its id in the same step.
 *
 * A line whose parent is not in the draft is a problem to fix, never a line of its own: every couple would see it.
 */
export function packageItemsForSave(draft: DraftPackage): { ok: true; items: Record<string, unknown>[] } | { ok: false; problems: DraftProblem[] } {
  const plan = planItemInsertOrder(draft.items);
  if (!plan.ok) {
    return {
      ok: false,
      problems: plan.unresolvedRefs.map((ref) => ({
        code: 'followup_parent_unknown' as const,
        itemRef: ref,
        message: 'This follow-up points at a choice that is not in the package. Re-attach it or delete it.',
      })),
    };
  }
  const place = new Map(draft.items.map((i, n) => [i.ref, n]));
  return {
    ok: true,
    items: plan.levels.flat().map((i) => ({
      canonical_service: i.canonical_service,
      service_description: i.service_description.trim(),
      is_default_included: i.is_default_included,
      is_required: i.is_required,
      replacement_value_centavos: i.replacement_value_centavos,
      display_order: place.get(i.ref) ?? 0,
      parent_option_ref: i.parentRef?.optionRef ?? null,
      pick_min: i.pickMin != null && i.pickMax != null ? i.pickMin : null,
      pick_max: i.pickMin != null && i.pickMax != null ? i.pickMax : null,
      max_extra_hours: i.maxExtraHours ?? null,
      vendor_service_id: i.vendorServiceId ?? null,
      options: i.options.map((o) => ({
        ref: o.ref,
        option_label: o.label.trim(),
        price_delta_centavos: o.price_delta_centavos,
        is_default: o.is_default,
        is_available: o.is_available,
      })),
    })),
  };
}
