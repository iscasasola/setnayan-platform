import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Replacing a package's items without ever being left with none: the new ones are written beside the old, then the
 * name and price, and the old ones go last. A step that is refused takes the new ones back, so the package keeps the
 * items it had.
 *
 * `refused.nothing` is what the shop reads when the package is as it was; `refused.some` when part of the save stands.
 */
type Refused = (callSite: string, error: { message?: string | null } | null) => string;
type SwapError = { status: 'error'; message: string };

export async function swapPackageItems<R extends { status: string }>(
  supabase: SupabaseClient,
  packageId: string,
  steps: {
    /** Writes the new items and their options, naming each item it wrote; null when all of them landed. */
    writeNew: (wrote: string[]) => Promise<R | null>;
    /** Saves the name, the price and the rest of the package's own row. */
    saveRow: () => PromiseLike<{ error: { message: string } | null }>;
    refused: { nothing: Refused; some: Refused };
  },
): Promise<R | SwapError | null> {
  const { nothing, some } = steps.refused;
  const itemIds = () => supabase.from('vendor_package_items').select('item_id').eq('package_id', packageId);
  const remove = (ids: string[]) =>
    ids.length === 0 ? Promise.resolve({ error: null }) : supabase.from('vendor_package_items').delete().eq('package_id', packageId).in('item_id', ids);
  const said = (message: string): SwapError => ({ status: 'error', message });

  const before = await itemIds();
  if (before.error || !before.data) return said(nothing('savePackage.itemsBefore', before.error));
  const old = before.data.map((r) => r.item_id as string);

  const wrote: string[] = [];
  const takeBack = async () => (await remove(wrote)).error;

  const failed = await steps.writeNew(wrote);
  if (failed) {
    const left = await takeBack();
    return left ? said(some('savePackage.takeBack', left)) : failed;
  }

  const { error: rowErr } = await steps.saveRow();
  if (rowErr) {
    const left = await takeBack();
    return left ? said(some('savePackage.takeBack', left)) : said(nothing('savePackage', rowErr));
  }

  const { error: delErr } = await remove(old);
  if (delErr) {
    // The answer can be lost after the old items did go. The new ones are taken back only when all the old are seen.
    const now = await itemIds();
    const there = new Set((now.data ?? []).map((r) => r.item_id as string));
    if (!now.error && old.every((id) => there.has(id))) await takeBack();
    return said(some('savePackage.removeOld', delErr));
  }
  return null;
}
